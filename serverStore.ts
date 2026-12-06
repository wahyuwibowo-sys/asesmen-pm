import crypto from 'crypto';
import fs from 'fs';
import { createRequire } from 'module';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { DEFAULT_SCHOOL_CLASSES, INITIAL_DATABASE } from './src/data/seedData.ts';
import type {
  AppDatabase,
  AssessmentPackage,
  SchoolSettings,
  StudentAttempt,
  Subject,
  User,
  UserRole,
} from './src/types.ts';

const META_URL = typeof import.meta !== 'undefined' ? import.meta.url : undefined;
const __dirname = META_URL ? path.dirname(fileURLToPath(META_URL)) : process.cwd();

const IS_VERCEL = Boolean(process.env.VERCEL);
const DATA_DIR = IS_VERCEL
  ? path.join(os.tmpdir(), 'deep-assessment-data')
  : path.resolve(__dirname, '.data');
const STORE_FILE = path.resolve(DATA_DIR, 'runtime-store.json');
const FIREBASE_CONFIG_FILE = path.resolve(__dirname, 'firebase-applet-config.json');

function getFirebaseApiKey(): string {
  if (META_URL) {
    try {
      const localRequire = createRequire(META_URL);
      const parsed = localRequire('./firebase-applet-config.json') as { apiKey?: string };
      if (parsed?.apiKey) return parsed.apiKey;
    } catch {
      // fallback to fs read
    }
  }
  for (const filePath of [
    FIREBASE_CONFIG_FILE,
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
  ]) {
    try {
      if (fs.existsSync(filePath)) {
        const raw = fs.readFileSync(filePath, 'utf8');
        const parsed = JSON.parse(raw) as { apiKey?: string };
        if (parsed?.apiKey) return parsed.apiKey;
      }
    } catch {
      // try next path
    }
  }
  return '';
}

function deriveFallbackSessionSecret(): string {
  const seed = `${process.env.GEMINI_API_KEY || ''}:${getFirebaseApiKey()}:smkn1-sidayu-session-v1`;
  return crypto.createHash('sha256').update(seed).digest('hex');
}

const SESSION_SECRET = process.env.SESSION_SECRET || deriveFallbackSessionSecret();
const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours
export const BOOTSTRAPPED_ADMIN_EMAIL = 'wahyu.wibowo@smkn1sidayu.sch.id';
export const BOOTSTRAPPED_ADMIN_EMAILS = [
  'wahyu.wibowo@smkn1sidayu.sch.id',
  'ahmadwibowo62@guru.sma.belajar.id',
];

interface DirtyChanges {
  classes: boolean;
  subjectIds: string[];
  packageIds: string[];
  deletedPackageIds: string[];
  attemptIds: string[];
}

interface PersistedServerStore {
  version: number;
  school: SchoolSettings;
  classes: string[];
  users: User[]; // passwords always stripped ('') before persisting to disk
  passwordHashes: Record<string, string>; // userId -> "salt:scryptHex"
  subjects: Subject[];
  packages: AssessmentPackage[];
  attempts: StudentAttempt[];
  adminEmails: string[];
  dirty: DirtyChanges;
}

export interface SessionPayload {
  userId: string;
  username: string;
  role: UserRole;
  exp: number;
}

export function hashPassword(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(plain: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(plain, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function sanitizeUserPublic(u: User): User {
  return {
    id: u.id,
    name: u.name,
    username: u.username,
    password: '',
    role: u.role,
    kelas: u.kelas,
    subjectIds: u.subjectIds,
    createdAt: u.createdAt,
  };
}

function createInitialStore(): PersistedServerStore {
  const passwordHashes: Record<string, string> = {};
  const users: User[] = INITIAL_DATABASE.users.map((u) => {
    if (u.role !== 'admin' && u.password) {
      passwordHashes[u.id] = hashPassword(u.password);
    }
    return sanitizeUserPublic(u);
  });

  return {
    version: INITIAL_DATABASE.version,
    school: { ...INITIAL_DATABASE.school },
    classes: [...(INITIAL_DATABASE.classes || DEFAULT_SCHOOL_CLASSES)],
    users,
    passwordHashes,
    subjects: [...INITIAL_DATABASE.subjects],
    packages: [...INITIAL_DATABASE.packages],
    attempts: [...INITIAL_DATABASE.attempts],
    adminEmails: [...BOOTSTRAPPED_ADMIN_EMAILS],
    dirty: {
      classes: false,
      subjectIds: [],
      packageIds: [],
      deletedPackageIds: [],
      attemptIds: [],
    },
  };
}

function loadStore(): PersistedServerStore {
  try {
    if (!STORE_FILE.startsWith(DATA_DIR + path.sep)) {
      throw new Error('Invalid store file path.');
    }
    if (fs.existsSync(STORE_FILE)) {
      const raw = fs.readFileSync(STORE_FILE, 'utf8');
      const parsed = JSON.parse(raw) as PersistedServerStore;
      if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.subjects)) {
        const mergedAdminEmails = Array.from(
          new Set([
            ...BOOTSTRAPPED_ADMIN_EMAILS,
            ...(Array.isArray(parsed.adminEmails)
              ? parsed.adminEmails.map((e) => String(e).trim().toLowerCase()).filter(Boolean)
              : []),
          ])
        );
        return {
          ...createInitialStore(),
          ...parsed,
          adminEmails: mergedAdminEmails,
          dirty: parsed.dirty || {
            classes: false,
            subjectIds: [],
            packageIds: [],
            deletedPackageIds: [],
            attemptIds: [],
          },
        };
      }
    }
  } catch (err) {
    console.warn('Initializing fresh server runtime store:', err);
  }
  return createInitialStore();
}

let store: PersistedServerStore = loadStore();

function persistStore(): void {
  try {
    if (!STORE_FILE.startsWith(DATA_DIR + path.sep)) return;
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(STORE_FILE, JSON.stringify(store, null, 2), 'utf8');
  } catch (err) {
    console.warn('Failed to persist server store:', err);
  }
}

export function createSessionToken(user: User): string {
  const payload: SessionPayload = {
    userId: user.id,
    username: user.username,
    role: user.role,
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SessionPayload;
    if (!parsed.userId || !parsed.role || typeof parsed.exp !== 'number') return null;
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function verifyFirebaseAdminIdToken(
  idToken: string
): Promise<{ uid: string; email: string } | null> {
  const apiKey = getFirebaseApiKey();
  if (!apiKey || !idToken) return null;
  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const u = data.users?.[0];
    if (!u || !u.localId || !u.email || !u.emailVerified) return null;
    const lowerEmail = u.email.trim().toLowerCase();
    if (!store.adminEmails.includes(lowerEmail) && !BOOTSTRAPPED_ADMIN_EMAILS.includes(lowerEmail)) {
      return null;
    }
    return { uid: u.localId, email: lowerEmail };
  } catch {
    return null;
  }
}

export function authenticateSchoolUser(
  usernameInput: string,
  passwordInput: string,
  roleFilter?: string
): { error?: string; status?: number; user?: User } {
  const cleanUsername = usernameInput.trim().toLowerCase();
  const matched = store.users.find((u) => u.username.toLowerCase() === cleanUsername);

  if (!matched) {
    return {
      status: 401,
      error: 'Username tidak terdaftar. Hubungi Admin sekolah untuk pembuatan akun.',
    };
  }

  if (matched.role === 'admin') {
    return {
      status: 403,
      error: 'Akun Admin wajib masuk menggunakan Email Google pada tab Admin Sekolah.',
    };
  }

  if (roleFilter && roleFilter !== 'semua' && matched.role !== roleFilter) {
    const label = matched.role === 'guru' ? 'Guru Mapel' : 'Murid';
    return {
      status: 403,
      error: `Akun "${matched.username}" terdaftar sebagai ${label}.`,
    };
  }

  const storedHash = store.passwordHashes[matched.id];
  if (!storedHash || !verifyPassword(passwordInput, storedHash)) {
    return {
      status: 401,
      error: 'Kata sandi tidak sesuai. Periksa kembali kata sandi Anda.',
    };
  }

  return { user: sanitizeUserPublic(matched) };
}

export function getScopedDatabaseForUser(session: SessionPayload): AppDatabase | null {
  const user = store.users.find((u) => u.id === session.userId);
  if (!user) return null;

  if (user.role === 'guru') {
    return {
      version: store.version,
      school: store.school,
      classes: store.classes,
      users: store.users.map(sanitizeUserPublic),
      subjects: store.subjects,
      packages: store.packages,
      attempts: store.attempts,
    };
  }

  if (user.role === 'murid') {
    return {
      version: store.version,
      school: store.school,
      classes: store.classes,
      users: store.users
        .filter((u) => u.role === 'guru' || u.id === user.id)
        .map(sanitizeUserPublic),
      subjects: store.subjects,
      packages: store.packages.filter((p) => p.status === 'aktif'),
      attempts: store.attempts.filter((a) => a.studentId === user.id),
    };
  }

  return null;
}

export function getDemoNonAdminHints(): Array<{
  id: string;
  name: string;
  username: string;
  role: UserRole;
  kelas?: string;
}> {
  return INITIAL_DATABASE.users
    .filter((u) => u.role !== 'admin')
    .map((u) => ({
      id: u.id,
      name: u.name,
      username: u.username,
      role: u.role,
      kelas: u.kelas,
    }));
}

export function addClassInStore(className: string): string[] {
  const clean = className.trim().slice(0, 60);
  if (!clean || clean.toLowerCase().includes('semua')) return store.classes;
  if (!store.classes.some((c) => c.toLowerCase() === clean.toLowerCase())) {
    store.classes = [...store.classes, clean];
    store.dirty.classes = true;
    persistStore();
  }
  return store.classes;
}

export function saveSubjectInStore(
  sub: Subject,
  teacherId?: string
): { subject: Subject; users: User[] } {
  const existingIdx = store.subjects.findIndex(
    (s) => s.id === sub.id || s.name.toLowerCase() === sub.name.trim().toLowerCase()
  );
  let savedSub = sub;
  if (existingIdx >= 0) {
    savedSub = store.subjects[existingIdx];
  } else {
    store.subjects = [...store.subjects, sub];
    if (!store.dirty.subjectIds.includes(sub.id)) {
      store.dirty.subjectIds.push(sub.id);
    }
  }

  if (teacherId) {
    store.users = store.users.map((u) => {
      if (u.id !== teacherId || u.role !== 'guru') return u;
      const curIds = u.subjectIds || [];
      if (curIds.includes(savedSub.id)) return u;
      return { ...u, subjectIds: [...curIds, savedSub.id] };
    });
  }

  persistStore();
  return { subject: savedSub, users: store.users.map(sanitizeUserPublic) };
}

export function savePackageInStore(
  pkg: AssessmentPackage,
  session: SessionPayload
): { ok: boolean; status?: number; error?: string; package?: AssessmentPackage } {
  const existing = store.packages.find((p) => p.id === pkg.id);
  if (existing && session.role === 'guru' && existing.teacherId !== session.userId) {
    return { ok: false, status: 403, error: 'Anda tidak memiliki akses mengubah paket guru lain.' };
  }
  const safePkg: AssessmentPackage = {
    ...pkg,
    teacherId: existing ? existing.teacherId : session.userId,
    updatedAt: new Date().toISOString(),
  };

  store.packages = existing
    ? store.packages.map((p) => (p.id === safePkg.id ? safePkg : p))
    : [...store.packages, safePkg];

  store.dirty.deletedPackageIds = store.dirty.deletedPackageIds.filter((id) => id !== safePkg.id);
  if (!store.dirty.packageIds.includes(safePkg.id)) {
    store.dirty.packageIds.push(safePkg.id);
  }
  persistStore();
  return { ok: true, package: safePkg };
}

export function deletePackageInStore(
  pkgId: string,
  session: SessionPayload
): { ok: boolean; status?: number; error?: string } {
  const existing = store.packages.find((p) => p.id === pkgId);
  if (!existing) return { ok: true };
  if (session.role === 'guru' && existing.teacherId !== session.userId) {
    return { ok: false, status: 403, error: 'Anda tidak memiliki akses menghapus paket guru lain.' };
  }
  store.packages = store.packages.filter((p) => p.id !== pkgId);
  store.dirty.packageIds = store.dirty.packageIds.filter((id) => id !== pkgId);
  if (!store.dirty.deletedPackageIds.includes(pkgId)) {
    store.dirty.deletedPackageIds.push(pkgId);
  }
  persistStore();
  return { ok: true };
}

export function saveAttemptInStore(
  attempt: StudentAttempt,
  session: SessionPayload
): { ok: boolean; status?: number; error?: string; attempt?: StudentAttempt } {
  const existing = store.attempts.find((a) => a.id === attempt.id);

  if (session.role === 'murid') {
    if (attempt.studentId !== session.userId || (existing && existing.studentId !== session.userId)) {
      return { ok: false, status: 403, error: 'Tidak dapat menyimpan asesmen atas nama murid lain.' };
    }
    if (existing?.stage3?.completedAt) {
      return {
        ok: false,
        status: 409,
        error: 'Ujian sumatif sudah terkirim dan terkunci.',
      };
    }
    const safeAttempt: StudentAttempt = {
      ...attempt,
      studentId: session.userId,
      updatedAt: new Date().toISOString(),
    };
    store.attempts = existing
      ? store.attempts.map((a) => (a.id === safeAttempt.id ? safeAttempt : a))
      : [...store.attempts, safeAttempt];
    if (!store.dirty.attemptIds.includes(safeAttempt.id)) {
      store.dirty.attemptIds.push(safeAttempt.id);
    }
    persistStore();
    return { ok: true, attempt: safeAttempt };
  }

  if (session.role === 'guru') {
    if (!existing) {
      return { ok: false, status: 404, error: 'Data pengerjaan murid tidak ditemukan.' };
    }
    // Guru can update formative comment & uraian scores
    const updatedAttempt: StudentAttempt = {
      ...existing,
      updatedAt: new Date().toISOString(),
      stage2: attempt.stage2
        ? {
            ...(existing.stage2 || attempt.stage2),
            teacherComment: attempt.stage2.teacherComment,
          }
        : existing.stage2,
      stage3: attempt.stage3 && existing.stage3
        ? {
            ...existing.stage3,
            finalScore: attempt.stage3.finalScore,
            uraianScores: attempt.stage3.uraianScores,
          }
        : existing.stage3,
    };
    store.attempts = store.attempts.map((a) => (a.id === updatedAttempt.id ? updatedAttempt : a));
    if (!store.dirty.attemptIds.includes(updatedAttempt.id)) {
      store.dirty.attemptIds.push(updatedAttempt.id);
    }
    persistStore();
    return { ok: true, attempt: updatedAttempt };
  }

  return { ok: false, status: 403, error: 'Peran tidak diizinkan.' };
}

export function pullDirtyChangesAndPushAdminSnapshot(adminDb: AppDatabase): {
  dirtySubjects: Subject[];
  dirtyPackages: AssessmentPackage[];
  dirtyDeletedPackageIds: string[];
  dirtyAttempts: StudentAttempt[];
  dirtyClasses: string[] | null;
} {
  // Collect dirty changes created by Guru / Murid since last sync
  const dirtySubjects = store.subjects.filter((s) => store.dirty.subjectIds.includes(s.id));
  const dirtyPackages = store.packages.filter((p) => store.dirty.packageIds.includes(p.id));
  const dirtyDeletedPackageIds = [...store.dirty.deletedPackageIds];
  const dirtyAttempts = store.attempts.filter((a) => store.dirty.attemptIds.includes(a.id));
  const dirtyClasses = store.dirty.classes ? [...store.classes] : null;

  // Apply Admin's authoritative snapshot + merge dirty items so nothing is lost
  const nextHashes: Record<string, string> = { ...store.passwordHashes };
  const nextUsers: User[] = (adminDb.users || []).map((u) => {
    if (u.role !== 'admin' && u.password) {
      nextHashes[u.id] = hashPassword(u.password);
    } else if (u.role !== 'admin' && !nextHashes[u.id]) {
      const seedMatch = INITIAL_DATABASE.users.find((su) => su.id === u.id);
      if (seedMatch?.password) {
        nextHashes[u.id] = hashPassword(seedMatch.password);
      }
    }
    return sanitizeUserPublic(u);
  });

  const mergedSubjectsMap = new Map((adminDb.subjects || []).map((s) => [s.id, s]));
  for (const s of dirtySubjects) mergedSubjectsMap.set(s.id, s);

  const mergedPackagesMap = new Map((adminDb.packages || []).map((p) => [p.id, p]));
  for (const p of dirtyPackages) mergedPackagesMap.set(p.id, p);
  for (const delId of dirtyDeletedPackageIds) mergedPackagesMap.delete(delId);

  const mergedAttemptsMap = new Map((adminDb.attempts || []).map((a) => [a.id, a]));
  for (const a of dirtyAttempts) mergedAttemptsMap.set(a.id, a);

  const mergedClasses = Array.from(
    new Set([
      ...(adminDb.classes && adminDb.classes.length > 0 ? adminDb.classes : DEFAULT_SCHOOL_CLASSES),
      ...(dirtyClasses || []),
    ])
  );

  store = {
    ...store,
    version: adminDb.version || store.version,
    school: adminDb.school || store.school,
    classes: mergedClasses,
    users: nextUsers,
    passwordHashes: nextHashes,
    subjects: Array.from(mergedSubjectsMap.values()),
    packages: Array.from(mergedPackagesMap.values()),
    attempts: Array.from(mergedAttemptsMap.values()),
    dirty: {
      classes: false,
      subjectIds: [],
      packageIds: [],
      deletedPackageIds: [],
      attemptIds: [],
    },
  };
  persistStore();

  return {
    dirtySubjects,
    dirtyPackages,
    dirtyDeletedPackageIds,
    dirtyAttempts,
    dirtyClasses,
  };
}
