import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  BookOpen,
  Clock,
  Copy,
  Download,
  Edit3,
  FileCode2,
  FilePlus2,
  GraduationCap,
  KeyRound,
  Layers,
  LayoutGrid,
  List,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import {
  generateId,
  generateToken,
  getAllAvailableClasses,
  getTeamColorClass,
  getTeamMonogram,
  isPackageTargetForStudent,
  STANDARD_SMK_SUBJECTS,
} from '../../data/seedData';
import { AppDatabase, AssessmentPackage, Subject, User } from '../../types';
import { downloadStandaloneAssessmentHtml } from '../../utils/standaloneExport';
import { downloadJsonFile } from '../../utils/storage';
import { ConfirmModal } from '../UiPrimitives';

interface GuruDashboardProps {
  db: AppDatabase;
  teacher: User;
  onSavePackage: (pkg: AssessmentPackage) => void;
  onDeletePackage: (pkgId: string) => void;
  onEnsureSubject: (payload: {
    existingId?: string;
    presetCode?: string;
    manualName?: string;
    manualCode?: string;
    manualKelompok?: string;
  }) => string;
  onEnsureClass?: (className: string) => void;
  onOpenEditor: (pkgId: string) => void;
  onOpenInputSoal?: (
    pkgId?: string,
    preset?: { subjectId?: string; kelasTarget?: string },
    mode?: 'form' | 'bulk' | 'ai'
  ) => void;
  onOpenMonitoring: (pkgId: string, kelasFilter?: string) => void;
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', title: string, description?: string) => void;
}

interface TeacherClassTeam {
  key: string;
  kelasTarget: string;
  subjectId: string;
  subject?: Subject;
  subjectName: string;
  packages: AssessmentPackage[];
  students: User[];
  completedAttempts: number;
}

type GuruChannel = 'paket' | 'anggota' | 'nilai';

export const GuruDashboard: React.FC<GuruDashboardProps> = ({
  db,
  teacher,
  onSavePackage,
  onDeletePackage,
  onEnsureSubject,
  onEnsureClass,
  onOpenEditor,
  onOpenInputSoal,
  onOpenMonitoring,
  onNotify,
}) => {
  const assignedSubjects =
    teacher.subjectIds && teacher.subjectIds.length > 0
      ? db.subjects.filter((s) => teacher.subjectIds?.includes(s.id))
      : db.subjects;

  const allClasses = useMemo(() => getAllAvailableClasses(db), [db]);

  const myPackages = useMemo(
    () => db.packages.filter((p) => p.teacherId === teacher.id),
    [db.packages, teacher.id]
  );

  // Subjects created in packages by this teacher + assigned subjects
  const myUsedSubjectIds = new Set([
    ...assignedSubjects.map((s) => s.id),
    ...myPackages.map((p) => p.subjectId),
  ]);
  const filterSubjects = db.subjects.filter((s) => myUsedSubjectIds.has(s.id));

  // View & Filter States
  const [viewMode, setViewMode] = useState<'kelas' | 'paket'>('kelas');
  const [selectedTeamKey, setSelectedTeamKey] = useState<string | null>(null);
  const [activeChannel, setActiveChannel] = useState<GuruChannel>('paket');
  const [selectedSubjectFilter, setSelectedSubjectFilter] = useState('semua');
  const [selectedClassFilter, setSelectedClassFilter] = useState('semua');
  const [searchQuery, setSearchQuery] = useState('');

  // Create/Edit Meta Modal
  const [metaModalOpen, setMetaModalOpen] = useState(false);
  const [editingPkg, setEditingPkg] = useState<AssessmentPackage | null>(null);
  const [subjectInputMode, setSubjectInputMode] = useState<'auto' | 'manual'>('auto');
  const [selectedSubjectValue, setSelectedSubjectValue] = useState<string>('');
  const [manualSubjectName, setManualSubjectName] = useState('');
  const [manualSubjectCode, setManualSubjectCode] = useState('');
  const [manualSubjectKelompok, setManualSubjectKelompok] = useState('Kejuruan');

  const [classInputMode, setClassInputMode] = useState<'select' | 'manual'>('select');
  const [kelasTarget, setKelasTarget] = useState(allClasses[0] || 'X TKJ 1');
  const [manualKelasTarget, setManualKelasTarget] = useState('');

  const [starterTemplate, setStarterTemplate] = useState<'siap_edit' | 'kosong'>('siap_edit');
  const [topic, setTopic] = useState('');
  const [learningObjectives, setLearningObjectives] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [token, setToken] = useState(generateToken());
  const [status, setStatus] = useState<'aktif' | 'draf'>('aktif');

  const [deleteTarget, setDeleteTarget] = useState<AssessmentPackage | null>(null);
  const importPkgRef = useRef<HTMLInputElement>(null);

  const allStudents = useMemo(() => db.users.filter((u) => u.role === 'murid'), [db.users]);

  // Build Microsoft Teams-like Class Rooms grouped by (kelasTarget + subjectId)
  const teacherTeams = useMemo<TeacherClassTeam[]>(() => {
    const map = new Map<string, TeacherClassTeam>();
    for (const pkg of myPackages) {
      const key = `${pkg.kelasTarget}::${pkg.subjectId}`;
      const existing = map.get(key);
      if (existing) {
        existing.packages.push(pkg);
      } else {
        const subject = db.subjects.find((s) => s.id === pkg.subjectId);
        const students = allStudents.filter((st) => isPackageTargetForStudent(pkg, st.kelas));
        map.set(key, {
          key,
          kelasTarget: pkg.kelasTarget,
          subjectId: pkg.subjectId,
          subject,
          subjectName: subject?.name || 'Mata Pelajaran',
          packages: [pkg],
          students,
          completedAttempts: 0,
        });
      }
    }

    for (const team of map.values()) {
      const pkgIds = new Set(team.packages.map((p) => p.id));
      team.completedAttempts = db.attempts.filter(
        (a) => pkgIds.has(a.packageId) && Boolean(a.stage3?.completedAt)
      ).length;
    }

    return Array.from(map.values()).sort((a, b) => {
      const clsCmp = a.kelasTarget.localeCompare(b.kelasTarget, 'id');
      return clsCmp !== 0 ? clsCmp : a.subjectName.localeCompare(b.subjectName, 'id');
    });
  }, [myPackages, db.subjects, db.attempts, allStudents]);

  const activeTeam = selectedTeamKey
    ? teacherTeams.find((t) => t.key === selectedTeamKey) || null
    : null;

  const visibleTeams = teacherTeams.filter((team) => {
    if (selectedSubjectFilter !== 'semua' && team.subjectId !== selectedSubjectFilter) return false;
    if (selectedClassFilter !== 'semua' && team.kelasTarget !== selectedClassFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        team.kelasTarget.toLowerCase().includes(q) ||
        team.subjectName.toLowerCase().includes(q) ||
        team.packages.some((p) => p.topic.toLowerCase().includes(q))
      );
    }
    return true;
  });

  const visiblePackages = myPackages.filter((p) => {
    if (selectedSubjectFilter !== 'semua' && p.subjectId !== selectedSubjectFilter) return false;
    if (selectedClassFilter !== 'semua' && p.kelasTarget !== selectedClassFilter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const subjName = db.subjects.find((s) => s.id === p.subjectId)?.name || '';
      return (
        p.topic.toLowerCase().includes(q) ||
        p.kelasTarget.toLowerCase().includes(q) ||
        subjName.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const totalAttemptsOnMine = db.attempts.filter((a) =>
    myPackages.some((p) => p.id === a.packageId && a.stage3?.completedAt)
  ).length;

  const openCreateModal = (preset?: { subjectId?: string; kelasTarget?: string }) => {
    setEditingPkg(null);
    setSubjectInputMode('auto');
    const firstId = preset?.subjectId || assignedSubjects[0]?.id || db.subjects[0]?.id;
    setSelectedSubjectValue(firstId ? `db:${firstId}` : `preset:${STANDARD_SMK_SUBJECTS[0].code}`);
    setManualSubjectName('');
    setManualSubjectCode('');
    setManualSubjectKelompok('Kejuruan');

    const targetCls = preset?.kelasTarget || allClasses[0] || 'X TKJ 1';
    const isStandardOption =
      allClasses.includes(targetCls) ||
      ['Semua Kelas X', 'Semua Kelas XI', 'Semua Kelas XII', 'Semua Kelas'].includes(targetCls);
    setClassInputMode(isStandardOption ? 'select' : 'manual');
    setKelasTarget(isStandardOption ? targetCls : allClasses[0] || 'X TKJ 1');
    setManualKelasTarget(isStandardOption ? '' : targetCls);

    setStarterTemplate('siap_edit');
    setTopic('');
    setLearningObjectives('');
    setDurationMinutes(30);
    setToken(generateToken());
    setStatus('aktif');
    setMetaModalOpen(true);
  };

  const openEditMetaModal = (pkg: AssessmentPackage) => {
    setEditingPkg(pkg);
    setSubjectInputMode('auto');
    setSelectedSubjectValue(`db:${pkg.subjectId}`);
    setManualSubjectName('');
    setManualSubjectCode('');
    setManualSubjectKelompok('Kejuruan');

    const isStandardOption =
      allClasses.includes(pkg.kelasTarget) ||
      ['Semua Kelas X', 'Semua Kelas XI', 'Semua Kelas XII', 'Semua Kelas'].includes(pkg.kelasTarget);
    setClassInputMode(isStandardOption ? 'select' : 'manual');
    setKelasTarget(isStandardOption ? pkg.kelasTarget : allClasses[0] || 'X TKJ 1');
    setManualKelasTarget(isStandardOption ? '' : pkg.kelasTarget);

    setTopic(pkg.topic);
    setLearningObjectives(pkg.learningObjectives);
    setDurationMinutes(pkg.durationMinutes);
    setToken(pkg.token);
    setStatus(pkg.status);
    setMetaModalOpen(true);
  };

  const resolveSubjectNameForScaffold = (): string => {
    if (subjectInputMode === 'manual') return manualSubjectName.trim() || 'Mata Pelajaran';
    if (selectedSubjectValue.startsWith('db:')) {
      const id = selectedSubjectValue.slice(3);
      return db.subjects.find((s) => s.id === id)?.name || 'Mata Pelajaran';
    }
    if (selectedSubjectValue.startsWith('preset:')) {
      const code = selectedSubjectValue.slice(7);
      return STANDARD_SMK_SUBJECTS.find((p) => p.code === code)?.name || 'Mata Pelajaran';
    }
    return 'Mata Pelajaran';
  };

  const handleSaveMeta = (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim()) return;

    const finalKelas = (classInputMode === 'manual' ? manualKelasTarget : kelasTarget).trim();
    if (!finalKelas) {
      onNotify('error', 'Kelas belum dipilih', 'Pilih kelas dari daftar atau ketik nama kelas baru.');
      return;
    }

    if (subjectInputMode === 'manual' && !manualSubjectName.trim()) {
      onNotify('error', 'Nama mata pelajaran kosong', 'Ketik nama mata pelajaran atau pilih mode Auto Pilihan.');
      return;
    }

    let resolvedSubjectId = '';
    if (subjectInputMode === 'manual') {
      resolvedSubjectId = onEnsureSubject({
        manualName: manualSubjectName.trim(),
        manualCode: manualSubjectCode.trim() || undefined,
        manualKelompok: manualSubjectKelompok.trim() || 'Kejuruan',
      });
    } else if (selectedSubjectValue.startsWith('db:')) {
      resolvedSubjectId = selectedSubjectValue.slice(3);
    } else if (selectedSubjectValue.startsWith('preset:')) {
      resolvedSubjectId = onEnsureSubject({
        presetCode: selectedSubjectValue.slice(7),
      });
    }

    if (!resolvedSubjectId) return;

    if (classInputMode === 'manual' && onEnsureClass && !finalKelas.toLowerCase().includes('semua')) {
      onEnsureClass(finalKelas);
    }

    const now = new Date().toISOString();
    if (editingPkg) {
      onSavePackage({
        ...editingPkg,
        subjectId: resolvedSubjectId,
        kelasTarget: finalKelas,
        topic: topic.trim(),
        learningObjectives: learningObjectives.trim(),
        durationMinutes: Math.max(5, Number(durationMinutes) || 30),
        token: token.trim().toUpperCase() || generateToken(),
        status,
        updatedAt: now,
      });
      onNotify('success', 'Identitas paket diperbarui', topic.trim());
    } else {
      const mapelLabel = resolveSubjectNameForScaffold();
      const useScaffold = starterTemplate === 'siap_edit';

      const freshPkg: AssessmentPackage = {
        id: generateId('pkg'),
        subjectId: resolvedSubjectId,
        teacherId: teacher.id,
        kelasTarget: finalKelas,
        topic: topic.trim(),
        learningObjectives:
          learningObjectives.trim() ||
          `Murid mampu memahami konsep inti ${topic.trim()} pada mata pelajaran ${mapelLabel} serta menerapkannya dalam studi kasus nyata.`,
        durationMinutes: Math.max(5, Number(durationMinutes) || 30),
        token: token.trim().toUpperCase() || generateToken(),
        status,
        createdAt: now,
        updatedAt: now,
        initialQuestions: useScaffold
          ? [
              {
                id: generateId('iq'),
                prompt: `Seberapa familiar Anda dengan konsep dasar materi "${topic.trim()}" pada ${mapelLabel}?`,
                options: [
                  { id: generateId('opt'), text: 'Belum pernah mempelajari konsep ini sebelumnya', score: 1 },
                  { id: generateId('opt'), text: 'Sudah mengenal istilah dasar namun perlu bimbingan penerapan', score: 2 },
                  { id: generateId('opt'), text: 'Sudah memahami dan siap menyelesaikan studi kasus lanjutan', score: 3 },
                ],
              },
              {
                id: generateId('iq'),
                prompt: `Ketika diberikan permasalahan kontekstual terkait "${topic.trim()}", langkah awal apa yang paling Anda kuasai?`,
                options: [
                  { id: generateId('opt'), text: 'Masih membutuhkan contoh langkah kerja dari guru', score: 1 },
                  { id: generateId('opt'), text: 'Dapat mengidentifikasi bagian masalah tetapi belum lengkap', score: 2 },
                  { id: generateId('opt'), text: 'Mampu memetakan masalah dan merancang langkah penyelesaian mandiri', score: 3 },
                ],
              },
            ]
          : [],
        readinessRule: {
          dasarMaxPercent: 50,
          menengahMaxPercent: 80,
          dasarFeedback:
            'Kesiapan Awal Tingkat Dasar: Pelajari kembali konsep inti materi sebelum melanjutkan ke studi kasus.',
          menengahFeedback:
            'Kesiapan Awal Tingkat Menengah: Pemahaman dasar sudah baik, perkuat analisis pada studi kasus kontekstual.',
          lanjutFeedback:
            'Kesiapan Awal Tingkat Lanjut: Siap mengeksplorasi studi kasus mendalam dan menyusun solusi mandiri.',
        },
        formative: {
          caseTitle: `Studi Kasus: ${topic.trim()}`,
          caseScenario: useScaffold
            ? `Pada kegiatan praktik ${mapelLabel} untuk kelas ${finalKelas}, tim menghadapi tantangan penerapan materi "${topic.trim()}" di lingkungan kerja nyata SMKN 1 Sidayu Gresik.`
            : '',
          casePrompt: useScaffold
            ? `Analisislah permasalahan di atas menggunakan konsep "${topic.trim()}" dan jelaskan langkah solusi yang paling efektif!`
            : '',
          checklistItems: [
            { id: generateId('chk'), text: `Saya memahami konsep utama pada materi ${topic.trim()}.` },
            { id: generateId('chk'), text: 'Saya mampu menerapkan konsep untuk memecahkan studi kasus.' },
            { id: generateId('chk'), text: 'Saya telah memeriksa ketelitian langkah penyelesaian saya.' },
          ],
          reflectionQuestions: [
            {
              id: generateId('ref'),
              question: 'Bagian mana yang paling menantang dan bagaimana strategi Anda mengatasinya?',
            },
            {
              id: generateId('ref'),
              question: `Bagaimana manfaat materi "${topic.trim()}" untuk kompetensi keahlian Anda?`,
            },
          ],
        },
        sumatifQuestions: useScaffold
          ? [
              {
                id: generateId('sq'),
                type: 'pg',
                prompt: `Manakah pernyataan yang paling tepat menggambarkan prinsip utama dalam "${topic.trim()}"?`,
                points: 20,
                options: [
                  { id: generateId('so'), text: 'Pilihan jawaban benar (sesuaikan teks opsi ini)' },
                  { id: generateId('so'), text: 'Pilihan pengecoh 1' },
                  { id: generateId('so'), text: 'Pilihan pengecoh 2' },
                  { id: generateId('so'), text: 'Pilihan pengecoh 3' },
                ],
                correctOptionId: undefined,
              },
              {
                id: generateId('sq'),
                type: 'pgk',
                prompt: `Pilih SEMUA langkah atau prinsip yang tepat terkait "${topic.trim()}" (jawaban benar lebih dari satu):`,
                points: 20,
                options: [
                  { id: generateId('so'), text: 'Pernyataan benar pertama' },
                  { id: generateId('so'), text: 'Pernyataan benar kedua' },
                  { id: generateId('so'), text: 'Pernyataan kurang tepat' },
                  { id: generateId('so'), text: 'Pernyataan benar ketiga' },
                ],
                correctOptionIds: [],
              },
              {
                id: generateId('sq'),
                type: 'bsm',
                prompt: `Tentukan Benar atau Salah untuk setiap pernyataan mengenai "${topic.trim()}" berikut:`,
                points: 20,
                statements: [
                  { id: generateId('st'), text: 'Pernyataan evaluasi pertama (Benar)', isTrue: true },
                  { id: generateId('st'), text: 'Pernyataan evaluasi kedua (Salah)', isTrue: false },
                ],
              },
              {
                id: generateId('sq'),
                type: 'jodoh',
                prompt: `Jodohkan konsep atau komponen "${topic.trim()}" di sebelah kiri dengan pasangannya yang tepat di sebelah kanan:`,
                points: 20,
                matchingPairs: [
                  { id: generateId('mp'), leftText: 'Konsep / Komponen 1', rightText: 'Fungsi / Penjelasan 1' },
                  { id: generateId('mp'), leftText: 'Konsep / Komponen 2', rightText: 'Fungsi / Penjelasan 2' },
                  { id: generateId('mp'), leftText: 'Konsep / Komponen 3', rightText: 'Fungsi / Penjelasan 3' },
                ],
              },
              {
                id: generateId('sq'),
                type: 'uraian',
                prompt: `Jelaskan secara singkat penerapan "${topic.trim()}" dalam pekerjaan nyata sesuai bidang keahlian Anda!`,
                points: 20,
                keywords: ['penerapan', 'langkah', 'solusi'],
                rubricHint: 'Skor penuh bila jawaban memuat konsep inti dan contoh penerapan konkret.',
              },
            ]
          : [],
      };

      if (freshPkg.sumatifQuestions[0]?.options?.[0]) {
        freshPkg.sumatifQuestions[0].correctOptionId = freshPkg.sumatifQuestions[0].options[0].id;
      }
      if (freshPkg.sumatifQuestions[1]?.options && freshPkg.sumatifQuestions[1].options.length >= 2) {
        freshPkg.sumatifQuestions[1].correctOptionIds = [
          freshPkg.sumatifQuestions[1].options[0].id,
          freshPkg.sumatifQuestions[1].options[1].id,
        ];
      }

      onSavePackage(freshPkg);
      onNotify(
        'success',
        'Paket asesmen dibuat',
        useScaffold
          ? 'Kerangka soal 3 tahap siap disunting sesuai kebutuhan Anda.'
          : 'Silakan lengkapi instrumen soal pada editor 3 tahap.'
      );
      setMetaModalOpen(false);
      onOpenEditor(freshPkg.id);
      return;
    }
    setMetaModalOpen(false);
  };

  const handleImportPackageJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as AssessmentPackage;
        if (!parsed.topic || !parsed.formative || !Array.isArray(parsed.sumatifQuestions)) {
          throw new Error('Invalid format');
        }
        const now = new Date().toISOString();
        const importedPkg: AssessmentPackage = {
          ...parsed,
          id: generateId('pkg'),
          teacherId: teacher.id,
          subjectId: assignedSubjects.some((s) => s.id === parsed.subjectId)
            ? parsed.subjectId
            : assignedSubjects[0]?.id || db.subjects[0]?.id || parsed.subjectId,
          token: generateToken(),
          createdAt: now,
          updatedAt: now,
        };
        onSavePackage(importedPkg);
        onNotify('success', 'Paket materi berhasil diimpor', `${importedPkg.topic} (Token baru: ${importedPkg.token})`);
      } catch {
        onNotify('error', 'Gagal mengimpor paket JSON', 'Pastikan berkas merupakan hasil ekspor paket asesmen.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleCopyToken = (tk: string) => {
    navigator.clipboard?.writeText(tk).catch(() => {});
    onNotify('info', `Token ${tk} disalin`, 'Bagikan token ini kepada murid saat ujian sumatif dimulai.');
  };

  const renderPackageCard = (pkg: AssessmentPackage) => {
    const subj = db.subjects.find((s) => s.id === pkg.subjectId);
    const attemptCount = db.attempts.filter((a) => a.packageId === pkg.id).length;
    const completedCount = db.attempts.filter(
      (a) => a.packageId === pkg.id && a.stage3?.completedAt
    ).length;

    return (
      <div
        key={pkg.id}
        className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 flex flex-col justify-between hover:border-slate-300 transition-colors"
      >
        <div>
          <div className="flex items-center justify-between gap-3 text-xs text-slate-500">
            <span className="truncate font-medium text-teal-700">
              {subj?.name || 'Mata Pelajaran'} · {pkg.kelasTarget}
            </span>
            <span
              className={`font-semibold shrink-0 ${
                pkg.status === 'aktif' ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {pkg.status === 'aktif' ? 'Aktif' : 'Draf'}
            </span>
          </div>

          <h3 className="text-base sm:text-lg font-bold text-slate-900 mt-1.5 leading-snug">
            {pkg.topic}
          </h3>
          <p className="text-xs text-slate-600 mt-1.5 line-clamp-2 leading-relaxed">
            {pkg.learningObjectives || 'Belum ada deskripsi tujuan pembelajaran.'}
          </p>

          <div className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-3 gap-3 text-xs">
            <div>
              <p className="text-slate-500">Instrumen Soal</p>
              <p className="font-mono tabular-nums font-semibold text-slate-900 mt-0.5">
                {pkg.initialQuestions.length} Awal · {(pkg.formative?.questions || []).length} Formatif · {pkg.sumatifQuestions.length} Sumatif
              </p>
            </div>
            <div>
              <p className="text-slate-500">Durasi Sumatif</p>
              <p className="font-mono tabular-nums font-semibold text-slate-900 mt-0.5 inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                {pkg.durationMinutes} menit
              </p>
            </div>
            <div>
              <p className="text-slate-500">Partisipasi</p>
              <p className="font-mono tabular-nums font-semibold text-slate-900 mt-0.5">
                {completedCount}/{attemptCount} tuntas
              </p>
            </div>
          </div>
        </div>

        <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-2 text-xs">
            <KeyRound className="w-3.5 h-3.5 text-teal-600" />
            <span className="text-slate-500">Token:</span>
            <span className="font-mono font-bold text-[#0f2942] tracking-wider">
              {pkg.token}
            </span>
            <button
              type="button"
              onClick={() => handleCopyToken(pkg.token)}
              title="Salin token"
              className="p-1 text-slate-400 hover:text-teal-700 rounded"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => openEditMetaModal(pkg)}
              title="Ubah identitas paket"
              className="p-2 text-slate-500 hover:text-[#0f2942] hover:bg-slate-100 rounded-lg"
            >
              <Edit3 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                downloadStandaloneAssessmentHtml(pkg, subj, teacher.name, db.school);
                onNotify(
                  'success',
                  'Berkas HTML mandiri diunduh',
                  'Siap dibagikan via WA, LMS, atau dijalankan offline di browser.'
                );
              }}
              title="Unduh 1 berkas HTML mandiri (offline & online)"
              className="p-2 text-slate-500 hover:text-[#0f2942] hover:bg-slate-100 rounded-lg"
            >
              <FileCode2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() =>
                downloadJsonFile(
                  pkg,
                  `paket-${pkg.topic.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`
                )
              }
              title="Ekspor paket JSON"
              className="p-2 text-slate-500 hover:text-teal-700 hover:bg-teal-50 rounded-lg"
            >
              <Download className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setDeleteTarget(pkg)}
              title="Hapus paket"
              className="p-2 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg"
            >
              <Trash2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onOpenMonitoring(pkg.id)}
              className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors whitespace-nowrap"
            >
              Pantau Hasil
            </button>
            <button
              type="button"
              onClick={() => onOpenEditor(pkg.id)}
              className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0f2942] hover:bg-[#163a5c] rounded-xl transition-colors whitespace-nowrap"
            >
              Kelola Soal
            </button>
          </div>
        </div>
      </div>
    );
  };

  // ==================== CLASS ROOMS NOT YET OPENED BY TEACHER ====================
  const unusedClasses = allClasses.filter(
    (cls) => !teacherTeams.some((t) => t.kelasTarget.toLowerCase() === cls.toLowerCase())
  );

  // ==================== MODALS (SHARED ACROSS VIEWS) ====================
  const modalsJsx = (
    <>
      {metaModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs"
        >
          <div className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">
                {editingPkg ? 'Ubah Identitas Paket Asesmen' : 'Buat Paket Asesmen & Ruang Kelas'}
              </h3>
              <button
                type="button"
                onClick={() => setMetaModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveMeta} className="p-6 space-y-4 overflow-y-auto">
              {/* Auto Pilihan vs Ketik Mapel Baru */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Mata Pelajaran
                  </label>
                  <div className="inline-flex p-0.5 bg-slate-100 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setSubjectInputMode('auto')}
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors ${
                        subjectInputMode === 'auto'
                          ? 'bg-white text-[#0f2942] shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Pilih Mapel
                    </button>
                    <button
                      type="button"
                      onClick={() => setSubjectInputMode('manual')}
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors ${
                        subjectInputMode === 'manual'
                          ? 'bg-white text-[#0f2942] shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Ketik Mapel Baru
                    </button>
                  </div>
                </div>

                {subjectInputMode === 'auto' ? (
                  <select
                    required
                    value={selectedSubjectValue}
                    onChange={(e) => setSelectedSubjectValue(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
                  >
                    <optgroup label="Mata Pelajaran Sekolah Terdaftar">
                      {db.subjects.map((s) => (
                        <option key={s.id} value={`db:${s.id}`}>
                          {s.name} ({s.code})
                        </option>
                      ))}
                    </optgroup>
                    {STANDARD_SMK_SUBJECTS.some(
                      (p) => !db.subjects.some((s) => s.name.toLowerCase() === p.name.toLowerCase())
                    ) && (
                      <optgroup label="Daftar Baku Kurikulum SMK (Otomatis Didaftarkan)">
                        {STANDARD_SMK_SUBJECTS.filter(
                          (p) => !db.subjects.some((s) => s.name.toLowerCase() === p.name.toLowerCase())
                        ).map((p) => (
                          <option key={p.code} value={`preset:${p.code}`}>
                            + {p.name} ({p.kelompok})
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                ) : (
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Ketik Nama Mata Pelajaran / Konsentrasi Keahlian
                      </label>
                      <input
                        type="text"
                        required
                        value={manualSubjectName}
                        onChange={(e) => setManualSubjectName(e.target.value)}
                        placeholder="Contoh: Koding dan Kecerdasan Artifisial — Fase F"
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Kode Singkat (Opsional)
                        </label>
                        <input
                          type="text"
                          value={manualSubjectCode}
                          onChange={(e) => setManualSubjectCode(e.target.value)}
                          placeholder="Otomatis jika kosong"
                          className="w-full px-3 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Kelompok
                        </label>
                        <input
                          type="text"
                          value={manualSubjectKelompok}
                          onChange={(e) => setManualSubjectKelompok(e.target.value)}
                          placeholder="Kejuruan / Umum"
                          className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Kelas / Rombel Target Selector */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    Kelas / Ruang Belajar Target
                  </label>
                  <div className="inline-flex p-0.5 bg-slate-100 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setClassInputMode('select')}
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors ${
                        classInputMode === 'select'
                          ? 'bg-white text-[#0f2942] shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Pilih Kelas
                    </button>
                    <button
                      type="button"
                      onClick={() => setClassInputMode('manual')}
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors ${
                        classInputMode === 'manual'
                          ? 'bg-white text-[#0f2942] shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Ketik Kelas Baru
                    </button>
                  </div>
                </div>

                {classInputMode === 'select' ? (
                  <select
                    required
                    value={kelasTarget}
                    onChange={(e) => setKelasTarget(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
                  >
                    <optgroup label="Rombel Kelas Sekolah">
                      {allClasses.map((cls) => (
                        <option key={cls} value={cls}>
                          {cls}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="Lintas Rombel / Angkatan">
                      <option value="Semua Kelas X">Semua Kelas X</option>
                      <option value="Semua Kelas XI">Semua Kelas XI</option>
                      <option value="Semua Kelas XII">Semua Kelas XII</option>
                      <option value="Semua Kelas">Semua Kelas</option>
                    </optgroup>
                  </select>
                ) : (
                  <input
                    type="text"
                    required
                    value={manualKelasTarget}
                    onChange={(e) => setManualKelasTarget(e.target.value)}
                    placeholder="Ketik nama kelas baru, misal: X TKJ 3"
                    className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
                  />
                )}
              </div>

              {!editingPkg && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Susunan Awal Instrumen
                    </label>
                    <select
                      value={starterTemplate}
                      onChange={(e) => setStarterTemplate(e.target.value as 'siap_edit' | 'kosong')}
                      className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
                    >
                      <option value="siap_edit">Kerangka Otomatis (Siap Sunting)</option>
                      <option value="kosong">Kosong (Isi Sendiri)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Status Paket</label>
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value as 'aktif' | 'draf')}
                      className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
                    >
                      <option value="aktif">Aktif (Tampil di Murid)</option>
                      <option value="draf">Draf (Disembunyikan)</option>
                    </select>
                  </div>
                </div>
              )}

              {editingPkg && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Status Paket</label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as 'aktif' | 'draf')}
                    className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
                  >
                    <option value="aktif">Aktif (Tampil di Murid)</option>
                    <option value="draf">Draf (Disembunyikan)</option>
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Topik / Judul Materi
                </label>
                <input
                  type="text"
                  required
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="Contoh: Logika Algoritma & Berpikir Komputasional"
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tujuan Pembelajaran (TP)
                </label>
                <textarea
                  rows={3}
                  value={learningObjectives}
                  onChange={(e) => setLearningObjectives(e.target.value)}
                  placeholder="Jelaskan kompetensi yang diharapkan dicapai murid..."
                  className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Durasi Sumatif (Menit)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={180}
                    required
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(Number(e.target.value))}
                    className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Token Ujian Sumatif
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      required
                      value={token}
                      onChange={(e) => setToken(e.target.value.toUpperCase())}
                      className="flex-1 px-3.5 py-2 text-sm font-mono font-bold tracking-wider border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
                    />
                    <button
                      type="button"
                      onClick={() => setToken(generateToken())}
                      title="Buat token acak baru"
                      className="p-2.5 text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-xl"
                    >
                      <RefreshCw className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setMetaModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-xl"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0f2942] hover:bg-[#163a5c] rounded-xl"
                >
                  {editingPkg ? 'Simpan Perubahan' : 'Buat & Buka Editor Soal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Hapus Paket Asesmen"
        description={`Yakin ingin menghapus paket "${deleteTarget?.topic || ''}"? Seluruh soal di dalamnya akan terhapus.`}
        confirmLabel="Hapus Paket"
        variant="danger"
        onConfirm={() => {
          if (deleteTarget) {
            onDeletePackage(deleteTarget.id);
            onNotify('success', 'Paket asesmen dihapus', deleteTarget.topic);
          }
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </>
  );

  // ==================== VIEW: INSIDE SELECTED CLASS ROOM (TEAMS 2-PANE WORKSPACE) ====================
  if (activeTeam) {
    const monogram = getTeamMonogram(activeTeam.kelasTarget);
    const tileColor = getTeamColorClass(activeTeam.kelasTarget + activeTeam.subjectName);

    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Teams Channel Rail */}
          <aside className="lg:col-span-3 bg-white rounded-2xl border border-slate-200 p-4 space-y-4">
            <button
              type="button"
              onClick={() => setSelectedTeamKey(null)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#0f2942] transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              Semua Ruang Kelas
            </button>

            <div className="pt-2 border-t border-slate-100 flex items-start gap-3">
              <div
                className={`w-11 h-11 rounded-xl ${tileColor} text-white font-bold text-xs flex items-center justify-center shrink-0`}
              >
                {monogram}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-teal-700 truncate">
                  {activeTeam.kelasTarget}
                </p>
                <h2 className="text-sm font-bold text-slate-900 leading-snug">
                  {activeTeam.subjectName}
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5 font-mono tabular-nums">
                  {activeTeam.students.length} murid · {activeTeam.packages.length} paket
                </p>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100">
              <p className="px-2 mb-1.5 text-[11px] font-semibold text-slate-400">
                Saluran Kelas
              </p>
              <div className="grid grid-cols-3 lg:grid-cols-1 gap-1">
                <button
                  type="button"
                  onClick={() => setActiveChannel('paket')}
                  className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                    activeChannel === 'paket'
                      ? 'bg-[#0f2942] text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <Layers className="w-4 h-4 shrink-0" />
                  <span className="truncate">Paket Materi ({activeTeam.packages.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveChannel('anggota')}
                  className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                    activeChannel === 'anggota'
                      ? 'bg-[#0f2942] text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <Users className="w-4 h-4 shrink-0" />
                  <span className="truncate">Anggota ({activeTeam.students.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveChannel('nilai')}
                  className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                    activeChannel === 'nilai'
                      ? 'bg-[#0f2942] text-white'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <BarChart3 className="w-4 h-4 shrink-0" />
                  <span className="truncate">Rekap Nilai</span>
                </button>
              </div>
            </div>
          </aside>

          {/* Right Channel Content */}
          <section className="lg:col-span-9 space-y-4">
            {activeChannel === 'paket' && (
              <>
                <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      Paket Asesmen · {activeTeam.kelasTarget}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Kelola materi, token sumatif, dan soal untuk kelas {activeTeam.kelasTarget}.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {onOpenInputSoal && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            onOpenInputSoal(undefined, {
                              subjectId: activeTeam.subjectId,
                              kelasTarget: activeTeam.kelasTarget,
                            }, 'form')
                          }
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-xl whitespace-nowrap"
                        >
                          <FilePlus2 className="w-4 h-4 text-teal-600" />
                          Input Soal
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onOpenInputSoal(undefined, {
                              subjectId: activeTeam.subjectId,
                              kelasTarget: activeTeam.kelasTarget,
                            }, 'ai')
                          }
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl whitespace-nowrap"
                        >
                          <Wand2 className="w-4 h-4" />
                          Generator AI
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        openCreateModal({
                          subjectId: activeTeam.subjectId,
                          kelasTarget: activeTeam.kelasTarget,
                        })
                      }
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0f2942] hover:bg-[#163a5c] rounded-xl whitespace-nowrap"
                    >
                      <Plus className="w-4 h-4" />
                      Tambah Paket di Kelas Ini
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {activeTeam.packages.map(renderPackageCard)}
                </div>
              </>
            )}

            {activeChannel === 'anggota' && (
              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      Daftar Murid · {activeTeam.kelasTarget}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Total {activeTeam.students.length} murid terdaftar pada ruang kelas ini.
                    </p>
                  </div>
                </div>
                {activeTeam.students.length === 0 ? (
                  <div className="p-10 text-center text-xs text-slate-500">
                    Belum ada akun murid terdaftar untuk kelas {activeTeam.kelasTarget}. Tambahkan akun murid melalui panel Admin.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {activeTeam.students.map((st) => {
                      const doneCount = activeTeam.packages.filter((p) =>
                        db.attempts.some(
                          (a) => a.packageId === p.id && a.studentId === st.id && a.stage3?.completedAt
                        )
                      ).length;
                      return (
                        <div
                          key={st.id}
                          className="px-6 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50/70"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-9 h-9 rounded-lg bg-[#0f2942] text-white text-xs font-bold flex items-center justify-center shrink-0">
                              {getTeamMonogram(st.name)}
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-slate-900 truncate">
                                {st.name}
                              </p>
                              <p className="text-xs text-slate-500 font-mono truncate">
                                {st.kelas || '-'} · NISN {st.identityNumber || '-'}
                              </p>
                            </div>
                          </div>
                          <span className="text-xs font-mono tabular-nums font-semibold text-teal-700 shrink-0">
                            {doneCount}/{activeTeam.packages.length} tuntas
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {activeChannel === 'nilai' && (
              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      Rekap Nilai & Progres · {activeTeam.kelasTarget}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Pilih paket materi untuk melihat detail jawaban dan memberi umpan balik guru.
                    </p>
                  </div>
                  {activeTeam.packages[0] && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenMonitoring(
                          activeTeam.packages[0].id,
                          activeTeam.kelasTarget.toLowerCase().includes('semua')
                            ? undefined
                            : activeTeam.kelasTarget
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl whitespace-nowrap"
                    >
                      <BarChart3 className="w-4 h-4" />
                      Buka Monitoring & Ekspor CSV
                    </button>
                  )}
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                        <th className="py-3 px-5">Nama Murid</th>
                        <th className="py-3 px-4">Materi</th>
                        <th className="py-3 px-4">Tahap 1</th>
                        <th className="py-3 px-4">Tahap 2</th>
                        <th className="py-3 px-5 text-right">Sumatif</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                      {activeTeam.students.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-8 text-center text-xs text-slate-500">
                            Belum ada murid terdaftar di kelas ini.
                          </td>
                        </tr>
                      ) : (
                        activeTeam.students.flatMap((st) =>
                          activeTeam.packages.map((pkg) => {
                            const att = db.attempts.find(
                              (a) => a.packageId === pkg.id && a.studentId === st.id
                            );
                            return (
                              <tr key={`${st.id}-${pkg.id}`} className="hover:bg-slate-50/70">
                                <td className="py-3 px-5">
                                  <p className="font-semibold text-slate-900">{st.name}</p>
                                  <p className="text-[11px] text-slate-500 font-mono">{st.kelas}</p>
                                </td>
                                <td className="py-3 px-4 text-xs text-slate-700 max-w-xs truncate">
                                  {pkg.topic}
                                </td>
                                <td className="py-3 px-4 text-xs">
                                  {att?.stage1 ? `${att.stage1.level} (${att.stage1.percent}%)` : '-'}
                                </td>
                                <td className="py-3 px-4 text-xs">
                                  {att?.stage2?.completedAt ? 'Tuntas' : 'Belum'}
                                </td>
                                <td className="py-3 px-5 text-right font-mono tabular-nums font-bold text-[#0f2942]">
                                  {att?.stage3?.completedAt
                                    ? `${att.stage3.finalScore}/${att.stage3.maxScore}`
                                    : '-'}
                                </td>
                              </tr>
                            );
                          })
                        )
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </section>
        </div>

        {modalsJsx}
      </div>
    );
  }

  // ==================== DEFAULT VIEW: TEAMS CLASS GRID OR ALL PACKAGES ====================
  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Ruang Kelas Aktif</span>
            <GraduationCap className="w-4 h-4 text-teal-600" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2 font-mono tabular-nums">
            {teacherTeams.length}
          </p>
          <p className="text-xs text-slate-500 mt-1">{allClasses.length} kelas tersedia di sekolah</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Mapel Diampu</span>
            <BookOpen className="w-4 h-4 text-teal-600" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2 font-mono tabular-nums">
            {assignedSubjects.length}
          </p>
          <p className="text-xs text-slate-500 mt-1 truncate">
            {assignedSubjects.map((s) => s.code).join(', ') || '-'}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Paket Materi</span>
            <Layers className="w-4 h-4 text-teal-600" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2 font-mono tabular-nums">
            {myPackages.length}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {myPackages.filter((p) => p.status === 'aktif').length} paket aktif
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Murid Tuntas</span>
            <BarChart3 className="w-4 h-4 text-teal-600" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2 font-mono tabular-nums">
            {totalAttemptsOnMine}
          </p>
          <p className="text-xs text-slate-500 mt-1">Menyelesaikan 3 tahap</p>
        </div>
      </div>

      {/* Action & Filter Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            {/* Teams View vs List View Switcher */}
            <div className="inline-flex p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setViewMode('kelas')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  viewMode === 'kelas'
                    ? 'bg-white text-[#0f2942] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                Ruang Kelas
              </button>
              <button
                type="button"
                onClick={() => setViewMode('paket')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  viewMode === 'paket'
                    ? 'bg-white text-[#0f2942] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                Semua Paket
              </button>
            </div>

            <div className="relative min-w-[200px] flex-1 sm:flex-none">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari kelas, mapel, topik..."
                className="w-full pl-8 pr-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
              />
            </div>

            <select
              aria-label="Filter Kelas"
              value={selectedClassFilter}
              onChange={(e) => setSelectedClassFilter(e.target.value)}
              className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
            >
              <option value="semua">Semua Kelas</option>
              {allClasses.map((cls) => (
                <option key={cls} value={cls}>
                  {cls}
                </option>
              ))}
              <option value="Semua Kelas X">Semua Kelas X</option>
              <option value="Semua Kelas XI">Semua Kelas XI</option>
              <option value="Semua Kelas XII">Semua Kelas XII</option>
            </select>

            <select
              id="guru-mapel-filter"
              aria-label="Filter Mata Pelajaran"
              value={selectedSubjectFilter}
              onChange={(e) => setSelectedSubjectFilter(e.target.value)}
              className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
            >
              <option value="semua">Semua Mapel</option>
              {filterSubjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => importPkgRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl transition-colors whitespace-nowrap"
            >
              <Upload className="w-4 h-4 text-teal-600" />
              Impor Paket
            </button>
            <input
              ref={importPkgRef}
              type="file"
              accept=".json,application/json"
              onChange={handleImportPackageJson}
              className="hidden"
            />
            {onOpenInputSoal && (
              <>
                <button
                  type="button"
                  onClick={() => onOpenInputSoal(undefined, undefined, 'form')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-xl transition-colors whitespace-nowrap"
                >
                  <FilePlus2 className="w-4 h-4 text-teal-600" />
                  Input Soal
                </button>
                <button
                  type="button"
                  onClick={() => onOpenInputSoal(undefined, undefined, 'ai')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl transition-colors whitespace-nowrap"
                >
                  <Wand2 className="w-4 h-4" />
                  Generator AI
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => openCreateModal()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0f2942] hover:bg-[#163a5c] rounded-xl transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Buat Kelas / Paket
            </button>
          </div>
        </div>
      </div>

      {/* Main Content: Teams Class Grid or Flat Packages */}
      {viewMode === 'kelas' ? (
        <div className="space-y-6">
          {visibleTeams.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
              <p className="text-sm font-semibold text-slate-900">
                Belum ada ruang kelas pada filter ini
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Buat paket baru untuk kelas pilihan Anda atau gunakan menu Input Soal.
              </p>
              <button
                type="button"
                onClick={() =>
                  openCreateModal({
                    kelasTarget: selectedClassFilter !== 'semua' ? selectedClassFilter : undefined,
                  })
                }
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl"
              >
                <Plus className="w-4 h-4" />
                Buat Ruang Kelas & Paket
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {visibleTeams.map((team) => {
                const monogram = getTeamMonogram(team.kelasTarget);
                const tileColor = getTeamColorClass(team.kelasTarget + team.subjectName);
                const activeCount = team.packages.filter((p) => p.status === 'aktif').length;

                return (
                  <button
                    key={team.key}
                    type="button"
                    onClick={() => {
                      setSelectedTeamKey(team.key);
                      setActiveChannel('paket');
                    }}
                    className="text-left bg-white rounded-2xl border border-slate-200 hover:border-teal-600/60 p-5 flex flex-col justify-between transition-colors group"
                  >
                    <div>
                      <div className="flex items-start gap-3.5">
                        <div
                          className={`w-12 h-12 rounded-xl ${tileColor} text-white font-bold text-xs flex items-center justify-center shrink-0`}
                        >
                          {monogram}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-semibold text-teal-700 truncate">
                            {team.kelasTarget}
                          </p>
                          <h3 className="text-base font-bold text-slate-900 group-hover:text-[#0f2942] leading-snug line-clamp-2 mt-0.5">
                            {team.subjectName}
                          </h3>
                        </div>
                      </div>

                      <p className="text-xs text-slate-600 mt-4 pt-3 border-t border-slate-100 line-clamp-1">
                        Topik terkini:{' '}
                        <span className="font-medium text-slate-800">
                          {team.packages[0]?.topic || '-'}
                        </span>
                      </p>
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono tabular-nums text-slate-600">
                        {team.students.length} murid · {activeCount}/{team.packages.length} aktif ·{' '}
                        {team.completedAttempts} tuntas
                      </span>
                      <span className="inline-flex items-center gap-1 font-semibold text-[#0f2942] group-hover:translate-x-0.5 transition-transform shrink-0">
                        Buka
                        <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Available School Classes Quick Launcher */}
          {unusedClasses.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Kelas Sekolah Tersedia ({unusedClasses.length} Kelas Lainnya)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Klik salah satu kelas untuk langsung membuat ruang asesmen atau paket materi baru.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {unusedClasses.map((cls) => {
                  const countInClass = allStudents.filter(
                    (s) => s.kelas?.trim().toLowerCase() === cls.toLowerCase()
                  ).length;
                  return (
                    <button
                      key={cls}
                      type="button"
                      onClick={() => openCreateModal({ kelasTarget: cls })}
                      className="inline-flex items-center gap-2 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-50 hover:bg-teal-50 hover:text-teal-800 border border-slate-200 hover:border-teal-300 rounded-xl transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5 text-teal-600" />
                      <span>{cls}</span>
                      {countInClass > 0 && (
                        <span className="text-[11px] font-mono text-slate-500">
                          ({countInClass})
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ) : visiblePackages.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
          <p className="text-sm font-semibold text-slate-900">Belum ada paket asesmen pada filter ini</p>
          <p className="text-xs text-slate-500 mt-1">
            Buat paket materi baru atau impor berkas paket soal JSON untuk memulai.
          </p>
          <button
            type="button"
            onClick={() => openCreateModal()}
            className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl"
          >
            <Plus className="w-4 h-4" />
            Buat Paket Pertama
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {visiblePackages.map(renderPackageCard)}
        </div>
      )}

      {modalsJsx}
    </div>
  );
};
