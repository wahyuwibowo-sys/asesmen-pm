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

const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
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

function getEnvAdminPasscode(): string {
  const raw = process.env.ADMIN_PASSCODE;
  return typeof raw === 'string' ? raw.trim() : '';
}

function verifySecretConstantTime(input: string, expected: string): boolean {
  const h1 = crypto.createHash('sha256').update(input, 'utf8').digest();
  const h2 = crypto.createHash('sha256').update(expected, 'utf8').digest();
  return crypto.timingSafeEqual(h1, h2);
}

export function getAdminAuthStatus(): { envConfigured: boolean; hasClaimedPassword: boolean } {
  const envConfigured = Boolean(getEnvAdminPasscode());
  const adminUser = store.users.find((u) => u.role === 'admin');
  const hasClaimedPassword = Boolean(adminUser && store.passwordHashes[adminUser.id]);
  return { envConfigured, hasClaimedPassword };
}

export function claimAdminPassword(newPassword: string): {
  ok: boolean;
  status?: number;
  error?: string;
  user?: User;
} {
  const envPass = getEnvAdminPasscode();
  if (envPass) {
    return {
      ok: false,
      status: 403,
      error: 'Kata sandi Admin sudah dikonfigurasi melalui pengaturan Secrets server (ADMIN_PASSCODE).',
    };
  }

  const adminUser = store.users.find((u) => u.role === 'admin');
  if (!adminUser) {
    return { ok: false, status: 404, error: 'Akun Admin sekolah tidak ditemukan.' };
  }
  if (store.passwordHashes[adminUser.id]) {
    return {
      ok: false,
      status: 409,
      error: 'Kata sandi Admin sudah pernah diaktifkan. Silakan masuk menggunakan kata sandi tersebut.',
    };
  }

  const cleanPass = newPassword.trim();
  if (cleanPass.length < 6 || cleanPass.length > 100) {
    return {
      ok: false,
      status: 400,
      error: 'Kata sandi Admin harus terdiri dari 6 sampai 100 karakter.',
    };
  }

  store.passwordHashes[adminUser.id] = hashPassword(cleanPass);
  persistStore();
  return { ok: true, user: sanitizeUserPublic(adminUser) };
}

export function authenticateSchoolUser(
  usernameInput: string,
  passwordInput: string,
  roleFilter?: string
): { error?: string; status?: number; code?: string; user?: User } {
  const cleanUsername = usernameInput.trim().toLowerCase();
  const matched = store.users.find((u) => u.username.toLowerCase() === cleanUsername);

  if (!matched) {
    return {
      status: 401,
      error: 'Username tidak terdaftar. Hubungi Admin sekolah untuk pembuatan akun.',
    };
  }

  if (matched.role === 'admin') {
    if (roleFilter && roleFilter !== 'semua' && roleFilter !== 'admin') {
      return {
        status: 403,
        error: `Akun "${matched.username}" terdaftar sebagai Admin Sekolah.`,
      };
    }

    const envPass = getEnvAdminPasscode();
    if (envPass) {
      if (!verifySecretConstantTime(passwordInput, envPass)) {
        return {
          status: 401,
          error: 'Kata sandi Admin tidak sesuai.',
        };
      }
      return { user: sanitizeUserPublic(matched) };
    }

    const storedAdminHash = store.passwordHashes[matched.id];
    if (!storedAdminHash) {
      return {
        status: 409,
        code: 'ADMIN_NOT_CLAIMED',
        error: 'Kata sandi Admin belum diatur. Aktifkan kata sandi Admin atau masuk dengan Email Google Admin.',
      };
    }
    if (!verifyPassword(passwordInput, storedAdminHash)) {
      return {
        status: 401,
        error: 'Kata sandi Admin tidak sesuai. Periksa kembali kata sandi Anda.',
      };
    }
    return { user: sanitizeUserPublic(matched) };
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

  if (user.role === 'admin' || user.role === 'guru') {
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
    teacherId: existing
      ? existing.teacherId
      : session.role === 'admin' && pkg.teacherId
        ? pkg.teacherId
        : session.userId,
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

  if (session.role === 'guru' || session.role === 'admin') {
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

export function saveUsersByAdmin(nextUsersInput: User[]): User[] {
  const nextHashes: Record<string, string> = {};
  const validUsers = nextUsersInput.filter(
    (u) => u && typeof u.id === 'string' && typeof u.username === 'string' && typeof u.name === 'string'
  );
  const nextUsers: User[] = validUsers.map((u) => {
    const existingHash = store.passwordHashes[u.id];
    if (typeof u.password === 'string' && u.password.trim()) {
      nextHashes[u.id] = hashPassword(u.password.trim().slice(0, 100));
    } else if (existingHash) {
      nextHashes[u.id] = existingHash;
    } else if (u.role !== 'admin') {
      const seedMatch = INITIAL_DATABASE.users.find((su) => su.id === u.id);
      if (seedMatch?.password) {
        nextHashes[u.id] = hashPassword(seedMatch.password);
      }
    }
    return sanitizeUserPublic(u);
  });

  if (!nextUsers.some((u) => u.role === 'admin')) {
    const prevAdmin = store.users.find((u) => u.role === 'admin');
    if (prevAdmin) {
      nextUsers.unshift(sanitizeUserPublic(prevAdmin));
      if (store.passwordHashes[prevAdmin.id]) {
        nextHashes[prevAdmin.id] = store.passwordHashes[prevAdmin.id];
      }
    }
  }

  store.users = nextUsers;
  store.passwordHashes = nextHashes;
  persistStore();
  return store.users.map(sanitizeUserPublic);
}

export function saveSubjectsByAdmin(nextSubjects: Subject[]): Subject[] {
  const validSubjects = nextSubjects.filter(
    (s) => s && typeof s.id === 'string' && typeof s.name === 'string' && typeof s.code === 'string'
  );
  store.subjects = validSubjects;
  store.dirty.subjectIds = Array.from(
    new Set([...store.dirty.subjectIds, ...validSubjects.map((s) => s.id)])
  );
  persistStore();
  return store.subjects;
}

export function saveSchoolConfigByAdmin(
  school: SchoolSettings,
  classes?: string[]
): { school: SchoolSettings; classes: string[] } {
  store.school = {
    schoolName: String(school.schoolName || store.school.schoolName).slice(0, 120),
    address: String(school.address ?? store.school.address).slice(0, 300),
    academicYear: String(school.academicYear || store.school.academicYear).slice(0, 30),
    semester: school.semester === 'Ganjil' ? 'Ganjil' : 'Genap',
    principalName: String(school.principalName || store.school.principalName).slice(0, 120),
    principalNip: String(school.principalNip ?? store.school.principalNip).slice(0, 40),
    customLogoDataUrl:
      typeof school.customLogoDataUrl === 'string' && school.customLogoDataUrl.length <= 450000
        ? school.customLogoDataUrl
        : null,
  };
  if (Array.isArray(classes) && classes.length > 0) {
    store.classes = classes.map((c) => String(c).trim().slice(0, 60)).filter(Boolean).slice(0, 100);
    store.dirty.classes = true;
  }
  persistStore();
  return { school: store.school, classes: store.classes };
}

export function importDatabaseByAdmin(nextDb: AppDatabase): AppDatabase {
  const adminHashes: Record<string, string> = {};
  for (const u of store.users) {
    if (u.role === 'admin' && store.passwordHashes[u.id]) {
      adminHashes[u.id] = store.passwordHashes[u.id];
    }
  }
  const nextHashes: Record<string, string> = { ...adminHashes };
  const sanitizedUsers = (nextDb.users || []).map((u) => {
    if (u.password && u.password.trim()) {
      nextHashes[u.id] = hashPassword(u.password.trim());
    } else if (store.passwordHashes[u.id]) {
      nextHashes[u.id] = store.passwordHashes[u.id];
    }
    return sanitizeUserPublic(u);
  });

  store = {
    ...store,
    version: nextDb.version || store.version,
    school: nextDb.school || store.school,
    classes: nextDb.classes && nextDb.classes.length > 0 ? nextDb.classes : store.classes,
    users: sanitizedUsers,
    passwordHashes: nextHashes,
    subjects: nextDb.subjects || [],
    packages: nextDb.packages || [],
    attempts: nextDb.attempts || [],
    dirty: {
      classes: true,
      subjectIds: (nextDb.subjects || []).map((s) => s.id),
      packageIds: (nextDb.packages || []).map((p) => p.id),
      deletedPackageIds: [],
      attemptIds: (nextDb.attempts || []).map((a) => a.id),
    },
  };
  persistStore();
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

export function resetDatabaseByAdmin(): AppDatabase {
  const preservedAdminHashes: Record<string, string> = {};
  for (const u of store.users) {
    if (u.role === 'admin' && store.passwordHashes[u.id]) {
      preservedAdminHashes[u.id] = store.passwordHashes[u.id];
    }
  }
  const fresh = createInitialStore();
  store = {
    ...fresh,
    passwordHashes: { ...fresh.passwordHashes, ...preservedAdminHashes },
    adminEmails: [...store.adminEmails],
  };
  persistStore();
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
