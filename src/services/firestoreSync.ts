import { User as FirebaseUser } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Unsubscribe,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  DEFAULT_SCHOOL_CLASSES,
  INITIAL_DATABASE,
} from '../data/seedData';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  db as firestore,
  handleFirestoreError,
  isBootstrappedAdminEmailAddress,
  OperationType,
} from '../firebase';
import {
  AppDatabase,
  AssessmentPackage,
  SchoolSettings,
  StudentAttempt,
  Subject,
  User,
  UserRole,
} from '../types';

export interface FirebaseAccountProfile {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  schoolUserId: string;
  kelas?: string;
}

export function sanitizeDocId(raw: string, fallback = 'doc'): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 120);
  return cleaned || fallback;
}

function isFieldValue(val: unknown): boolean {
  return (
    typeof val === 'object' &&
    val !== null &&
    '_methodName' in (val as Record<string, unknown>)
  );
}

export function stripUndefinedDeep<T>(value: T): T {
  if (value === null || value === undefined) return value;
  if (isFieldValue(value)) return value;
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

export async function ensureAuthProfileAndBootstrap(
  firebaseUser: FirebaseUser
): Promise<{ account: FirebaseAccountProfile | null; isAdmin: boolean }> {
  const uid = firebaseUser.uid;
  const email = (firebaseUser.email || '').trim().toLowerCase();
  const displayName = (firebaseUser.displayName || email.split('@')[0] || 'Admin Sekolah').slice(0, 120);
  const isBootstrappedAdmin =
    Boolean(firebaseUser.emailVerified) && isBootstrappedAdminEmailAddress(email);

  // 1. Check /admins/{uid}
  let adminDocExists = false;
  try {
    const adminSnap = await getDoc(doc(firestore, 'admins', uid));
    adminDocExists = adminSnap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `admins/${uid}`);
  }

  if (isBootstrappedAdmin && !adminDocExists) {
    try {
      await setDoc(doc(firestore, 'admins', uid), {
        uid,
        email: email || BOOTSTRAPPED_ADMIN_EMAIL,
        createdAt: serverTimestamp(),
        createdBy: uid,
      });
      adminDocExists = true;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `admins/${uid}`);
    }
  }

  const isAdmin = isBootstrappedAdmin || adminDocExists;
  if (!isAdmin) {
    return { account: null, isAdmin: false };
  }

  // 2. Load or create /accounts/{uid} for Admin
  const accountRef = doc(firestore, 'accounts', uid);
  let account: FirebaseAccountProfile | null = null;
  try {
    const accSnap = await getDoc(accountRef);
    if (accSnap.exists()) {
      const data = accSnap.data();
      if (data.role !== 'admin') {
        await updateDoc(accountRef, {
          displayName,
          role: 'admin',
          schoolUserId: String(data.schoolUserId || 'usr-admin'),
          updatedAt: serverTimestamp(),
        });
      }
      account = {
        uid,
        email: String(data.email || email),
        displayName: String(data.displayName || displayName),
        role: 'admin',
        schoolUserId: String(data.schoolUserId || 'usr-admin'),
        kelas: data.kelas ? String(data.kelas) : undefined,
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `accounts/${uid}`);
  }

  if (!account) {
    try {
      await setDoc(accountRef, {
        uid,
        email: email || BOOTSTRAPPED_ADMIN_EMAIL,
        displayName,
        role: 'admin',
        schoolUserId: 'usr-admin',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      account = {
        uid,
        email: email || BOOTSTRAPPED_ADMIN_EMAIL,
        displayName,
        role: 'admin',
        schoolUserId: 'usr-admin',
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `accounts/${uid}`);
    }
  }

  // 3. Bootstrap initial SMKN 1 Sidayu seed data once if /school/config does not exist
  try {
    const cfgSnap = await getDoc(doc(firestore, 'school', 'config'));
    if (!cfgSnap.exists()) {
      await writeFullDatabaseToFirestore(INITIAL_DATABASE, uid);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'school/config');
  }

  return { account, isAdmin: true };
}

export async function updateStudentOwnKelas(
  uid: string,
  schoolUserId: string,
  kelas: string,
  displayName: string
): Promise<void> {
  const cleanKelas = kelas.trim().slice(0, 40);
  if (!cleanKelas) return;
  try {
    await updateDoc(doc(firestore, 'accounts', uid), {
      kelas: cleanKelas,
      displayName: displayName.trim().slice(0, 120) || 'Murid',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `accounts/${uid}`);
  }

  try {
    await updateDoc(doc(firestore, 'schoolUsers', schoolUserId), {
      name: displayName.trim().slice(0, 120) || 'Murid',
      kelas: cleanKelas,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `schoolUsers/${schoolUserId}`);
  }
}

export async function writeFullDatabaseToFirestore(
  database: AppDatabase,
  adminUid: string
): Promise<void> {
  // 1. School Config
  const schoolRef = doc(firestore, 'school', 'config');
  try {
    const logo =
      database.school.customLogoDataUrl && database.school.customLogoDataUrl.length <= 440000
        ? database.school.customLogoDataUrl
        : null;
    await setDoc(
      schoolRef,
      stripUndefinedDeep({
        schoolName: database.school.schoolName || 'SMKN 1 Sidayu Gresik',
        address: database.school.address || '',
        academicYear: database.school.academicYear || '2025/2026',
        semester: database.school.semester === 'Ganjil' ? 'Ganjil' : 'Genap',
        principalName: database.school.principalName || 'Kepala Sekolah',
        principalNip: database.school.principalNip || '',
        customLogoDataUrl: logo,
        classes: (database.classes && database.classes.length > 0
          ? database.classes
          : DEFAULT_SCHOOL_CLASSES
        ).slice(0, 100),
        updatedAt: serverTimestamp(),
        updatedBy: adminUid,
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'school/config');
  }

  // 2. Subjects FIRST (packages depend on subjects existing)
  try {
    const subBatch = writeBatch(firestore);
    for (const sub of database.subjects) {
      const subId = sanitizeDocId(sub.id, 'sub');
      subBatch.set(
        doc(firestore, 'subjects', subId),
        stripUndefinedDeep({
          id: subId,
          code: (sub.code || 'MAPEL').slice(0, 30),
          name: (sub.name || 'Mata Pelajaran').slice(0, 120),
          kelompok: (sub.kelompok || 'Umum').slice(0, 80),
          description: (sub.description || '').slice(0, 500),
          createdByUid: adminUid,
          updatedAt: serverTimestamp(),
        })
      );
    }
    await subBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'subjects');
  }

  // 3. School Users + Secrets
  try {
    const userBatch = writeBatch(firestore);
    for (const u of database.users) {
      const userId = sanitizeDocId(u.id, 'usr');
      userBatch.set(
        doc(firestore, 'schoolUsers', userId),
        stripUndefinedDeep({
          id: userId,
          name: (u.name || 'Pengguna').slice(0, 120),
          username: (u.username || userId).slice(0, 60),
          role: u.role,
          kelas: u.role === 'murid' ? (u.kelas || 'X TKJ 1').slice(0, 40) : undefined,
          subjectIds: u.role === 'guru' ? (u.subjectIds || []).slice(0, 40) : undefined,
          ownerUid: adminUid,
          createdAt: u.createdAt || new Date().toISOString(),
          updatedAt: serverTimestamp(),
        })
      );
      userBatch.set(
        doc(firestore, 'schoolUserSecrets', userId),
        stripUndefinedDeep({
          id: userId,
          identityNumber: u.identityNumber ? u.identityNumber.slice(0, 60) : undefined,
          password: u.password ? u.password.slice(0, 100) : undefined,
          linkedEmail: u.linkedEmail ? u.linkedEmail.slice(0, 160) : undefined,
          updatedAt: serverTimestamp(),
        })
      );
    }
    await userBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'schoolUsers');
  }

  // 4. Packages AFTER subjects
  try {
    const pkgBatch = writeBatch(firestore);
    for (const pkg of database.packages) {
      const pkgId = sanitizeDocId(pkg.id, 'pkg');
      pkgBatch.set(
        doc(firestore, 'packages', pkgId),
        stripUndefinedDeep({
          id: pkgId,
          subjectId: sanitizeDocId(pkg.subjectId, 'sub'),
          teacherId: sanitizeDocId(pkg.teacherId, 'usr'),
          teacherAuthUid: adminUid,
          kelasTarget: (pkg.kelasTarget || 'Semua Kelas').slice(0, 80),
          topic: (pkg.topic || 'Topik Materi').slice(0, 200),
          learningObjectives: (pkg.learningObjectives || '-').slice(0, 2500),
          durationMinutes: Math.min(300, Math.max(1, Math.round(pkg.durationMinutes || 30))),
          token: (pkg.token || 'SMK2026').slice(0, 30),
          status: pkg.status === 'draf' ? 'draf' : 'aktif',
          createdAt: pkg.createdAt || new Date().toISOString(),
          updatedAt: pkg.updatedAt || new Date().toISOString(),
          syncedAt: serverTimestamp(),
          initialQuestions: pkg.initialQuestions || [],
          readinessRule: pkg.readinessRule,
          formative: pkg.formative,
          sumatifQuestions: pkg.sumatifQuestions || [],
        })
      );
    }
    await pkgBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'packages');
  }

  // 5. Attempts AFTER packages
  try {
    const attBatch = writeBatch(firestore);
    for (const att of database.attempts) {
      const attId = sanitizeDocId(att.id, 'att');
      attBatch.set(
        doc(firestore, 'attempts', attId),
        stripUndefinedDeep({
          id: attId,
          packageId: sanitizeDocId(att.packageId, 'pkg'),
          studentId: sanitizeDocId(att.studentId, 'usr'),
          studentAuthUid: adminUid,
          updatedAt: att.updatedAt || new Date().toISOString(),
          syncedAt: serverTimestamp(),
          stage1: att.stage1,
          stage2: att.stage2,
          stage3: att.stage3,
        })
      );
    }
    await attBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'attempts');
  }
}

export async function syncResetToSeedFirestore(adminUid: string): Promise<void> {
  // Delete existing docs that are not in INITIAL_DATABASE, then write INITIAL_DATABASE
  const collectionsToClear = ['attempts', 'packages', 'subjects', 'schoolUserSecrets', 'schoolUsers'];
  for (const colName of collectionsToClear) {
    try {
      const snap = await getDocs(query(collection(firestore, colName), limit(250)));
      const batch = writeBatch(firestore);
      snap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, colName);
    }
  }
  await writeFullDatabaseToFirestore(INITIAL_DATABASE, adminUid);
}

export async function syncSchoolConfigToFirestore(
  school: SchoolSettings,
  classes: string[],
  adminUid: string
): Promise<void> {
  const logo =
    school.customLogoDataUrl && school.customLogoDataUrl.length <= 440000
      ? school.customLogoDataUrl
      : null;
  try {
    await setDoc(
      doc(firestore, 'school', 'config'),
      stripUndefinedDeep({
        schoolName: (school.schoolName || 'SMKN 1 Sidayu Gresik').slice(0, 120),
        address: (school.address || '').slice(0, 300),
        academicYear: (school.academicYear || '2025/2026').slice(0, 30),
        semester: school.semester === 'Ganjil' ? 'Ganjil' : 'Genap',
        principalName: (school.principalName || 'Kepala Sekolah').slice(0, 120),
        principalNip: (school.principalNip || '').slice(0, 40),
        customLogoDataUrl: logo,
        classes: (classes.length > 0 ? classes : DEFAULT_SCHOOL_CLASSES).slice(0, 100),
        updatedAt: serverTimestamp(),
        updatedBy: adminUid,
      })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'school/config');
  }
}

export async function syncSubjectsToFirestore(
  nextSubjects: Subject[],
  prevSubjects: Subject[],
  authUid: string
): Promise<void> {
  const prevMap = new Map(prevSubjects.map((s) => [s.id, s]));
  const nextIds = new Set(nextSubjects.map((s) => s.id));

  for (const oldSub of prevSubjects) {
    if (!nextIds.has(oldSub.id)) {
      try {
        await deleteDoc(doc(firestore, 'subjects', sanitizeDocId(oldSub.id, 'sub')));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `subjects/${oldSub.id}`);
      }
    }
  }

  for (const sub of nextSubjects) {
    const subId = sanitizeDocId(sub.id, 'sub');
    const existed = prevMap.get(sub.id);
    if (!existed) {
      try {
        await setDoc(
          doc(firestore, 'subjects', subId),
          stripUndefinedDeep({
            id: subId,
            code: (sub.code || 'MAPEL').slice(0, 30),
            name: (sub.name || 'Mata Pelajaran').slice(0, 120),
            kelompok: (sub.kelompok || 'Umum').slice(0, 80),
            description: (sub.description || '').slice(0, 500),
            createdByUid: authUid,
            updatedAt: serverTimestamp(),
          })
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `subjects/${subId}`);
      }
    } else if (
      existed.code !== sub.code ||
      existed.name !== sub.name ||
      existed.kelompok !== sub.kelompok ||
      existed.description !== sub.description
    ) {
      try {
        await updateDoc(
          doc(firestore, 'subjects', subId),
          stripUndefinedDeep({
            code: (sub.code || 'MAPEL').slice(0, 30),
            name: (sub.name || 'Mata Pelajaran').slice(0, 120),
            kelompok: (sub.kelompok || 'Umum').slice(0, 80),
            description: (sub.description || '').slice(0, 500),
            updatedAt: serverTimestamp(),
          })
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `subjects/${subId}`);
      }
    }
  }
}

export async function syncUsersToFirestore(
  nextUsers: User[],
  prevUsers: User[],
  adminUid: string
): Promise<void> {
  const prevMap = new Map(prevUsers.map((u) => [u.id, u]));
  const nextIds = new Set(nextUsers.map((u) => u.id));

  for (const oldUser of prevUsers) {
    if (!nextIds.has(oldUser.id)) {
      const uid = sanitizeDocId(oldUser.id, 'usr');
      try {
        await deleteDoc(doc(firestore, 'schoolUsers', uid));
        await deleteDoc(doc(firestore, 'schoolUserSecrets', uid));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `schoolUsers/${uid}`);
      }
    }
  }

  for (const u of nextUsers) {
    const userId = sanitizeDocId(u.id, 'usr');
    const existed = prevMap.get(u.id);
    if (!existed) {
      try {
        await setDoc(
          doc(firestore, 'schoolUsers', userId),
          stripUndefinedDeep({
            id: userId,
            name: (u.name || 'Pengguna').slice(0, 120),
            username: (u.username || userId).slice(0, 60),
            role: u.role,
            kelas: u.role === 'murid' ? (u.kelas || 'X TKJ 1').slice(0, 40) : undefined,
            subjectIds: u.role === 'guru' ? (u.subjectIds || []).slice(0, 40) : undefined,
            ownerUid: adminUid,
            createdAt: u.createdAt || new Date().toISOString(),
            updatedAt: serverTimestamp(),
          })
        );
        await setDoc(
          doc(firestore, 'schoolUserSecrets', userId),
          stripUndefinedDeep({
            id: userId,
            identityNumber: u.identityNumber ? u.identityNumber.slice(0, 60) : undefined,
            password: u.password ? u.password.slice(0, 100) : undefined,
            linkedEmail: u.linkedEmail ? u.linkedEmail.slice(0, 160) : undefined,
            updatedAt: serverTimestamp(),
          })
        );
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `schoolUsers/${userId}`);
      }
    } else if (JSON.stringify(existed) !== JSON.stringify(u)) {
      try {
        await updateDoc(
          doc(firestore, 'schoolUsers', userId),
          stripUndefinedDeep({
            name: (u.name || 'Pengguna').slice(0, 120),
            username: (u.username || userId).slice(0, 60),
            role: u.role,
            kelas: u.role === 'murid' ? (u.kelas || 'X TKJ 1').slice(0, 40) : null,
            subjectIds: u.role === 'guru' ? (u.subjectIds || []).slice(0, 40) : [],
            updatedAt: serverTimestamp(),
          })
        );
        await setDoc(
          doc(firestore, 'schoolUserSecrets', userId),
          stripUndefinedDeep({
            id: userId,
            identityNumber: u.identityNumber ? u.identityNumber.slice(0, 60) : null,
            password: u.password ? u.password.slice(0, 100) : null,
            linkedEmail: u.linkedEmail ? u.linkedEmail.slice(0, 160) : null,
            updatedAt: serverTimestamp(),
          }),
          { merge: true }
        );
        // If this schoolUser corresponds to a Firebase Auth account, sync role/kelas
        const accRef = doc(firestore, 'accounts', userId);
        const accSnap = await getDoc(accRef);
        if (accSnap.exists()) {
          await updateDoc(accRef, {
            displayName: (u.name || 'Pengguna').slice(0, 120),
            role: u.role,
            kelas: u.role === 'murid' ? (u.kelas || 'X TKJ 1').slice(0, 40) : null,
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `schoolUsers/${userId}`);
      }
    }
  }
}

export async function syncSavePackageToFirestore(
  pkg: AssessmentPackage,
  authUid: string
): Promise<void> {
  const pkgId = sanitizeDocId(pkg.id, 'pkg');
  const pkgRef = doc(firestore, 'packages', pkgId);

  let existingSnap;
  try {
    existingSnap = await getDoc(pkgRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `packages/${pkgId}`);
  }

  if (!existingSnap.exists()) {
    try {
      await setDoc(
        pkgRef,
        stripUndefinedDeep({
          id: pkgId,
          subjectId: sanitizeDocId(pkg.subjectId, 'sub'),
          teacherId: sanitizeDocId(pkg.teacherId, 'usr'),
          teacherAuthUid: authUid,
          kelasTarget: (pkg.kelasTarget || 'Semua Kelas').slice(0, 80),
          topic: (pkg.topic || 'Topik Materi').slice(0, 200),
          learningObjectives: (pkg.learningObjectives || '-').slice(0, 2500),
          durationMinutes: Math.min(300, Math.max(1, Math.round(pkg.durationMinutes || 30))),
          token: (pkg.token || 'SMK2026').slice(0, 30),
          status: pkg.status === 'draf' ? 'draf' : 'aktif',
          createdAt: pkg.createdAt || new Date().toISOString(),
          updatedAt: pkg.updatedAt || new Date().toISOString(),
          syncedAt: serverTimestamp(),
          initialQuestions: pkg.initialQuestions || [],
          readinessRule: pkg.readinessRule,
          formative: pkg.formative,
          sumatifQuestions: pkg.sumatifQuestions || [],
        })
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `packages/${pkgId}`);
    }
  } else {
    try {
      await updateDoc(
        pkgRef,
        stripUndefinedDeep({
          subjectId: sanitizeDocId(pkg.subjectId, 'sub'),
          teacherId: sanitizeDocId(pkg.teacherId, 'usr'),
          kelasTarget: (pkg.kelasTarget || 'Semua Kelas').slice(0, 80),
          topic: (pkg.topic || 'Topik Materi').slice(0, 200),
          learningObjectives: (pkg.learningObjectives || '-').slice(0, 2500),
          durationMinutes: Math.min(300, Math.max(1, Math.round(pkg.durationMinutes || 30))),
          token: (pkg.token || 'SMK2026').slice(0, 30),
          status: pkg.status === 'draf' ? 'draf' : 'aktif',
          updatedAt: pkg.updatedAt || new Date().toISOString(),
          syncedAt: serverTimestamp(),
          initialQuestions: pkg.initialQuestions || [],
          readinessRule: pkg.readinessRule,
          formative: pkg.formative,
          sumatifQuestions: pkg.sumatifQuestions || [],
        })
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `packages/${pkgId}`);
    }
  }
}

export async function syncDeletePackageToFirestore(pkgId: string): Promise<void> {
  const cleanId = sanitizeDocId(pkgId, 'pkg');
  try {
    await deleteDoc(doc(firestore, 'packages', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `packages/${cleanId}`);
  }
}

export async function syncSaveAttemptToFirestore(
  attempt: StudentAttempt,
  authUid: string
): Promise<void> {
  const attId = sanitizeDocId(attempt.id, 'att');
  const attRef = doc(firestore, 'attempts', attId);

  let existingSnap;
  try {
    existingSnap = await getDoc(attRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `attempts/${attId}`);
  }

  if (!existingSnap.exists()) {
    try {
      await setDoc(
        attRef,
        stripUndefinedDeep({
          id: attId,
          packageId: sanitizeDocId(attempt.packageId, 'pkg'),
          studentId: sanitizeDocId(attempt.studentId, 'usr'),
          studentAuthUid: authUid,
          updatedAt: attempt.updatedAt || new Date().toISOString(),
          syncedAt: serverTimestamp(),
          stage1: attempt.stage1,
          stage2: attempt.stage2,
          stage3: attempt.stage3,
        })
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `attempts/${attId}`);
    }
  } else {
    try {
      await updateDoc(
        attRef,
        stripUndefinedDeep({
          updatedAt: attempt.updatedAt || new Date().toISOString(),
          syncedAt: serverTimestamp(),
          stage1: attempt.stage1,
          stage2: attempt.stage2,
          stage3: attempt.stage3,
        })
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `attempts/${attId}`);
    }
  }
}

export function subscribeToSchoolData(
  account: FirebaseAccountProfile,
  isAdmin: boolean,
  callbacks: {
    onSchoolConfig: (school: SchoolSettings, classes: string[]) => void;
    onSubjects: (subjects: Subject[]) => void;
    onUsers: (users: User[]) => void;
    onPackages: (packages: AssessmentPackage[]) => void;
    onAttempts: (attempts: StudentAttempt[]) => void;
  }
): () => void {
  const unsubs: Unsubscribe[] = [];

  // Shared local state inside subscription closure to merge schoolUsers + schoolUserSecrets cleanly
  let publicUsersMap = new Map<string, Omit<User, 'password' | 'identityNumber' | 'linkedEmail'>>();
  let secretUsersMap = new Map<
    string,
    { password?: string; identityNumber?: string; linkedEmail?: string }
  >();

  const emitMergedUsers = () => {
    const merged: User[] = [];
    for (const [id, pub] of publicUsersMap.entries()) {
      const sec = secretUsersMap.get(id);
      merged.push({
        ...pub,
        password: sec?.password || '',
        identityNumber: sec?.identityNumber,
        linkedEmail: sec?.linkedEmail,
      });
    }
    callbacks.onUsers(merged);
  };

  // 1. School Config
  unsubs.push(
    onSnapshot(
      doc(firestore, 'school', 'config'),
      (snap) => {
        if (!snap.exists()) return;
        const d = snap.data();
        callbacks.onSchoolConfig(
          {
            schoolName: String(d.schoolName || 'SMKN 1 Sidayu Gresik'),
            address: String(d.address || ''),
            academicYear: String(d.academicYear || '2025/2026'),
            semester: d.semester === 'Ganjil' ? 'Ganjil' : 'Genap',
            principalName: String(d.principalName || ''),
            principalNip: String(d.principalNip || ''),
            customLogoDataUrl: d.customLogoDataUrl ? String(d.customLogoDataUrl) : null,
          },
          Array.isArray(d.classes) ? d.classes.map(String) : DEFAULT_SCHOOL_CLASSES
        );
      },
      (error) => handleFirestoreError(error, OperationType.GET, 'school/config')
    )
  );

  // 2. Subjects
  unsubs.push(
    onSnapshot(
      query(collection(firestore, 'subjects'), limit(100)),
      (snap) => {
        const list: Subject[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: String(data.id || d.id),
            code: String(data.code || ''),
            name: String(data.name || ''),
            kelompok: String(data.kelompok || 'Umum'),
            description: String(data.description || ''),
          };
        });
        callbacks.onSubjects(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'subjects')
    )
  );

  // 3. School Users (scoped per role to satisfy security rules)
  const canListAllUsers = isAdmin || account.role === 'guru';
  if (canListAllUsers) {
    unsubs.push(
      onSnapshot(
        query(collection(firestore, 'schoolUsers'), limit(200)),
        (snap) => {
          const nextMap = new Map<string, Omit<User, 'password' | 'identityNumber' | 'linkedEmail'>>();
          snap.docs.forEach((d) => {
            const data = d.data();
            nextMap.set(String(data.id || d.id), {
              id: String(data.id || d.id),
              name: String(data.name || ''),
              username: String(data.username || ''),
              role: (data.role || 'murid') as UserRole,
              kelas: data.kelas ? String(data.kelas) : undefined,
              subjectIds: Array.isArray(data.subjectIds) ? data.subjectIds.map(String) : undefined,
              createdAt: String(data.createdAt || ''),
            });
          });
          publicUsersMap = nextMap;
          emitMergedUsers();
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'schoolUsers')
      )
    );
  } else {
    // Murid: list teachers + listen to own schoolUser doc
    unsubs.push(
      onSnapshot(
        query(collection(firestore, 'schoolUsers'), where('role', '==', 'guru'), limit(100)),
        (snap) => {
          const nextMap = new Map(publicUsersMap);
          for (const [k, v] of nextMap.entries()) {
            if (v.role === 'guru') nextMap.delete(k);
          }
          snap.docs.forEach((d) => {
            const data = d.data();
            nextMap.set(String(data.id || d.id), {
              id: String(data.id || d.id),
              name: String(data.name || ''),
              username: String(data.username || ''),
              role: 'guru',
              subjectIds: Array.isArray(data.subjectIds) ? data.subjectIds.map(String) : undefined,
              createdAt: String(data.createdAt || ''),
            });
          });
          publicUsersMap = nextMap;
          emitMergedUsers();
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'schoolUsers')
      )
    );
    unsubs.push(
      onSnapshot(
        doc(firestore, 'schoolUsers', account.schoolUserId),
        (d) => {
          if (!d.exists()) return;
          const data = d.data();
          const nextMap = new Map(publicUsersMap);
          nextMap.set(String(data.id || d.id), {
            id: String(data.id || d.id),
            name: String(data.name || ''),
            username: String(data.username || ''),
            role: (data.role || 'murid') as UserRole,
            kelas: data.kelas ? String(data.kelas) : undefined,
            createdAt: String(data.createdAt || ''),
          });
          publicUsersMap = nextMap;
          emitMergedUsers();
        },
        (error) => handleFirestoreError(error, OperationType.GET, `schoolUsers/${account.schoolUserId}`)
      )
    );
  }

  // 4. School User Secrets (Admin only)
  if (isAdmin) {
    unsubs.push(
      onSnapshot(
        query(collection(firestore, 'schoolUserSecrets'), limit(200)),
        (snap) => {
          const nextSecrets = new Map<
            string,
            { password?: string; identityNumber?: string; linkedEmail?: string }
          >();
          snap.docs.forEach((d) => {
            const data = d.data();
            nextSecrets.set(String(data.id || d.id), {
              password: data.password ? String(data.password) : undefined,
              identityNumber: data.identityNumber ? String(data.identityNumber) : undefined,
              linkedEmail: data.linkedEmail ? String(data.linkedEmail) : undefined,
            });
          });
          secretUsersMap = nextSecrets;
          emitMergedUsers();
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'schoolUserSecrets')
      )
    );
  }

  // 5. Packages
  const pkgQuery =
    isAdmin || account.role === 'guru'
      ? query(collection(firestore, 'packages'), limit(100))
      : query(collection(firestore, 'packages'), where('status', '==', 'aktif'), limit(100));

  unsubs.push(
    onSnapshot(
      pkgQuery,
      (snap) => {
        const pkgs: AssessmentPackage[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: String(data.id || d.id),
            subjectId: String(data.subjectId || ''),
            teacherId: String(data.teacherId || ''),
            kelasTarget: String(data.kelasTarget || ''),
            topic: String(data.topic || ''),
            learningObjectives: String(data.learningObjectives || ''),
            durationMinutes: Number(data.durationMinutes || 30),
            token: String(data.token || ''),
            status: data.status === 'draf' ? 'draf' : 'aktif',
            createdAt: String(data.createdAt || ''),
            updatedAt: String(data.updatedAt || ''),
            initialQuestions: data.initialQuestions || [],
            readinessRule: data.readinessRule,
            formative: data.formative,
            sumatifQuestions: data.sumatifQuestions || [],
          };
        });
        callbacks.onPackages(pkgs);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'packages')
    )
  );

  // 6. Attempts
  const attQuery =
    isAdmin || account.role === 'guru'
      ? query(collection(firestore, 'attempts'), limit(250))
      : query(
          collection(firestore, 'attempts'),
          where('studentAuthUid', '==', account.uid),
          limit(100)
        );

  unsubs.push(
    onSnapshot(
      attQuery,
      (snap) => {
        const list: StudentAttempt[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: String(data.id || d.id),
            packageId: String(data.packageId || ''),
            studentId: String(data.studentId || ''),
            updatedAt: String(data.updatedAt || ''),
            stage1: data.stage1,
            stage2: data.stage2,
            stage3: data.stage3,
          };
        });
        callbacks.onAttempts(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'attempts')
    )
  );

  return () => {
    unsubs.forEach((unsub) => unsub());
  };
}
