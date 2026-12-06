import { DEFAULT_SCHOOL_CLASSES, INITIAL_DATABASE } from '../data/seedData';
import { AppDatabase } from '../types';

const DB_STORAGE_KEY = 'smkn1_sidayu_deep_assessment_v1';
const SESSION_STORAGE_KEY = 'smkn1_sidayu_active_user_v1';

export function loadDatabase(): AppDatabase {
  try {
    const raw = localStorage.getItem(DB_STORAGE_KEY);
    if (!raw) {
      saveDatabase(INITIAL_DATABASE);
      return structuredClone(INITIAL_DATABASE);
    }
    const parsed = JSON.parse(raw) as AppDatabase;
    if (!parsed || !Array.isArray(parsed.users) || !Array.isArray(parsed.subjects)) {
      saveDatabase(INITIAL_DATABASE);
      return structuredClone(INITIAL_DATABASE);
    }

    let current = parsed;
    let changed = false;

    if ((current.version || 1) < 2) {
      const remapSubjectId = (sid: string) => {
        if (sid === 'sub-tjkt') return 'sub-kk';
        if (sid === 'sub-aphpi') return 'sub-ddpk';
        return sid;
      };
      current = {
        ...current,
        version: 2,
        subjects: structuredClone(INITIAL_DATABASE.subjects),
        users: current.users.map((u) =>
          u.subjectIds
            ? { ...u, subjectIds: Array.from(new Set(u.subjectIds.map(remapSubjectId))) }
            : u
        ),
        packages: (current.packages || []).map((p) => ({
          ...p,
          subjectId: remapSubjectId(p.subjectId),
        })),
      };
      changed = true;
    }

    if ((current.version || 2) < 3 || !Array.isArray(current.classes) || current.classes.length === 0) {
      const classSet = new Set<string>(DEFAULT_SCHOOL_CLASSES);
      for (const c of current.classes || []) {
        if (c && c.trim()) classSet.add(c.trim());
      }
      for (const u of current.users || []) {
        if (u.role === 'murid' && u.kelas && u.kelas.trim()) classSet.add(u.kelas.trim());
      }
      for (const p of current.packages || []) {
        if (p.kelasTarget && p.kelasTarget.trim() && !p.kelasTarget.toLowerCase().includes('semua')) {
          classSet.add(p.kelasTarget.trim());
        }
      }
      current = {
        ...current,
        version: 3,
        classes: Array.from(classSet),
      };
      changed = true;
    }

    if (changed) {
      saveDatabase(current);
    }
    return current;
  } catch {
    return structuredClone(INITIAL_DATABASE);
  }
}

export function saveDatabase(db: AppDatabase): void {
  try {
    const sanitized: AppDatabase = {
      ...db,
      users: (db.users || []).map((u) => ({ ...u, password: '' })),
    };
    localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(sanitized));
  } catch (err) {
    console.error('Gagal menyimpan database ke localStorage:', err);
  }
}

export function resetDatabaseToSeed(): AppDatabase {
  const fresh = structuredClone(INITIAL_DATABASE);
  saveDatabase(fresh);
  return fresh;
}

export function loadSessionUserId(): string | null {
  try {
    return localStorage.getItem(SESSION_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function saveSessionUserId(userId: string | null): void {
  try {
    if (userId) {
      localStorage.setItem(SESSION_STORAGE_KEY, userId);
    } else {
      localStorage.removeItem(SESSION_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function downloadJsonFile(data: unknown, filename: string): void {
  const json = JSON.stringify(data, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function downloadCsvFile(headers: string[], rows: (string | number)[][], filename: string): void {
  const escapeCell = (val: string | number): string => {
    const s = String(val ?? '');
    if (/[",\n\r]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const lines = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))];
  // Add UTF-8 BOM for clean Excel opening in Indonesian locale
  const bom = '\uFEFF';
  const blob = new Blob([bom + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function formatDateTimeID(iso?: string): string {
  if (!iso) return '-';
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}
