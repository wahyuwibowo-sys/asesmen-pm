import React from 'react';
import { BookOpen, ClipboardCheck, GraduationCap, Layers, Users } from 'lucide-react';
import { AppDatabase } from '../../types';
import { formatDateTimeID } from '../../utils/storage';

interface AdminDashboardProps {
  db: AppDatabase;
  onNavigate: (tab: string) => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ db, onNavigate }) => {
  const teachers = db.users.filter((u) => u.role === 'guru');
  const students = db.users.filter((u) => u.role === 'murid');
  const activePackages = db.packages.filter((p) => p.status === 'aktif');
  const completedAttempts = db.attempts.filter((a) => Boolean(a.stage3?.completedAt));
  const totalExpected = activePackages.length * Math.max(1, students.length);
  const participationPercent = Math.min(
    100,
    Math.round((db.attempts.length / totalExpected) * 100)
  );

  // Class breakdown
  const classCounts = students.reduce<Record<string, number>>((acc, s) => {
    const key = s.kelas || 'Belum Diatur';
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});

  const recentAttempts = [...db.attempts]
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
    .slice(0, 6);

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Mata Pelajaran</span>
            <BookOpen className="w-4 h-4 text-teal-600" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2 font-mono tabular-nums">
            {db.subjects.length}
          </p>
          <p className="text-xs text-slate-500 mt-1">Mapel terdaftar</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Akun Guru</span>
            <Users className="w-4 h-4 text-teal-600" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2 font-mono tabular-nums">
            {teachers.length}
          </p>
          <p className="text-xs text-slate-500 mt-1">Pengampu aktif</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Akun Murid</span>
            <GraduationCap className="w-4 h-4 text-teal-600" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2 font-mono tabular-nums">
            {students.length}
          </p>
          <p className="text-xs text-slate-500 mt-1">{Object.keys(classCounts).length} rombel kelas</p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Paket Asesmen</span>
            <Layers className="w-4 h-4 text-teal-600" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2 font-mono tabular-nums">
            {activePackages.length}
          </p>
          <p className="text-xs text-slate-500 mt-1">Dari {db.packages.length} total paket</p>
        </div>

        <div className="col-span-2 sm:col-span-1 bg-white rounded-2xl border border-slate-200 p-4">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Partisipasi</span>
            <ClipboardCheck className="w-4 h-4 text-teal-600" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-2 font-mono tabular-nums">
            {participationPercent}%
          </p>
          <p className="text-xs text-slate-500 mt-1">{completedAttempts.length} tuntas 3 tahap</p>
        </div>
      </div>

      {/* Main Split Details */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Participation & Package Table */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">Rekap Paket Asesmen Sekolah</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Sebaran paket pembelajaran mendalam yang dibuat oleh guru
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('pengguna')}
              className="text-xs font-semibold text-teal-700 hover:text-teal-800 whitespace-nowrap"
            >
              Kelola Akun
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-5">Materi & Mapel</th>
                  <th className="py-3 px-4">Target Kelas</th>
                  <th className="py-3 px-4 text-right">Mulai</th>
                  <th className="py-3 px-5 text-right">Tuntas</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {db.packages.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center text-xs text-slate-500">
                      Belum ada paket asesmen dibuat oleh guru.
                    </td>
                  </tr>
                ) : (
                  db.packages.map((pkg) => {
                    const subj = db.subjects.find((s) => s.id === pkg.subjectId);
                    const guru = db.users.find((u) => u.id === pkg.teacherId);
                    const pkgAttempts = db.attempts.filter((a) => a.packageId === pkg.id);
                    const doneCount = pkgAttempts.filter((a) => Boolean(a.stage3?.completedAt)).length;
                    return (
                      <tr key={pkg.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="py-3 px-5">
                          <p className="font-semibold text-slate-900 line-clamp-1">{pkg.topic}</p>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {subj?.name || '-'} · {guru?.name || '-'}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                          {pkg.kelasTarget}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                          {pkgAttempts.length}
                        </td>
                        <td className="py-3 px-5 text-right font-mono tabular-nums font-semibold text-teal-700">
                          {doneCount}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* School Identity & Class Distribution */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-6">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-base font-bold text-slate-900">Identitas Akademik Aktif</h2>
              <button
                type="button"
                onClick={() => onNavigate('pengaturan')}
                className="text-xs font-semibold text-teal-700 hover:text-teal-800 whitespace-nowrap"
              >
                Ubah Pengaturan
              </button>
            </div>
            <dl className="mt-4 space-y-2.5 text-sm">
              <div className="flex justify-between gap-4 py-1.5 border-b border-slate-100">
                <dt className="text-slate-500">Sekolah</dt>
                <dd className="font-semibold text-slate-900 text-right">{db.school.schoolName}</dd>
              </div>
              <div className="flex justify-between gap-4 py-1.5 border-b border-slate-100">
                <dt className="text-slate-500">Tahun Pelajaran</dt>
                <dd className="font-mono tabular-nums font-semibold text-slate-900 text-right">
                  {db.school.academicYear} · {db.school.semester}
                </dd>
              </div>
              <div className="flex justify-between gap-4 py-1.5">
                <dt className="text-slate-500">Kepala Sekolah</dt>
                <dd className="font-medium text-slate-900 text-right">{db.school.principalName}</dd>
              </div>
            </dl>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-6">
            <h2 className="text-base font-bold text-slate-900">Aktivitas Asesmen Terkini</h2>
            <div className="mt-4 divide-y divide-slate-100">
              {recentAttempts.length === 0 ? (
                <p className="text-xs text-slate-500 py-3">Belum ada aktivitas pengerjaan murid.</p>
              ) : (
                recentAttempts.map((att) => {
                  const murid = db.users.find((u) => u.id === att.studentId);
                  const pkg = db.packages.find((p) => p.id === att.packageId);
                  const stageLabel = att.stage3?.completedAt
                    ? `Selesai (Sumatif ${att.stage3.finalScore}/${att.stage3.maxScore})`
                    : att.stage2?.completedAt
                      ? 'Selesai Tahap 2 (Formatif)'
                      : att.stage1?.completedAt
                        ? `Tahap 1 (${att.stage1.level})`
                        : 'Sedang Berjalan';
                  return (
                    <div key={att.id} className="py-2.5 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {murid?.name || 'Murid'} · {murid?.kelas || '-'}
                        </p>
                        <p className="text-xs text-slate-500 truncate mt-0.5">
                          {pkg?.topic || 'Paket Materi'}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="text-xs font-semibold text-teal-700">{stageLabel}</p>
                        <p className="text-[11px] text-slate-400 font-mono tabular-nums mt-0.5">
                          {formatDateTimeID(att.updatedAt)}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
