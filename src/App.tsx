import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, User as FirebaseUser } from 'firebase/auth';
import {
  Award,
  BarChart3,
  ClipboardList,
  FilePlus2,
  Layers,
  LayoutDashboard,
  Loader2,
  Settings,
  Users,
} from 'lucide-react';
import { AppShell, NavItem } from './components/AppShell';
import { LoginView } from './components/LoginView';
import { SchoolLogo } from './components/SchoolLogo';
import { ToastContainer } from './components/UiPrimitives';
import { AdminDashboard } from './components/admin/AdminDashboard';
import { AdminSettings } from './components/admin/AdminSettings';
import { AdminUsers } from './components/admin/AdminUsers';
import { GuruDashboard } from './components/guru/GuruDashboard';
import { GuruInputSoal } from './components/guru/GuruInputSoal';
import { GuruMonitoring } from './components/guru/GuruMonitoring';
import { GuruPackageEditor } from './components/guru/GuruPackageEditor';
import { MuridAssessmentFlow } from './components/murid/MuridAssessmentFlow';
import { MuridHome } from './components/murid/MuridHome';
import { MuridResultCard } from './components/murid/MuridResultCard';
import {
  DEFAULT_SCHOOL_CLASSES,
  generateId,
  isPackageTargetForStudent,
  STANDARD_SMK_SUBJECTS,
} from './data/seedData';
import { auth } from './firebase';
import {
  ensureAuthProfileAndBootstrap,
  FirebaseAccountProfile,
  subscribeToSchoolData,
  syncDeletePackageToFirestore,
  syncResetToSeedFirestore,
  syncSaveAttemptToFirestore,
  syncSavePackageToFirestore,
  syncSchoolConfigToFirestore,
  syncSubjectsToFirestore,
  syncUsersToFirestore,
  writeFullDatabaseToFirestore,
} from './services/firestoreSync';
import {
  AppDatabase,
  AssessmentPackage,
  SchoolSettings,
  StudentAttempt,
  Subject,
  ToastMessage,
  User,
} from './types';
import {
  formatDateTimeID,
  loadDatabase,
  resetDatabaseToSeed,
  saveDatabase,
} from './utils/storage';

interface SchoolSession {
  token: string;
  user: User;
}

interface DirtySyncPayload {
  dirtySubjects: Subject[];
  dirtyPackages: AssessmentPackage[];
  dirtyDeletedPackageIds: string[];
  dirtyAttempts: StudentAttempt[];
  dirtyClasses: string[] | null;
}

export function App() {
  const [db, setDb] = useState<AppDatabase>(() => loadDatabase());
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Admin Firebase Auth State
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [fbAccount, setFbAccount] = useState<FirebaseAccountProfile | null>(null);
  const [isFbAdmin, setIsFbAdmin] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);
  const [firestoreHydrated, setFirestoreHydrated] = useState(false);
  const [previewPersonaId, setPreviewPersonaId] = useState<string | null>(null);

  // Guru & Murid Server Session (kept strictly in React memory)
  const [schoolSession, setSchoolSession] = useState<SchoolSession | null>(null);
  const [authExternalError, setAuthExternalError] = useState('');

  // Navigation States per Role
  const [adminTab, setAdminTab] = useState<'ringkasan' | 'pengguna' | 'pengaturan'>('ringkasan');
  const [guruTab, setGuruTab] = useState<'paket' | 'input_soal' | 'monitoring'>('paket');
  const [editingPackageId, setEditingPackageId] = useState<string | null>(null);
  const [inputSoalPackageId, setInputSoalPackageId] = useState<string | null>(null);
  const [inputSoalPreset, setInputSoalPreset] = useState<{
    subjectId?: string;
    kelasTarget?: string;
  } | null>(null);
  const [inputSoalMode, setInputSoalMode] = useState<'form' | 'bulk' | 'ai'>('form');
  const [monitoringPackageId, setMonitoringPackageId] = useState<string | undefined>(undefined);
  const [monitoringClassFilter, setMonitoringClassFilter] = useState<string | undefined>(undefined);

  const [muridTab, setMuridTab] = useState<'kelas' | 'tugas' | 'hasil'>('kelas');
  const [activeAssessmentPkgId, setActiveAssessmentPkgId] = useState<string | null>(null);
  const [selectedResultPkgId, setSelectedResultPkgId] = useState<string | null>(null);
  const [examLockMode, setExamLockMode] = useState(false);

  const pendingSubjectSyncRef = useRef<Promise<void>>(Promise.resolve());
  const dbRef = useRef<AppDatabase>(db);
  dbRef.current = db;
  const reconcilingRef = useRef(false);

  // Cache database locally for offline resilience
  useEffect(() => {
    saveDatabase(db);
  }, [db]);

  const notify = useCallback(
    (type: ToastMessage['type'], title: string, description?: string) => {
      const id = generateId('toast');
      setToasts((prev) => [...prev, { id, type, title, description }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Reconcile Admin Firestore <-> Server Store (so Guru & Murid username/password logins stay synced)
  const runAdminServerReconcile = useCallback(async (user: FirebaseUser, snapshotDb: AppDatabase) => {
    if (reconcilingRef.current) return;
    reconcilingRef.current = true;
    try {
      const idToken = await user.getIdToken();
      const res = await fetch('/api/sync/admin-reconcile', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ db: snapshotDb }),
      });
      if (!res.ok) return;
      const data = (await res.json()) as { dirty?: DirtySyncPayload };
      const dirty = data.dirty;
      if (!dirty) return;

      if (dirty.dirtyClasses) {
        await syncSchoolConfigToFirestore(snapshotDb.school, dirty.dirtyClasses, user.uid);
      }
      for (const sub of dirty.dirtySubjects) {
        await syncSubjectsToFirestore([sub], [], user.uid);
      }
      for (const pkg of dirty.dirtyPackages) {
        await syncSavePackageToFirestore(pkg, user.uid);
      }
      for (const delId of dirty.dirtyDeletedPackageIds) {
        await syncDeletePackageToFirestore(delId);
      }
      for (const att of dirty.dirtyAttempts) {
        await syncSaveAttemptToFirestore(att, user.uid);
      }
    } catch (err) {
      console.warn('Admin-server reconcile deferred:', err);
    } finally {
      reconcilingRef.current = false;
    }
  }, []);

  // Listen to Firebase Auth (Admin Only)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        setFbAccount(null);
        setIsFbAdmin(false);
        setFirestoreHydrated(false);
        setPreviewPersonaId(null);
        setProfileLoading(false);
      }
    });
    return unsub;
  }, []);

  // Bootstrap Admin Firestore session when Google User signs in
  useEffect(() => {
    if (!authReady || !firebaseUser) return;
    let active = true;
    let unsubFirestore: (() => void) | null = null;
    let receivedCount = 0;

    setProfileLoading(true);
    setAuthExternalError('');
    ensureAuthProfileAndBootstrap(firebaseUser)
      .then(({ account, isAdmin }) => {
        if (!active) return;
        if (!isAdmin || !account) {
          // Enforce: ONLY registered Admin can log in with Email Google
          const rejectedEmail = firebaseUser.email ? ` (${firebaseUser.email})` : '';
          setAuthExternalError(
            `Email Google${rejectedEmail} belum terdaftar sebagai Admin sekolah. Gunakan email Admin yang terdaftar atau masuk menggunakan Username & Kata Sandi Admin pada tab Admin Sekolah.`
          );
          setProfileLoading(false);
          void signOut(auth).catch(() => {});
          return;
        }

        setSchoolSession(null);
        setFbAccount(account);
        setIsFbAdmin(true);
        setProfileLoading(false);

        const markHydrated = () => {
          receivedCount += 1;
          if (receivedCount >= 4) {
            setFirestoreHydrated(true);
          }
        };

        unsubFirestore = subscribeToSchoolData(account, true, {
          onSchoolConfig: (school, classes) => {
            setDb((prev) => ({ ...prev, school, classes }));
            markHydrated();
          },
          onSubjects: (subjects) => {
            setDb((prev) => ({ ...prev, subjects }));
            markHydrated();
          },
          onUsers: (users) => {
            setDb((prev) => ({ ...prev, users }));
            markHydrated();
          },
          onPackages: (packages) => {
            setDb((prev) => ({ ...prev, packages }));
            markHydrated();
          },
          onAttempts: (attempts) => {
            setDb((prev) => ({ ...prev, attempts }));
            markHydrated();
          },
        });
      })
      .catch((err) => {
        if (!active) return;
        console.error('Bootstrap Firestore failed:', err);
        const rawMsg = err instanceof Error ? err.message : 'Periksa koneksi atau izin Firestore.';
        setAuthExternalError(
          `Gagal memverifikasi sesi Admin Firebase. Periksa izin Firestore atau coba masuk kembali.`
        );
        setProfileLoading(false);
        void signOut(auth).catch(() => {});
        notify('error', 'Gagal memuat sesi Admin Firebase', rawMsg);
      });

    return () => {
      active = false;
      if (unsubFirestore) unsubFirestore();
    };
  }, [authReady, firebaseUser, notify]);

  // Debounced sync from Admin Firestore state to Server Store + periodic dirty pull
  useEffect(() => {
    if (!isFbAdmin || !firebaseUser || !firestoreHydrated) return;
    const timer = window.setTimeout(() => {
      void runAdminServerReconcile(firebaseUser, db);
    }, 500);
    return () => window.clearTimeout(timer);
  }, [isFbAdmin, firebaseUser, firestoreHydrated, db, runAdminServerReconcile]);

  useEffect(() => {
    if (!isFbAdmin || !firebaseUser || !firestoreHydrated) return;
    const interval = window.setInterval(() => {
      void runAdminServerReconcile(firebaseUser, dbRef.current);
    }, 10000);
    return () => window.clearInterval(interval);
  }, [isFbAdmin, firebaseUser, firestoreHydrated, runAdminServerReconcile]);

  // Periodic background refresh for logged-in Guru / Murid
  useEffect(() => {
    if (!schoolSession || isFbAdmin || examLockMode) return;
    const interval = window.setInterval(async () => {
      try {
        const res = await fetch('/api/data/state', {
          headers: { Authorization: `Bearer ${schoolSession.token}` },
        });
        if (res.status === 401) {
          setSchoolSession(null);
          notify('warning', 'Sesi berakhir', 'Silakan masuk kembali menggunakan username dan kata sandi.');
          return;
        }
        if (!res.ok) return;
        const data = (await res.json()) as { db?: AppDatabase };
        if (data.db) {
          setDb(data.db);
        }
      } catch {
        // silent background refresh
      }
    }, 9000);
    return () => window.clearInterval(interval);
  }, [schoolSession, isFbAdmin, examLockMode, notify]);

  const resetNavStates = () => {
    setAdminTab('ringkasan');
    setGuruTab('paket');
    setEditingPackageId(null);
    setInputSoalPackageId(null);
    setInputSoalPreset(null);
    setInputSoalMode('form');
    setMonitoringPackageId(undefined);
    setMonitoringClassFilter(undefined);
    setMuridTab('kelas');
    setActiveAssessmentPkgId(null);
    setSelectedResultPkgId(null);
    setExamLockMode(false);
  };

  const handleSchoolLoginSuccess = (payload: { token: string; user: User; db: AppDatabase }) => {
    resetNavStates();
    setAuthExternalError('');
    setSchoolSession({ token: payload.token, user: payload.user });
    setDb(payload.db);
    notify('success', `Selamat datang, ${payload.user.name}`);
  };

  const handleLogout = async () => {
    resetNavStates();
    setPreviewPersonaId(null);
    setSchoolSession(null);
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
    if (firebaseUser) {
      await signOut(auth).catch(() => {});
    }
  };

  // Resolve Active User (Admin Firebase OR Guru/Murid Bearer Session)
  const resolveCurrentUser = (): User | undefined => {
    if (isFbAdmin && firebaseUser && fbAccount) {
      if (previewPersonaId) {
        const found = db.users.find((u) => u.id === previewPersonaId);
        if (found) return found;
      }
      const matched = db.users.find((u) => u.id === fbAccount.schoolUserId);
      if (matched) return matched;
      return {
        id: fbAccount.schoolUserId,
        name: fbAccount.displayName,
        username: fbAccount.email.split('@')[0] || 'admin',
        password: '',
        role: 'admin',
        createdAt: new Date().toISOString(),
      };
    }

    if (schoolSession) {
      if (schoolSession.user.role === 'admin' && previewPersonaId) {
        const found = db.users.find((u) => u.id === previewPersonaId);
        if (found) return found;
      }
      return db.users.find((u) => u.id === schoolSession.user.id) || schoolSession.user;
    }

    return undefined;
  };

  const currentUser = resolveCurrentUser();
  const isServerAdmin = !isFbAdmin && schoolSession?.user.role === 'admin';
  const hasAnyAdminRole = isFbAdmin || isServerAdmin;

  // ==================== MUTATORS (ADMIN FIRESTORE OR SERVER SESSION API) ====================
  const updateUsers = (users: User[]) => {
    const prevUsers = db.users;
    setDb((prev) => ({ ...prev, users }));
    if (isFbAdmin && firebaseUser) {
      void syncUsersToFirestore(users, prevUsers, firebaseUser.uid).catch((err) => {
        notify('error', 'Gagal menyinkronkan pengguna', err instanceof Error ? err.message : '');
      });
    } else if (isServerAdmin && schoolSession) {
      void fetch('/api/admin/users', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${schoolSession.token}`,
        },
        body: JSON.stringify({ users }),
      })
        .then(async (res) => {
          if (!res.ok) {
            const errData = (await res.json().catch(() => ({}))) as { error?: string };
            throw new Error(errData.error || 'Gagal menyimpan daftar pengguna.');
          }
        })
        .catch((err) => {
          notify('error', 'Gagal menyimpan pengguna', err instanceof Error ? err.message : '');
        });
    }
  };

  const updateSubjects = (subjects: Subject[]) => {
    const prevSubjects = db.subjects;
    setDb((prev) => ({ ...prev, subjects }));
    if (isFbAdmin && firebaseUser) {
      pendingSubjectSyncRef.current = pendingSubjectSyncRef.current
        .then(() => syncSubjectsToFirestore(subjects, prevSubjects, firebaseUser.uid))
        .catch((err) => {
          notify('error', 'Gagal menyinkronkan mata pelajaran', err instanceof Error ? err.message : '');
        });
    } else if (isServerAdmin && schoolSession) {
      pendingSubjectSyncRef.current = pendingSubjectSyncRef.current
        .then(async () => {
          const res = await fetch('/api/admin/subjects', {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${schoolSession.token}`,
            },
            body: JSON.stringify({ subjects }),
          });
          if (!res.ok) {
            const errData = (await res.json().catch(() => ({}))) as { error?: string };
            throw new Error(errData.error || 'Gagal menyimpan mata pelajaran.');
          }
        })
        .catch((err) => {
          notify('error', 'Gagal menyimpan mata pelajaran', err instanceof Error ? err.message : '');
        });
    }
  };

  const updateClasses = (classes: string[]) => {
    setDb((prev) => ({ ...prev, classes }));
    if (isFbAdmin && firebaseUser) {
      void syncSchoolConfigToFirestore(db.school, classes, firebaseUser.uid).catch((err) => {
        notify('error', 'Gagal menyimpan daftar kelas', err instanceof Error ? err.message : '');
      });
    } else if (isServerAdmin && schoolSession) {
      void fetch('/api/admin/school', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${schoolSession.token}`,
        },
        body: JSON.stringify({ school: db.school, classes }),
      }).catch((err) => {
        notify('error', 'Gagal menyimpan daftar kelas', err instanceof Error ? err.message : '');
      });
    }
  };

  const updateSchool = (school: SchoolSettings) => {
    setDb((prev) => ({ ...prev, school }));
    if (isFbAdmin && firebaseUser) {
      void syncSchoolConfigToFirestore(
        school,
        db.classes && db.classes.length > 0 ? db.classes : DEFAULT_SCHOOL_CLASSES,
        firebaseUser.uid
      ).catch((err) => {
        notify('error', 'Gagal menyimpan profil sekolah', err instanceof Error ? err.message : '');
      });
    } else if (isServerAdmin && schoolSession) {
      void fetch('/api/admin/school', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${schoolSession.token}`,
        },
        body: JSON.stringify({
          school,
          classes: db.classes && db.classes.length > 0 ? db.classes : DEFAULT_SCHOOL_CLASSES,
        }),
      }).catch((err) => {
        notify('error', 'Gagal menyimpan profil sekolah', err instanceof Error ? err.message : '');
      });
    }
  };

  const ensureClassName = (className: string) => {
    const clean = className.trim();
    if (!clean || clean.toLowerCase().includes('semua')) return;
    const existing = db.classes && db.classes.length > 0 ? db.classes : DEFAULT_SCHOOL_CLASSES;
    if (existing.some((c) => c.toLowerCase() === clean.toLowerCase())) return;
    const nextClasses = [...existing, clean];
    setDb((prev) => ({ ...prev, classes: nextClasses }));

    if (isFbAdmin && firebaseUser) {
      void syncSchoolConfigToFirestore(db.school, nextClasses, firebaseUser.uid).catch(() => {});
    } else if (schoolSession) {
      void fetch('/api/data/classes', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${schoolSession.token}`,
        },
        body: JSON.stringify({ className: clean }),
      }).catch(() => {});
    }
  };

  const savePackage = (pkg: AssessmentPackage) => {
    setDb((prev) => {
      const exists = prev.packages.some((p) => p.id === pkg.id);
      return {
        ...prev,
        packages: exists
          ? prev.packages.map((p) => (p.id === pkg.id ? pkg : p))
          : [...prev.packages, pkg],
      };
    });

    if (isFbAdmin && firebaseUser) {
      void pendingSubjectSyncRef.current
        .then(() => syncSavePackageToFirestore(pkg, firebaseUser.uid))
        .catch((err) => {
          notify('error', 'Gagal menyimpan paket ke Firestore', err instanceof Error ? err.message : '');
        });
    } else if (schoolSession) {
      void pendingSubjectSyncRef.current
        .then(async () => {
          const res = await fetch(`/api/data/packages/${encodeURIComponent(pkg.id)}`, {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${schoolSession.token}`,
            },
            body: JSON.stringify({ pkg }),
          });
          if (!res.ok) {
            const errData = (await res.json().catch(() => ({}))) as { error?: string };
            throw new Error(errData.error || 'Gagal menyimpan paket asesmen.');
          }
        })
        .catch((err) => {
          notify('error', 'Gagal menyimpan paket', err instanceof Error ? err.message : '');
        });
    }
  };

  const deletePackage = (pkgId: string) => {
    setDb((prev) => ({
      ...prev,
      packages: prev.packages.filter((p) => p.id !== pkgId),
    }));

    if (isFbAdmin && firebaseUser) {
      void syncDeletePackageToFirestore(pkgId).catch((err) => {
        notify('error', 'Gagal menghapus paket di Firestore', err instanceof Error ? err.message : '');
      });
    } else if (schoolSession) {
      void fetch(`/api/data/packages/${encodeURIComponent(pkgId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${schoolSession.token}` },
      }).catch((err) => {
        notify('error', 'Gagal menghapus paket', err instanceof Error ? err.message : '');
      });
    }
  };

  const ensureSubjectForTeacher = (payload: {
    existingId?: string;
    presetCode?: string;
    manualName?: string;
    manualCode?: string;
    manualKelompok?: string;
  }): string => {
    if (payload.existingId) return payload.existingId;

    const preset = payload.presetCode
      ? STANDARD_SMK_SUBJECTS.find((p) => p.code === payload.presetCode)
      : undefined;

    const targetName = (preset?.name || payload.manualName || '').trim();
    if (!targetName) return '';

    const existing = db.subjects.find(
      (s) => s.name.toLowerCase() === targetName.toLowerCase()
    );
    if (existing) {
      if (currentUser && currentUser.role === 'guru') {
        const curIds = currentUser.subjectIds || [];
        if (!curIds.includes(existing.id)) {
          const nextUsers = db.users.map((u) =>
            u.id === currentUser.id
              ? { ...u, subjectIds: [...(u.subjectIds || []), existing.id] }
              : u
          );
          if (isFbAdmin || isServerAdmin) {
            updateUsers(nextUsers);
          } else if (schoolSession) {
            setDb((prev) => ({ ...prev, users: nextUsers }));
            pendingSubjectSyncRef.current = pendingSubjectSyncRef.current
              .then(async () => {
                await fetch('/api/data/subjects', {
                  method: 'POST',
                  headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${schoolSession.token}`,
                  },
                  body: JSON.stringify({ subject: existing }),
                });
              })
              .catch(() => {});
          }
        }
      }
      return existing.id;
    }

    const autoCode =
      preset?.code ||
      payload.manualCode?.toUpperCase() ||
      targetName
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 3)
        .map((w) => w[0]?.toUpperCase() || '')
        .join('') +
        '-' +
        Math.floor(10 + Math.random() * 89);

    const newSubject: Subject = {
      id: generateId('sub'),
      code: autoCode,
      name: targetName,
      kelompok: preset?.kelompok || payload.manualKelompok || 'Kejuruan',
      description: preset?.description || `Mata pelajaran ${targetName}.`,
    };

    const nextSubjects = [...db.subjects, newSubject];
    const prevSubjects = db.subjects;
    setDb((prev) => ({
      ...prev,
      subjects: nextSubjects,
      users:
        currentUser && currentUser.role === 'guru'
          ? prev.users.map((u) =>
              u.id === currentUser.id
                ? { ...u, subjectIds: [...(u.subjectIds || []), newSubject.id] }
                : u
            )
          : prev.users,
    }));

    if (isFbAdmin && firebaseUser) {
      pendingSubjectSyncRef.current = pendingSubjectSyncRef.current
        .then(() => syncSubjectsToFirestore(nextSubjects, prevSubjects, firebaseUser.uid))
        .catch((err) => {
          notify('error', 'Gagal menyimpan mapel baru', err instanceof Error ? err.message : '');
        });
    } else if (schoolSession) {
      pendingSubjectSyncRef.current = pendingSubjectSyncRef.current
        .then(async () => {
          await fetch('/api/data/subjects', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${schoolSession.token}`,
            },
            body: JSON.stringify({ subject: newSubject }),
          });
        })
        .catch(() => {});
    }

    return newSubject.id;
  };

  const saveAttempt = (attempt: StudentAttempt) => {
    setDb((prev) => {
      const exists = prev.attempts.some((a) => a.id === attempt.id);
      return {
        ...prev,
        attempts: exists
          ? prev.attempts.map((a) => (a.id === attempt.id ? attempt : a))
          : [...prev.attempts, attempt],
      };
    });

    if (isFbAdmin && firebaseUser) {
      void syncSaveAttemptToFirestore(attempt, firebaseUser.uid).catch((err) => {
        notify('error', 'Gagal menyimpan jawaban ke Firestore', err instanceof Error ? err.message : '');
      });
    } else if (schoolSession) {
      void fetch(`/api/data/attempts/${encodeURIComponent(attempt.id)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${schoolSession.token}`,
        },
        body: JSON.stringify({ attempt }),
      })
        .then(async (res) => {
          if (!res.ok) {
            const errData = (await res.json().catch(() => ({}))) as { error?: string };
            throw new Error(errData.error || 'Gagal menyimpan pengerjaan.');
          }
        })
        .catch((err) => {
          notify('error', 'Gagal menyimpan jawaban', err instanceof Error ? err.message : '');
        });
    }
  };

  const handleResetDatabase = () => {
    const fresh = resetDatabaseToSeed();
    setDb(fresh);
    if (firebaseUser && isFbAdmin) {
      void syncResetToSeedFirestore(firebaseUser.uid)
        .then(() => {
          notify('info', 'Data bawaan dipulihkan', 'Seluruh data Firestore dikembalikan ke kondisi awal SMKN 1 Sidayu Gresik.');
        })
        .catch((err) => {
          notify('error', 'Gagal mereset Firestore', err instanceof Error ? err.message : '');
        });
    } else if (isServerAdmin && schoolSession) {
      void fetch('/api/admin/reset', {
        method: 'POST',
        headers: { Authorization: `Bearer ${schoolSession.token}` },
      })
        .then(async (res) => {
          if (!res.ok) throw new Error('Gagal mereset data server.');
          const data = (await res.json()) as { db?: AppDatabase };
          if (data.db) setDb(data.db);
          notify('info', 'Data bawaan dipulihkan', 'Seluruh data sekolah dikembalikan ke kondisi awal.');
        })
        .catch((err) => {
          notify('error', 'Gagal mereset data', err instanceof Error ? err.message : '');
        });
    }
  };

  const handleImportFullDatabase = (nextDb: AppDatabase) => {
    setDb(nextDb);
    if (firebaseUser && isFbAdmin) {
      void writeFullDatabaseToFirestore(nextDb, firebaseUser.uid).catch((err) => {
        notify('error', 'Gagal mengimpor ke Firestore', err instanceof Error ? err.message : '');
      });
    } else if (isServerAdmin && schoolSession) {
      void fetch('/api/admin/import', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${schoolSession.token}`,
        },
        body: JSON.stringify({ db: nextDb }),
      }).catch((err) => {
        notify('error', 'Gagal mengimpor data ke server', err instanceof Error ? err.message : '');
      });
    }
  };

  // Admin Persona Switcher (shown to Firebase Admin or Server Admin for quick role preview)
  const adminRoleSwitcher = hasAnyAdminRole ? (
    <div className="flex items-center gap-2">
      <label htmlFor="admin-persona-select" className="text-xs font-medium text-slate-500 whitespace-nowrap">
        Mode Peran:
      </label>
      <select
        id="admin-persona-select"
        value={previewPersonaId || currentUser?.id || 'usr-admin'}
        onChange={(e) => {
          if (examLockMode) {
            notify('warning', 'Ujian sedang berlangsung', 'Selesaikan ujian sumatif terlebih dahulu.');
            return;
          }
          const val = e.target.value;
          setPreviewPersonaId(val === 'usr-admin' ? null : val);
          resetNavStates();
        }}
        className="px-3 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-xl text-[#0f2942] focus:outline-none focus:border-teal-600"
      >
        <option value="usr-admin">Admin Sekolah</option>
        {db.users
          .filter((u) => u.role === 'guru')
          .map((g) => (
            <option key={g.id} value={g.id}>
              Guru: {g.name}
            </option>
          ))}
        {db.users
          .filter((u) => u.role === 'murid')
          .map((m) => (
            <option key={m.id} value={m.id}>
              Murid: {m.name} ({m.kelas || '-'})
            </option>
          ))}
      </select>
    </div>
  ) : undefined;

  // Loading state while checking Firebase Auth
  if (!authReady || profileLoading) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-8 flex flex-col items-center gap-3 text-center max-w-sm w-full">
          <SchoolLogo
            customLogoDataUrl={db.school.customLogoDataUrl}
            schoolName={db.school.schoolName}
            size="lg"
          />
          <Loader2 className="w-5 h-5 animate-spin text-teal-600 mt-1" />
          <p className="text-sm font-bold text-slate-900">{db.school.schoolName}</p>
          <p className="text-xs text-slate-500">Menghubungkan sesi portal sekolah...</p>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <>
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
        <LoginView
          school={db.school}
          externalError={authExternalError}
          onClearExternalError={() => setAuthExternalError('')}
          onSchoolLoginSuccess={handleSchoolLoginSuccess}
        />
      </>
    );
  }

  // ==================== ROLE: ADMIN ====================
  if (currentUser.role === 'admin') {
    const adminNav: NavItem[] = [
      {
        id: 'ringkasan',
        label: 'Ringkasan Sekolah',
        shortLabel: 'Ringkasan',
        category: 'Utama',
        icon: LayoutDashboard,
      },
      {
        id: 'pengguna',
        label: 'Pengguna & Sinkron',
        shortLabel: 'Pengguna',
        category: 'Manajemen',
        icon: Users,
      },
      {
        id: 'pengaturan',
        label: 'Mapel & Sekolah',
        shortLabel: 'Sekolah',
        category: 'Manajemen',
        icon: Settings,
      },
    ];

    const headerTitle =
      adminTab === 'ringkasan'
        ? 'Ringkasan Akademik Sekolah'
        : adminTab === 'pengguna'
          ? 'Manajemen Pengguna & Sinkronisasi'
          : 'Mata Pelajaran & Identitas Sekolah';

    return (
      <>
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
        <AppShell
          user={currentUser}
          school={db.school}
          navItems={adminNav}
          activeNavId={adminTab}
          onSelectNav={(id) => setAdminTab(id as typeof adminTab)}
          onLogout={handleLogout}
          headerTitle={headerTitle}
          headerSubtitle={`${db.school.schoolName} · Tahun Pelajaran ${db.school.academicYear} (${db.school.semester})`}
          headerActions={adminRoleSwitcher}
        >
          {adminTab === 'ringkasan' && (
            <AdminDashboard
              db={db}
              onNavigate={(tab) => setAdminTab(tab as typeof adminTab)}
            />
          )}
          {adminTab === 'pengguna' && (
            <AdminUsers
              db={db}
              currentUserId={currentUser.id}
              onUpdateUsers={updateUsers}
              onEnsureClass={ensureClassName}
              onImportFullDatabase={handleImportFullDatabase}
              onResetDatabase={handleResetDatabase}
              onNotify={notify}
            />
          )}
          {adminTab === 'pengaturan' && (
            <AdminSettings
              db={db}
              onUpdateSubjects={updateSubjects}
              onUpdateClasses={updateClasses}
              onUpdateSchool={updateSchool}
              onNotify={notify}
            />
          )}
        </AppShell>
      </>
    );
  }

  // ==================== ROLE: GURU ====================
  if (currentUser.role === 'guru') {
    const guruNav: NavItem[] = [
      {
        id: 'paket',
        label: 'Ruang Kelas',
        shortLabel: 'Kelas',
        category: 'Pengajaran',
        icon: Layers,
      },
      {
        id: 'input_soal',
        label: 'Input & Generator Soal',
        shortLabel: 'Input Soal',
        category: 'Pengajaran',
        icon: FilePlus2,
      },
      {
        id: 'monitoring',
        label: 'Hasil & Rekap Nilai',
        shortLabel: 'Hasil',
        category: 'Evaluasi',
        icon: BarChart3,
      },
    ];

    const editingPackage = editingPackageId
      ? db.packages.find((p) => p.id === editingPackageId)
      : undefined;

    const headerTitle = editingPackage
      ? 'Editor Instrumen Pembelajaran Mendalam'
      : guruTab === 'paket'
        ? 'Ruang Kelas & Paket Asesmen'
        : guruTab === 'input_soal'
          ? 'Input & Generator Soal Asesmen'
          : 'Monitoring Hasil & Rekap Nilai Murid';

    const getAuthBearerToken = async (): Promise<string | null> => {
      if (schoolSession?.token) return schoolSession.token;
      if (isFbAdmin && firebaseUser) {
        try {
          return await firebaseUser.getIdToken();
        } catch {
          return null;
        }
      }
      return null;
    };

    return (
      <>
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
        <AppShell
          user={currentUser}
          school={db.school}
          navItems={guruNav}
          activeNavId={guruTab}
          onSelectNav={(id) => {
            setGuruTab(id as typeof guruTab);
            setEditingPackageId(null);
            if (id === 'input_soal') {
              setInputSoalPackageId(null);
              setInputSoalPreset(null);
              setInputSoalMode('form');
            }
          }}
          onLogout={handleLogout}
          headerTitle={headerTitle}
          headerSubtitle={`Pengampu: ${currentUser.name} · ${db.school.schoolName}`}
          headerActions={adminRoleSwitcher}
        >
          {editingPackage ? (
            <GuruPackageEditor
              pkg={editingPackage}
              subject={db.subjects.find((s) => s.id === editingPackage.subjectId)}
              onSave={savePackage}
              onBack={() => setEditingPackageId(null)}
              onOpenInputSoal={(pkgId, mode) => {
                setEditingPackageId(null);
                setInputSoalPreset(null);
                setInputSoalPackageId(pkgId);
                setInputSoalMode(mode || 'form');
                setGuruTab('input_soal');
              }}
              onNotify={notify}
            />
          ) : guruTab === 'paket' ? (
            <GuruDashboard
              db={db}
              teacher={currentUser}
              onSavePackage={savePackage}
              onDeletePackage={deletePackage}
              onEnsureSubject={ensureSubjectForTeacher}
              onEnsureClass={ensureClassName}
              onOpenEditor={(pkgId) => setEditingPackageId(pkgId)}
              onOpenInputSoal={(pkgId, preset, mode) => {
                setInputSoalPackageId(pkgId ?? null);
                setInputSoalPreset(preset ?? null);
                setInputSoalMode(mode || 'form');
                setGuruTab('input_soal');
              }}
              onOpenMonitoring={(pkgId, kelasFilter) => {
                setMonitoringPackageId(pkgId);
                setMonitoringClassFilter(kelasFilter);
                setGuruTab('monitoring');
              }}
              onNotify={notify}
            />
          ) : guruTab === 'input_soal' ? (
            <GuruInputSoal
              key={`${inputSoalPackageId || 'new'}-${inputSoalPreset?.kelasTarget || ''}-${inputSoalPreset?.subjectId || ''}-${inputSoalMode}`}
              db={db}
              teacher={currentUser}
              preselectedPackageId={inputSoalPackageId}
              preselectedSubjectId={inputSoalPreset?.subjectId}
              preselectedKelas={inputSoalPreset?.kelasTarget}
              initialInputMode={inputSoalMode}
              onGetAuthToken={getAuthBearerToken}
              onSavePackage={savePackage}
              onEnsureSubject={ensureSubjectForTeacher}
              onEnsureClass={ensureClassName}
              onOpenEditor={(pkgId) => {
                setInputSoalPackageId(null);
                setInputSoalPreset(null);
                setInputSoalMode('form');
                setGuruTab('paket');
                setEditingPackageId(pkgId);
              }}
              onNotify={notify}
            />
          ) : (
            <GuruMonitoring
              key={`${monitoringPackageId || 'mon'}-${monitoringClassFilter || 'all'}`}
              db={db}
              teacher={currentUser}
              initialPackageId={monitoringPackageId}
              initialClassFilter={monitoringClassFilter}
              onUpdateAttempt={saveAttempt}
              onNotify={notify}
            />
          )}
        </AppShell>
      </>
    );
  }

  // ==================== ROLE: MURID ====================
  const muridNav: NavItem[] = [
    {
      id: 'kelas',
      label: 'Kelas Saya',
      shortLabel: 'Kelas',
      category: 'Pembelajaran',
      icon: Users,
    },
    {
      id: 'tugas',
      label: 'Semua Tugas',
      shortLabel: 'Tugas',
      category: 'Pembelajaran',
      icon: ClipboardList,
    },
    {
      id: 'hasil',
      label: 'Kartu Hasil',
      shortLabel: 'Hasil',
      category: 'Portofolio',
      icon: Award,
    },
  ];

  const activeAssessmentPkg = activeAssessmentPkgId
    ? db.packages.find((p) => p.id === activeAssessmentPkgId)
    : undefined;

  const selectedResultPkg = selectedResultPkgId
    ? db.packages.find((p) => p.id === selectedResultPkgId)
    : undefined;

  const myCompletedAttempts = db.attempts.filter(
    (a) => a.studentId === currentUser.id && Boolean(a.stage3?.completedAt)
  );

  const headerTitle = activeAssessmentPkg
    ? 'Pelaksanaan Asesmen Mendalam'
    : muridTab === 'kelas'
      ? 'Ruang Kelas Belajar'
      : muridTab === 'tugas'
        ? 'Daftar Semua Tugas Asesmen'
        : 'Kartu Hasil & Bukti Belajar';

  return (
    <>
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      <AppShell
        user={currentUser}
        school={db.school}
        navItems={muridNav}
        activeNavId={muridTab}
        onSelectNav={(id) => {
          if (examLockMode) {
            notify('warning', 'Ujian sedang berlangsung', 'Selesaikan dan kirim ujian sumatif terlebih dahulu.');
            return;
          }
          setMuridTab(id as typeof muridTab);
          setActiveAssessmentPkgId(null);
          setSelectedResultPkgId(null);
        }}
        onLogout={handleLogout}
        headerTitle={headerTitle}
        headerSubtitle={`${currentUser.name} · ${currentUser.kelas || '-'} · ${db.school.schoolName}`}
        headerActions={adminRoleSwitcher}
        hideBottomNav={examLockMode}
      >
        {activeAssessmentPkg ? (
          <MuridAssessmentFlow
            pkg={activeAssessmentPkg}
            subjectName={
              db.subjects.find((s) => s.id === activeAssessmentPkg.subjectId)?.name || 'Mata Pelajaran'
            }
            student={currentUser}
            existingAttempt={db.attempts.find(
              (a) => a.packageId === activeAssessmentPkg.id && a.studentId === currentUser.id
            )}
            onSaveAttempt={saveAttempt}
            onFinishToResult={(pkgId) => {
              setActiveAssessmentPkgId(null);
              setMuridTab('hasil');
              setSelectedResultPkgId(pkgId);
            }}
            onExit={() => setActiveAssessmentPkgId(null)}
            onExamActiveChange={setExamLockMode}
            onNotify={notify}
          />
        ) : muridTab === 'kelas' || muridTab === 'tugas' ? (
          <MuridHome
            db={db}
            student={currentUser}
            mode={muridTab}
            onSwitchMode={(nextMode) => setMuridTab(nextMode)}
            onStartOrContinue={(pkgId) => setActiveAssessmentPkgId(pkgId)}
            onViewResult={(pkgId) => {
              setMuridTab('hasil');
              setSelectedResultPkgId(pkgId);
            }}
          />
        ) : selectedResultPkg ? (
          <MuridResultCard
            db={db}
            student={currentUser}
            pkg={selectedResultPkg}
            attempt={db.attempts.find(
              (a) => a.packageId === selectedResultPkg.id && a.studentId === currentUser.id
            )}
            onBack={() => setSelectedResultPkgId(null)}
          />
        ) : (
          <div className="space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <h2 className="text-base font-bold text-slate-900">
                Arsip Kartu Hasil & Bukti Belajar
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Pilih materi yang telah tuntas dikerjakan untuk melihat rincian hasil dan mencetak bukti belajar.
              </p>
            </div>

            {myCompletedAttempts.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
                <Award className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="text-sm font-semibold text-slate-900 mt-3">
                  Belum ada asesmen yang selesai hingga Tahap 3
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Selesaikan seluruh tahapan asesmen pada menu Kelas Saya untuk menerbitkan kartu hasil.
                </p>
                <button
                  type="button"
                  onClick={() => setMuridTab('kelas')}
                  className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-[#0f2942] rounded-xl"
                >
                  Ke Ruang Kelas Saya
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {myCompletedAttempts
                  .filter((att) => {
                    const pkg = db.packages.find((p) => p.id === att.packageId);
                    return pkg && isPackageTargetForStudent(pkg, currentUser.kelas);
                  })
                  .map((att) => {
                    const pkg = db.packages.find((p) => p.id === att.packageId)!;
                    const subj = db.subjects.find((s) => s.id === pkg.subjectId);
                    return (
                      <div
                        key={att.id}
                        className="bg-white rounded-2xl border border-slate-200 p-5 flex items-center justify-between gap-4"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-teal-700 truncate">
                            {subj?.name || '-'}
                          </p>
                          <h3 className="text-base font-bold text-slate-900 truncate mt-0.5">
                            {pkg.topic}
                          </h3>
                          <p className="text-xs text-slate-500 font-mono mt-1">
                            Sumatif: {att.stage3?.finalScore}/{att.stage3?.maxScore} ·{' '}
                            {formatDateTimeID(att.stage3?.completedAt)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedResultPkgId(pkg.id)}
                          className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl whitespace-nowrap shrink-0"
                        >
                          Buka Kartu
                        </button>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        )}
      </AppShell>
    </>
  );
}

export default App;
