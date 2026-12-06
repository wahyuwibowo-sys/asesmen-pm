import React, { useRef, useState } from 'react';
import {
  Download,
  Edit3,
  FileSpreadsheet,
  KeyRound,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { generateId, getAllAvailableClasses } from '../../data/seedData';
import { AppDatabase, User, UserRole } from '../../types';
import { downloadJsonFile } from '../../utils/storage';
import { ConfirmModal } from '../UiPrimitives';

interface AdminUsersProps {
  db: AppDatabase;
  currentUserId: string;
  onUpdateUsers: (users: User[]) => void;
  onEnsureClass?: (className: string) => void;
  onImportFullDatabase: (nextDb: AppDatabase) => void;
  onResetDatabase: () => void;
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', title: string, description?: string) => void;
}

export const AdminUsers: React.FC<AdminUsersProps> = ({
  db,
  currentUserId,
  onUpdateUsers,
  onEnsureClass,
  onImportFullDatabase,
  onResetDatabase,
  onNotify,
}) => {
  const [roleTab, setRoleTab] = useState<'guru' | 'murid'>('guru');
  const [searchQuery, setSearchQuery] = useState('');
  const [classFilter, setClassFilter] = useState('semua');

  // Form Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [formName, setFormName] = useState('');
  const [formUsername, setFormUsername] = useState('');
  const [formPassword, setFormPassword] = useState('');
  const [formRole, setFormRole] = useState<UserRole>('guru');
  const [formIdentity, setFormIdentity] = useState('');
  const [formKelas, setFormKelas] = useState('X TKJ 1');
  const [formSubjectIds, setFormSubjectIds] = useState<string[]>([]);

  // Reset Password Modal
  const [resetUser, setResetUser] = useState<User | null>(null);
  const [newPasswordInput, setNewPasswordInput] = useState('');

  // Bulk CSV Import Modal
  const [csvModalOpen, setCsvModalOpen] = useState(false);
  const [csvText, setCsvText] = useState('');

  // Confirm Delete / Reset DB
  const [deleteTarget, setDeleteTarget] = useState<User | null>(null);
  const [confirmResetDb, setConfirmResetDb] = useState(false);

  const jsonInputRef = useRef<HTMLInputElement>(null);

  const students = db.users.filter((u) => u.role === 'murid');
  const allAvailableClasses = getAllAvailableClasses(db);
  const uniqueClasses = Array.from(
    new Set([
      ...allAvailableClasses,
      ...(students.map((s) => s.kelas).filter(Boolean) as string[]),
    ])
  );

  const filteredUsers = db.users.filter((u) => {
    if (u.role !== roleTab) return false;
    if (roleTab === 'murid' && classFilter !== 'semua' && u.kelas !== classFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        u.name.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        (u.identityNumber || '').toLowerCase().includes(q) ||
        (u.kelas || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const openCreateModal = (targetRole: 'guru' | 'murid') => {
    setEditingUser(null);
    setFormRole(targetRole);
    setFormName('');
    setFormUsername('');
    setFormPassword(targetRole === 'guru' ? 'guru123' : 'murid123');
    setFormIdentity('');
    setFormKelas('X TKJ 1');
    setFormSubjectIds(db.subjects[0] ? [db.subjects[0].id] : []);
    setModalOpen(true);
  };

  const openEditModal = (u: User) => {
    setEditingUser(u);
    setFormRole(u.role);
    setFormName(u.name);
    setFormUsername(u.username);
    setFormPassword(u.password);
    setFormIdentity(u.identityNumber || '');
    setFormKelas(u.kelas || 'X TKJ 1');
    setFormSubjectIds(u.subjectIds || []);
    setModalOpen(true);
  };

  const toggleSubjectId = (subjectId: string) => {
    setFormSubjectIds((prev) =>
      prev.includes(subjectId) ? prev.filter((id) => id !== subjectId) : [...prev, subjectId]
    );
  };

  const handleSaveUser = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUsername = formUsername.trim().toLowerCase();
    if (!formName.trim() || !cleanUsername || (!editingUser && !formPassword.trim())) {
      onNotify(
        'error',
        'Data belum lengkap',
        editingUser
          ? 'Nama lengkap dan username wajib diisi.'
          : 'Nama, username, dan kata sandi wajib diisi.'
      );
      return;
    }

    const duplicate = db.users.find(
      (u) => u.username.toLowerCase() === cleanUsername && u.id !== editingUser?.id
    );
    if (duplicate) {
      onNotify('error', 'Username sudah digunakan', `Username "${cleanUsername}" sudah terdaftar.`);
      return;
    }

    if (formRole === 'murid' && formKelas.trim() && onEnsureClass) {
      onEnsureClass(formKelas.trim());
    }

    if (editingUser) {
      const updated = db.users.map((u) =>
        u.id === editingUser.id
          ? {
              ...u,
              name: formName.trim(),
              username: cleanUsername,
              password: formPassword,
              role: formRole,
              identityNumber: formIdentity.trim() || undefined,
              kelas: formRole === 'murid' ? formKelas.trim() : undefined,
              subjectIds: formRole === 'guru' ? formSubjectIds : undefined,
            }
          : u
      );
      onUpdateUsers(updated);
      onNotify('success', 'Akun diperbarui', `${formName.trim()} berhasil disimpan.`);
    } else {
      const newUser: User = {
        id: generateId(formRole),
        name: formName.trim(),
        username: cleanUsername,
        password: formPassword,
        role: formRole,
        identityNumber: formIdentity.trim() || undefined,
        kelas: formRole === 'murid' ? formKelas.trim() : undefined,
        subjectIds: formRole === 'guru' ? formSubjectIds : undefined,
        createdAt: new Date().toISOString(),
      };
      onUpdateUsers([...db.users, newUser]);
      onNotify('success', 'Akun baru ditambahkan', `${newUser.name} siap digunakan untuk masuk.`);
    }
    setModalOpen(false);
  };

  const handleConfirmResetPassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetUser || !newPasswordInput.trim()) return;
    const updated = db.users.map((u) =>
      u.id === resetUser.id ? { ...u, password: newPasswordInput.trim() } : u
    );
    onUpdateUsers(updated);
    onNotify('success', 'Kata sandi direset', `Kata sandi baru untuk ${resetUser.name} telah aktif.`);
    setResetUser(null);
    setNewPasswordInput('');
  };

  const handleDeleteUser = () => {
    if (!deleteTarget) return;
    if (deleteTarget.id === currentUserId) {
      onNotify('error', 'Tidak dapat menghapus', 'Anda tidak dapat menghapus akun yang sedang aktif.');
      setDeleteTarget(null);
      return;
    }
    onUpdateUsers(db.users.filter((u) => u.id !== deleteTarget.id));
    onNotify('success', 'Akun dihapus', `${deleteTarget.name} telah dihapus dari daftar.`);
    setDeleteTarget(null);
  };

  // Parse CSV Preview
  const parseCsvRows = (raw: string) => {
    return raw
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line && !line.toLowerCase().startsWith('nama,'))
      .map((line) => {
        const parts = line.split(/[,;]/).map((p) => p.trim());
        const [name, username, password, roleRaw, extra, identityNumber] = parts;
        const role: UserRole = roleRaw?.toLowerCase() === 'guru' ? 'guru' : 'murid';
        return {
          name: name || '',
          username: (username || '').toLowerCase(),
          password: password || (role === 'guru' ? 'guru123' : 'murid123'),
          role,
          extra: extra || (role === 'murid' ? 'X TKJ 1' : ''),
          identityNumber: identityNumber || '',
        };
      })
      .filter((r) => r.name && r.username);
  };

  const parsedCsv = parseCsvRows(csvText);

  const handleConfirmCsvImport = () => {
    if (parsedCsv.length === 0) {
      onNotify('warning', 'Tidak ada baris valid', 'Pastikan format CSV sesuai contoh.');
      return;
    }

    const existingUsernames = new Set(db.users.map((u) => u.username.toLowerCase()));
    const toAdd: User[] = [];
    let skipped = 0;

    for (const row of parsedCsv) {
      if (existingUsernames.has(row.username)) {
        skipped++;
        continue;
      }
      existingUsernames.add(row.username);

      const subjectIds =
        row.role === 'guru'
          ? db.subjects
              .filter((s) =>
                row.extra
                  .toLowerCase()
                  .split('|')
                  .some((code) => s.code.toLowerCase() === code.trim() || s.name.toLowerCase().includes(code.trim()))
              )
              .map((s) => s.id)
          : undefined;

      toAdd.push({
        id: generateId(row.role),
        name: row.name,
        username: row.username,
        password: row.password,
        role: row.role,
        identityNumber: row.identityNumber || undefined,
        kelas: row.role === 'murid' ? row.extra : undefined,
        subjectIds,
        createdAt: new Date().toISOString(),
      });
    }

    if (toAdd.length > 0) {
      onUpdateUsers([...db.users, ...toAdd]);
    }
    onNotify(
      'success',
      `Impor massal selesai (${toAdd.length} akun)`,
      skipped > 0 ? `${skipped} akun dilewati karena username sudah ada.` : undefined
    );
    setCsvText('');
    setCsvModalOpen(false);
  };

  const handleImportJsonBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as AppDatabase;
        if (!parsed.users || !parsed.subjects || !parsed.packages) {
          throw new Error('Struktur berkas cadangan tidak valid.');
        }
        onImportFullDatabase(parsed);
        onNotify('success', 'Cadangan JSON dipulihkan', 'Seluruh data sekolah berhasil disinkronkan.');
      } catch {
        onNotify('error', 'Gagal mengimpor JSON', 'Pastikan berkas berasal dari ekspor cadangan aplikasi ini.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      {/* Top Toolbar: Tabs + Backup Sync Actions */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl w-fit">
          <button
            type="button"
            onClick={() => setRoleTab('guru')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              roleTab === 'guru' ? 'bg-white text-[#0f2942] shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Daftar Guru ({db.users.filter((u) => u.role === 'guru').length})
          </button>
          <button
            type="button"
            onClick={() => setRoleTab('murid')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              roleTab === 'murid' ? 'bg-white text-[#0f2942] shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Daftar Murid ({students.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setCsvModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl transition-colors whitespace-nowrap"
          >
            <FileSpreadsheet className="w-4 h-4 text-teal-600" />
            Impor Massal CSV
          </button>
          <button
            type="button"
            onClick={() =>
              downloadJsonFile(
                db,
                `cadangan-deep-assessment-smkn1sidayu-${new Date().toISOString().slice(0, 10)}.json`
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4 text-teal-600" />
            Ekspor Cadangan JSON
          </button>
          <button
            type="button"
            onClick={() => jsonInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl transition-colors whitespace-nowrap"
          >
            <Upload className="w-4 h-4 text-teal-600" />
            Impor Cadangan JSON
          </button>
          <input
            ref={jsonInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportJsonBackup}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => openCreateModal(roleTab)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0f2942] hover:bg-[#163a5c] rounded-xl transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Tambah {roleTab === 'guru' ? 'Guru' : 'Murid'}
          </button>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Cari nama, username, atau ${roleTab === 'guru' ? 'NIP' : 'NISN/kelas'}...`}
              className="w-full pl-9 pr-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600"
            />
          </div>

          <div className="flex items-center gap-2">
            {roleTab === 'murid' && (
              <select
                value={classFilter}
                onChange={(e) => setClassFilter(e.target.value)}
                aria-label="Filter Kelas"
                className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
              >
                <option value="semua">Semua Kelas</option>
                {uniqueClasses.map((kls) => (
                  <option key={kls} value={kls}>
                    {kls}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={() => setConfirmResetDb(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50 border border-rose-200 rounded-xl transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset Data Bawaan
            </button>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                <th className="py-3 px-5">Nama Lengkap</th>
                <th className="py-3 px-4">Username</th>
                <th className="py-3 px-4">{roleTab === 'guru' ? 'NIP' : 'NISN'}</th>
                <th className="py-3 px-4">{roleTab === 'guru' ? 'Mapel Diampu' : 'Kelas / Kompetensi'}</th>
                <th className="py-3 px-5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-xs text-slate-500">
                    Tidak ada akun {roleTab} yang sesuai dengan pencarian.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((u) => {
                  const assignedSubjectNames = (u.subjectIds || [])
                    .map((sid) => db.subjects.find((s) => s.id === sid)?.name)
                    .filter(Boolean)
                    .join(', ');
                  return (
                    <tr key={u.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-5 font-semibold text-slate-900">{u.name}</td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-700">{u.username}</td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-500 tabular-nums">
                        {u.identityNumber || '-'}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700">
                        {roleTab === 'guru'
                          ? assignedSubjectNames || 'Belum ditugaskan'
                          : u.kelas || '-'}
                      </td>
                      <td className="py-3 px-5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(u)}
                            title="Edit akun"
                            className="p-2 text-slate-500 hover:text-[#0f2942] hover:bg-slate-100 rounded-lg transition-colors"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setResetUser(u);
                              setNewPasswordInput(u.role === 'guru' ? 'guru123' : 'murid123');
                            }}
                            title="Reset kata sandi"
                            className="p-2 text-slate-500 hover:text-teal-700 hover:bg-teal-50 rounded-lg transition-colors"
                          >
                            <KeyRound className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(u)}
                            title="Hapus akun"
                            className="p-2 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit User Modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs"
        >
          <div className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {editingUser ? 'Ubah Data Pengguna' : `Tambah Akun ${formRole === 'guru' ? 'Guru' : 'Murid'}`}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveUser} className="p-6 space-y-4 overflow-y-auto">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Lengkap</label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="Contoh: Siti Aisyah atau Ahmad Fauzi, S.Pd."
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
                />
              </div>

              {editingUser && editingUser.role !== 'admin' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Peran Akun</label>
                  <select
                    value={formRole}
                    onChange={(e) => setFormRole(e.target.value as UserRole)}
                    className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
                  >
                    <option value="guru">Guru Mapel</option>
                    <option value="murid">Murid</option>
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Username</label>
                  <input
                    type="text"
                    required
                    value={formUsername}
                    onChange={(e) => setFormUsername(e.target.value)}
                    placeholder="tanpa spasi"
                    className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {editingUser ? 'Kata Sandi Baru (Opsional)' : 'Kata Sandi'}
                  </label>
                  <input
                    type="text"
                    required={!editingUser}
                    value={formPassword}
                    onChange={(e) => setFormPassword(e.target.value)}
                    placeholder={editingUser ? 'Kosongkan jika tidak diubah' : 'Masukkan kata sandi'}
                    className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {formRole === 'guru' ? 'NIP / Kode Guru (Opsional)' : 'NISN (Opsional)'}
                </label>
                <input
                  type="text"
                  value={formIdentity}
                  onChange={(e) => setFormIdentity(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
                />
              </div>

              {formRole === 'murid' && (
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Kelas & Kompetensi Keahlian
                  </label>
                  <select
                    value={allAvailableClasses.includes(formKelas) ? formKelas : '__custom__'}
                    onChange={(e) => {
                      if (e.target.value !== '__custom__') {
                        setFormKelas(e.target.value);
                      } else {
                        setFormKelas('');
                      }
                    }}
                    className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
                  >
                    {allAvailableClasses.map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                    <option value="__custom__">+ Ketik Kelas Baru...</option>
                  </select>
                  {!allAvailableClasses.includes(formKelas) && (
                    <input
                      type="text"
                      required
                      value={formKelas}
                      onChange={(e) => setFormKelas(e.target.value)}
                      placeholder="Ketik nama kelas baru, contoh: X TKJ 3"
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
                    />
                  )}
                </div>
              )}

              {formRole === 'guru' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-2">
                    Penugasan Mata Pelajaran Diampu
                  </label>
                  <div className="space-y-2 max-h-40 overflow-y-auto p-3 border border-slate-200 rounded-xl bg-slate-50">
                    {db.subjects.map((sub) => (
                      <label key={sub.id} className="flex items-center gap-2.5 text-sm cursor-pointer">
                        <input
                          type="checkbox"
                          checked={formSubjectIds.includes(sub.id)}
                          onChange={() => toggleSubjectId(sub.id)}
                          className="w-4 h-4 accent-teal-600 rounded"
                        />
                        <span className="text-slate-800">{sub.name}</span>
                        <span className="text-xs font-mono text-slate-400">({sub.code})</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-sm font-semibold text-white bg-[#0f2942] hover:bg-[#163a5c] rounded-xl"
                >
                  Simpan Akun
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reset Password Modal */}
      {resetUser && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs"
        >
          <form
            onSubmit={handleConfirmResetPassword}
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-xl p-6 space-y-4"
          >
            <h3 className="text-base font-bold text-slate-900">Reset Kata Sandi</h3>
            <p className="text-xs text-slate-600">
              Tetapkan kata sandi baru untuk akun <strong>{resetUser.name}</strong> ({resetUser.username}).
            </p>
            <input
              type="text"
              required
              value={newPasswordInput}
              onChange={(e) => setNewPasswordInput(e.target.value)}
              className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setResetUser(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-xl"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl"
              >
                Simpan Sandi Baru
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Bulk CSV Import Modal */}
      {csvModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs"
        >
          <div className="w-full max-w-2xl bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">Impor Pengguna Massal (CSV / Teks)</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Format per baris: Nama, Username, Sandi, Peran (guru/murid), Kelas atau Kode Mapel, NISN/NIP
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCsvModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 overflow-y-auto">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700">Tempel Data Baris CSV</span>
                <button
                  type="button"
                  onClick={() =>
                    setCsvText(
                      `Nama,Username,Sandi,Peran,Kelas/KodeMapel,NISN/NIP\nDewi Lestari,murid.dewi,murid123,murid,X TKJ 2,0084512910\nFajar Ramadhan,murid.fajar,murid123,murid,X APHPI 1,0084512911\nBudi Santoso S.Kom.,guru.budi,guru123,guru,INF-KKA|DD-TJKT,198901012019031005`
                    )
                  }
                  className="text-xs font-semibold text-teal-700 hover:text-teal-800"
                >
                  Isi Contoh Template
                </button>
              </div>

              <textarea
                rows={6}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                placeholder="Dewi Lestari,murid.dewi,murid123,murid,X TKJ 2,0084512910"
                className="w-full p-3 text-xs font-mono border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
              />

              {parsedCsv.length > 0 && (
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700">
                    Pratinjau ({parsedCsv.length} baris siap diimpor)
                  </div>
                  <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 text-xs">
                    {parsedCsv.map((r, idx) => (
                      <div key={idx} className="px-3.5 py-2 flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900">{r.name}</span>
                        <span className="font-mono text-slate-600">
                          {r.username} · {r.role} · {r.extra}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setCsvModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-xl"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmCsvImport}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0f2942] hover:bg-[#163a5c] rounded-xl"
              >
                Impor {parsedCsv.length} Pengguna
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Hapus Akun Pengguna"
        description={`Apakah Anda yakin ingin menghapus akun ${deleteTarget?.name || ''}? Tindakan ini tidak dapat dibatalkan.`}
        confirmLabel="Hapus Akun"
        variant="danger"
        onConfirm={handleDeleteUser}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmModal
        open={confirmResetDb}
        title="Pulihkan Data Bawaan Awal?"
        description="Seluruh perubahan pengguna, paket soal, dan hasil murid di peramban ini akan dikembalikan ke data awal SMKN 1 Sidayu Gresik."
        confirmLabel="Ya, Reset Data"
        variant="danger"
        onConfirm={() => {
          onResetDatabase();
          setConfirmResetDb(false);
        }}
        onCancel={() => setConfirmResetDb(false)}
      />
    </div>
  );
};
