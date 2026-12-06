import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  KeyRound,
  Lock,
  Maximize2,
  Send,
  ShieldAlert,
} from 'lucide-react';
import {
  computeAttemptSumatifScores,
  computeFormativeQuestionScores,
  computeStage1Scores,
  getInitialQuestionType,
  getReadinessFeedback,
  getShuffledMatchingChoices,
  isAnswerValueFilled,
  QUESTION_TYPE_LABELS,
} from '../../data/seedData';
import {
  AssessmentPackage,
  MatchingPair,
  QuestionType,
  StudentAttempt,
  SumatifAnswerValue,
  SumatifStatement,
  User,
} from '../../types';
import { ConfirmModal } from '../UiPrimitives';

interface MuridAssessmentFlowProps {
  pkg: AssessmentPackage;
  subjectName: string;
  student: User;
  existingAttempt?: StudentAttempt;
  onSaveAttempt: (attempt: StudentAttempt) => void;
  onFinishToResult: (pkgId: string) => void;
  onExit: () => void;
  onExamActiveChange: (isExamActive: boolean) => void;
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', title: string, description?: string) => void;
}

interface QuestionInputBlockProps {
  questionId: string;
  inputPrefix: string;
  type: QuestionType;
  options?: Array<{ id: string; text: string }>;
  statements?: SumatifStatement[];
  matchingPairs?: MatchingPair[];
  value: SumatifAnswerValue | undefined;
  onChange: (val: SumatifAnswerValue) => void;
  showOptionLetters?: boolean;
  uraianPlaceholder?: string;
}

const QuestionInputBlock: React.FC<QuestionInputBlockProps> = ({
  questionId,
  inputPrefix,
  type,
  options = [],
  statements = [],
  matchingPairs = [],
  value,
  onChange,
  showOptionLetters = true,
  uraianPlaceholder = 'Tuliskan jawaban uraian atau langkah penyelesaian Anda di sini...',
}) => {
  if (type === 'pg') {
    return (
      <div className="space-y-2.5">
        {options.map((opt, idx) => {
          const selected = value === opt.id;
          return (
            <label
              key={opt.id}
              className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors ${
                selected
                  ? 'bg-teal-50/70 border-teal-600 text-slate-900'
                  : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-800'
              }`}
            >
              <input
                type="radio"
                name={`${inputPrefix}-${questionId}`}
                checked={selected}
                onChange={() => onChange(opt.id)}
                className="mt-0.5 w-4 h-4 accent-teal-600 shrink-0"
              />
              <span className="text-sm leading-snug">
                {showOptionLetters && (
                  <strong className="font-mono mr-1.5">{String.fromCharCode(65 + idx)}.</strong>
                )}
                {opt.text}
              </span>
            </label>
          );
        })}
      </div>
    );
  }

  if (type === 'pgk') {
    const currentList = Array.isArray(value) ? (value as string[]) : [];
    return (
      <div className="space-y-2.5">
        <p className="text-xs text-slate-500">Centang semua jawaban yang menurut Anda benar:</p>
        {options.map((opt) => {
          const checked = currentList.includes(opt.id);
          return (
            <label
              key={opt.id}
              className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors ${
                checked
                  ? 'bg-teal-50/70 border-teal-600 text-slate-900'
                  : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-800'
              }`}
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={() => {
                  const nextList = checked
                    ? currentList.filter((id) => id !== opt.id)
                    : [...currentList, opt.id];
                  onChange(nextList);
                }}
                className="mt-0.5 w-4 h-4 accent-teal-600 rounded shrink-0"
              />
              <span className="text-sm leading-snug">{opt.text}</span>
            </label>
          );
        })}
      </div>
    );
  }

  if (type === 'bsm') {
    const ansMap =
      value && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, boolean>)
        : {};
    return (
      <div className="space-y-3">
        {statements.map((st, idx) => {
          const stVal = ansMap[st.id];
          return (
            <div
              key={st.id}
              className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <p className="text-sm text-slate-800 flex-1">
                <span className="font-mono text-slate-500 mr-1.5">{idx + 1}.</span>
                {st.text}
              </p>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onChange({ ...ansMap, [st.id]: true })}
                  className={`px-3.5 py-2 text-xs font-semibold rounded-xl border transition-colors min-h-[40px] ${
                    stVal === true
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  Benar
                </button>
                <button
                  type="button"
                  onClick={() => onChange({ ...ansMap, [st.id]: false })}
                  className={`px-3.5 py-2 text-xs font-semibold rounded-xl border transition-colors min-h-[40px] ${
                    stVal === false
                      ? 'bg-rose-600 text-white border-rose-600'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  Salah
                </button>
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  if (type === 'jodoh') {
    const choices = getShuffledMatchingChoices(questionId, matchingPairs);
    const ansMap =
      value && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, string>)
        : {};
    return (
      <div className="space-y-3">
        <p className="text-xs text-slate-500">
          Pasangkan setiap pernyataan di sisi kiri dengan jawaban yang sesuai di sisi kanan:
        </p>
        <div className="space-y-2.5">
          {matchingPairs.map((mp, idx) => (
            <div
              key={mp.id}
              className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 grid grid-cols-1 md:grid-cols-12 gap-3 items-center"
            >
              <div className="md:col-span-6 text-sm text-slate-800 leading-snug">
                <span className="font-mono font-semibold text-slate-500 mr-1.5">{idx + 1}.</span>
                {mp.leftText}
              </div>
              <div className="md:col-span-6">
                <select
                  value={typeof ansMap[mp.id] === 'string' ? ansMap[mp.id] : ''}
                  onChange={(e) => onChange({ ...ansMap, [mp.id]: e.target.value })}
                  className="w-full px-3 py-2.5 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600"
                >
                  <option value="">-- Pilih pasangan --</option>
                  {choices.map((c, cIdx) => (
                    <option key={c.id} value={c.id}>
                      {String.fromCharCode(65 + cIdx)}. {c.text}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          ))}
        </div>
        {choices.length > 0 && (
          <div className="p-3 rounded-xl bg-white border border-slate-200 text-xs text-slate-600 space-y-1">
            <p className="font-semibold text-slate-700">Daftar Pilihan Pasangan:</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {choices.map((c, cIdx) => (
                <p key={c.id}>
                  <span className="font-mono font-bold text-teal-700 mr-1">
                    {String.fromCharCode(65 + cIdx)}.
                  </span>
                  {c.text}
                </p>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <textarea
      rows={4}
      value={typeof value === 'string' ? value : ''}
      onChange={(e) => onChange(e.target.value)}
      placeholder={uraianPlaceholder}
      className="w-full p-3.5 text-sm font-mono border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600"
    />
  );
};

export const MuridAssessmentFlow: React.FC<MuridAssessmentFlowProps> = ({
  pkg,
  subjectName,
  student,
  existingAttempt,
  onSaveAttempt,
  onFinishToResult,
  onExit,
  onExamActiveChange,
  onNotify,
}) => {
  const buildBaseAttempt = (): StudentAttempt =>
    existingAttempt
      ? structuredClone(existingAttempt)
      : {
          id: `att-${pkg.id}-${student.id}`,
          packageId: pkg.id,
          studentId: student.id,
          updatedAt: new Date().toISOString(),
        };

  const initialStage = (): 1 | 2 | 3 => {
    if (!existingAttempt?.stage1?.completedAt) return 1;
    if (!existingAttempt?.stage2?.completedAt) return 2;
    return 3;
  };

  const [activeStage, setActiveStage] = useState<1 | 2 | 3>(initialStage);

  // Stage 1 State
  const [s1Answers, setS1Answers] = useState<Record<string, SumatifAnswerValue>>(
    existingAttempt?.stage1?.answers || {}
  );
  const [s1Submitted, setS1Submitted] = useState(Boolean(existingAttempt?.stage1?.completedAt));

  // Stage 2 State
  const [s2QuestionAnswers, setS2QuestionAnswers] = useState<Record<string, SumatifAnswerValue>>(
    existingAttempt?.stage2?.questionAnswers || {}
  );
  const [caseAnalysis, setCaseAnalysis] = useState(existingAttempt?.stage2?.caseAnalysis || '');
  const [checkedIds, setCheckedIds] = useState<string[]>(
    existingAttempt?.stage2?.checkedItemIds || []
  );
  const [reflectionAnswers, setReflectionAnswers] = useState<Record<string, string>>(
    existingAttempt?.stage2?.reflectionAnswers || {}
  );

  // Stage 3 Exam Security & State
  const [tokenInput, setTokenInput] = useState('');
  const [tokenError, setTokenError] = useState('');
  const [examStarted, setExamStarted] = useState(false);
  const [examAnswers, setExamAnswers] = useState<Record<string, SumatifAnswerValue>>({});
  const [currentQuestionIdx, setCurrentQuestionIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(pkg.durationMinutes * 60);
  const [tabViolations, setTabViolations] = useState(0);
  const [violationLogs, setViolationLogs] = useState<string[]>([]);
  const [violationBanner, setViolationBanner] = useState(false);
  const [confirmSubmitExam, setConfirmSubmitExam] = useState(false);

  const lastViolationTimeRef = useRef<number>(0);
  const examAnswersRef = useRef(examAnswers);
  examAnswersRef.current = examAnswers;
  const tabViolationsRef = useRef(tabViolations);
  tabViolationsRef.current = tabViolations;
  const violationLogsRef = useRef(violationLogs);
  violationLogsRef.current = violationLogs;
  const examStartTimeRef = useRef<string>('');

  // Notify parent when active sumatif exam starts/ends (to hide bottom nav)
  useEffect(() => {
    onExamActiveChange(examStarted);
    return () => onExamActiveChange(false);
  }, [examStarted, onExamActiveChange]);

  // Countdown Timer during Stage 3 Exam
  useEffect(() => {
    if (!examStarted) return;
    const interval = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          finalizeSumatifExam(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [examStarted]);

  // Anti-cheat Tab & Window Switch Detection during Stage 3 Exam
  useEffect(() => {
    if (!examStarted) return;

    const recordViolation = (reason: string) => {
      const now = Date.now();
      if (now - lastViolationTimeRef.current < 1200) return;
      lastViolationTimeRef.current = now;

      const timeStr = new Intl.DateTimeFormat('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }).format(new Date());

      setTabViolations((c) => c + 1);
      setViolationLogs((logs) => [...logs, `[${timeStr}] ${reason}`]);
      setViolationBanner(true);
    };

    const handleVisibility = () => {
      if (document.hidden) {
        recordViolation('Berpindah tab atau meminimalkan jendela peramban');
      }
    };

    const handleBlur = () => {
      recordViolation('Fokus keluar dari jendela ujian');
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('blur', handleBlur);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('blur', handleBlur);
    };
  }, [examStarted]);

  // --- STAGE 1 SUBMIT ---
  const handleSubmitStage1 = (e: React.FormEvent) => {
    e.preventDefault();
    const missing = pkg.initialQuestions.some((q) => {
      const qType = getInitialQuestionType(q);
      const expected =
        qType === 'bsm'
          ? (q.statements || []).length
          : qType === 'jodoh'
            ? (q.matchingPairs || []).length
            : undefined;
      return !isAnswerValueFilled(s1Answers[q.id], expected);
    });
    if (missing) {
      onNotify(
        'warning',
        'Lengkapi semua pertanyaan',
        'Jawab seluruh soal pemetaan awal terlebih dahulu.'
      );
      return;
    }

    const { score, maxScore, percent, level } = computeStage1Scores(pkg, s1Answers);

    const next = buildBaseAttempt();
    next.updatedAt = new Date().toISOString();
    next.stage1 = {
      completedAt: new Date().toISOString(),
      answers: s1Answers,
      score,
      maxScore,
      percent,
      level,
    };
    onSaveAttempt(next);
    setS1Submitted(true);
    onNotify(
      'success',
      `Pemetaan Awal Selesai: Tingkat ${level}`,
      'Baca rekomendasi belajar Anda sebelum lanjut ke Tahap 2.'
    );
  };

  // --- STAGE 2 SUBMIT ---
  const formativeQuestions = pkg.formative.questions || [];
  const hasCaseStudy = Boolean(
    pkg.formative.caseScenario.trim() || pkg.formative.casePrompt.trim()
  );

  const handleSubmitStage2 = (e: React.FormEvent) => {
    e.preventDefault();

    if (formativeQuestions.length > 0) {
      const missingFq = formativeQuestions.some((fq) => {
        const expected =
          fq.type === 'bsm'
            ? (fq.statements || []).length
            : fq.type === 'jodoh'
              ? (fq.matchingPairs || []).length
              : undefined;
        return !isAnswerValueFilled(s2QuestionAnswers[fq.id], expected);
      });
      if (missingFq) {
        onNotify(
          'warning',
          'Latihan formatif belum lengkap',
          'Jawab seluruh soal latihan formatif terlebih dahulu.'
        );
        return;
      }
    }

    if (hasCaseStudy && caseAnalysis.trim().length < 20) {
      onNotify(
        'warning',
        'Analisis studi kasus terlalu singkat',
        'Tuliskan penjelasan solusi minimal 20 karakter.'
      );
      return;
    }

    const missingRef = pkg.formative.reflectionQuestions.some(
      (rq) => !(reflectionAnswers[rq.id] || '').trim()
    );
    if (missingRef) {
      onNotify(
        'warning',
        'Jurnal refleksi belum lengkap',
        'Isi seluruh pertanyaan refleksi belajar.'
      );
      return;
    }

    const practiceScores = computeFormativeQuestionScores(pkg, s2QuestionAnswers);

    const next = buildBaseAttempt();
    next.updatedAt = new Date().toISOString();
    next.stage2 = {
      completedAt: new Date().toISOString(),
      caseAnalysis: caseAnalysis.trim(),
      checkedItemIds: checkedIds,
      reflectionAnswers,
      questionAnswers: formativeQuestions.length > 0 ? s2QuestionAnswers : undefined,
      practiceScore: formativeQuestions.length > 0 ? practiceScores.score : undefined,
      practiceMaxScore: formativeQuestions.length > 0 ? practiceScores.maxScore : undefined,
      teacherComment: next.stage2?.teacherComment,
    };
    onSaveAttempt(next);
    onNotify(
      'success',
      'Tahap 2 Tuntas!',
      formativeQuestions.length > 0
        ? `Latihan formatif: ${practiceScores.score}/${practiceScores.maxScore} poin. Tahap 3 kini terbuka.`
        : 'Tahap 3 (Asesmen Sumatif Bertoken) kini terbuka.'
    );
    setActiveStage(3);
  };

  // --- STAGE 3 START & SUBMIT ---
  const handleStartExamWithToken = (e: React.FormEvent) => {
    e.preventDefault();
    setTokenError('');
    if (tokenInput.trim().toUpperCase() !== pkg.token.trim().toUpperCase()) {
      setTokenError('Token ujian tidak valid. Periksa kembali token dari guru pengampu.');
      return;
    }

    try {
      if (document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen().catch(() => {});
      }
    } catch {
      // ignore fullscreen denial
    }

    examStartTimeRef.current = new Date().toISOString();
    setSecondsLeft(pkg.durationMinutes * 60);
    setTabViolations(0);
    setViolationLogs([]);
    setCurrentQuestionIdx(0);
    setExamStarted(true);
  };

  const finalizeSumatifExam = (autoTimedOut = false) => {
    const computed = computeAttemptSumatifScores(pkg, examAnswersRef.current);
    const next = buildBaseAttempt();
    next.updatedAt = new Date().toISOString();
    next.stage3 = {
      startedAt: examStartTimeRef.current || new Date().toISOString(),
      completedAt: new Date().toISOString(),
      answers: examAnswersRef.current,
      autoScore: computed.autoScore,
      finalScore: computed.finalScore,
      maxScore: computed.maxScore,
      tabViolations: tabViolationsRef.current,
      violationLogs: violationLogsRef.current,
      uraianScores: computed.uraianScores,
    };
    onSaveAttempt(next);
    setExamStarted(false);
    setConfirmSubmitExam(false);

    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }

    onNotify(
      autoTimedOut ? 'warning' : 'success',
      autoTimedOut ? 'Waktu ujian habis — jawaban dikirim otomatis' : 'Asesmen Sumatif Selesai!',
      `Skor sementara Anda: ${computed.finalScore}/${computed.maxScore}`
    );
    onFinishToResult(pkg.id);
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const isStage1Done = Boolean(existingAttempt?.stage1?.completedAt) || s1Submitted;
  const isStage2Done = Boolean(existingAttempt?.stage2?.completedAt);

  const stage1Result = existingAttempt?.stage1;
  const currentQuestion = pkg.sumatifQuestions[currentQuestionIdx];

  const isQuestionAnswered = (qId: string): boolean => {
    const q = pkg.sumatifQuestions.find((item) => item.id === qId);
    const expected =
      q?.type === 'bsm'
        ? (q.statements || []).length
        : q?.type === 'jodoh'
          ? (q.matchingPairs || []).length
          : undefined;
    return isAnswerValueFilled(examAnswers[qId], expected);
  };

  return (
    <div className="space-y-6">
      {/* Header & 3-Stage Stepper (hidden during locked active sumatif exam to reduce distractions) */}
      {!examStarted && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={onExit}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl"
            >
              <ArrowLeft className="w-4 h-4" />
              Kembali ke Daftar Materi
            </button>
            <p className="text-xs text-slate-500">
              {subjectName} · {pkg.kelasTarget}
            </p>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900">{pkg.topic}</h2>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">{pkg.learningObjectives}</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2">
              <button
                type="button"
                onClick={() => setActiveStage(1)}
                className={`p-3 rounded-xl border text-left transition-colors ${
                  activeStage === 1
                    ? 'bg-[#0f2942] text-white border-[#0f2942]'
                    : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <p className="text-xs font-mono opacity-80">Tahap 1 · Memahami</p>
                <p className="text-sm font-bold mt-0.5 flex items-center justify-between">
                  Asesmen Awal
                  {isStage1Done && <CheckCircle2 className="w-4 h-4 text-teal-400" />}
                </p>
              </button>

              <button
                type="button"
                disabled={!isStage1Done}
                onClick={() => isStage1Done && setActiveStage(2)}
                className={`p-3 rounded-xl border text-left transition-colors ${
                  !isStage1Done
                    ? 'bg-slate-50 text-slate-400 border-slate-200 cursor-not-allowed'
                    : activeStage === 2
                      ? 'bg-[#0f2942] text-white border-[#0f2942]'
                      : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <p className="text-xs font-mono opacity-80">Tahap 2 · Mengaplikasi</p>
                <p className="text-sm font-bold mt-0.5 flex items-center justify-between">
                  Formatif & Refleksi
                  {!isStage1Done ? (
                    <Lock className="w-4 h-4" />
                  ) : (
                    isStage2Done && <CheckCircle2 className="w-4 h-4 text-teal-400" />
                  )}
                </p>
              </button>

              <button
                type="button"
                disabled={!isStage2Done}
                onClick={() => isStage2Done && setActiveStage(3)}
                className={`p-3 rounded-xl border text-left transition-colors ${
                  !isStage2Done
                    ? 'bg-slate-50 text-slate-400 border-slate-200 cursor-not-allowed'
                    : activeStage === 3
                      ? 'bg-[#0f2942] text-white border-[#0f2942]'
                      : 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <p className="text-xs font-mono opacity-80">Tahap 3 · Evaluasi</p>
                <p className="text-sm font-bold mt-0.5 flex items-center justify-between">
                  Sumatif Terkendali
                  {!isStage2Done && <Lock className="w-4 h-4" />}
                </p>
              </button>
            </div>
          </div>
        </>
      )}

      {/* ==================== TAHAP 1: ASESMEN AWAL ==================== */}
      {activeStage === 1 && (
        <div className="space-y-5">
          {s1Submitted && stage1Result ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
                <div>
                  <p className="text-xs font-semibold text-teal-700">Hasil Pemetaan Kesiapan Awal</p>
                  <h3 className="text-xl font-bold text-slate-900 mt-1">
                    Kategori Kesiapan: {stage1Result.level}
                  </h3>
                </div>
                <div className="text-right">
                  <p className="text-xs text-slate-500">Skor Pemetaan</p>
                  <p className="text-2xl font-bold font-mono tabular-nums text-[#0f2942]">
                    {stage1Result.percent}%
                  </p>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-teal-50/70 border border-teal-200 text-sm text-slate-800 leading-relaxed">
                <p className="font-bold text-teal-900 mb-1">Rekomendasi Fokus Belajar:</p>
                <p>{getReadinessFeedback(stage1Result.level, pkg)}</p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setS1Submitted(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl"
                >
                  Tinjau / Ulangi Asesmen Awal
                </button>
                <button
                  type="button"
                  onClick={() => setActiveStage(2)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl"
                >
                  Lanjut ke Tahap 2: Formatif & Refleksi
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmitStage1} className="space-y-4">
              {pkg.initialQuestions.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3">
                  <p className="text-sm text-slate-600">
                    Guru belum menambahkan butir asesmen awal pada materi ini.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      const next = buildBaseAttempt();
                      next.stage1 = {
                        completedAt: new Date().toISOString(),
                        answers: {},
                        score: 0,
                        maxScore: 0,
                        percent: 100,
                        level: 'Lanjut',
                      };
                      onSaveAttempt(next);
                      setS1Submitted(true);
                      setActiveStage(2);
                    }}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#0f2942] rounded-xl"
                  >
                    Lanjut ke Tahap 2
                  </button>
                </div>
              ) : (
                <>
                  {pkg.initialQuestions.map((q, idx) => {
                    const qType = getInitialQuestionType(q);
                    return (
                      <div
                        key={q.id}
                        className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-3"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-mono font-bold text-teal-700">
                            Pertanyaan Awal #{idx + 1}
                          </span>
                          <span className="font-semibold text-slate-500">
                            {QUESTION_TYPE_LABELS[qType]}
                          </span>
                        </div>
                        <p className="text-sm sm:text-base font-semibold text-slate-900 leading-relaxed whitespace-pre-line">
                          {q.prompt}
                        </p>
                        <QuestionInputBlock
                          questionId={q.id}
                          inputPrefix="iq"
                          type={qType}
                          options={q.options}
                          statements={q.statements}
                          matchingPairs={q.matchingPairs}
                          value={s1Answers[q.id]}
                          showOptionLetters={qType !== 'pg' || Boolean(q.correctOptionId)}
                          onChange={(val) =>
                            setS1Answers((prev) => ({ ...prev, [q.id]: val }))
                          }
                          uraianPlaceholder="Tuliskan pemahaman awal atau jawaban singkat Anda..."
                        />
                      </div>
                    );
                  })}
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-[#0f2942] hover:bg-[#163a5c] rounded-xl"
                    >
                      Kirim & Lihat Kesiapan Awal
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </>
              )}
            </form>
          )}
        </div>
      )}

      {/* ==================== TAHAP 2: FORMATIF & REFLEKSI ==================== */}
      {activeStage === 2 && (
        <form onSubmit={handleSubmitStage2} className="space-y-6">
          {/* Structured Formative Questions (PG, PGK, BSM, Uraian) */}
          {formativeQuestions.length > 0 && (
            <div className="space-y-4">
              <div className="bg-white rounded-2xl border border-slate-200 p-5">
                <h3 className="text-base font-bold text-slate-900">
                  Latihan Formatif Terstruktur ({formativeQuestions.length} butir)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Kerjakan soal latihan pemahaman materi berikut sebelum atau bersama analisis kasus.
                </p>
              </div>
              {formativeQuestions.map((fq, idx) => (
                <div
                  key={fq.id}
                  className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono font-bold text-[#0f2942]">
                      Latihan Formatif #{idx + 1}
                    </span>
                    <span className="font-semibold text-teal-700">
                      {QUESTION_TYPE_LABELS[fq.type]} · {fq.points} poin
                    </span>
                  </div>
                  <p className="text-sm sm:text-base font-semibold text-slate-900 leading-relaxed whitespace-pre-line">
                    {fq.prompt}
                  </p>
                  <QuestionInputBlock
                    questionId={fq.id}
                    inputPrefix="fq"
                    type={fq.type}
                    options={fq.options}
                    statements={fq.statements}
                    matchingPairs={fq.matchingPairs}
                    value={s2QuestionAnswers[fq.id]}
                    onChange={(val) =>
                      setS2QuestionAnswers((prev) => ({ ...prev, [fq.id]: val }))
                    }
                  />
                </div>
              ))}
            </div>
          )}

          {/* Case Study (if configured) */}
          {hasCaseStudy && (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
              <div>
                <p className="text-xs font-semibold text-teal-700">Studi Kasus Kontekstual</p>
                <h3 className="text-lg font-bold text-slate-900 mt-0.5">
                  {pkg.formative.caseTitle}
                </h3>
              </div>
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                {pkg.formative.caseScenario}
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-900 mb-2">
                  {pkg.formative.casePrompt}
                </label>
                <textarea
                  rows={5}
                  required
                  value={caseAnalysis}
                  onChange={(e) => setCaseAnalysis(e.target.value)}
                  placeholder="Tuliskan analisis dan langkah penyelesaian kasus Anda secara terstruktur..."
                  className="w-full p-3.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600"
                />
              </div>
            </div>
          )}

          {/* Checklist Penilaian Diri */}
          {pkg.formative.checklistItems.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-3">
              <h3 className="text-base font-bold text-slate-900">Ceklis Penilaian Diri</h3>
              <p className="text-xs text-slate-500">
                Centang kompetensi yang sudah Anda kuasai setelah mengerjakan latihan formatif.
              </p>
              <div className="space-y-2.5 pt-1">
                {pkg.formative.checklistItems.map((item) => {
                  const checked = checkedIds.includes(item.id);
                  return (
                    <label
                      key={item.id}
                      className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors ${
                        checked
                          ? 'bg-emerald-50/60 border-emerald-300 text-slate-900'
                          : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setCheckedIds((prev) =>
                            prev.includes(item.id)
                              ? prev.filter((id) => id !== item.id)
                              : [...prev, item.id]
                          )
                        }
                        className="mt-0.5 w-4 h-4 accent-teal-600 rounded shrink-0"
                      />
                      <span className="text-sm">{item.text}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {/* Jurnal Refleksi Metakognitif */}
          {pkg.formative.reflectionQuestions.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
              <h3 className="text-base font-bold text-slate-900">Jurnal Refleksi Belajar</h3>
              {pkg.formative.reflectionQuestions.map((rq, idx) => (
                <div key={rq.id}>
                  <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                    {idx + 1}. {rq.question}
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={reflectionAnswers[rq.id] || ''}
                    onChange={(e) =>
                      setReflectionAnswers((prev) => ({ ...prev, [rq.id]: e.target.value }))
                    }
                    placeholder="Tuliskan refleksi jujur Anda..."
                    className="w-full p-3 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
                  />
                </div>
              ))}
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl"
            >
              Simpan Formatif & Buka Tahap 3 (Sumatif)
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </form>
      )}

      {/* ==================== TAHAP 3: SUMATIF TERKENDALI ==================== */}
      {activeStage === 3 && !examStarted && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 max-w-2xl mx-auto space-y-6">
          <div className="flex items-start gap-4">
            <div className="p-3 rounded-2xl bg-[#0f2942] text-white shrink-0">
              <KeyRound className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-xl font-bold text-slate-900">Gerbang Asesmen Sumatif Terkendali</h3>
              <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                Masukkan Token Ujian dari guru pengampu untuk memulai. Selama ujian berlangsung,
                perpindahan tab atau jendela peramban akan dicatat otomatis.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs">
            <div>
              <p className="text-slate-500">Jumlah Soal</p>
              <p className="font-mono font-bold text-slate-900 mt-0.5">
                {pkg.sumatifQuestions.length} butir
              </p>
            </div>
            <div>
              <p className="text-slate-500">Batas Waktu</p>
              <p className="font-mono font-bold text-slate-900 mt-0.5">
                {pkg.durationMinutes} menit
              </p>
            </div>
            <div>
              <p className="text-slate-500">Mode Pengawasan</p>
              <p className="font-semibold text-teal-700 mt-0.5 inline-flex items-center gap-1">
                <Maximize2 className="w-3.5 h-3.5" />
                Layar Penuh & Anti-Pindah Tab
              </p>
            </div>
          </div>

          <form onSubmit={handleStartExamWithToken} className="space-y-4">
            <div>
              <label htmlFor="exam-token-input" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Token Ujian Sumatif
              </label>
              <input
                id="exam-token-input"
                type="text"
                required
                value={tokenInput}
                onChange={(e) => {
                  setTokenInput(e.target.value.toUpperCase());
                  setTokenError('');
                }}
                placeholder="Masukkan token (contoh: KKA2026)"
                className="w-full px-4 py-3 text-base font-mono font-bold tracking-widest uppercase border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600"
              />
              {tokenError && <p className="text-xs text-rose-600 mt-1.5 font-medium">{tokenError}</p>}
            </div>

            <button
              type="submit"
              className="w-full py-3 px-5 bg-[#0f2942] hover:bg-[#163a5c] text-white text-sm font-semibold rounded-xl flex items-center justify-center gap-2"
            >
              <Maximize2 className="w-4 h-4" />
              Verifikasi Token & Mulai Ujian Sumatif
            </button>
          </form>
        </div>
      )}

      {/* ==================== ACTIVE EXAM INTERFACE ==================== */}
      {activeStage === 3 && examStarted && (
        <div className="space-y-5">
          {/* Exam Top Integrity & Timer Bar */}
          <div className="sticky top-2 z-30 bg-[#0f2942] text-white rounded-2xl p-4 shadow-lg flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-xs text-teal-300 font-medium truncate">{pkg.topic}</p>
              <p className="text-sm font-bold truncate">
                {student.name} · {student.kelas}
              </p>
            </div>

            <div className="flex items-center gap-4 shrink-0">
              <div className="text-right">
                <p className="text-[11px] text-slate-300">Pelanggaran Tab</p>
                <p
                  className={`text-sm font-mono font-bold tabular-nums ${
                    tabViolations > 0 ? 'text-rose-300' : 'text-teal-300'
                  }`}
                >
                  {tabViolations}x
                </p>
              </div>
              <div
                className={`px-3.5 py-2 rounded-xl font-mono font-bold text-base tabular-nums flex items-center gap-2 ${
                  secondsLeft <= 120 ? 'bg-rose-600 text-white' : 'bg-white/10 text-white'
                }`}
              >
                <Clock className="w-4 h-4" />
                {formatTimer(secondsLeft)}
              </div>
            </div>
          </div>

          {/* Tab Violation Alert Banner */}
          {violationBanner && (
            <div className="bg-rose-50 border border-rose-300 rounded-2xl p-4 flex items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-bold text-rose-900">
                    Peringatan Integritas: Terdeteksi Perpindahan Tab / Jendela!
                  </p>
                  <p className="text-xs text-rose-700 mt-0.5">
                    Tetap berada pada halaman ujian ini. Pelanggaran Anda tercatat ({tabViolations} kali)
                    dan akan tampil pada laporan guru.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViolationBanner(false)}
                className="px-3 py-1.5 text-xs font-semibold text-rose-800 bg-rose-100 hover:bg-rose-200 rounded-lg shrink-0"
              >
                Saya Mengerti
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Active Question Card */}
            <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
              {currentQuestion ? (
                <>
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 text-xs">
                    <span className="font-mono font-bold text-[#0f2942]">
                      Soal {currentQuestionIdx + 1} dari {pkg.sumatifQuestions.length}
                    </span>
                    <span className="text-teal-700 font-semibold">
                      {QUESTION_TYPE_LABELS[currentQuestion.type]}
                      {' · '}
                      {currentQuestion.points} poin
                    </span>
                  </div>

                  <p className="text-base font-semibold text-slate-900 whitespace-pre-line leading-relaxed">
                    {currentQuestion.prompt}
                  </p>

                  <QuestionInputBlock
                    questionId={currentQuestion.id}
                    inputPrefix="exam"
                    type={currentQuestion.type}
                    options={currentQuestion.options}
                    statements={currentQuestion.statements}
                    matchingPairs={currentQuestion.matchingPairs}
                    value={examAnswers[currentQuestion.id]}
                    onChange={(val) =>
                      setExamAnswers((prev) => ({
                        ...prev,
                        [currentQuestion.id]: val,
                      }))
                    }
                    uraianPlaceholder="Tuliskan jawaban uraian atau langkah pseudocode/perhitungan Anda di sini..."
                  />

                  {/* Prev / Next Navigation */}
                  <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      disabled={currentQuestionIdx === 0}
                      onClick={() => setCurrentQuestionIdx((i) => Math.max(0, i - 1))}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 rounded-xl"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      Sebelumnya
                    </button>

                    {currentQuestionIdx < pkg.sumatifQuestions.length - 1 ? (
                      <button
                        type="button"
                        onClick={() =>
                          setCurrentQuestionIdx((i) =>
                            Math.min(pkg.sumatifQuestions.length - 1, i + 1)
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0f2942] hover:bg-[#163a5c] rounded-xl"
                      >
                        Berikutnya
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmSubmitExam(true)}
                        className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl"
                      >
                        <Send className="w-4 h-4" />
                        Selesai & Kirim Jawaban
                      </button>
                    )}
                  </div>
                </>
              ) : (
                <p className="text-sm text-slate-600">Tidak ada butir soal sumatif.</p>
              )}
            </div>

            {/* Question Number Navigator */}
            <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-5 h-fit space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-slate-900">Navigasi Nomor Soal</h4>
                <span className="text-xs font-mono text-slate-500 tabular-nums">
                  {pkg.sumatifQuestions.filter((q) => isQuestionAnswered(q.id)).length}/
                  {pkg.sumatifQuestions.length} dijawab
                </span>
              </div>

              <div className="grid grid-cols-5 gap-2">
                {pkg.sumatifQuestions.map((q, idx) => {
                  const isCurrent = idx === currentQuestionIdx;
                  const answered = isQuestionAnswered(q.id);
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => setCurrentQuestionIdx(idx)}
                      className={`h-11 rounded-xl font-mono text-sm font-bold transition-colors border ${
                        isCurrent
                          ? 'bg-[#0f2942] text-white border-[#0f2942]'
                          : answered
                            ? 'bg-teal-50 text-teal-800 border-teal-300'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>

              <div className="pt-3 border-t border-slate-100 space-y-2 text-xs text-slate-600">
                <p className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  Jangan menutup atau berpindah tab selama ujian berlangsung.
                </p>
                <button
                  type="button"
                  onClick={() => setConfirmSubmitExam(true)}
                  className="w-full py-2.5 px-4 bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold rounded-xl flex items-center justify-center gap-2"
                >
                  <Send className="w-4 h-4" />
                  Akhiri & Kumpulkan Ujian
                </button>
              </div>
            </div>
          </div>

          <ConfirmModal
            open={confirmSubmitExam}
            title="Kumpulkan Asesmen Sumatif?"
            description={`Anda telah menjawab ${pkg.sumatifQuestions.filter((q) => isQuestionAnswered(q.id)).length} dari ${pkg.sumatifQuestions.length} soal. Setelah dikirim, jawaban tidak dapat diubah kembali.`}
            confirmLabel="Ya, Kirim Jawaban"
            onConfirm={() => finalizeSumatifExam(false)}
            onCancel={() => setConfirmSubmitExam(false)}
          />
        </div>
      )}
    </div>
  );
};
