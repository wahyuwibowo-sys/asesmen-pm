import React, { useEffect, useRef, useState } from 'react';
import { BookOpen, Edit3, GraduationCap, ImagePlus, ListChecks, Plus, RotateCcw, Save, Trash2, X } from 'lucide-react';
import {
  generateId,
  getAllAvailableClasses,
  STANDARD_SMK_SUBJECTS,
  StandardSubjectPreset,
} from '../../data/seedData';
import { AppDatabase, SchoolSettings, Subject } from '../../types';
import { SchoolLogo } from '../SchoolLogo';
import { ConfirmModal } from '../UiPrimitives';

interface AdminSettingsProps {
  db: AppDatabase;
  onUpdateSubjects: (subjects: Subject[]) => void;
  onUpdateClasses?: (classes: string[]) => void;
  onUpdateSchool: (school: SchoolSettings) => void;
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', title: string, description?: string) => void;
}

export const AdminSettings: React.FC<AdminSettingsProps> = ({
  db,
  onUpdateSubjects,
  onUpdateClasses,
  onUpdateSchool,
  onNotify,
}) => {
  // School Form State
  const [schoolForm, setSchoolForm] = useState<SchoolSettings>({ ...db.school });
  useEffect(() => {
    setSchoolForm({ ...db.school });
  }, [db.school]);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const [newClassInput, setNewClassInput] = useState('');
  const availableClasses = getAllAvailableClasses(db);

  // Subject Modal State
  const [subModalOpen, setSubModalOpen] = useState(false);
  const [subInputMode, setSubInputMode] = useState<'auto' | 'manual'>('auto');
  const [selectedPresetCode, setSelectedPresetCode] = useState<string>(STANDARD_SMK_SUBJECTS[0].code);
  const [editingSub, setEditingSub] = useState<Subject | null>(null);
  const [subCode, setSubCode] = useState('');
  const [subName, setSubName] = useState('');
  const [subKelompok, setSubKelompok] = useState('Umum');
  const [subDesc, setSubDesc] = useState('');
  const [deleteSubTarget, setDeleteSubTarget] = useState<Subject | null>(null);

  const handleSaveSchool = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateSchool(schoolForm);
    onNotify('success', 'Profil sekolah disimpan', 'Identitas sekolah berhasil diperbarui.');
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onNotify('error', 'Format berkas tidak sesuai', 'Pilih gambar PNG atau JPG.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 256;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/png');
        const nextSchool = { ...schoolForm, customLogoDataUrl: dataUrl };
        setSchoolForm(nextSchool);
        onUpdateSchool(nextSchool);
        onNotify('success', 'Logo sekolah diperbarui', 'Logo kustom telah disimpan di penyimpanan lokal.');
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleRestoreDefaultLogo = () => {
    const nextSchool = { ...schoolForm, customLogoDataUrl: null };
    setSchoolForm(nextSchool);
    onUpdateSchool(nextSchool);
    onNotify('info', 'Logo dikembalikan', 'Menggunakan logo resmi bawaan SMKN 1 Sidayu Gresik.');
  };

  const applyPreset = (preset: StandardSubjectPreset) => {
    setSelectedPresetCode(preset.code);
    setSubCode(preset.code);
    setSubName(preset.name);
    setSubKelompok(preset.kelompok);
    setSubDesc(preset.description);
  };

  const openSubModal = (sub?: Subject) => {
    if (sub) {
      setEditingSub(sub);
      setSubInputMode('manual');
      setSubCode(sub.code);
      setSubName(sub.name);
      setSubKelompok(sub.kelompok);
      setSubDesc(sub.description);
    } else {
      setEditingSub(null);
      setSubInputMode('auto');
      // Pick first preset not yet added, or first preset
      const firstUnused =
        STANDARD_SMK_SUBJECTS.find(
          (p) => !db.subjects.some((s) => s.name.toLowerCase() === p.name.toLowerCase())
        ) || STANDARD_SMK_SUBJECTS[0];
      applyPreset(firstUnused);
    }
    setSubModalOpen(true);
  };

  const handleLoadAllStandardSubjects = () => {
    const existingNames = new Set(db.subjects.map((s) => s.name.toLowerCase()));
    const existingCodes = new Set(db.subjects.map((s) => s.code.toUpperCase()));
    const additions: Subject[] = [];

    for (const preset of STANDARD_SMK_SUBJECTS) {
      if (existingNames.has(preset.name.toLowerCase()) || existingCodes.has(preset.code.toUpperCase())) {
        continue;
      }
      additions.push({
        id: generateId('sub'),
        code: preset.code,
        name: preset.name,
        kelompok: preset.kelompok,
        description: preset.description,
      });
    }

    if (additions.length === 0) {
      onNotify('info', 'Seluruh 17 mapel baku sudah terdaftar', 'Tidak ada mata pelajaran baru yang ditambahkan.');
      return;
    }

    onUpdateSubjects([...db.subjects, ...additions]);
    onNotify(
      'success',
      `${additions.length} mata pelajaran baku SMK ditambahkan`,
      'Daftar mata pelajaran kini siap digunakan oleh guru.'
    );
  };

  const handleSaveSubject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subCode.trim() || !subName.trim()) {
      onNotify('error', 'Data belum lengkap', 'Kode dan nama mata pelajaran wajib diisi.');
      return;
    }

    if (editingSub) {
      onUpdateSubjects(
        db.subjects.map((s) =>
          s.id === editingSub.id
            ? {
                ...s,
                code: subCode.trim().toUpperCase(),
                name: subName.trim(),
                kelompok: subKelompok.trim() || 'Umum',
                description: subDesc.trim(),
              }
            : s
        )
      );
      onNotify('success', 'Mata pelajaran diperbarui', subName.trim());
    } else {
      const next: Subject = {
        id: generateId('sub'),
        code: subCode.trim().toUpperCase(),
        name: subName.trim(),
        kelompok: subKelompok.trim() || 'Umum',
        description: subDesc.trim(),
      };
      onUpdateSubjects([...db.subjects, next]);
      onNotify('success', 'Mata pelajaran ditambahkan', next.name);
    }
    setSubModalOpen(false);
  };

  const handleDeleteSubject = () => {
    if (!deleteSubTarget) return;
    onUpdateSubjects(db.subjects.filter((s) => s.id !== deleteSubTarget.id));
    onNotify('success', 'Mata pelajaran dihapus', deleteSubTarget.name);
    setDeleteSubTarget(null);
  };

  const handleAddClass = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newClassInput.trim();
    if (!clean || !onUpdateClasses) return;
    if (availableClasses.some((c) => c.toLowerCase() === clean.toLowerCase())) {
      onNotify('warning', 'Kelas sudah tersedia', `Kelas "${clean}" sudah ada di daftar.`);
      return;
    }
    onUpdateClasses([...availableClasses, clean]);
    setNewClassInput('');
    onNotify('success', 'Kelas ditambahkan', `${clean} kini tersedia untuk Guru dan Murid.`);
  };

  const handleRemoveClass = (cls: string) => {
    if (!onUpdateClasses) return;
    onUpdateClasses(availableClasses.filter((c) => c !== cls));
    onNotify('info', 'Kelas dihapus dari daftar', cls);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left: School Identity & Logo Upload */}
      <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 h-fit">
        <h2 className="text-base font-bold text-slate-900">Identitas & Logo Sekolah</h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Tampil pada portal masuk, bilah navigasi, dan kop laporan cetak.
        </p>

        <div className="mt-5 p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center gap-4">
          <div className="p-2 bg-white rounded-xl border border-slate-200 shrink-0">
            <SchoolLogo
              customLogoDataUrl={schoolForm.customLogoDataUrl}
              schoolName={schoolForm.schoolName}
              size="lg"
            />
          </div>
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => logoInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0f2942] hover:bg-[#163a5c] rounded-lg transition-colors"
              >
                <ImagePlus className="w-3.5 h-3.5" />
                Unggah Logo PNG/JPG
              </button>
              {schoolForm.customLogoDataUrl && (
                <button
                  type="button"
                  onClick={handleRestoreDefaultLogo}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Logo Bawaan
                </button>
              )}
            </div>
            <p className="text-[11px] text-slate-500">
              {schoolForm.customLogoDataUrl
                ? 'Menggunakan logo kustom tersimpan.'
                : 'Menggunakan logo resmi bawaan SMKN 1 Sidayu Gresik.'}
            </p>
            <input
              ref={logoInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleLogoUpload}
              className="hidden"
            />
          </div>
        </div>

        <form onSubmit={handleSaveSchool} className="mt-5 space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Sekolah</label>
            <input
              type="text"
              required
              value={schoolForm.schoolName}
              onChange={(e) => setSchoolForm({ ...schoolForm, schoolName: e.target.value })}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Tahun Pelajaran</label>
              <input
                type="text"
                required
                value={schoolForm.academicYear}
                onChange={(e) => setSchoolForm({ ...schoolForm, academicYear: e.target.value })}
                className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Semester</label>
              <select
                value={schoolForm.semester}
                onChange={(e) =>
                  setSchoolForm({ ...schoolForm, semester: e.target.value as 'Ganjil' | 'Genap' })
                }
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:border-teal-600"
              >
                <option value="Ganjil">Ganjil</option>
                <option value="Genap">Genap</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Kepala Sekolah</label>
            <input
              type="text"
              required
              value={schoolForm.principalName}
              onChange={(e) => setSchoolForm({ ...schoolForm, principalName: e.target.value })}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">NIP Kepala Sekolah</label>
            <input
              type="text"
              value={schoolForm.principalNip}
              onChange={(e) => setSchoolForm({ ...schoolForm, principalNip: e.target.value })}
              className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Alamat Sekolah</label>
            <textarea
              rows={2}
              value={schoolForm.address}
              onChange={(e) => setSchoolForm({ ...schoolForm, address: e.target.value })}
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
            />
          </div>
          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl transition-colors"
          >
            <Save className="w-4 h-4" />
            Simpan Pengaturan Sekolah
          </button>
        </form>

        {/* Rombel / Kelas Sekolah */}
        {onUpdateClasses && (
          <div className="mt-6 pt-6 border-t border-slate-200 space-y-3">
            <div className="flex items-center gap-2">
              <GraduationCap className="w-4 h-4 text-teal-600 shrink-0" />
              <h3 className="text-sm font-bold text-slate-900">
                Daftar Kelas / Rombel ({availableClasses.length})
              </h3>
            </div>
            <p className="text-xs text-slate-500">
              Tersedia langsung di menu Guru dan pendaftaran akun Murid.
            </p>
            <form onSubmit={handleAddClass} className="flex items-center gap-2">
              <input
                type="text"
                value={newClassInput}
                onChange={(e) => setNewClassInput(e.target.value)}
                placeholder="Tambah kelas baru (mis. X TKJ 3)"
                className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-white bg-[#0f2942] hover:bg-[#163a5c] rounded-xl shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Tambah
              </button>
            </form>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {availableClasses.map((cls) => (
                <span
                  key={cls}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg"
                >
                  {cls}
                  <button
                    type="button"
                    onClick={() => handleRemoveClass(cls)}
                    title={`Hapus kelas ${cls}`}
                    className="text-slate-400 hover:text-rose-600"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Right: Subjects Management */}
      <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 overflow-hidden h-fit">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-5 h-5 text-teal-600 shrink-0" />
            <div>
              <h2 className="text-base font-bold text-slate-900">Daftar Mata Pelajaran</h2>
              <p className="text-xs text-slate-500">
                Kelola mata pelajaran baku SMK maupun mata pelajaran kustom di {db.school.schoolName}.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleLoadAllStandardSubjects}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-xl transition-colors whitespace-nowrap"
            >
              <ListChecks className="w-4 h-4" />
              Muat 17 Mapel Baku
            </button>
            <button
              type="button"
              onClick={() => openSubModal()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0f2942] hover:bg-[#163a5c] rounded-xl transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Tambah Mapel
            </button>
          </div>
        </div>

        <div className="divide-y divide-slate-100">
          {db.subjects.length === 0 ? (
            <p className="p-8 text-center text-xs text-slate-500">Belum ada mata pelajaran terdaftar.</p>
          ) : (
            db.subjects.map((sub) => (
              <div key={sub.id} className="p-5 flex items-start justify-between gap-4 hover:bg-slate-50/70">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span className="font-mono font-semibold text-teal-700">{sub.code}</span>
                    <span>·</span>
                    <span>{sub.kelompok}</span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 mt-1">{sub.name}</h3>
                  {sub.description && (
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">{sub.description}</p>
                  )}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openSubModal(sub)}
                    title="Ubah mata pelajaran"
                    className="p-2 text-slate-500 hover:text-[#0f2942] hover:bg-slate-100 rounded-lg"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteSubTarget(sub)}
                    title="Hapus mata pelajaran"
                    className="p-2 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Add/Edit Subject Modal */}
      {subModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs"
        >
          <div className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {editingSub ? 'Ubah Mata Pelajaran' : 'Tambah Mata Pelajaran'}
              </h3>
              <button
                type="button"
                onClick={() => setSubModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveSubject} className="p-6 space-y-4 overflow-y-auto">
              {/* Auto Pilihan vs Ketik Manual Switcher */}
              {!editingSub && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Metode Input Mata Pelajaran
                  </label>
                  <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl">
                    <button
                      type="button"
                      onClick={() => {
                        setSubInputMode('auto');
                        const preset =
                          STANDARD_SMK_SUBJECTS.find((p) => p.code === selectedPresetCode) ||
                          STANDARD_SMK_SUBJECTS[0];
                        applyPreset(preset);
                      }}
                      className={`py-2 px-3 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                        subInputMode === 'auto'
                          ? 'bg-white text-[#0f2942] shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Auto Pilihan (Mapel Baku SMK)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSubInputMode('manual');
                        setSubCode('');
                        setSubName('');
                        setSubKelompok('Kejuruan');
                        setSubDesc('');
                      }}
                      className={`py-2 px-3 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                        subInputMode === 'manual'
                          ? 'bg-white text-[#0f2942] shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Ketik Mapel Baru
                    </button>
                  </div>
                </div>
              )}

              {!editingSub && subInputMode === 'auto' && (
                <div>
                  <label htmlFor="preset-mapel-select" className="block text-xs font-semibold text-slate-700 mb-1">
                    Pilih dari Daftar Mata Pelajaran SMK
                  </label>
                  <select
                    id="preset-mapel-select"
                    value={selectedPresetCode}
                    onChange={(e) => {
                      const found = STANDARD_SMK_SUBJECTS.find((p) => p.code === e.target.value);
                      if (found) applyPreset(found);
                    }}
                    className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600 font-medium"
                  >
                    {STANDARD_SMK_SUBJECTS.map((p) => {
                      const alreadyExists = db.subjects.some(
                        (s) => s.name.toLowerCase() === p.name.toLowerCase()
                      );
                      return (
                        <option key={p.code} value={p.code}>
                          {p.name} ({p.kelompok}){alreadyExists ? ' — Sudah Ada' : ''}
                        </option>
                      );
                    })}
                  </select>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Kolom di bawah terisi otomatis dan masih dapat disesuaikan (misal menambah nama jurusan).
                  </p>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Kode Mapel</label>
                  <input
                    type="text"
                    required
                    value={subCode}
                    onChange={(e) => setSubCode(e.target.value)}
                    placeholder="Contoh: KKA"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Kelompok / Fase</label>
                  <input
                    type="text"
                    required
                    list="kelompok-mapel-list"
                    value={subKelompok}
                    onChange={(e) => setSubKelompok(e.target.value)}
                    placeholder="Umum / Kejuruan"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
                  />
                  <datalist id="kelompok-mapel-list">
                    <option value="Umum" />
                    <option value="Kejuruan" />
                    <option value="Muatan Lokal" />
                    <option value="Pilihan" />
                    <option value="Pilihan & Kejuruan" />
                    <option value="Layanan Konseling" />
                  </datalist>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Nama Mata Pelajaran</label>
                <input
                  type="text"
                  required
                  value={subName}
                  onChange={(e) => setSubName(e.target.value)}
                  placeholder="Ketik nama mata pelajaran..."
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Deskripsi Singkat</label>
                <textarea
                  rows={3}
                  value={subDesc}
                  onChange={(e) => setSubDesc(e.target.value)}
                  placeholder="Capaian umum atau fokus asesmen mata pelajaran..."
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSubModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-xl"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0f2942] hover:bg-[#163a5c] rounded-xl"
                >
                  Simpan Mapel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteSubTarget)}
        title="Hapus Mata Pelajaran"
        description={`Hapus mata pelajaran "${deleteSubTarget?.name || ''}"? Paket asesmen yang terkait tidak akan muncul di beranda.`}
        confirmLabel="Hapus Mapel"
        variant="danger"
        onConfirm={handleDeleteSubject}
        onCancel={() => setDeleteSubTarget(null)}
      />
    </div>
  );
};
