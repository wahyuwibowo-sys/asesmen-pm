import React from 'react';
import { ArrowLeft, Award, CheckCircle2, Printer, ShieldAlert, ShieldCheck } from 'lucide-react';
import { getReadinessFeedback } from '../../data/seedData';
import { AppDatabase, AssessmentPackage, StudentAttempt, User } from '../../types';
import { formatDateTimeID } from '../../utils/storage';
import { SchoolLogo } from '../SchoolLogo';

interface MuridResultCardProps {
  db: AppDatabase;
  student: User;
  pkg: AssessmentPackage;
  attempt?: StudentAttempt;
  onBack: () => void;
}

export const MuridResultCard: React.FC<MuridResultCardProps> = ({
  db,
  student,
  pkg,
  attempt,
  onBack,
}) => {
  const subject = db.subjects.find((s) => s.id === pkg.subjectId);
  const teacher = db.users.find((u) => u.id === pkg.teacherId);
  const s1 = attempt?.stage1;
  const s2 = attempt?.stage2;
  const s3 = attempt?.stage3;

  const percentSumatif =
    s3 && s3.maxScore > 0 ? Math.round((s3.finalScore / s3.maxScore) * 100) : 0;
  const predikat =
    percentSumatif >= 90
      ? 'Sangat Baik (A)'
      : percentSumatif >= 78
        ? 'Baik (B)'
        : percentSumatif >= 65
          ? 'Cukup (C)'
          : 'Perlu Pendampingan (D)';

  return (
    <div className="space-y-6">
      {/* Action Bar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl"
        >
          <ArrowLeft className="w-4 h-4" />
          Kembali ke Beranda
        </button>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0f2942] hover:bg-[#163a5c] rounded-xl"
        >
          <Printer className="w-4 h-4" />
          Cetak / Unduh Bukti Belajar (PDF)
        </button>
      </div>

      {/* Printable Certificate / Result Card */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-10 print-shadow-none max-w-4xl mx-auto">
        {/* School Letterhead */}
        <div className="pb-6 border-b-2 border-[#0f2942] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <SchoolLogo
              customLogoDataUrl={db.school.customLogoDataUrl}
              schoolName={db.school.schoolName}
              size="lg"
            />
            <div>
              <p className="text-xs font-semibold text-teal-700">
                Kartu Hasil & Bukti Belajar Pembelajaran Mendalam
              </p>
              <h2 className="text-xl font-bold text-slate-900">{db.school.schoolName}</h2>
              <p className="text-xs text-slate-500 mt-0.5">{db.school.address}</p>
            </div>
          </div>
          <div className="text-left sm:text-right text-xs text-slate-600 font-mono">
            <p>Tahun Pelajaran {db.school.academicYear}</p>
            <p>Semester {db.school.semester}</p>
          </div>
        </div>

        {/* Student & Package Identity */}
        <div className="py-6 border-b border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
          <div className="space-y-1.5">
            <p className="text-xs text-slate-500">Identitas Murid</p>
            <p className="font-bold text-slate-900 text-base">{student.name}</p>
            <p className="text-xs text-slate-600 font-mono">
              NISN: {student.identityNumber || '-'} · Kelas: {student.kelas || '-'}
            </p>
          </div>
          <div className="space-y-1.5">
            <p className="text-xs text-slate-500">Materi Asesmen</p>
            <p className="font-bold text-slate-900">{pkg.topic}</p>
            <p className="text-xs text-slate-600">
              {subject?.name || '-'} · Pengampu: {teacher?.name || '-'}
            </p>
          </div>
        </div>

        {/* 3 Stage Results Breakdown */}
        <div className="py-6 space-y-6">
          {/* Stage 1 */}
          <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 print-break-inside-avoid">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                Tahap 1: Asesmen Awal (Memahami)
              </h3>
              {s1 && (
                <span className="text-xs font-mono font-bold text-teal-700">
                  Kesiapan: {s1.level} ({s1.percent}%)
                </span>
              )}
            </div>
            {s1 ? (
              <p className="text-xs text-slate-700 mt-2 leading-relaxed">
                {getReadinessFeedback(s1.level, pkg)}
              </p>
            ) : (
              <p className="text-xs text-slate-500 mt-2">Belum diselesaikan.</p>
            )}
          </div>

          {/* Stage 2 */}
          <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 print-break-inside-avoid space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                Tahap 2: Asesmen Formatif & Refleksi (Mengaplikasi & Merefleksi)
              </h3>
              {s2?.completedAt && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Tuntas ({s2.checkedItemIds.length}/{pkg.formative.checklistItems.length} ceklis)
                </span>
              )}
            </div>
            {s2 ? (
              <>
                {typeof s2.practiceMaxScore === 'number' && s2.practiceMaxScore > 0 && (
                  <p className="text-xs font-semibold text-teal-800 font-mono">
                    Skor Latihan Formatif: {s2.practiceScore ?? 0} / {s2.practiceMaxScore} poin
                  </p>
                )}
                {s2.caseAnalysis && (
                  <div>
                    <p className="text-xs font-semibold text-slate-600">
                      Ringkasan Analisis Kasus ({pkg.formative.caseTitle}):
                    </p>
                    <p className="text-xs text-slate-800 mt-1 whitespace-pre-line leading-relaxed">
                      {s2.caseAnalysis}
                    </p>
                  </div>
                )}
                {s2.teacherComment && (
                  <div className="p-3 rounded-xl bg-white border border-teal-200">
                    <p className="text-xs font-semibold text-teal-800">Catatan Umpan Balik Guru:</p>
                    <p className="text-xs text-slate-700 mt-1">{s2.teacherComment}</p>
                  </div>
                )}
              </>
            ) : (
              <p className="text-xs text-slate-500">Belum diselesaikan.</p>
            )}
          </div>

          {/* Stage 3 */}
          <div className="p-5 rounded-2xl bg-[#0f2942] text-white print-break-inside-avoid">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-xs text-teal-300 font-semibold">
                  Tahap 3: Asesmen Sumatif Terkendali (Evaluasi)
                </p>
                <div className="flex items-baseline gap-3 mt-1">
                  <span className="text-3xl font-bold font-mono tabular-nums">
                    {s3 ? `${s3.finalScore} / ${s3.maxScore}` : '-'}
                  </span>
                  {s3 && (
                    <span className="text-sm font-semibold text-teal-200">
                      ({percentSumatif}% · {predikat})
                    </span>
                  )}
                </div>
                {s3 && (
                  <p className="text-xs text-slate-300 mt-1.5 font-mono">
                    Diselesaikan pada {formatDateTimeID(s3.completedAt)}
                  </p>
                )}
              </div>

              {s3 && (
                <div className="p-3.5 rounded-xl bg-white/10 text-xs space-y-1 shrink-0">
                  <p className="font-semibold flex items-center gap-1.5">
                    {s3.tabViolations === 0 ? (
                      <>
                        <ShieldCheck className="w-4 h-4 text-teal-300" />
                        Integritas Ujian: Tertib
                      </>
                    ) : (
                      <>
                        <ShieldAlert className="w-4 h-4 text-amber-300" />
                        Catatan Fokus: {s3.tabViolations}x keluar tab
                      </>
                    )}
                  </p>
                  <p className="text-slate-300 flex items-center gap-1.5">
                    <Award className="w-3.5 h-3.5 text-teal-300" />
                    Bukti sah penyelesaian 3 tahap
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Signature Footer for Print */}
        <div className="pt-6 border-t border-slate-200 flex flex-col sm:flex-row sm:items-end justify-between gap-6 text-xs text-slate-600">
          <div>
            <p>Dicetak dari Sistem Asesmen Pembelajaran Mendalam</p>
            <p className="font-semibold text-slate-800">{db.school.schoolName}</p>
          </div>
          <div className="sm:text-right">
            <p>Guru Pengampu Mata Pelajaran,</p>
            <p className="font-bold text-slate-900 mt-8">{teacher?.name || '-'}</p>
            <p className="font-mono">NIP. {teacher?.identityNumber || '-'}</p>
          </div>
        </div>
      </div>
    </div>
  );
};
