import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileText,
  KeyRound,
  Play,
  Search,
  Users,
} from 'lucide-react';
import {
  getTeamColorClass,
  getTeamMonogram,
  isPackageTargetForStudent,
} from '../../data/seedData';
import { AppDatabase, AssessmentPackage, StudentAttempt, Subject, User } from '../../types';

interface MuridHomeProps {
  db: AppDatabase;
  student: User;
  mode?: 'kelas' | 'tugas';
  onSwitchMode?: (mode: 'kelas' | 'tugas') => void;
  onStartOrContinue: (pkgId: string) => void;
  onViewResult: (pkgId: string) => void;
}

type FilterStatus = 'semua' | 'belum' | 'berjalan' | 'selesai';
type TeamChannel = 'tugas' | 'materi' | 'nilai';

interface StudentTeamGroup {
  key: string;
  subject?: Subject;
  subjectName: string;
  kelasTarget: string;
  teacher?: User;
  packages: AssessmentPackage[];
}

export const MuridHome: React.FC<MuridHomeProps> = ({
  db,
  student,
  mode = 'kelas',
  onSwitchMode,
  onStartOrContinue,
  onViewResult,
}) => {
  const [statusFilter, setStatusFilter] = useState<FilterStatus>('semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTeamKey, setSelectedTeamKey] = useState<string | null>(null);
  const [activeChannel, setActiveChannel] = useState<TeamChannel>('tugas');

  const availablePackages = useMemo(
    () =>
      db.packages.filter(
        (pkg) => pkg.status === 'aktif' && isPackageTargetForStudent(pkg, student.kelas)
      ),
    [db.packages, student.kelas]
  );

  const getPackageStatus = (pkg: AssessmentPackage, attempt?: StudentAttempt) => {
    if (attempt?.stage3?.completedAt) return 'selesai';
    if (attempt?.stage1?.completedAt || attempt?.stage2?.completedAt) return 'berjalan';
    return 'belum';
  };

  // Group packages into Microsoft Teams-like Class Teams (Subject + Kelas Target + Teacher)
  const studentTeams = useMemo<StudentTeamGroup[]>(() => {
    const map = new Map<string, StudentTeamGroup>();
    for (const pkg of availablePackages) {
      const key = `${pkg.subjectId}::${pkg.kelasTarget}::${pkg.teacherId}`;
      const existing = map.get(key);
      if (existing) {
        existing.packages.push(pkg);
      } else {
        const subject = db.subjects.find((s) => s.id === pkg.subjectId);
        const teacher = db.users.find((u) => u.id === pkg.teacherId);
        map.set(key, {
          key,
          subject,
          subjectName: subject?.name || 'Mata Pelajaran',
          kelasTarget: pkg.kelasTarget,
          teacher,
          packages: [pkg],
        });
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      a.subjectName.localeCompare(b.subjectName, 'id')
    );
  }, [availablePackages, db.subjects, db.users]);

  const classmates = useMemo(
    () =>
      db.users.filter(
        (u) =>
          u.role === 'murid' &&
          student.kelas &&
          u.kelas?.trim().toLowerCase() === student.kelas.trim().toLowerCase()
      ),
    [db.users, student.kelas]
  );

  const completedCount = availablePackages.filter((pkg) =>
    db.attempts.some(
      (a) => a.packageId === pkg.id && a.studentId === student.id && a.stage3?.completedAt
    )
  ).length;

  const inProgressCount = availablePackages.filter((pkg) => {
    const att = db.attempts.find((a) => a.packageId === pkg.id && a.studentId === student.id);
    return getPackageStatus(pkg, att) === 'berjalan';
  }).length;

  const activeTeam = selectedTeamKey
    ? studentTeams.find((t) => t.key === selectedTeamKey) || null
    : null;

  const filteredTeams = studentTeams.filter((team) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      team.subjectName.toLowerCase().includes(q) ||
      team.kelasTarget.toLowerCase().includes(q) ||
      (team.teacher?.name || '').toLowerCase().includes(q) ||
      team.packages.some((p) => p.topic.toLowerCase().includes(q))
    );
  });

  const renderPackageCard = (pkg: AssessmentPackage) => {
    const subj = db.subjects.find((s) => s.id === pkg.subjectId);
    const teacher = db.users.find((u) => u.id === pkg.teacherId);
    const attempt = db.attempts.find(
      (a) => a.packageId === pkg.id && a.studentId === student.id
    );
    const status = getPackageStatus(pkg, attempt);

    const s1Done = Boolean(attempt?.stage1?.completedAt);
    const s2Done = Boolean(attempt?.stage2?.completedAt);
    const s3Done = Boolean(attempt?.stage3?.completedAt);

    return (
      <div
        key={pkg.id}
        className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 flex flex-col justify-between hover:border-slate-300 transition-colors"
      >
        <div>
          <div className="flex items-center justify-between gap-3 text-xs">
            <span className="font-semibold text-teal-700 truncate">
              {subj?.name || 'Mata Pelajaran'} · {pkg.kelasTarget}
            </span>
            <span
              className={`font-semibold shrink-0 ${
                status === 'selesai'
                  ? 'text-emerald-700'
                  : status === 'berjalan'
                    ? 'text-amber-700'
                    : 'text-slate-500'
              }`}
            >
              {status === 'selesai'
                ? 'Selesai'
                : status === 'berjalan'
                  ? 'Sedang Berjalan'
                  : 'Belum Dikerjakan'}
            </span>
          </div>

          <h4 className="text-base sm:text-lg font-bold text-slate-900 mt-1.5 leading-snug">
            {pkg.topic}
          </h4>
          <p className="text-xs text-slate-500 mt-0.5">Pengampu: {teacher?.name || '-'}</p>
          <p className="text-xs text-slate-600 mt-2 line-clamp-2 leading-relaxed">
            {pkg.learningObjectives}
          </p>

          {/* 3-Stage Stepper Progress */}
          <div className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-3 gap-2">
            <div
              className={`p-2 rounded-xl border text-xs ${
                s1Done
                  ? 'bg-emerald-50/70 border-emerald-200 text-emerald-800'
                  : 'bg-slate-50 border-slate-200 text-slate-600'
              }`}
            >
              <p className="font-semibold flex items-center gap-1">
                {s1Done && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                1. Awal
              </p>
              <p className="text-[11px] mt-0.5 truncate">
                {s1Done ? attempt?.stage1?.level : 'Pemetaan'}
              </p>
            </div>

            <div
              className={`p-2 rounded-xl border text-xs ${
                s2Done
                  ? 'bg-emerald-50/70 border-emerald-200 text-emerald-800'
                  : 'bg-slate-50 border-slate-200 text-slate-600'
              }`}
            >
              <p className="font-semibold flex items-center gap-1">
                {s2Done && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                2. Formatif
              </p>
              <p className="text-[11px] mt-0.5 truncate">
                {s2Done ? 'Tuntas' : 'Kasus & Refleksi'}
              </p>
            </div>

            <div
              className={`p-2 rounded-xl border text-xs ${
                s3Done
                  ? 'bg-emerald-50/70 border-emerald-200 text-emerald-800'
                  : 'bg-slate-50 border-slate-200 text-slate-600'
              }`}
            >
              <p className="font-semibold flex items-center gap-1">
                {s3Done && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                3. Sumatif
              </p>
              <p className="text-[11px] font-mono tabular-nums mt-0.5 truncate">
                {s3Done
                  ? `${attempt?.stage3?.finalScore}/${attempt?.stage3?.maxScore}`
                  : 'Bertoken'}
              </p>
            </div>
          </div>
        </div>

        <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1 font-mono tabular-nums">
              <Clock className="w-3.5 h-3.5" />
              {pkg.durationMinutes} mnt
            </span>
            <span className="inline-flex items-center gap-1">
              <KeyRound className="w-3.5 h-3.5" />
              Bertoken
            </span>
          </div>

          {status === 'selesai' ? (
            <button
              type="button"
              onClick={() => onViewResult(pkg.id)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl transition-colors whitespace-nowrap"
            >
              <Award className="w-4 h-4" />
              Kartu Hasil
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onStartOrContinue(pkg.id)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0f2942] hover:bg-[#163a5c] rounded-xl transition-colors whitespace-nowrap"
            >
              {status === 'berjalan' ? (
                <>
                  Lanjutkan
                  <ArrowRight className="w-4 h-4" />
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" />
                  Mulai Asesmen
                </>
              )}
            </button>
          )}
        </div>
      </div>
    );
  };

  // ==================== VIEW: ALL ASSIGNMENTS FEED ("Semua Tugas") ====================
  if (mode === 'tugas') {
    const filteredPackages = availablePackages.filter((pkg) => {
      const attempt = db.attempts.find(
        (a) => a.packageId === pkg.id && a.studentId === student.id
      );
      if (statusFilter !== 'semua' && getPackageStatus(pkg, attempt) !== statusFilter) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const subjName = db.subjects.find((s) => s.id === pkg.subjectId)?.name || '';
        return (
          pkg.topic.toLowerCase().includes(q) ||
          subjName.toLowerCase().includes(q) ||
          pkg.kelasTarget.toLowerCase().includes(q)
        );
      }
      return true;
    });

    return (
      <div className="space-y-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari tugas atau mata pelajaran..."
                className="w-full pl-9 pr-3.5 py-2 text-xs sm:text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
              />
            </div>
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl w-fit">
              {(
                [
                  { id: 'semua', label: 'Semua' },
                  { id: 'belum', label: 'Belum' },
                  { id: 'berjalan', label: 'Berjalan' },
                  { id: 'selesai', label: 'Selesai' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    statusFilter === tab.id
                      ? 'bg-white text-[#0f2942] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {onSwitchMode && (
            <button
              type="button"
              onClick={() => onSwitchMode('kelas')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0f2942] bg-slate-100 hover:bg-slate-200 rounded-xl whitespace-nowrap self-start lg:self-auto"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Tampilan Ruang Kelas
            </button>
          )}
        </div>

        {filteredPackages.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
            <BookOpen className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-sm font-semibold text-slate-900 mt-3">
              Tidak ada tugas asesmen pada filter ini
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Ubah filter status atau kembali ke Ruang Kelas untuk melihat mata pelajaran Anda.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {filteredPackages.map(renderPackageCard)}
          </div>
        )}
      </div>
    );
  }

  // ==================== VIEW: INSIDE SELECTED CLASS (TEAMS 2-PANE CHANNELS) ====================
  if (activeTeam) {
    const teamPackages = activeTeam.packages.filter((pkg) => {
      if (statusFilter === 'semua') return true;
      const att = db.attempts.find((a) => a.packageId === pkg.id && a.studentId === student.id);
      return getPackageStatus(pkg, att) === statusFilter;
    });

    const monogram = getTeamMonogram(activeTeam.subjectName);
    const tileColor = getTeamColorClass(activeTeam.subjectName + activeTeam.kelasTarget);

    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Teams Channel Rail */}
        <aside className="lg:col-span-3 bg-white rounded-2xl border border-slate-200 p-4 space-y-4">
          <button
            type="button"
            onClick={() => {
              setSelectedTeamKey(null);
              setStatusFilter('semua');
            }}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#0f2942] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Semua Kelas
          </button>

          <div className="pt-2 border-t border-slate-100 flex items-start gap-3">
            <div
              className={`w-11 h-11 rounded-xl ${tileColor} text-white font-bold text-sm flex items-center justify-center shrink-0`}
            >
              {monogram}
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-900 leading-snug">
                {activeTeam.subjectName}
              </h2>
              <p className="text-xs text-teal-700 font-medium mt-0.5 truncate">
                {activeTeam.kelasTarget}
              </p>
              <p className="text-[11px] text-slate-500 truncate mt-0.5">
                {activeTeam.teacher?.name || 'Guru Mapel'}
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
                onClick={() => setActiveChannel('tugas')}
                className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                  activeChannel === 'tugas'
                    ? 'bg-[#0f2942] text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <ClipboardList className="w-4 h-4 shrink-0" />
                <span className="truncate">Umum & Tugas ({activeTeam.packages.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveChannel('materi')}
                className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                  activeChannel === 'materi'
                    ? 'bg-[#0f2942] text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <FileText className="w-4 h-4 shrink-0" />
                <span className="truncate">Tujuan & Panduan</span>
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
                <Users className="w-4 h-4 shrink-0" />
                <span className="truncate">Nilai & Anggota</span>
              </button>
            </div>
          </div>
        </aside>

        {/* Right Teams Channel Workspace */}
        <section className="lg:col-span-9 space-y-4">
          {activeChannel === 'tugas' && (
            <>
              <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Saluran Umum · Tugas Asesmen
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Kerjakan tahap Awal, Formatif, dan Sumatif pada materi di kelas ini.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl">
                  {(
                    [
                      { id: 'semua', label: 'Semua' },
                      { id: 'belum', label: 'Belum' },
                      { id: 'berjalan', label: 'Berjalan' },
                      { id: 'selesai', label: 'Selesai' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setStatusFilter(tab.id)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                        statusFilter === tab.id
                          ? 'bg-white text-[#0f2942] shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {teamPackages.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">
                  Tidak ada tugas dengan status tersebut di kelas ini.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {teamPackages.map(renderPackageCard)}
                </div>
              )}
            </>
          )}

          {activeChannel === 'materi' && (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Tujuan Pembelajaran & Panduan Kelas
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Ringkasan kompetensi yang dipelajari pada {activeTeam.subjectName} ({activeTeam.kelasTarget}).
                </p>
              </div>

              <div className="divide-y divide-slate-100">
                {activeTeam.packages.map((pkg, idx) => (
                  <div key={pkg.id} className="py-4 first:pt-0 last:pb-0 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-sm font-bold text-slate-900">
                        {idx + 1}. {pkg.topic}
                      </h4>
                      <span className="text-xs font-mono tabular-nums text-teal-700">
                        {pkg.initialQuestions.length} Awal · {pkg.sumatifQuestions.length} Sumatif · {pkg.durationMinutes} mnt
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                      <strong>Tujuan Pembelajaran (TP):</strong> {pkg.learningObjectives}
                    </p>
                    {pkg.formative.caseTitle && (
                      <p className="text-xs text-slate-600">
                        <strong>Studi Kasus Formatif:</strong> {pkg.formative.caseTitle}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeChannel === 'nilai' && (
            <div className="space-y-5">
              {/* Student Grades in this Class */}
              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200">
                  <h3 className="text-base font-bold text-slate-900">Rekap Nilai Saya di Kelas Ini</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Capaian Tahap 1, Formatif, Sumatif, dan catatan dari {activeTeam.teacher?.name || 'Guru'}.
                  </p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                        <th className="py-3 px-5">Materi</th>
                        <th className="py-3 px-4">Kesiapan Awal</th>
                        <th className="py-3 px-4">Formatif</th>
                        <th className="py-3 px-4 text-right">Sumatif</th>
                        <th className="py-3 px-5 text-right">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                      {activeTeam.packages.map((pkg) => {
                        const att = db.attempts.find(
                          (a) => a.packageId === pkg.id && a.studentId === student.id
                        );
                        return (
                          <tr key={pkg.id} className="hover:bg-slate-50/70">
                            <td className="py-3.5 px-5">
                              <p className="font-semibold text-slate-900">{pkg.topic}</p>
                              {att?.stage2?.teacherComment && (
                                <p className="text-xs text-teal-700 mt-0.5">
                                  Catatan Guru: "{att.stage2.teacherComment}"
                                </p>
                              )}
                            </td>
                            <td className="py-3.5 px-4 text-xs">
                              {att?.stage1 ? `${att.stage1.level} (${att.stage1.percent}%)` : '-'}
                            </td>
                            <td className="py-3.5 px-4 text-xs">
                              {att?.stage2?.completedAt ? 'Tuntas' : 'Belum'}
                            </td>
                            <td className="py-3.5 px-4 text-right font-mono tabular-nums font-bold text-[#0f2942]">
                              {att?.stage3?.completedAt
                                ? `${att.stage3.finalScore}/${att.stage3.maxScore}`
                                : '-'}
                            </td>
                            <td className="py-3.5 px-5 text-right">
                              {att?.stage3?.completedAt ? (
                                <button
                                  type="button"
                                  onClick={() => onViewResult(pkg.id)}
                                  className="px-3 py-1.5 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg"
                                >
                                  Kartu Hasil
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => onStartOrContinue(pkg.id)}
                                  className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0f2942] hover:bg-[#163a5c] rounded-lg"
                                >
                                  Kerjakan
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Class Roster (Anggota Kelas) */}
              <div className="bg-white rounded-2xl border border-slate-200 p-6">
                <h3 className="text-base font-bold text-slate-900">
                  Anggota Kelas {student.kelas || activeTeam.kelasTarget} ({classmates.length} Murid)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Guru Pengampu: {activeTeam.teacher?.name || '-'}
                </p>
                <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {classmates.map((mate) => (
                    <div
                      key={mate.id}
                      className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 flex items-center gap-3"
                    >
                      <div className="w-9 h-9 rounded-lg bg-[#0f2942] text-white text-xs font-bold flex items-center justify-center shrink-0">
                        {getTeamMonogram(mate.name)}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 truncate">
                          {mate.name} {mate.id === student.id ? '(Anda)' : ''}
                        </p>
                        <p className="text-[11px] text-slate-500 font-mono truncate">
                          {mate.kelas || '-'} · NISN {mate.identityNumber || '-'}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    );
  }

  // ==================== VIEW: TEAMS GRID ("Kelas Saya") ====================
  return (
    <div className="space-y-6">
      {/* Welcome Summary Banner */}
      <div className="bg-[#0f2942] text-white rounded-2xl p-6 sm:p-7 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-teal-300">
            {db.school.schoolName} · Kelas {student.kelas || '-'} · NISN {student.identityNumber || '-'}
          </p>
          <h2 className="text-xl sm:text-2xl font-bold mt-1 [text-wrap:balance]">
            Ruang Kelas Belajar, {student.name}
          </h2>
          <p className="text-xs sm:text-sm text-slate-200 mt-1.5 leading-relaxed">
            Pilih ruang kelas mata pelajaran di bawah untuk membuka materi, tujuan pembelajaran,
            serta tugas Asesmen Awal, Formatif, dan Sumatif.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-4 shrink-0 border-t md:border-t-0 md:border-l border-white/15 pt-4 md:pt-0 md:pl-6">
          <div>
            <p className="text-[11px] text-slate-300">Ruang Kelas</p>
            <p className="text-2xl font-bold font-mono tabular-nums mt-0.5">
              {studentTeams.length}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-slate-300">Berjalan</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-amber-300 mt-0.5">
              {inProgressCount}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-slate-300">Tuntas</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-teal-300 mt-0.5">
              {completedCount}
            </p>
          </div>
        </div>
      </div>

      {/* Teams Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari ruang kelas, mapel, atau guru..."
            className="w-full pl-9 pr-3.5 py-2 text-xs sm:text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
          />
        </div>

        <div className="flex items-center gap-3 text-xs text-slate-600">
          <span>
            Rombel Anda: <strong className="text-slate-900">{student.kelas || 'Belum diatur'}</strong>
          </span>
          {onSwitchMode && (
            <button
              type="button"
              onClick={() => onSwitchMode('tugas')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl transition-colors whitespace-nowrap"
            >
              <ClipboardList className="w-3.5 h-3.5" />
              Semua Tugas ({availablePackages.length})
            </button>
          )}
        </div>
      </div>

      {/* Microsoft Teams-Style Class Grid */}
      {filteredTeams.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
          <BookOpen className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-sm font-semibold text-slate-900 mt-3">
            Belum ada ruang kelas aktif untuk {student.kelas || 'akun Anda'}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Hubungi guru mata pelajaran atau admin sekolah apabila paket kelas belum diaktifkan.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredTeams.map((team) => {
            const monogram = getTeamMonogram(team.subjectName);
            const tileColor = getTeamColorClass(team.subjectName + team.kelasTarget);
            const doneInTeam = team.packages.filter((p) =>
              db.attempts.some(
                (a) => a.packageId === p.id && a.studentId === student.id && a.stage3?.completedAt
              )
            ).length;
            const pendingInTeam = team.packages.length - doneInTeam;
            const latestTopic = team.packages[0]?.topic || '';

            return (
              <button
                key={team.key}
                type="button"
                onClick={() => {
                  setSelectedTeamKey(team.key);
                  setActiveChannel('tugas');
                  setStatusFilter('semua');
                }}
                className="text-left bg-white rounded-2xl border border-slate-200 hover:border-teal-600/60 p-5 flex flex-col justify-between transition-colors group"
              >
                <div>
                  <div className="flex items-start gap-3.5">
                    <div
                      className={`w-12 h-12 rounded-xl ${tileColor} text-white font-bold text-sm flex items-center justify-center shrink-0`}
                    >
                      {monogram}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-teal-700 truncate">
                        {team.kelasTarget}
                      </p>
                      <h3 className="text-base font-bold text-slate-900 group-hover:text-[#0f2942] leading-snug line-clamp-2 mt-0.5">
                        {team.subjectName}
                      </h3>
                      <p className="text-xs text-slate-500 truncate mt-1">
                        {team.teacher?.name || 'Guru Pengampu'}
                      </p>
                    </div>
                  </div>

                  {latestTopic && (
                    <p className="text-xs text-slate-600 mt-4 pt-3 border-t border-slate-100 line-clamp-1">
                      Materi terkini: <span className="font-medium text-slate-800">{latestTopic}</span>
                    </p>
                  )}
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                  <span className="font-mono tabular-nums text-slate-600">
                    {team.packages.length} materi ·{' '}
                    <span className={pendingInTeam > 0 ? 'font-semibold text-amber-700' : 'font-semibold text-emerald-700'}>
                      {pendingInTeam > 0 ? `${pendingInTeam} perlu dikerjakan` : 'Semua tuntas'}
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1 font-semibold text-[#0f2942] group-hover:translate-x-0.5 transition-transform shrink-0">
                    Masuk
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
