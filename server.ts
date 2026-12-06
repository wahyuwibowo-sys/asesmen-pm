import { GoogleGenAI, Type } from '@google/genai';
import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config({ override: false });
for (const envFile of ['.env.local', '.env']) {
  const fullPath = path.resolve(process.cwd(), envFile);
  if (fs.existsSync(fullPath)) {
    dotenv.config({ path: fullPath, override: false });
  }
}
import {
  addClassInStore,
  authenticateSchoolUser,
  claimAdminPassword,
  createSessionToken,
  deletePackageInStore,
  getAdminAuthStatus,
  getScopedDatabaseForUser,
  importDatabaseByAdmin,
  pullDirtyChangesAndPushAdminSnapshot,
  resetDatabaseByAdmin,
  saveAttemptInStore,
  savePackageInStore,
  saveSchoolConfigByAdmin,
  saveSubjectInStore,
  saveSubjectsByAdmin,
  saveUsersByAdmin,
  type SessionPayload,
  verifyFirebaseAdminIdToken,
  verifySessionToken,
} from './serverStore.ts';
import { generateId } from './src/data/seedData.ts';
import type {
  AppDatabase,
  AssessmentPackage,
  FormativeConfig,
  InitialQuestion,
  QuestionType,
  StudentAttempt,
  Subject,
  SumatifQuestion,
} from './src/types.ts';

const META_URL = typeof import.meta !== 'undefined' ? import.meta.url : undefined;
const __dirname = META_URL ? path.dirname(fileURLToPath(META_URL)) : process.cwd();

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

function extractBearerToken(req: Request): string {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return '';
  return header.slice(7).trim();
}

function requireSchoolSession(req: Request, res: Response): SessionPayload | null {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Sesi masuk diperlukan.' });
    return null;
  }
  const session = verifySessionToken(token);
  if (!session) {
    res.status(401).json({ error: 'Sesi tidak valid atau telah berakhir. Silakan masuk kembali.' });
    return null;
  }
  return session;
}

function requireAdminSession(req: Request, res: Response): SessionPayload | null {
  const session = requireSchoolSession(req, res);
  if (!session) return null;
  if (session.role !== 'admin') {
    res.status(403).json({ error: 'Akses khusus Admin Sekolah diperlukan.' });
    return null;
  }
  return session;
}

async function requireTeacherOrAdminAuth(req: Request, res: Response): Promise<boolean> {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Sesi masuk Guru atau Admin diperlukan.' });
    return false;
  }

  const schoolSession = verifySessionToken(token);
  if (schoolSession) {
    if (schoolSession.role !== 'guru' && schoolSession.role !== 'admin') {
      res.status(403).json({ error: 'Hanya Guru atau Admin yang dapat menggunakan generator soal.' });
      return false;
    }
    return true;
  }

  const verifiedAdmin = await verifyFirebaseAdminIdToken(token);
  if (verifiedAdmin) {
    return true;
  }

  res.status(401).json({ error: 'Sesi tidak valid atau telah berakhir. Silakan masuk kembali.' });
  return false;
}

function resolveGeminiApiKey(): string {
  const candidates = [
    process.env.GEMINI_API_KEY,
    process.env.GOOGLE_API_KEY,
    process.env.API_KEY,
  ];
  for (const raw of candidates) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim().replace(/^["']|["']$/g, '').trim();
    if (!trimmed) continue;
    const upper = trimmed.toUpperCase();
    if (
      upper === 'MY_GEMINI_API_KEY' ||
      upper === 'YOUR_GEMINI_API_KEY' ||
      upper === 'YOUR_API_KEY' ||
      upper === 'PLACEHOLDER' ||
      upper === 'UNDEFINED' ||
      upper === 'NULL' ||
      upper.startsWith('MY_')
    ) {
      continue;
    }
    return trimmed;
  }
  return '';
}

function shouldRetryAsVertexExpress(err: unknown, apiKey: string): boolean {
  if (!apiKey.startsWith('AQ.')) return false;
  const msg = err instanceof Error ? err.message : String(err ?? '');
  const lower = msg.toLowerCase();
  if (lower.includes('free tier is not available') || lower.includes('billing')) {
    return false;
  }
  return (
    lower.includes('api key not valid') ||
    lower.includes('api_key_invalid') ||
    lower.includes('api keys are not supported') ||
    lower.includes('unauthenticated') ||
    lower.includes('401') ||
    lower.includes('400')
  );
}

function parseGeminiUpstreamError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err ?? 'Kesalahan tidak diketahui.');
  const lower = raw.toLowerCase();

  if (lower.includes('429') || lower.includes('resource_exhausted') || lower.includes('quota')) {
    return {
      status: 429,
      message:
        'Kuota API Gemini sementara habis atau melebihi batas permintaan (429). Silakan tunggu sebentar atau periksa penagihan pada panel Settings > Secrets.',
    };
  }
  if (lower.includes('api_key_invalid') || lower.includes('api key not valid') || lower.includes('401')) {
    return {
      status: 400,
      message:
        'Kunci API Gemini tidak valid atau ditolak oleh server Google. Silakan periksa kembali kunci pada panel Settings > Secrets.',
    };
  }
  if (lower.includes('free tier is not available') || lower.includes('set up billing')) {
    return {
      status: 403,
      message:
        'Proyek API Gemini saat ini belum mendukung free tier (memerlukan billing aktif). Silakan pilih atau pasang API key yang sudah memiliki billing aktif pada panel Settings > Secrets.',
    };
  }
  if (lower.includes('403') || lower.includes('permission_denied')) {
    return {
      status: 403,
      message:
        'Akses API Gemini ditolak (403 PERMISSION_DENIED). Pastikan Gemini API aktif dan penagihan tersedia pada kunci API di panel Settings > Secrets.',
    };
  }
  if (lower.includes('404') || lower.includes('not_found')) {
    return {
      status: 404,
      message:
        'Model Gemini tidak ditemukan atau belum tersedia untuk kunci API ini (404).',
    };
  }
  return {
    status: 500,
    message: `Gagal menghasilkan soal dari Gemini: ${raw}`,
  };
}

const VALID_QUESTION_TYPES: QuestionType[] = ['pg', 'pgk', 'bsm', 'jodoh', 'uraian'];

interface RawQuestionItem {
  type?: string;
  prompt?: string;
  options?: string[];
  correctIndex?: number;
  correctIndices?: number[];
  statements?: Array<{ text?: string; isTrue?: boolean }>;
  matchingPairs?: Array<{ leftText?: string; rightText?: string }>;
  keywords?: string[];
  rubricHint?: string;
}

interface GeneratedRawPayload {
  learningObjectives?: string;
  initialQuestions?: Array<{
    prompt?: string;
    options?: string[];
    correctIndex?: number;
  }>;
  formative?: {
    caseTitle?: string;
    caseScenario?: string;
    casePrompt?: string;
    checklistItems?: string[];
    reflectionQuestions?: string[];
    questions?: RawQuestionItem[];
  };
  sumatifQuestions?: RawQuestionItem[];
}

const QUESTION_ITEM_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    type: {
      type: Type.STRING,
      description: 'Salah satu dari: pg, pgk, bsm, jodoh, uraian',
    },
    prompt: { type: Type.STRING },
    options: { type: Type.ARRAY, items: { type: Type.STRING } },
    correctIndex: { type: Type.INTEGER },
    correctIndices: { type: Type.ARRAY, items: { type: Type.INTEGER } },
    statements: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          text: { type: Type.STRING },
          isTrue: { type: Type.BOOLEAN },
        },
        required: ['text', 'isTrue'],
      },
    },
    matchingPairs: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          leftText: { type: Type.STRING },
          rightText: { type: Type.STRING },
        },
        required: ['leftText', 'rightText'],
      },
    },
    keywords: { type: Type.ARRAY, items: { type: Type.STRING } },
    rubricHint: { type: Type.STRING },
  },
  required: ['type', 'prompt'],
};

const ASSESSMENT_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    learningObjectives: {
      type: Type.STRING,
      description: 'Rumusan tujuan pembelajaran yang jelas dan terukur dalam Bahasa Indonesia.',
    },
    initialQuestions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          prompt: { type: Type.STRING },
          options: { type: Type.ARRAY, items: { type: Type.STRING } },
          correctIndex: { type: Type.INTEGER },
        },
        required: ['prompt', 'options', 'correctIndex'],
      },
    },
    formative: {
      type: Type.OBJECT,
      properties: {
        caseTitle: { type: Type.STRING },
        caseScenario: { type: Type.STRING },
        casePrompt: { type: Type.STRING },
        checklistItems: { type: Type.ARRAY, items: { type: Type.STRING } },
        reflectionQuestions: { type: Type.ARRAY, items: { type: Type.STRING } },
        questions: {
          type: Type.ARRAY,
          items: QUESTION_ITEM_SCHEMA,
        },
      },
      required: ['caseTitle', 'caseScenario', 'casePrompt', 'checklistItems', 'reflectionQuestions'],
    },
    sumatifQuestions: {
      type: Type.ARRAY,
      items: QUESTION_ITEM_SCHEMA,
    },
  },
  required: ['learningObjectives', 'initialQuestions', 'formative', 'sumatifQuestions'],
};

function distributePointsTo100(count: number): number[] {
  if (count <= 0) return [];
  const base = Math.floor(100 / count);
  let remainder = 100 - base * count;
  return Array.from({ length: count }, () => {
    const extra = remainder > 0 ? 1 : 0;
    if (remainder > 0) remainder -= 1;
    return Math.max(1, base + extra);
  });
}

function normalizeQuestionList(
  rawList: RawQuestionItem[] | undefined,
  idPrefix: string,
  allowedTypes: QuestionType[]
): SumatifQuestion[] {
  const validRaw = (rawList || []).filter(
    (q) => typeof q?.prompt === 'string' && q.prompt.trim().length > 0
  );
  const pointList = distributePointsTo100(validRaw.length);

  return validRaw.map((q, idx) => {
    const requestedType = String(q.type || '').toLowerCase() as QuestionType;
    const type: QuestionType = VALID_QUESTION_TYPES.includes(requestedType)
      ? requestedType
      : allowedTypes[idx % allowedTypes.length] || 'pg';
    const points = pointList[idx] ?? 20;
    const prompt = q.prompt!.trim();

    if (type === 'pg') {
      const texts = (q.options || []).map((t) => String(t || '').trim()).filter(Boolean).slice(0, 5);
      while (texts.length < 4) texts.push(`Pilihan ${texts.length + 1}`);
      const builtOpts = texts.map((text) => ({ id: generateId('so'), text }));
      const rawIdx = typeof q.correctIndex === 'number' ? Math.trunc(q.correctIndex) : 0;
      const safeIdx = rawIdx >= 0 && rawIdx < builtOpts.length ? rawIdx : 0;
      return {
        id: generateId(idPrefix),
        type: 'pg',
        prompt,
        points,
        options: builtOpts,
        correctOptionId: builtOpts[safeIdx].id,
      };
    }

    if (type === 'pgk') {
      const texts = (q.options || []).map((t) => String(t || '').trim()).filter(Boolean).slice(0, 5);
      while (texts.length < 4) texts.push(`Pernyataan ${texts.length + 1}`);
      const builtOpts = texts.map((text) => ({ id: generateId('so'), text }));
      const validIndices = Array.from(
        new Set(
          (q.correctIndices || [])
            .map((i) => Math.trunc(Number(i)))
            .filter((i) => i >= 0 && i < builtOpts.length)
        )
      );
      if (validIndices.length === 0) {
        validIndices.push(0, Math.min(1, builtOpts.length - 1));
      }
      return {
        id: generateId(idPrefix),
        type: 'pgk',
        prompt,
        points,
        options: builtOpts,
        correctOptionIds: validIndices.map((i) => builtOpts[i].id),
      };
    }

    if (type === 'bsm') {
      const rawStatements = (q.statements || [])
        .filter((s) => typeof s?.text === 'string' && s.text.trim().length > 0)
        .map((s) => ({
          id: generateId('st'),
          text: s.text!.trim(),
          isTrue: Boolean(s.isTrue),
        }));
      if (rawStatements.length === 0) {
        rawStatements.push(
          { id: generateId('st'), text: 'Pernyataan evaluasi pertama.', isTrue: true },
          { id: generateId('st'), text: 'Pernyataan evaluasi kedua.', isTrue: false }
        );
      }
      return {
        id: generateId(idPrefix),
        type: 'bsm',
        prompt,
        points,
        statements: rawStatements,
      };
    }

    if (type === 'jodoh') {
      const rawPairs = (q.matchingPairs || [])
        .filter(
          (mp) =>
            typeof mp?.leftText === 'string' &&
            mp.leftText.trim().length > 0 &&
            typeof mp?.rightText === 'string' &&
            mp.rightText.trim().length > 0
        )
        .map((mp) => ({
          id: generateId('mp'),
          leftText: mp.leftText!.trim(),
          rightText: mp.rightText!.trim(),
        }));
      while (rawPairs.length < 3) {
        rawPairs.push({
          id: generateId('mp'),
          leftText: `Konsep ${rawPairs.length + 1}`,
          rightText: `Penjelasan ${rawPairs.length + 1}`,
        });
      }
      return {
        id: generateId(idPrefix),
        type: 'jodoh',
        prompt,
        points,
        matchingPairs: rawPairs,
      };
    }

    return {
      id: generateId(idPrefix),
      type: 'uraian',
      prompt,
      points,
      keywords: (q.keywords || []).map((k) => String(k || '').trim()).filter(Boolean),
      rubricHint: q.rubricHint?.trim() || 'Skor penuh jika jawaban lengkap dan tepat.',
    };
  });
}

function normalizeGeneratedAssessment(
  raw: GeneratedRawPayload,
  options: {
    topic: string;
    includeFormatif: boolean;
    allowedTypes: QuestionType[];
  }
): {
  learningObjectives: string;
  initialQuestions: InitialQuestion[];
  formative: FormativeConfig | null;
  sumatifQuestions: SumatifQuestion[];
} {
  const initialQuestions: InitialQuestion[] = (raw.initialQuestions || [])
    .filter((q) => typeof q?.prompt === 'string' && q.prompt.trim().length > 0)
    .map((q) => {
      const optTexts = (q.options || [])
        .map((t) => String(t || '').trim())
        .filter(Boolean)
        .slice(0, 5);
      while (optTexts.length < 3) {
        optTexts.push(`Pilihan ${optTexts.length + 1}`);
      }
      const builtOpts = optTexts.map((text) => ({ id: generateId('opt'), text }));
      const rawIdx = typeof q.correctIndex === 'number' ? Math.trunc(q.correctIndex) : 0;
      const safeIdx = rawIdx >= 0 && rawIdx < builtOpts.length ? rawIdx : 0;
      return {
        id: generateId('iq'),
        type: 'pg' as const,
        prompt: q.prompt!.trim(),
        points: 10,
        options: builtOpts,
        correctOptionId: builtOpts[safeIdx].id,
      };
    });

  const formative: FormativeConfig | null = options.includeFormatif
    ? {
        caseTitle: raw.formative?.caseTitle?.trim() || `Studi Kasus: ${options.topic}`,
        caseScenario: raw.formative?.caseScenario?.trim() || '',
        casePrompt: raw.formative?.casePrompt?.trim() || '',
        checklistItems: (raw.formative?.checklistItems || [])
          .map((text) => String(text || '').trim())
          .filter(Boolean)
          .map((text) => ({ id: generateId('chk'), text })),
        reflectionQuestions: (raw.formative?.reflectionQuestions || [])
          .map((question) => String(question || '').trim())
          .filter(Boolean)
          .map((question) => ({ id: generateId('ref'), question })),
        questions: normalizeQuestionList(raw.formative?.questions, 'fq', options.allowedTypes),
      }
    : null;

  const sumatifQuestions = normalizeQuestionList(raw.sumatifQuestions, 'sq', options.allowedTypes);

  return {
    learningObjectives: raw.learningObjectives?.trim() || '',
    initialQuestions,
    formative,
    sumatifQuestions,
  };
}

export function createApiApp(): express.Express {
  const app = express();
  app.use(express.json({ limit: '3mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // ==================== AUTH: SCHOOL ACCOUNTS & ADMIN ====================
  app.get('/api/auth/admin-status', (_req, res) => {
    res.json(getAdminAuthStatus());
  });

  app.post('/api/auth/admin-claim', (req, res) => {
    const body = (req.body || {}) as { password?: unknown };
    if (typeof body.password !== 'string') {
      res.status(400).json({ error: 'Kata sandi Admin wajib berupa teks.' });
      return;
    }
    const claimed = claimAdminPassword(body.password);
    if (!claimed.ok || !claimed.user) {
      res.status(claimed.status || 400).json({ error: claimed.error || 'Gagal mengaktifkan kata sandi Admin.' });
      return;
    }
    const token = createSessionToken(claimed.user);
    const scopedDb = getScopedDatabaseForUser({
      userId: claimed.user.id,
      username: claimed.user.username,
      role: claimed.user.role,
      exp: Date.now() + 60_000,
    });
    res.json({
      token,
      user: claimed.user,
      db: scopedDb,
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const body = (req.body || {}) as {
      username?: unknown;
      password?: unknown;
      roleFilter?: unknown;
    };
    if (typeof body.username !== 'string' || typeof body.password !== 'string') {
      res.status(400).json({ error: 'Username dan kata sandi wajib berupa teks.' });
      return;
    }

    const result = authenticateSchoolUser(
      body.username,
      body.password,
      typeof body.roleFilter === 'string' ? body.roleFilter : undefined
    );

    if (result.error || !result.user) {
      res.status(result.status || 401).json({
        error: result.error || 'Gagal masuk.',
        ...(result.code ? { code: result.code } : {}),
      });
      return;
    }

    const token = createSessionToken(result.user);
    const scopedDb = getScopedDatabaseForUser({
      userId: result.user.id,
      username: result.user.username,
      role: result.user.role,
      exp: Date.now() + 60_000,
    });

    res.json({
      token,
      user: result.user,
      db: scopedDb,
    });
  });

  // ==================== SCOPED DATA API FOR GURU & MURID ====================
  app.get('/api/data/state', (req, res) => {
    const session = requireSchoolSession(req, res);
    if (!session) return;
    const scopedDb = getScopedDatabaseForUser(session);
    if (!scopedDb) {
      res.status(404).json({ error: 'Profil pengguna tidak ditemukan.' });
      return;
    }
    res.json({ db: scopedDb });
  });

  app.post('/api/data/classes', (req, res) => {
    const session = requireSchoolSession(req, res);
    if (!session) return;
    if (session.role !== 'guru' && session.role !== 'admin') {
      res.status(403).json({ error: 'Hanya Guru atau Admin yang dapat menambah kelas.' });
      return;
    }
    const className = typeof req.body?.className === 'string' ? req.body.className : '';
    const classes = addClassInStore(className);
    res.json({ classes });
  });

  app.post('/api/data/subjects', (req, res) => {
    const session = requireSchoolSession(req, res);
    if (!session) return;
    if (session.role !== 'guru' && session.role !== 'admin') {
      res.status(403).json({ error: 'Hanya Guru atau Admin yang dapat menambah mata pelajaran.' });
      return;
    }
    const subject = req.body?.subject as Subject | undefined;
    if (!subject || typeof subject.id !== 'string' || typeof subject.name !== 'string') {
      res.status(400).json({ error: 'Data mata pelajaran tidak valid.' });
      return;
    }
    const out = saveSubjectInStore(subject, session.role === 'guru' ? session.userId : undefined);
    res.json(out);
  });

  app.put('/api/data/packages/:id', (req, res) => {
    const session = requireSchoolSession(req, res);
    if (!session) return;
    if (session.role !== 'guru' && session.role !== 'admin') {
      res.status(403).json({ error: 'Hanya Guru atau Admin yang dapat menyimpan paket asesmen.' });
      return;
    }
    const pkg = req.body?.pkg as AssessmentPackage | undefined;
    if (!pkg || pkg.id !== req.params.id || typeof pkg.topic !== 'string') {
      res.status(400).json({ error: 'Payload paket asesmen tidak valid.' });
      return;
    }
    const saved = savePackageInStore(pkg, session);
    if (!saved.ok) {
      res.status(saved.status || 403).json({ error: saved.error });
      return;
    }
    res.json({ package: saved.package });
  });

  app.delete('/api/data/packages/:id', (req, res) => {
    const session = requireSchoolSession(req, res);
    if (!session) return;
    if (session.role !== 'guru' && session.role !== 'admin') {
      res.status(403).json({ error: 'Hanya Guru atau Admin yang dapat menghapus paket asesmen.' });
      return;
    }
    const del = deletePackageInStore(req.params.id, session);
    if (!del.ok) {
      res.status(del.status || 403).json({ error: del.error });
      return;
    }
    res.json({ ok: true });
  });

  app.put('/api/data/attempts/:id', (req, res) => {
    const session = requireSchoolSession(req, res);
    if (!session) return;
    const attempt = req.body?.attempt as StudentAttempt | undefined;
    if (!attempt || attempt.id !== req.params.id || typeof attempt.packageId !== 'string') {
      res.status(400).json({ error: 'Payload pengerjaan murid tidak valid.' });
      return;
    }
    const saved = saveAttemptInStore(attempt, session);
    if (!saved.ok) {
      res.status(saved.status || 403).json({ error: saved.error });
      return;
    }
    res.json({ attempt: saved.attempt });
  });

  // ==================== ADMIN SERVER MUTATION ROUTES ====================
  app.put('/api/admin/users', (req, res) => {
    const session = requireAdminSession(req, res);
    if (!session) return;
    const users = req.body?.users;
    if (!Array.isArray(users)) {
      res.status(400).json({ error: 'Daftar pengguna tidak valid.' });
      return;
    }
    const savedUsers = saveUsersByAdmin(users);
    res.json({ users: savedUsers });
  });

  app.put('/api/admin/subjects', (req, res) => {
    const session = requireAdminSession(req, res);
    if (!session) return;
    const subjects = req.body?.subjects;
    if (!Array.isArray(subjects)) {
      res.status(400).json({ error: 'Daftar mata pelajaran tidak valid.' });
      return;
    }
    const savedSubjects = saveSubjectsByAdmin(subjects);
    res.json({ subjects: savedSubjects });
  });

  app.put('/api/admin/school', (req, res) => {
    const session = requireAdminSession(req, res);
    if (!session) return;
    const school = req.body?.school;
    const classes = req.body?.classes;
    if (!school || typeof school.schoolName !== 'string') {
      res.status(400).json({ error: 'Data sekolah tidak valid.' });
      return;
    }
    const saved = saveSchoolConfigByAdmin(school, Array.isArray(classes) ? classes : undefined);
    res.json(saved);
  });

  app.post('/api/admin/import', (req, res) => {
    const session = requireAdminSession(req, res);
    if (!session) return;
    const dbPayload = req.body?.db as AppDatabase | undefined;
    if (!dbPayload || !Array.isArray(dbPayload.users) || !Array.isArray(dbPayload.subjects)) {
      res.status(400).json({ error: 'Snapshot database sekolah tidak valid.' });
      return;
    }
    const db = importDatabaseByAdmin(dbPayload);
    res.json({ db });
  });

  app.post('/api/admin/reset', (req, res) => {
    const session = requireAdminSession(req, res);
    if (!session) return;
    const db = resetDatabaseByAdmin();
    res.json({ db });
  });

  // ==================== ADMIN FIREBASE <-> SERVER SYNC ====================
  app.post('/api/sync/admin-reconcile', async (req, res) => {
    const idToken = extractBearerToken(req);
    const verifiedAdmin = await verifyFirebaseAdminIdToken(idToken);
    if (!verifiedAdmin) {
      res.status(401).json({ error: 'Token Firebase Admin tidak valid atau belum terverifikasi.' });
      return;
    }
    const adminDb = req.body?.db as AppDatabase | undefined;
    if (!adminDb || !Array.isArray(adminDb.users) || !Array.isArray(adminDb.subjects)) {
      res.status(400).json({ error: 'Snapshot database sekolah tidak lengkap.' });
      return;
    }
    const dirty = pullDirtyChangesAndPushAdminSnapshot(adminDb);
    res.json({ ok: true, dirty });
  });

  // ==================== AI GENERATOR SOAL (SERVER-SIDE GEMINI API) ====================
  app.post('/api/generate-assessment', async (req, res) => {
    const authorized = await requireTeacherOrAdminAuth(req, res);
    if (!authorized) return;

    const apiKey = resolveGeminiApiKey();
    if (!apiKey) {
      res.status(503).json({
        error:
          'GEMINI_API_KEY belum terpasang atau masih bernilai placeholder pada server. Silakan pasang kunci API pada panel Settings > Secrets.',
      });
      return;
    }

    const body = (req.body || {}) as {
      subjectName?: unknown;
      kelasTarget?: unknown;
      topic?: unknown;
      learningObjectives?: unknown;
      initialCount?: unknown;
      includeFormatif?: unknown;
      sumatifCount?: unknown;
      sumatifTypes?: unknown;
      difficulty?: unknown;
      additionalNotes?: unknown;
    };

    const rawTopic = typeof body.topic === 'string' ? body.topic.trim().slice(0, 240) : '';
    const learningObjectivesInput =
      typeof body.learningObjectives === 'string' ? body.learningObjectives.trim().slice(0, 800) : '';

    if (!rawTopic && !learningObjectivesInput) {
      res.status(400).json({
        error: 'Topik materi atau Tujuan Pembelajaran (TP) wajib diisi sebelum membuat soal AI.',
      });
      return;
    }

    const topic = rawTopic || learningObjectivesInput.slice(0, 100);

    const subjectName =
      typeof body.subjectName === 'string' && body.subjectName.trim()
        ? body.subjectName.trim().slice(0, 140)
        : 'Mata Pelajaran SMK';
    const kelasTarget =
      typeof body.kelasTarget === 'string' && body.kelasTarget.trim()
        ? body.kelasTarget.trim().slice(0, 80)
        : 'Kelas X SMK';
    const initialCount = Math.max(0, Math.min(6, Math.trunc(Number(body.initialCount) || 0)));
    const includeFormatif = body.includeFormatif !== false;
    const sumatifCount = Math.max(1, Math.min(15, Math.trunc(Number(body.sumatifCount) || 5)));
    const rawTypes = Array.isArray(body.sumatifTypes)
      ? body.sumatifTypes.filter(
          (t): t is QuestionType => typeof t === 'string' && VALID_QUESTION_TYPES.includes(t as QuestionType)
        )
      : [];
    const allowedTypes: QuestionType[] =
      rawTypes.length > 0 ? rawTypes : ['pg', 'pgk', 'bsm', 'jodoh', 'uraian'];
    const difficulty =
      typeof body.difficulty === 'string' && body.difficulty.trim()
        ? body.difficulty.trim().slice(0, 60)
        : 'HOTS / Kontekstual';
    const additionalNotes =
      typeof body.additionalNotes === 'string' ? body.additionalNotes.trim().slice(0, 600) : '';

    const systemInstruction =
      'Anda adalah penyusun instrumen asesmen Pembelajaran Mendalam untuk SMK di Indonesia (SMKN 1 Sidayu Gresik). ' +
      'Hasilkan soal yang kontekstual, selaras langsung dengan Tujuan Pembelajaran (TP) yang ditetapkan guru, akurat secara keilmuan, ' +
      'bebas ambigu, menggunakan Bahasa Indonesia baku yang komunikatif bagi murid SMK, dan patuhi secara ketat skema JSON yang diminta.';

    const promptText = [
      `Susun paket instrumen Asesmen Pembelajaran Mendalam 3 Tahap untuk:`,
      `- Mata Pelajaran: ${subjectName}`,
      `- Kelas Target: ${kelasTarget}`,
      `- Topik Materi: ${topic}`,
      learningObjectivesInput
        ? `- Tujuan Pembelajaran (TP - WAJIB JADI ACUAN UTAMA SEMUA BUTIR SOAL): ${learningObjectivesInput}`
        : '',
      `- Tingkat Kognitif / Kesulitan: ${difficulty}`,
      additionalNotes ? `- Catatan Khusus Guru: ${additionalNotes}` : '',
      '',
      `Ketentuan jumlah dan bentuk soal:`,
      `1. initialQuestions (Asesmen Awal Pilihan Ganda): tepat ${initialCount} butir. Setiap butir memiliki 4 opsi jawaban dan correctIndex (0-3). Jika initialCount = 0, kembalikan array kosong [].`,
      includeFormatif
        ? `2. formative (Tahap 2 Formatif & Refleksi): wajib sertakan caseTitle, caseScenario (studi kasus nyata dunia kerja/praktik SMK), casePrompt (instruksi analisis murid), checklistItems (3 pernyataan penilaian diri murid), reflectionQuestions (2 pertanyaan refleksi metakognitif), dan questions (2-3 butir soal latihan formatif dengan variasi tipe dari daftar: ${allowedTypes.join(', ')}).`
        : `2. formative: isi ringkas sesuai topik karena guru menonaktifkan bagian formatif.`,
      `3. sumatifQuestions (Tahap 3 Sumatif): tepat ${sumatifCount} butir dengan variasi tipe hanya dari daftar ini: ${allowedTypes.join(', ')}.`,
      `Aturan tiap tipe soal sumatif:`,
      `- "pg": 4-5 opsi pada field options dan 1 correctIndex (integer 0-based).`,
      `- "pgk": 4-5 opsi pada field options dan minimal 2 indeks benar pada correctIndices (array integer 0-based).`,
      `- "bsm": 2-4 pernyataan pada field statements, masing-masing memiliki { text, isTrue }.`,
      `- "jodoh": 3-4 pasangan pada field matchingPairs, masing-masing memiliki { leftText, rightText }.`,
      `- "uraian": sertakan keywords (3-5 kata kunci) dan rubricHint (pedoman penskoran singkat).`,
    ]
      .filter(Boolean)
      .join('\n');

    const callModel = async (useVertexAi: boolean) => {
      const ai = new GoogleGenAI({
        ...(useVertexAi ? { vertexai: true } : {}),
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });
      return ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: promptText,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: ASSESSMENT_RESPONSE_SCHEMA,
        },
      });
    };

    try {
      let response;
      try {
        response = await callModel(false);
      } catch (firstErr) {
        if (shouldRetryAsVertexExpress(firstErr, apiKey)) {
          try {
            response = await callModel(true);
          } catch (vertexErr) {
            const vMsg = vertexErr instanceof Error ? vertexErr.message.toLowerCase() : '';
            if (vMsg.includes('api keys are not supported') || vMsg.includes('credentials_missing')) {
              throw firstErr;
            }
            throw vertexErr;
          }
        } else {
          throw firstErr;
        }
      }

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({ error: 'Respons dari model Gemini kosong. Silakan coba lagi.' });
        return;
      }

      let parsed: GeneratedRawPayload;
      try {
        parsed = JSON.parse(rawText) as GeneratedRawPayload;
      } catch {
        res.status(502).json({
          error: 'Format respons JSON dari model tidak dapat diproses. Silakan coba generate ulang.',
        });
        return;
      }

      const normalized = normalizeGeneratedAssessment(parsed, {
        topic,
        includeFormatif,
        allowedTypes,
      });

      res.json(normalized);
    } catch (err) {
      const mapped = parseGeminiUpstreamError(err);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  return app;
}

async function startServer() {
  const app = createApiApp();

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

if (!process.env.VERCEL) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
