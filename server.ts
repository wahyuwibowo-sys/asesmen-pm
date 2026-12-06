import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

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
  createSessionToken,
  deletePackageInStore,
  getScopedDatabaseForUser,
  pullDirtyChangesAndPushAdminSnapshot,
  saveAttemptInStore,
  savePackageInStore,
  saveSubjectInStore,
  type SessionPayload,
  verifyFirebaseAdminIdToken,
  verifySessionToken,
} from './serverStore.ts';
import type { AppDatabase, AssessmentPackage, StudentAttempt, Subject } from './src/types.ts';

const META_URL = typeof import.meta !== 'undefined' ? import.meta.url : undefined;
const __dirname = META_URL ? path.dirname(fileURLToPath(META_URL)) : process.cwd();

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

interface StageQuestionCounts {
  pg?: number;
  pgk?: number;
  bsm?: number;
  jodoh?: number;
  uraian?: number;
}

interface GenerateAssessmentBody {
  subjectName?: string;
  kelasTarget?: string;
  topic?: string;
  learningObjectives?: string;
  difficulty?: string;
  includeInitial?: boolean;
  initialCount?: number;
  initialCounts?: StageQuestionCounts;
  includeFormative?: boolean;
  includeFormativeCase?: boolean;
  formativeCounts?: StageQuestionCounts;
  includeSumatif?: boolean;
  sumatifCounts?: StageQuestionCounts;
}

function resolveGeminiApiKey(): string | null {
  const candidates = [
    process.env.GEMINI_API_KEY,
    process.env.GOOGLE_GENERATIVE_AI_API_KEY,
    process.env.GOOGLE_API_KEY,
    process.env.API_KEY,
  ];
  for (const raw of candidates) {
    if (!raw) continue;
    const cleaned = raw.trim().replace(/^["']|["']$/g, '');
    if (
      cleaned &&
      cleaned !== 'MY_GEMINI_API_KEY' &&
      cleaned !== 'YOUR_API_KEY' &&
      !cleaned.startsWith('MY_')
    ) {
      return cleaned;
    }
  }
  return null;
}

class MissingApiKeyError extends Error {
  status = 500;
  code = 'MISSING_GEMINI_API_KEY';
  constructor() {
    super(
      'GEMINI_API_KEY belum terpasang atau masih bernilai placeholder pada server. Silakan periksa dan pilih kunci API pada panel Settings > Secrets (atau Environment Variables pada layanan hosting server).'
    );
    this.name = 'MissingApiKeyError';
  }
}

function getAiClient(): GoogleGenAI {
  const apiKey = resolveGeminiApiKey();
  if (!apiKey) {
    throw new MissingApiKeyError();
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function clampCounts(counts?: StageQuestionCounts, fallbackPg = 0) {
  return {
    pg: Math.min(20, Math.max(0, Math.floor(Number(counts?.pg ?? fallbackPg) || 0))),
    pgk: Math.min(10, Math.max(0, Math.floor(Number(counts?.pgk ?? 0) || 0))),
    bsm: Math.min(10, Math.max(0, Math.floor(Number(counts?.bsm ?? 0) || 0))),
    jodoh: Math.min(10, Math.max(0, Math.floor(Number(counts?.jodoh ?? 0) || 0))),
    uraian: Math.min(10, Math.max(0, Math.floor(Number(counts?.uraian ?? 0) || 0))),
  };
}

interface GeneratedQuestionRaw {
  type?: string;
  prompt?: string;
  points?: number;
  options?: string[];
  correctIndex?: number;
  correctIndices?: number[];
  statements?: Array<{ text?: string; isTrue?: boolean }>;
  matchingPairs?: Array<{ leftText?: string; rightText?: string }>;
  keywords?: string[];
  rubricHint?: string;
}

function sanitizeBucketItems(
  rawList: unknown,
  forcedType: 'pg' | 'pgk' | 'bsm' | 'jodoh' | 'uraian',
  defaultPoints: number
): GeneratedQuestionRaw[] {
  if (!Array.isArray(rawList)) return [];
  return rawList
    .filter((item): item is GeneratedQuestionRaw => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      ...item,
      type: forcedType,
      prompt: typeof item.prompt === 'string' && item.prompt.trim()
        ? item.prompt.trim()
        : `Pertanyaan ${forcedType.toUpperCase()}`,
      points: Math.max(1, Math.round(Number(item.points) || defaultPoints)),
    }));
}

function rebalanceSumatifPoints(items: GeneratedQuestionRaw[]): GeneratedQuestionRaw[] {
  if (items.length === 0) return items;
  const weightByType: Record<string, number> = {
    pg: 10,
    pgk: 12,
    bsm: 12,
    jodoh: 14,
    uraian: 18,
  };
  const weights = items.map((it) => weightByType[it.type || 'pg'] || 10);
  const totalWeight = weights.reduce((acc, w) => acc + w, 0) || items.length;
  let running = 0;
  return items.map((it, idx) => {
    if (idx === items.length - 1) {
      return { ...it, points: Math.max(1, 100 - running) };
    }
    const pts = Math.max(1, Math.round((weights[idx] / totalWeight) * 100));
    running += pts;
    return { ...it, points: pts };
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

interface ParsedApiError {
  statusCode: number;
  statusText: string;
  message: string;
  retryable: boolean;
}

function parseGeminiError(err: unknown): ParsedApiError {
  if (err instanceof MissingApiKeyError) {
    return {
      statusCode: 500,
      statusText: 'MISSING_GEMINI_API_KEY',
      message: err.message,
      retryable: false,
    };
  }

  let statusCode = 500;
  let statusText = 'INTERNAL';
  let rawMessage =
    err instanceof Error ? err.message : 'Terjadi kesalahan saat menghubungi layanan generatif.';

  const errObj = err as { status?: number; code?: number; message?: string } | null;
  if (errObj && typeof errObj.status === 'number') statusCode = errObj.status;
  else if (errObj && typeof errObj.code === 'number') statusCode = errObj.code;

  // SDK often embeds JSON error payload inside err.message
  const jsonStart = rawMessage.indexOf('{');
  if (jsonStart !== -1) {
    try {
      const parsed = JSON.parse(rawMessage.slice(jsonStart)) as {
        error?: { code?: number; message?: string; status?: string };
      };
      if (parsed?.error) {
        if (typeof parsed.error.code === 'number') statusCode = parsed.error.code;
        if (parsed.error.status) statusText = parsed.error.status;
        if (parsed.error.message) rawMessage = parsed.error.message;
      }
    } catch {
      // keep rawMessage
    }
  }

  const lower = rawMessage.toLowerCase();
  const isAuthOrPermission =
    statusCode === 400 ||
    statusCode === 401 ||
    statusCode === 403 ||
    statusCode === 404 ||
    statusText === 'PERMISSION_DENIED' ||
    statusText === 'UNAUTHENTICATED' ||
    statusText === 'INVALID_ARGUMENT' ||
    statusText === 'NOT_FOUND' ||
    lower.includes('api key not valid') ||
    lower.includes('api_key_invalid');

  const is503 =
    !isAuthOrPermission &&
    (statusCode === 503 ||
      statusText === 'UNAVAILABLE' ||
      lower.includes('high demand') ||
      lower.includes('service unavailable') ||
      lower.includes('overloaded'));

  const is429 =
    !isAuthOrPermission &&
    (statusCode === 429 ||
      statusText === 'RESOURCE_EXHAUSTED' ||
      lower.includes('rate limit'));

  const isTransient =
    !isAuthOrPermission &&
    (is503 ||
      is429 ||
      statusCode === 500 ||
      statusCode === 502 ||
      statusCode === 504 ||
      lower.includes('econnreset') ||
      lower.includes('etimedout') ||
      lower.includes('fetch failed'));

  if (is503) statusCode = 503;
  else if (is429) statusCode = 429;

  return {
    statusCode,
    statusText: is503 ? 'UNAVAILABLE' : is429 ? 'RESOURCE_EXHAUSTED' : statusText,
    message: rawMessage,
    retryable: isTransient,
  };
}

async function generateWithRetryAndFallback(
  ai: GoogleGenAI,
  prompt: string,
  responseSchema: Record<string, unknown>
) {
  const attempts: Array<{ model: string; delayMs: number }> = [
    { model: 'gemini-4-hydrogen', delayMs: 0 },
    { model: 'gemini-4-hydrogen', delayMs: 900 },
    { model: 'gemini-4-hydrogen', delayMs: 2200 },
    { model: 'gemini-3.1-flash-lite', delayMs: 800 },
    { model: 'gemini-3.1-flash-lite', delayMs: 1800 },
  ];

  let lastErr: unknown;

  for (let i = 0; i < attempts.length; i++) {
    const { model, delayMs } = attempts[i];
    if (delayMs > 0) {
      const jitter = Math.floor(Math.random() * 350);
      await sleep(delayMs + jitter);
    }

    try {
      const response = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          systemInstruction:
            'Anda menghasilkan JSON valid sesuai skema untuk platform asesmen pembelajaran mendalam SMK Indonesia. Seluruh konten berkualitas pedagogis tinggi, kontekstual, dan bebas dari kata diagnostik.',
          responseMimeType: 'application/json',
          responseSchema,
        },
      });
      return { response, modelUsed: model };
    } catch (err: unknown) {
      lastErr = err;
      const parsed = parseGeminiError(err);
      console.warn(
        `Gemini attempt ${i + 1}/${attempts.length} (${model}) failed [${parsed.statusCode} ${parsed.statusText}]: ${parsed.message}`
      );
      if (!parsed.retryable) {
        throw err;
      }
    }
  }

  throw lastErr;
}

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

export function createApiApp(): express.Express {
  const app = express();
  app.use(express.json({ limit: '3mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // ==================== AUTH: GURU & MURID (USERNAME + PASSWORD) ====================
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
      res.status(result.status || 401).json({ error: result.error || 'Gagal masuk.' });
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

  // Endpoint Generatif Soal Asesmen Pembelajaran Mendalam berbasis TP
  app.post('/api/generate-assessment', async (req, res) => {
    try {
      const token = extractBearerToken(req);
      const schoolSession = token ? verifySessionToken(token) : null;
      const isSchoolGuruOrAdmin =
        Boolean(schoolSession && (schoolSession.role === 'guru' || schoolSession.role === 'admin'));
      const isFirebaseAdmin = !isSchoolGuruOrAdmin && token
        ? Boolean(await verifyFirebaseAdminIdToken(token))
        : false;

      if (!isSchoolGuruOrAdmin && !isFirebaseAdmin) {
        res.status(401).json({
          error: 'Sesi Guru atau Admin diperlukan untuk menggunakan Generator Soal TP.',
        });
        return;
      }

      const body = (req.body || {}) as GenerateAssessmentBody;
      const subjectName = String(body.subjectName || '').trim();
      const kelasTarget = String(body.kelasTarget || 'X SMK').trim();
      const topic = String(body.topic || '').trim();
      const learningObjectives = String(body.learningObjectives || '').trim();
      const difficulty = String(body.difficulty || 'Menengah & Kontekstual SMK').trim();

      if (!learningObjectives || learningObjectives.length < 8) {
        res.status(400).json({
          error: 'Tujuan Pembelajaran (TP) wajib diisi minimal 8 karakter agar soal yang dihasilkan relevan.',
        });
        return;
      }

      const includeInitial = body.includeInitial !== false;
      const includeFormative = body.includeFormative !== false;
      const includeSumatif = body.includeSumatif !== false;

      const awalPgTotal = includeInitial
        ? Math.min(15, Math.max(1, Math.floor(Number(body.initialCounts?.pg ?? body.initialCount) || 3)))
        : 0;

      const sumatifCounts = includeSumatif
        ? clampCounts(body.sumatifCounts ?? { pg: 2, pgk: 1, bsm: 1, jodoh: 1, uraian: 1 })
        : { pg: 0, pgk: 0, bsm: 0, jodoh: 0, uraian: 0 };

      const ai = getAiClient();

      const prompt = `Anda adalah ahli perancang asesmen Kurikulum Merdeka SMK dan Pembelajaran Mendalam (Deep Learning: Memahami, Mengaplikasi, Merefleksi) di SMKN 1 Sidayu Gresik.
PENTING: Jangan pernah menggunakan kata "diagnostik" pada teks apa pun; selalu gunakan istilah "asesmen awal" atau "pemetaan awal".

Buatkan instrumen asesmen lengkap dalam Bahasa Indonesia baku yang komunikatif sesuai identitas berikut:
- Mata Pelajaran: ${subjectName || 'Mata Pelajaran SMK'}
- Kelas / Fase: ${kelasTarget}
- Topik / Materi: ${topic || 'Sesuai Tujuan Pembelajaran'}
- Tujuan Pembelajaran (TP): ${learningObjectives}
- Tingkat Kedalaman & Konteks: ${difficulty}

ATURAN JUMLAH ITEM PER ARRAY JSON (HARUS PERSIS TEPAT SESUAI ANGKA):
1. initialPgQuestions: ${
        awalPgTotal > 0
          ? `WAJIB berisi TEPAT ${awalPgTotal} soal Pilihan Ganda (type: "pg"), masing-masing memiliki 4 opsi string di field options dan correctIndex 0..3.`
          : 'WAJIB array kosong [].'
      }
   ${
     includeInitial
       ? 'readinessRule: sertakan batas persentase (dasarMaxPercent misal 50, menengahMaxPercent misal 80) dan umpan balik konkret untuk kategori Dasar, Menengah, dan Lanjut.'
       : ''
   }
2. formative: ${
        includeFormative
          ? 'wajib sertakan 1 skenario Studi Kasus kontekstual dunia kerja/SMK (caseTitle, caseScenario, casePrompt), 3-4 butir Ceklis Penilaian Diri (checklistItems), dan 2-3 Pertanyaan Jurnal Refleksi metakognitif (reflectionQuestions).'
          : 'isi string kosong dan array kosong pada semua field.'
      }
3. sumatifPgQuestions: ${
        sumatifCounts.pg > 0
          ? `WAJIB berisi TEPAT ${sumatifCounts.pg} soal Pilihan Ganda (type: "pg") dengan 4 opsi string di options dan correctIndex 0..3.`
          : 'WAJIB array kosong [].'
      }
4. sumatifPgkQuestions: ${
        sumatifCounts.pgk > 0
          ? `WAJIB berisi TEPAT ${sumatifCounts.pgk} soal Pilihan Ganda Kompleks (type: "pgk") dengan 4 opsi string di options dan correctIndices berisi 2 atau 3 indeks jawaban benar.`
          : 'WAJIB array kosong [].'
      }
5. sumatifBsmQuestions: ${
        sumatifCounts.bsm > 0
          ? `WAJIB berisi TEPAT ${sumatifCounts.bsm} soal Benar/Salah Majemuk (type: "bsm") masing-masing berisi 3 pernyataan di field statements dengan text dan isTrue boolean.`
          : 'WAJIB array kosong [].'
      }
6. sumatifJodohQuestions: ${
        sumatifCounts.jodoh > 0
          ? `WAJIB berisi TEPAT ${sumatifCounts.jodoh} soal Menjodohkan (type: "jodoh") masing-masing berisi 3-4 pasangan pada field matchingPairs dengan leftText dan rightText.`
          : 'WAJIB array kosong [].'
      }
7. sumatifUraianQuestions: ${
        sumatifCounts.uraian > 0
          ? `WAJIB berisi TEPAT ${sumatifCounts.uraian} soal Uraian (type: "uraian") dengan keywords array 3-5 kata kunci dan rubricHint.`
          : 'WAJIB array kosong [].'
      }`;

      const questionItemSchema = {
        type: Type.OBJECT,
        properties: {
          type: { type: Type.STRING, description: 'Harus salah satu: pg, pgk, bsm, jodoh, uraian' },
          prompt: { type: Type.STRING },
          points: { type: Type.INTEGER },
          options: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          correctIndex: { type: Type.INTEGER },
          correctIndices: {
            type: Type.ARRAY,
            items: { type: Type.INTEGER },
          },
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
          keywords: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          rubricHint: { type: Type.STRING },
        },
        required: ['type', 'prompt', 'points'],
      };

      const responseSchema = {
        type: Type.OBJECT,
        properties: {
          initialPgQuestions: {
            type: Type.ARRAY,
            items: questionItemSchema,
          },
          readinessRule: {
            type: Type.OBJECT,
            properties: {
              dasarMaxPercent: { type: Type.INTEGER },
              menengahMaxPercent: { type: Type.INTEGER },
              dasarFeedback: { type: Type.STRING },
              menengahFeedback: { type: Type.STRING },
              lanjutFeedback: { type: Type.STRING },
            },
            required: [
              'dasarMaxPercent',
              'menengahMaxPercent',
              'dasarFeedback',
              'menengahFeedback',
              'lanjutFeedback',
            ],
          },
          formative: {
            type: Type.OBJECT,
            properties: {
              caseTitle: { type: Type.STRING },
              caseScenario: { type: Type.STRING },
              casePrompt: { type: Type.STRING },
              checklistItems: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              reflectionQuestions: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: [
              'caseTitle',
              'caseScenario',
              'casePrompt',
              'checklistItems',
              'reflectionQuestions',
            ],
          },
          sumatifPgQuestions: { type: Type.ARRAY, items: questionItemSchema },
          sumatifPgkQuestions: { type: Type.ARRAY, items: questionItemSchema },
          sumatifBsmQuestions: { type: Type.ARRAY, items: questionItemSchema },
          sumatifJodohQuestions: { type: Type.ARRAY, items: questionItemSchema },
          sumatifUraianQuestions: { type: Type.ARRAY, items: questionItemSchema },
        },
        required: [
          'initialPgQuestions',
          'readinessRule',
          'formative',
          'sumatifPgQuestions',
          'sumatifPgkQuestions',
          'sumatifBsmQuestions',
          'sumatifJodohQuestions',
          'sumatifUraianQuestions',
        ],
      };

      const { response, modelUsed } = await generateWithRetryAndFallback(ai, prompt, responseSchema);

      const rawText = (response.text || '').trim();
      if (!rawText) {
        res.status(502).json({
          error: 'Model AI mengembalikan respons kosong. Silakan coba generate ulang.',
          retryable: true,
        });
        return;
      }

      const rawParsed = JSON.parse(rawText) as Record<string, unknown>;

      const bucketSpecs: Array<{
        key: string;
        forcedType: 'pg' | 'pgk' | 'bsm' | 'jodoh' | 'uraian';
        expected: number;
        defaultPoints: number;
        label: string;
      }> = [
        { key: 'initialPgQuestions', forcedType: 'pg', expected: awalPgTotal, defaultPoints: 10, label: 'Asesmen Awal (PG)' },
        { key: 'sumatifPgQuestions', forcedType: 'pg', expected: sumatifCounts.pg, defaultPoints: 15, label: 'Sumatif PG' },
        { key: 'sumatifPgkQuestions', forcedType: 'pgk', expected: sumatifCounts.pgk, defaultPoints: 15, label: 'Sumatif PG Kompleks' },
        { key: 'sumatifBsmQuestions', forcedType: 'bsm', expected: sumatifCounts.bsm, defaultPoints: 15, label: 'Sumatif Benar/Salah Majemuk' },
        { key: 'sumatifJodohQuestions', forcedType: 'jodoh', expected: sumatifCounts.jodoh, defaultPoints: 20, label: 'Sumatif Menjodohkan' },
        { key: 'sumatifUraianQuestions', forcedType: 'uraian', expected: sumatifCounts.uraian, defaultPoints: 25, label: 'Sumatif Uraian' },
      ];

      const buckets: Record<string, GeneratedQuestionRaw[]> = {};
      for (const spec of bucketSpecs) {
        buckets[spec.key] = sanitizeBucketItems(rawParsed[spec.key], spec.forcedType, spec.defaultPoints).slice(
          0,
          spec.expected
        );
      }

      // Automatic top-up verification rounds (max 2) if any requested bucket has fewer items than asked
      for (let round = 0; round < 2; round++) {
        const deficits = bucketSpecs.filter((s) => buckets[s.key].length < s.expected);
        if (deficits.length === 0) break;

        const existingPrompts = deficits
          .flatMap((d) => buckets[d.key].map((item) => item.prompt || ''))
          .filter(Boolean)
          .slice(0, 12);

        const topUpSchemaProps: Record<string, unknown> = {};
        const topUpRequired: string[] = [];
        const topUpLines: string[] = [];

        for (const d of deficits) {
          const need = d.expected - buckets[d.key].length;
          topUpSchemaProps[d.key] = { type: Type.ARRAY, items: questionItemSchema };
          topUpRequired.push(d.key);
          topUpLines.push(`- ${d.key} (${d.label}): buat TEPAT ${need} soal tambahan bertipe "${d.forcedType}".`);
        }

        const topUpPrompt = `Lengkapi kekurangan jumlah soal untuk Mata Pelajaran ${subjectName || 'SMK'} (${kelasTarget}), Topik "${topic || '-'}", TP: "${learningObjectives}".
Buat soal BARU (jangan mengulang soal sebelumnya${existingPrompts.length > 0 ? `: ${existingPrompts.join(' | ')}` : ''}).
Hasilkan jumlah TEPAT sesuai daftar berikut:
${topUpLines.join('\n')}`;

        const topUpRes = await generateWithRetryAndFallback(ai, topUpPrompt, {
          type: Type.OBJECT,
          properties: topUpSchemaProps,
          required: topUpRequired,
        });

        const topUpText = (topUpRes.response.text || '').trim();
        if (topUpText) {
          const parsedTopUp = JSON.parse(topUpText) as Record<string, unknown>;
          for (const d of deficits) {
            const extra = sanitizeBucketItems(parsedTopUp[d.key], d.forcedType, d.defaultPoints);
            buckets[d.key] = [...buckets[d.key], ...extra].slice(0, d.expected);
          }
        }
      }

      const combinedSumatif = rebalanceSumatifPoints([
        ...buckets.sumatifPgQuestions,
        ...buckets.sumatifPgkQuestions,
        ...buckets.sumatifBsmQuestions,
        ...buckets.sumatifJodohQuestions,
        ...buckets.sumatifUraianQuestions,
      ]);

      const rawFormative = (rawParsed.formative || {}) as Record<string, unknown>;
      const generated = {
        initialQuestions: buckets.initialPgQuestions,
        readinessRule: rawParsed.readinessRule,
        formative: {
          caseTitle: includeFormative ? String(rawFormative.caseTitle || '') : '',
          caseScenario: includeFormative ? String(rawFormative.caseScenario || '') : '',
          casePrompt: includeFormative ? String(rawFormative.casePrompt || '') : '',
          checklistItems:
            includeFormative && Array.isArray(rawFormative.checklistItems)
              ? rawFormative.checklistItems.map(String)
              : [],
          reflectionQuestions:
            includeFormative && Array.isArray(rawFormative.reflectionQuestions)
              ? rawFormative.reflectionQuestions.map(String)
              : [],
          questions: [],
        },
        sumatifQuestions: combinedSumatif,
      };

      res.json({ generated, modelUsed });
    } catch (err: unknown) {
      const parsed = parseGeminiError(err);
      console.error('Error /api/generate-assessment:', err);

      if (parsed.statusCode === 403 || parsed.statusText === 'PERMISSION_DENIED') {
        res.status(403).json({
          error:
            'Akses Gemini API ditolak (403 PERMISSION_DENIED). Periksa kunci GEMINI_API_KEY Anda pada panel Settings > Secrets dan pastikan proyek memiliki kuota/penagihan aktif.',
          code: 403,
          status: 'PERMISSION_DENIED',
          retryable: false,
        });
        return;
      }

      if (
        parsed.statusCode === 400 &&
        (parsed.message.toLowerCase().includes('api key') || parsed.message.toLowerCase().includes('api_key_invalid'))
      ) {
        res.status(400).json({
          error:
            'Kunci GEMINI_API_KEY tidak valid (400). Silakan periksa kembali nilai GEMINI_API_KEY pada panel Settings > Secrets.',
          code: 400,
          status: 'API_KEY_INVALID',
          retryable: false,
        });
        return;
      }

      if (parsed.statusCode === 503) {
        res.status(503).json({
          error:
            'Layanan AI sedang mengalami lonjakan permintaan sementara (503). Sistem telah mencoba ulang otomatis — silakan tunggu beberapa detik lalu klik Generate ulang.',
          code: 503,
          status: 'UNAVAILABLE',
          retryable: true,
        });
        return;
      }

      if (parsed.statusCode === 429) {
        res.status(429).json({
          error:
            'Batas permintaan layanan AI tercapai sementara (429). Mohon tunggu sejenak lalu coba lagi.',
          code: 429,
          status: 'RESOURCE_EXHAUSTED',
          retryable: true,
        });
        return;
      }

      res.status(parsed.statusCode >= 400 && parsed.statusCode < 600 ? parsed.statusCode : 500).json({
        error: parsed.message,
        code: parsed.statusText === 'MISSING_GEMINI_API_KEY' ? 'MISSING_GEMINI_API_KEY' : parsed.statusCode,
        retryable: parsed.retryable,
      });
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
