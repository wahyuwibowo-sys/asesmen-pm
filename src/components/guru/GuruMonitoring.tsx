import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Eye,
  Printer,
  Save,
  ShieldAlert,
  X,
} from 'lucide-react';
import { computeAttemptSumatifScores, isPackageTargetForStudent } from '../../data/seedData';
import { AppDatabase, StudentAttempt, User } from '../../types';
import { downloadCsvFile, formatDateTimeID } from '../../utils/storage';
import { SchoolLogo } from '../SchoolLogo';

interface GuruMonitoringProps {
  db: AppDatabase;
  teacher: User;
  initialPackageId?: string;
  initialClassFilter?: string;
  onUpdateAttempt: (attempt: StudentAttempt) => void;
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', title: string, description?: string) => void;
}

export const GuruMonitoring: React.FC<GuruMonitoringProps> = ({
  db,
  teacher,
  initialPackageId,
  initialClassFilter,
  onUpdateAttempt,
  onNotify,
}) => {
  const myPackages = db.packages.filter((p) => p.teacherId === teacher.id);
  const [selectedPackageId, setSelectedPackageId] = useState(
    initialPackageId && myPackages.some((p) => p.id === initialPackageId)
      ? initialPackageId
      : myPackages[0]?.id || ''
  );
  const [classFilter, setClassFilter] = useState(initialClassFilter || 'semua');
  const [detailAttempt, setDetailAttempt] = useState<{
    student: User;
    attempt?: StudentAttempt;
  } | null>(null);
  const [teacherCommentDraft, setTeacherCommentDraft] = useState('');
  const [uraianScoreDrafts, setUraianScoreDrafts] = useState<Record<string, number>>({});

  const activePkg = myPackages.find((p) => p.id === selectedPackageId);
  const subject = db.subjects.find((s) => s.id === activePkg?.subjectId);

  const targetStudents = activePkg
    ? db.users.filter(
        (u) =>
          u.role === 'murid' &&
          isPackageTargetForStudent(activePkg, u.kelas) &&
          (classFilter === 'semua' || u.kelas === classFilter)
      )
    : [];

  const availableClasses = Array.from(
    new Set(
      db.users
        .filter((u) => u.role === 'murid' && (!activePkg || isPackageTargetForStudent(activePkg, u.kelas)))
        .map((u) => u.kelas)
        .filter(Boolean)
    )
  ) as string[];

  const rows = targetStudents.map((student) => {
    const attempt = db.attempts.find(
      (a) => a.packageId === activePkg?.id && a.studentId === student.id
    );
    return { student, attempt };
  });

  const completedRows = rows.filter((r) => Boolean(r.attempt?.stage3?.completedAt));
  const avgScore =
    completedRows.length > 0
      ? Math.round(
          completedRows.reduce((acc, r) => {
            const s3 = r.attempt!.stage3!;
            return acc + (s3.maxScore > 0 ? (s3.finalScore / s3.maxScore) * 100 : 0);
          }, 0) / completedRows.length
        )
      : 0;
  const totalViolations = rows.reduce(
    (acc, r) => acc + (r.attempt?.stage3?.tabViolations || 0),
    0
  );

  const openDetail = (student: User, attempt?: StudentAttempt) => {
    setDetailAttempt({ student, attempt });
    setTeacherCommentDraft(attempt?.stage2?.teacherComment || '');
    setUraianScoreDrafts(attempt?.stage3?.uraianScores || {});
  };

  const handleSaveEvaluation = () => {
    if (!detailAttempt?.attempt || !activePkg) return;
    const att = detailAttempt.attempt;
    const updated: StudentAttempt = {
      ...att,
      updatedAt: new Date().toISOString(),
    };

    if (updated.stage2) {
      updated.stage2 = {
        ...updated.stage2,
        teacherComment: teacherCommentDraft.trim(),
      };
    }

    if (updated.stage3) {
      const recalculated = computeAttemptSumatifScores(
        activePkg,
        updated.stage3.answers,
        uraianScoreDrafts
      );
      updated.stage3 = {
        ...updated.stage3,
        finalScore: recalculated.finalScore,
        uraianScores: recalculated.uraianScores,
      };
    }

    onUpdateAttempt(updated);
    setDetailAttempt({ student: detailAttempt.student, attempt: updated });
    onNotify('success', 'Penilaian guru disimpan', `Catatan & nilai ${detailAttempt.student.name} diperbarui.`);
  };

  const handleExportCsv = () => {
    if (!activePkg) return;
    const headers = [
      'Nama Murid',
      'NISN',
      'Kelas',
      'Asesmen Awal (Persen)',
      'Kategori Kesiapan',
      'Status Formatif & Refleksi',
      'Nilai Sumatif',
      'Skor Maksimal Sumatif',
      'Pelanggaran Pindah Tab',
      'Waktu Selesai Sumatif',
    ];
    const dataRows = rows.map(({ student, attempt }) => [
      student.name,
      student.identityNumber || '-',
      student.kelas || '-',
      attempt?.stage1 ? `${attempt.stage1.percent}%` : '-',
      attempt?.stage1?.level || '-',
      attempt?.stage2?.completedAt ? 'Selesai' : 'Belum',
      attempt?.stage3?.completedAt ? attempt.stage3.finalScore : '-',
      attempt?.stage3?.completedAt ? attempt.stage3.maxScore : '-',
      attempt?.stage3?.tabViolations ?? 0,
      attempt?.stage3?.completedAt ? formatDateTimeID(attempt.stage3.completedAt) : 'Belum Selesai',
    ]);
    downloadCsvFile(
      headers,
      dataRows,
      `rekap-${activePkg.topic.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`
    );
    onNotify('success', 'Rekap CSV diunduh', 'Berkas siap dibuka di Microsoft Excel atau Google Sheets.');
  };

  if (myPackages.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
        <p className="text-sm font-semibold text-slate-900">Belum ada paket asesmen untuk dipantau</p>
        <p className="text-xs text-slate-500 mt-1">
          Buat paket materi terlebih dahulu di menu Paket Asesmen.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Print-Only Formal Letterhead */}
      <div className="hidden print-only mb-6 pb-4 border-b-2 border-slate-900">
        <div className="flex items-center gap-4">
          <SchoolLogo
            customLogoDataUrl={db.school.customLogoDataUrl}
            schoolName={db.school.schoolName}
            size="lg"
          />
          <div>
            <h1 className="text-lg font-bold text-slate-900">{db.school.schoolName}</h1>
            <p className="text-xs text-slate-700">{db.school.address}</p>
            <p className="text-xs font-semibold text-slate-800 mt-1">
              Laporan Hasil Asesmen Pembelajaran Mendalam · {subject?.name} · {activePkg?.topic}
            </p>
          </div>
        </div>
      </div>

      {/* Filter & Export Controls */}
      <div className="no-print bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
          <select
            value={selectedPackageId}
            onChange={(e) => {
              setSelectedPackageId(e.target.value);
              setClassFilter('semua');
            }}
            aria-label="Pilih Paket Asesmen"
            className="px-3.5 py-2 text-sm font-semibold bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600 max-w-md"
          >
            {myPackages.map((p) => (
              <option key={p.id} value={p.id}>
                {p.topic} ({p.kelasTarget})
              </option>
            ))}
          </select>

          <select
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
            aria-label="Filter Kelas Murid"
            className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
          >
            <option value="semua">Semua Kelas Target</option>
            {availableClasses.map((kls) => (
              <option key={kls} value={kls}>
                {kls}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl whitespace-nowrap"
          >
            <Download className="w-4 h-4 text-teal-600" />
            Unduh CSV (Excel)
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0f2942] hover:bg-[#163a5c] rounded-xl whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            Cetak Laporan PDF
          </button>
        </div>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 print-shadow-none">
          <p className="text-xs font-medium text-slate-500">Murid Target</p>
          <p className="text-2xl font-bold text-slate-900 mt-1 font-mono tabular-nums">
            {rows.length}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 print-shadow-none">
          <p className="text-xs font-medium text-slate-500">Tuntas 3 Tahap</p>
          <p className="text-2xl font-bold text-teal-700 mt-1 font-mono tabular-nums">
            {completedRows.length}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 print-shadow-none">
          <p className="text-xs font-medium text-slate-500">Rata-Rata Sumatif</p>
          <p className="text-2xl font-bold text-slate-900 mt-1 font-mono tabular-nums">
            {avgScore}%
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 print-shadow-none">
          <p className="text-xs font-medium text-slate-500">Catatan Pindah Tab</p>
          <p className="text-2xl font-bold text-rose-600 mt-1 font-mono tabular-nums">
            {totalViolations}
          </p>
        </div>
      </div>

      {/* Results Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden print-shadow-none">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                <th className="py-3 px-5">Nama Murid & Kelas</th>
                <th className="py-3 px-4">Tahap 1: Asesmen Awal</th>
                <th className="py-3 px-4">Tahap 2: Formatif & Refleksi</th>
                <th className="py-3 px-4 text-right">Tahap 3: Nilai Sumatif</th>
                <th className="py-3 px-4 text-center">Integritas Tab</th>
                <th className="no-print py-3 px-5 text-right">Detail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-xs text-slate-500">
                    Tidak ada murid pada kelas target paket ini.
                  </td>
                </tr>
              ) : (
                rows.map(({ student, attempt }) => {
                  const s1 = attempt?.stage1;
                  const s2 = attempt?.stage2;
                  const s3 = attempt?.stage3;
                  return (
                    <tr key={student.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3.5 px-5">
                        <p className="font-semibold text-slate-900">{student.name}</p>
                        <p className="text-xs text-slate-500 font-mono">
                          {student.kelas} · NISN {student.identityNumber || '-'}
                        </p>
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        {s1 ? (
                          <div>
                            <span
                              className={`font-semibold ${
                                s1.level === 'Lanjut'
                                  ? 'text-emerald-700'
                                  : s1.level === 'Menengah'
                                    ? 'text-sky-700'
                                    : 'text-amber-700'
                              }`}
                            >
                              {s1.level}
                            </span>
                            <span className="text-slate-500 font-mono tabular-nums ml-1.5">
                              ({s1.percent}%)
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-400">Belum dikerjakan</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        {s2?.completedAt ? (
                          <div>
                            <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Tuntas ({s2.checkedItemIds.length} ceklis)
                            </span>
                            {typeof s2.practiceMaxScore === 'number' && s2.practiceMaxScore > 0 && (
                              <span className="block text-[11px] text-slate-500 font-mono mt-0.5">
                                Latihan: {s2.practiceScore ?? 0}/{s2.practiceMaxScore}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400">Belum diisi</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums">
                        {s3?.completedAt ? (
                          <span className="font-bold text-[#0f2942]">
                            {s3.finalScore} / {s3.maxScore}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400 font-sans">Belum ujian</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-center text-xs">
                        {s3 ? (
                          s3.tabViolations > 0 ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-rose-700 font-mono tabular-nums">
                              <AlertTriangle className="w-3.5 h-3.5" />
                              {s3.tabViolations}x keluar
                            </span>
                          ) : (
                            <span className="font-medium text-emerald-700">Tertib (0)</span>
                          )
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="no-print py-3.5 px-5 text-right">
                        <button
                          type="button"
                          disabled={!attempt}
                          onClick={() => openDetail(student, attempt)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl transition-colors ${
                            attempt
                              ? 'text-[#0f2942] bg-slate-100 hover:bg-slate-200'
                              : 'text-slate-300 bg-slate-50 cursor-not-allowed'
                          }`}
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Tinjau
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Print Signature Block */}
      <div className="hidden print-only mt-10 grid grid-cols-2 gap-8 text-xs text-slate-800">
        <div>
          <p>Mengetahui,</p>
          <p>Kepala {db.school.schoolName}</p>
          <div className="h-16" />
          <p className="font-bold underline">{db.school.principalName}</p>
          <p>NIP. {db.school.principalNip}</p>
        </div>
        <div>
          <p>Sidayu Gresik, {new Intl.DateTimeFormat('id-ID', { dateStyle: 'long' }).format(new Date())}</p>
          <p>Guru Mata Pelajaran</p>
          <div className="h-16" />
          <p className="font-bold underline">{teacher.name}</p>
          <p>NIP. {teacher.identityNumber || '-'}</p>
        </div>
      </div>

      {/* Student Detail & Grading Modal */}
      {detailAttempt && detailAttempt.attempt && activePkg && (
        <div
          role="dialog"
          aria-modal="true"
          className="no-print fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-xs"
        >
          <div className="w-full max-w-3xl bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Portofolio Asesmen: {detailAttempt.student.name}
                </h3>
                <p className="text-xs text-slate-500">
                  {detailAttempt.student.kelas} · {activePkg.topic}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailAttempt(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-6">
              {/* Stage 1 Summary */}
              {detailAttempt.attempt.stage1 && (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-xs font-semibold text-slate-500">Tahap 1 — Asesmen Awal</p>
                  <p className="text-sm font-bold text-slate-900 mt-1">
                    Kategori Kesiapan: {detailAttempt.attempt.stage1.level} (
                    {detailAttempt.attempt.stage1.percent}% · Skor{' '}
                    {detailAttempt.attempt.stage1.score}/{detailAttempt.attempt.stage1.maxScore})
                  </p>
                </div>
              )}

              {/* Stage 2 Formatif & Refleksi */}
              {detailAttempt.attempt.stage2 && (
                <div className="space-y-4 border-t border-slate-200 pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-sm font-bold text-slate-900">
                      Tahap 2 — Formatif, Studi Kasus & Jurnal Refleksi
                    </h4>
                    {typeof detailAttempt.attempt.stage2.practiceMaxScore === 'number' &&
                      detailAttempt.attempt.stage2.practiceMaxScore > 0 && (
                        <span className="text-xs font-mono font-bold text-teal-700">
                          Latihan Formatif: {detailAttempt.attempt.stage2.practiceScore ?? 0} /{' '}
                          {detailAttempt.attempt.stage2.practiceMaxScore}
                        </span>
                      )}
                  </div>
                  {detailAttempt.attempt.stage2.caseAnalysis && (
                    <div>
                      <p className="text-xs font-semibold text-slate-600 mb-1">
                        Jawaban Studi Kasus ({activePkg.formative.caseTitle}):
                      </p>
                      <p className="text-sm text-slate-800 bg-slate-50 p-3.5 rounded-xl border border-slate-200 whitespace-pre-line leading-relaxed">
                        {detailAttempt.attempt.stage2.caseAnalysis}
                      </p>
                    </div>
                  )}

                  <div>
                    <p className="text-xs font-semibold text-slate-600 mb-1.5">
                      Jawaban Jurnal Refleksi:
                    </p>
                    <div className="space-y-2.5">
                      {activePkg.formative.reflectionQuestions.map((rq, idx) => (
                        <div key={rq.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                          <p className="text-xs font-semibold text-slate-700">
                            {idx + 1}. {rq.question}
                          </p>
                          <p className="text-sm text-slate-900 mt-1">
                            {detailAttempt.attempt?.stage2?.reflectionAnswers[rq.id] || '-'}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Umpan Balik Kualitatif Guru untuk Murid
                    </label>
                    <textarea
                      rows={2}
                      value={teacherCommentDraft}
                      onChange={(e) => setTeacherCommentDraft(e.target.value)}
                      placeholder="Berikan apresiasi atau saran perbaikan untuk murid..."
                      className="w-full p-3 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
                    />
                  </div>
                </div>
              )}

              {/* Stage 3 Sumatif & Uraian Grading */}
              {detailAttempt.attempt.stage3 && (
                <div className="space-y-4 border-t border-slate-200 pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-sm font-bold text-slate-900">
                      Tahap 3 — Evaluasi Sumatif & Integritas Ujian
                    </h4>
                    <span className="text-sm font-mono font-bold text-[#0f2942]">
                      Skor Akhir: {detailAttempt.attempt.stage3.finalScore} /{' '}
                      {detailAttempt.attempt.stage3.maxScore}
                    </span>
                  </div>

                  {detailAttempt.attempt.stage3.tabViolations > 0 && (
                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 space-y-1">
                      <p className="font-bold flex items-center gap-1.5">
                        <ShieldAlert className="w-4 h-4" />
                        Terdeteksi {detailAttempt.attempt.stage3.tabViolations}x perpindahan tab/jendela:
                      </p>
                      <ul className="list-disc pl-5 font-mono text-[11px]">
                        {detailAttempt.attempt.stage3.violationLogs.map((log, i) => (
                          <li key={i}>{log}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Uraian Manual Score Adjustment */}
                  {activePkg.sumatifQuestions
                    .filter((q) => q.type === 'uraian')
                    .map((uq, i) => {
                      const ansText = String(detailAttempt.attempt?.stage3?.answers[uq.id] || '-');
                      const currentScore =
                        uraianScoreDrafts[uq.id] ??
                        detailAttempt.attempt?.stage3?.uraianScores?.[uq.id] ??
                        0;
                      return (
                        <div key={uq.id} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                          <p className="text-xs font-semibold text-slate-700">
                            Koreksi Soal Uraian #{i + 1}: {uq.prompt}
                          </p>
                          <p className="text-sm font-mono bg-white p-3 rounded-lg border border-slate-200 whitespace-pre-wrap text-slate-900">
                            {ansText}
                          </p>
                          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                            <span className="text-[11px] text-slate-500">
                              Rubrik: {uq.rubricHint || '-'}
                            </span>
                            <div className="flex items-center gap-2">
                              <label className="text-xs font-semibold text-slate-700">
                                Skor Guru (maks {uq.points}):
                              </label>
                              <input
                                type="number"
                                min={0}
                                max={uq.points}
                                value={currentScore}
                                onChange={(e) =>
                                  setUraianScoreDrafts((prev) => ({
                                    ...prev,
                                    [uq.id]: Math.max(0, Math.min(uq.points, Number(e.target.value))),
                                  }))
                                }
                                className="w-20 px-2.5 py-1 text-sm font-mono text-center border border-slate-300 rounded-lg bg-white"
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                </div>
              )}
            </div>

            <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setDetailAttempt(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-xl"
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={handleSaveEvaluation}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl"
              >
                <Save className="w-4 h-4" />
                Simpan Umpan Balik & Nilai
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
