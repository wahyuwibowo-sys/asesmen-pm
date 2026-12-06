import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Loader2,
  PlusCircle,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import {
  generateId,
  generateToken,
  getAllAvailableClasses,
  STANDARD_SMK_SUBJECTS,
} from '../../data/seedData';
import {
  AppDatabase,
  AssessmentPackage,
  FormativeConfig,
  InitialQuestion,
  ReadinessRule,
  SumatifQuestion,
  SumatifQuestionType,
  User,
} from '../../types';

interface ApiQuestionItem {
  type?: string;
  prompt: string;
  points?: number;
  options?: Array<string | { text: string; score?: number }>;
  correctIndex?: number;
  correctIndices?: number[];
  statements?: Array<{ text: string; isTrue: boolean }>;
  matchingPairs?: Array<{ leftText: string; rightText: string }>;
  keywords?: string[];
  rubricHint?: string;
}

interface GeneratedApiResult {
  initialQuestions: ApiQuestionItem[];
  readinessRule: ReadinessRule;
  formative: {
    caseTitle: string;
    caseScenario: string;
    casePrompt: string;
    checklistItems: string[];
    reflectionQuestions: string[];
    questions?: ApiQuestionItem[];
  };
  sumatifQuestions: ApiQuestionItem[];
}

interface NormalizedGeneratedBundle {
  initialQuestions: InitialQuestion[];
  readinessRule: ReadinessRule;
  formative: FormativeConfig;
  sumatifQuestions: SumatifQuestion[];
}

interface GuruGeneratorTPProps {
  db: AppDatabase;
  teacher: User;
  preselectedPackageId?: string | null;
  preselectedSubjectId?: string | null;
  preselectedKelas?: string | null;
  onSavePackage: (pkg: AssessmentPackage) => void;
  onEnsureSubject: (payload: {
    existingId?: string;
    presetCode?: string;
    manualName?: string;
    manualCode?: string;
    manualKelompok?: string;
  }) => string;
  onEnsureClass?: (className: string) => void;
  onOpenEditor: (pkgId: string) => void;
  getAuthToken?: () => Promise<string | null>;
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', title: string, description?: string) => void;
}

function normalizeQuestionItem(
  sq: ApiQuestionItem,
  idPrefix: string,
  defaultPoints: number
): SumatifQuestion {
  const rawType = (sq.type || 'pg').toLowerCase();
  const type: SumatifQuestionType =
    rawType === 'pgk' || rawType === 'bsm' || rawType === 'jodoh' || rawType === 'uraian'
      ? rawType
      : 'pg';

  const base: SumatifQuestion = {
    id: generateId(idPrefix),
    type,
    prompt: sq.prompt,
    points: Math.max(1, Number(sq.points) || defaultPoints),
  };

  const optionTexts = (sq.options || []).map((o) => (typeof o === 'string' ? o : o.text));

  if (type === 'pg') {
    const opts = (
      optionTexts.length >= 2 ? optionTexts : ['Opsi A', 'Opsi B', 'Opsi C', 'Opsi D']
    ).map((text) => ({ id: generateId('so'), text }));
    const idx = Math.max(0, Math.min(opts.length - 1, Number(sq.correctIndex) || 0));
    base.options = opts;
    base.correctOptionId = opts[idx]?.id;
  } else if (type === 'pgk') {
    const opts = (
      optionTexts.length >= 2
        ? optionTexts
        : ['Pernyataan 1', 'Pernyataan 2', 'Pernyataan 3', 'Pernyataan 4']
    ).map((text) => ({ id: generateId('so'), text }));
    const indices =
      Array.isArray(sq.correctIndices) && sq.correctIndices.length > 0 ? sq.correctIndices : [0, 1];
    base.options = opts;
    base.correctOptionIds = indices
      .filter((i) => i >= 0 && i < opts.length)
      .map((i) => opts[i].id);
    if (base.correctOptionIds.length === 0 && opts[0]) {
      base.correctOptionIds = [opts[0].id];
    }
  } else if (type === 'bsm') {
    const sts =
      Array.isArray(sq.statements) && sq.statements.length > 0
        ? sq.statements
        : [
            { text: 'Pernyataan 1 sesuai konsep utama.', isTrue: true },
            { text: 'Pernyataan 2 bukan bagian dari prosedur yang benar.', isTrue: false },
            { text: 'Pernyataan 3 relevan dengan capaian pembelajaran.', isTrue: true },
          ];
    base.statements = sts.map((st) => ({
      id: generateId('st'),
      text: st.text,
      isTrue: Boolean(st.isTrue),
    }));
  } else if (type === 'jodoh') {
    const pairs =
      Array.isArray(sq.matchingPairs) && sq.matchingPairs.length >= 2
        ? sq.matchingPairs
        : [
            { leftText: 'Konsep A', rightText: 'Pasangan A' },
            { leftText: 'Konsep B', rightText: 'Pasangan B' },
            { leftText: 'Konsep C', rightText: 'Pasangan C' },
          ];
    base.matchingPairs = pairs.map((mp) => ({
      id: generateId('mp'),
      leftText: mp.leftText,
      rightText: mp.rightText,
    }));
  } else {
    base.keywords = Array.isArray(sq.keywords) ? sq.keywords : [];
    base.rubricHint = sq.rubricHint || '';
  }

  return base;
}

function normalizeInitialItem(sq: ApiQuestionItem): InitialQuestion {
  const hasScoredObjects =
    Array.isArray(sq.options) &&
    sq.options.some((o) => typeof o === 'object' && o !== null && typeof o.score === 'number') &&
    (!sq.type || sq.type.toLowerCase() === 'pg');

  if (hasScoredObjects) {
    return {
      id: generateId('iq'),
      type: 'pg',
      prompt: sq.prompt,
      options: (sq.options || []).map((o) => ({
        id: generateId('opt'),
        text: typeof o === 'string' ? o : o.text,
        score: typeof o === 'object' && o !== null ? Number(o.score) || 1 : 1,
      })),
    };
  }

  const normalized = normalizeQuestionItem(sq, 'iq', 10);
  return {
    id: normalized.id,
    type: normalized.type,
    prompt: normalized.prompt,
    points: normalized.points,
    options: normalized.options?.map((o) => ({ id: o.id, text: o.text })),
    correctOptionId: normalized.correctOptionId,
    correctOptionIds: normalized.correctOptionIds,
    statements: normalized.statements,
    keywords: normalized.keywords,
    rubricHint: normalized.rubricHint,
  };
}

function normalizeGeneratedOutput(raw: GeneratedApiResult): NormalizedGeneratedBundle {
  const initialQuestions: InitialQuestion[] = (raw.initialQuestions || []).map(normalizeInitialItem);

  const formative: FormativeConfig = {
    caseTitle: raw.formative?.caseTitle || '',
    caseScenario: raw.formative?.caseScenario || '',
    casePrompt: raw.formative?.casePrompt || '',
    checklistItems: (raw.formative?.checklistItems || []).map((text) => ({
      id: generateId('chk'),
      text,
    })),
    reflectionQuestions: (raw.formative?.reflectionQuestions || []).map((question) => ({
      id: generateId('ref'),
      question,
    })),
    questions: (raw.formative?.questions || []).map((q) => normalizeQuestionItem(q, 'fq', 20)),
  };

  const sumatifQuestions: SumatifQuestion[] = (raw.sumatifQuestions || []).map((sq) =>
    normalizeQuestionItem(sq, 'sq', 20)
  );

  return {
    initialQuestions,
    readinessRule: raw.readinessRule || {
      dasarMaxPercent: 50,
      menengahMaxPercent: 80,
      dasarFeedback:
        'Kesiapan Awal Tingkat Dasar: Pelajari kembali konsep inti materi sebelum melanjutkan ke studi kasus.',
      menengahFeedback:
        'Kesiapan Awal Tingkat Menengah: Pemahaman dasar sudah baik, perkuat analisis pada studi kasus kontekstual.',
      lanjutFeedback:
        'Kesiapan Awal Tingkat Lanjut: Siap mengeksplorasi studi kasus mendalam dan menyusun solusi mandiri.',
    },
    formative,
    sumatifQuestions,
  };
}

export const GuruGeneratorTP: React.FC<GuruGeneratorTPProps> = ({
  db,
  teacher,
  preselectedPackageId,
  preselectedSubjectId,
  preselectedKelas,
  onSavePackage,
  onEnsureSubject,
  onEnsureClass,
  onOpenEditor,
  getAuthToken,
  onNotify,
}) => {
  const allClasses = getAllAvailableClasses(db);
  const myPackages = db.packages.filter((p) => p.teacherId === teacher.id);
  const preselectedPkg = preselectedPackageId
    ? myPackages.find((p) => p.id === preselectedPackageId)
    : undefined;

  const initialKelas = preselectedPkg?.kelasTarget || preselectedKelas || allClasses[0] || 'X TKJ 1';
  const isKnownClassOption =
    allClasses.includes(initialKelas) ||
    ['Semua Kelas X', 'Semua Kelas XI', 'Semua Kelas XII', 'Semua Kelas'].includes(initialKelas);

  const [targetMode, setTargetMode] = useState<'new' | string>(
    preselectedPkg ? preselectedPkg.id : 'new'
  );
  const [subjectInputMode, setSubjectInputMode] = useState<'auto' | 'manual'>('auto');
  const [selectedSubjectValue, setSelectedSubjectValue] = useState<string>(
    preselectedPkg
      ? `db:${preselectedPkg.subjectId}`
      : preselectedSubjectId
        ? `db:${preselectedSubjectId}`
        : db.subjects[0]
          ? `db:${db.subjects[0].id}`
          : `preset:${STANDARD_SMK_SUBJECTS[0].code}`
  );
  const [manualSubjectName, setManualSubjectName] = useState('');
  const [manualSubjectCode, setManualSubjectCode] = useState('');
  const [manualSubjectKelompok, setManualSubjectKelompok] = useState('Kejuruan');

  const [classInputMode, setClassInputMode] = useState<'select' | 'manual'>(
    isKnownClassOption ? 'select' : 'manual'
  );
  const [kelasTarget, setKelasTarget] = useState(isKnownClassOption ? initialKelas : allClasses[0] || 'X TKJ 1');
  const [manualKelasTarget, setManualKelasTarget] = useState(isKnownClassOption ? '' : initialKelas);
  const [topic, setTopic] = useState(preselectedPkg?.topic || '');
  const [learningObjectives, setLearningObjectives] = useState(
    preselectedPkg?.learningObjectives || ''
  );
  const [difficulty, setDifficulty] = useState('Menengah & Kontekstual Dunia Kerja SMK');

  // Composition Controls: Awal (PG), Formatif (Studi Kasus), Sumatif (PG, PGK, BSM, Menjodohkan, Uraian)
  const [includeInitial, setIncludeInitial] = useState(true);
  const [awalPgCount, setAwalPgCount] = useState(3);

  const [includeFormative, setIncludeFormative] = useState(true);

  const [includeSumatif, setIncludeSumatif] = useState(true);
  const [pgCount, setPgCount] = useState(2);
  const [pgkCount, setPgkCount] = useState(1);
  const [bsmCount, setBsmCount] = useState(1);
  const [jodohCount, setJodohCount] = useState(1);
  const [uraianCount, setUraianCount] = useState(1);

  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [previewBundle, setPreviewBundle] = useState<NormalizedGeneratedBundle | null>(null);
  const [previewTab, setPreviewTab] = useState<'awal' | 'formatif' | 'sumatif'>('awal');

  const resolvedKelasTarget = (
    classInputMode === 'manual' ? manualKelasTarget : kelasTarget
  ).trim();

  const handleSelectTargetPackage = (val: string) => {
    setTargetMode(val);
    if (val !== 'new') {
      const pkg = myPackages.find((p) => p.id === val);
      if (pkg) {
        setSubjectInputMode('auto');
        setSelectedSubjectValue(`db:${pkg.subjectId}`);
        const known =
          allClasses.includes(pkg.kelasTarget) ||
          ['Semua Kelas X', 'Semua Kelas XI', 'Semua Kelas XII', 'Semua Kelas'].includes(pkg.kelasTarget);
        setClassInputMode(known ? 'select' : 'manual');
        if (known) setKelasTarget(pkg.kelasTarget);
        else setManualKelasTarget(pkg.kelasTarget);
        setTopic(pkg.topic);
        setLearningObjectives(pkg.learningObjectives);
      }
    }
  };

  const getSubjectName = (): string => {
    if (subjectInputMode === 'manual') return manualSubjectName.trim() || 'Mata Pelajaran Baru';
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

  const handleFillSampleTp = () => {
    const mapelName = getSubjectName();
    if (!topic.trim()) {
      setTopic(`Penerapan ${mapelName} di Dunia Kerja`);
    }
    setLearningObjectives(
      `Murid mampu menganalisis konsep inti ${topic.trim() || mapelName}, memecahkan studi kasus kontekstual sesuai standar industri SMK, serta merefleksikan langkah perbaikan secara mandiri.`
    );
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!learningObjectives.trim() || learningObjectives.trim().length < 8) {
      setErrorMsg('Tuliskan Tujuan Pembelajaran (TP) yang jelas (minimal 8 karakter).');
      return;
    }
    if (subjectInputMode === 'manual' && !manualSubjectName.trim()) {
      setErrorMsg('Ketik nama mata pelajaran baru terlebih dahulu.');
      return;
    }
    if (!includeInitial && !includeFormative && !includeSumatif) {
      setErrorMsg('Pilih minimal satu tahap asesmen (Awal, Formatif, atau Sumatif).');
      return;
    }

    const safeAwalPg = includeInitial ? Math.min(15, Math.max(1, Math.floor(Number(awalPgCount) || 0))) : 0;
    const safeSumatif = includeSumatif
      ? {
          pg: Math.min(20, Math.max(0, Math.floor(Number(pgCount) || 0))),
          pgk: Math.min(10, Math.max(0, Math.floor(Number(pgkCount) || 0))),
          bsm: Math.min(10, Math.max(0, Math.floor(Number(bsmCount) || 0))),
          jodoh: Math.min(10, Math.max(0, Math.floor(Number(jodohCount) || 0))),
          uraian: Math.min(10, Math.max(0, Math.floor(Number(uraianCount) || 0))),
        }
      : { pg: 0, pgk: 0, bsm: 0, jodoh: 0, uraian: 0 };

    if (includeInitial && safeAwalPg < 1) {
      setErrorMsg('Pilih minimal 1 butir Pilihan Ganda pada Asesmen Awal atau nonaktifkan tahap Asesmen Awal.');
      return;
    }
    if (
      includeSumatif &&
      safeSumatif.pg + safeSumatif.pgk + safeSumatif.bsm + safeSumatif.jodoh + safeSumatif.uraian === 0
    ) {
      setErrorMsg('Pilih minimal 1 soal pada Asesmen Sumatif atau nonaktifkan tahap Asesmen Sumatif.');
      return;
    }

    setIsGenerating(true);
    try {
      const authToken = getAuthToken ? await getAuthToken() : null;
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) {
        headers.Authorization = `Bearer ${authToken}`;
      }

      const res = await fetch('/api/generate-assessment', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          subjectName: getSubjectName(),
          kelasTarget: resolvedKelasTarget || 'X TKJ 1',
          topic: topic.trim() || getSubjectName(),
          learningObjectives: learningObjectives.trim(),
          difficulty,
          includeInitial,
          initialCounts: {
            pg: safeAwalPg,
          },
          includeFormative,
          includeFormativeCase: includeFormative,
          includeSumatif,
          sumatifCounts: safeSumatif,
        }),
      });

      const rawText = await res.text();
      let data: { generated?: GeneratedApiResult; error?: string; retryable?: boolean } = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        data = { error: rawText };
      }

      if (!res.ok || !data.generated) {
        const fallbackMsg =
          res.status === 503
            ? 'Server AI sedang mengalami lonjakan permintaan sementara (503). Silakan tunggu beberapa detik lalu coba lagi.'
            : 'Gagal menghasilkan soal dari layanan generatif.';
        throw new Error(data.error || fallbackMsg);
      }

      const normalized = normalizeGeneratedOutput(data.generated as GeneratedApiResult);
      setPreviewBundle(normalized);
      if (normalized.initialQuestions.length > 0) setPreviewTab('awal');
      else if (
        normalized.formative.caseScenario ||
        (normalized.formative.questions && normalized.formative.questions.length > 0)
      )
        setPreviewTab('formatif');
      else setPreviewTab('sumatif');

      onNotify('success', 'Soal berhasil digenerate dari TP', 'Silakan tinjau pratinjau lalu terapkan ke paket asesmen.');
    } catch (err: unknown) {
      let message = err instanceof Error ? err.message : 'Terjadi kesalahan saat generate soal.';
      if (message.includes('"code":503') || message.includes('"status":"UNAVAILABLE"')) {
        message =
          'Layanan AI sedang mengalami lonjakan permintaan sementara (503). Tunggu beberapa detik lalu klik tombol Coba Lagi.';
      }
      setErrorMsg(message);
      onNotify('error', 'Generasi soal gagal', message);
    } finally {
      setIsGenerating(false);
    }
  };

  const resolveSubjectId = (): string => {
    if (subjectInputMode === 'manual') {
      return onEnsureSubject({
        manualName: manualSubjectName.trim(),
        manualCode: manualSubjectCode.trim() || undefined,
        manualKelompok: manualSubjectKelompok.trim() || 'Kejuruan',
      });
    }
    if (selectedSubjectValue.startsWith('db:')) {
      return selectedSubjectValue.slice(3);
    }
    return onEnsureSubject({
      presetCode: selectedSubjectValue.slice(7),
    });
  };

  const handleApplyAsNewPackage = () => {
    if (!previewBundle) return;
    const subjectId = resolveSubjectId();
    if (!subjectId) return;

    const finalKelas = resolvedKelasTarget || 'X TKJ 1';
    if (classInputMode === 'manual' && onEnsureClass && !finalKelas.toLowerCase().includes('semua')) {
      onEnsureClass(finalKelas);
    }

    const now = new Date().toISOString();
    const newPkg: AssessmentPackage = {
      id: generateId('pkg'),
      subjectId,
      teacherId: teacher.id,
      kelasTarget: finalKelas,
      topic: topic.trim() || `${getSubjectName()} — Materi Baru`,
      learningObjectives: learningObjectives.trim(),
      durationMinutes: 30,
      token: generateToken(),
      status: 'aktif',
      createdAt: now,
      updatedAt: now,
      initialQuestions: previewBundle.initialQuestions,
      readinessRule: previewBundle.readinessRule,
      formative: previewBundle.formative,
      sumatifQuestions: previewBundle.sumatifQuestions,
    };

    onSavePackage(newPkg);
    onNotify('success', 'Paket baru dibuat dari hasil generatif', `Token sumatif: ${newPkg.token}`);
    onOpenEditor(newPkg.id);
  };

  const handleApplyToExistingPackage = (mode: 'append' | 'replace') => {
    if (!previewBundle || targetMode === 'new') return;
    const existing = myPackages.find((p) => p.id === targetMode);
    if (!existing) return;

    const updated: AssessmentPackage = {
      ...existing,
      learningObjectives: learningObjectives.trim() || existing.learningObjectives,
      updatedAt: new Date().toISOString(),
      initialQuestions:
        mode === 'replace'
          ? previewBundle.initialQuestions.length > 0
            ? previewBundle.initialQuestions
            : existing.initialQuestions
          : [...existing.initialQuestions, ...previewBundle.initialQuestions],
      readinessRule:
        previewBundle.initialQuestions.length > 0
          ? previewBundle.readinessRule
          : existing.readinessRule,
      formative:
        previewBundle.formative.caseScenario ||
        previewBundle.formative.checklistItems.length > 0 ||
        (previewBundle.formative.questions && previewBundle.formative.questions.length > 0)
          ? mode === 'replace'
            ? previewBundle.formative
            : {
                ...existing.formative,
                caseTitle: previewBundle.formative.caseTitle || existing.formative.caseTitle,
                caseScenario: previewBundle.formative.caseScenario || existing.formative.caseScenario,
                casePrompt: previewBundle.formative.casePrompt || existing.formative.casePrompt,
                checklistItems: [
                  ...existing.formative.checklistItems,
                  ...previewBundle.formative.checklistItems,
                ],
                reflectionQuestions: [
                  ...existing.formative.reflectionQuestions,
                  ...previewBundle.formative.reflectionQuestions,
                ],
                questions: [
                  ...(existing.formative.questions || []),
                  ...(previewBundle.formative.questions || []),
                ],
              }
          : existing.formative,
      sumatifQuestions:
        mode === 'replace'
          ? previewBundle.sumatifQuestions.length > 0
            ? previewBundle.sumatifQuestions
            : existing.sumatifQuestions
          : [...existing.sumatifQuestions, ...previewBundle.sumatifQuestions],
    };

    onSavePackage(updated);
    onNotify(
      'success',
      mode === 'replace' ? 'Instrumen paket diperbarui' : 'Soal baru ditambahkan ke paket',
      updated.topic
    );
    onOpenEditor(updated.id);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left: TP & Generation Config Form */}
      <form
        onSubmit={handleGenerate}
        className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-6 space-y-4 h-fit"
      >
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-[#0f2942] text-teal-300 shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Generator Soal Berdasarkan TP
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Susun otomatis Asesmen Awal, Formatif & Refleksi, serta Sumatif dari Tujuan Pembelajaran.
            </p>
          </div>
        </div>

        {/* Target Package */}
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Tujuan Penerapan Paket
          </label>
          <select
            value={targetMode}
            onChange={(e) => handleSelectTargetPackage(e.target.value)}
            className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
          >
            <option value="new">+ Buat Paket Asesmen Baru</option>
            {myPackages.map((p) => (
              <option key={p.id} value={p.id}>
                Paket: {p.topic} ({p.kelasTarget})
              </option>
            ))}
          </select>
        </div>

        {/* Subject Selector (Auto vs Ketik Mapel Baru) */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label className="block text-xs font-semibold text-slate-700">Mata Pelajaran</label>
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
              value={selectedSubjectValue}
              onChange={(e) => setSelectedSubjectValue(e.target.value)}
              className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
            >
              {db.subjects.map((s) => (
                <option key={s.id} value={`db:${s.id}`}>
                  {s.name}
                </option>
              ))}
            </select>
          ) : (
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <input
                type="text"
                required
                value={manualSubjectName}
                onChange={(e) => setManualSubjectName(e.target.value)}
                placeholder="Ketik nama mata pelajaran baru..."
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={manualSubjectCode}
                  onChange={(e) => setManualSubjectCode(e.target.value)}
                  placeholder="Kode (opsional)"
                  className="w-full px-3 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-xl"
                />
                <input
                  type="text"
                  value={manualSubjectKelompok}
                  onChange={(e) => setManualSubjectKelompok(e.target.value)}
                  placeholder="Kelompok (Kejuruan/Umum)"
                  className="w-full px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-xl"
                />
              </div>
            </div>
          )}
        </div>

        <div className="space-y-3">
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="block text-xs font-semibold text-slate-700">Kelas / Fase</label>
              <div className="inline-flex p-0.5 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setClassInputMode('select')}
                  className={`px-2 py-0.5 text-[11px] font-semibold rounded-md transition-colors ${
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
                  className={`px-2 py-0.5 text-[11px] font-semibold rounded-md transition-colors ${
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
                value={kelasTarget}
                onChange={(e) => setKelasTarget(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
              >
                <optgroup label="Rombel Kelas Sekolah">
                  {allClasses.map((c) => (
                    <option key={c} value={c}>
                      {c}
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
                placeholder="Ketik kelas baru, misal: X TKJ 3"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
              />
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Kedalaman Soal
            </label>
            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value)}
              className="w-full px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-xl"
            >
              <option value="Dasar - Menengah">Dasar - Menengah</option>
              <option value="Menengah & Kontekstual Dunia Kerja SMK">Kontekstual Dunia Kerja SMK</option>
              <option value="HOTS & Pemecahan Masalah Kompleks">HOTS & Penalaran Kritis</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Topik / Materi</label>
          <input
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Contoh: Konfigurasi VLAN & Keamanan Jaringan"
            className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="block text-xs font-semibold text-slate-700">
              Tujuan Pembelajaran (TP)
            </label>
            <button
              type="button"
              onClick={handleFillSampleTp}
              className="text-[11px] font-semibold text-teal-700 hover:text-teal-800"
            >
              Isi Contoh TP
            </button>
          </div>
          <textarea
            rows={4}
            required
            value={learningObjectives}
            onChange={(e) => setLearningObjectives(e.target.value)}
            placeholder="Tuliskan rumusan TP lengkap, misalnya: Murid mampu menganalisis kebutuhan topologi jaringan lokal serta mengonfigurasi pembagian segmen VLAN secara tepat dan aman..."
            className="w-full p-3 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
          />
        </div>

        {/* Stages & Question Counts */}
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-4">
          <div>
            <p className="text-xs font-bold text-slate-800">
              Komposisi & Bentuk Asesmen (3 Tahap)
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Awal (Pilihan Ganda), Formatif (Studi Kasus), dan Sumatif (PG, PG Kompleks, B/S, Menjodohkan, Uraian).
            </p>
          </div>

          {/* 1. Asesmen Awal (PG) */}
          <div className="space-y-2 pb-3 border-b border-slate-200">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={includeInitial}
                onChange={(e) => setIncludeInitial(e.target.checked)}
                className="w-4 h-4 accent-teal-600 rounded"
              />
              1. Asesmen Awal (Pilihan Ganda / PG)
            </label>
            {includeInitial && (
              <div className="flex items-center justify-between gap-3 pl-6 pt-1">
                <span className="text-[11px] text-slate-600">Jumlah Soal Pilihan Ganda (PG)</span>
                <input
                  type="number"
                  min={1}
                  max={15}
                  value={awalPgCount}
                  onChange={(e) => setAwalPgCount(Math.max(1, Math.min(15, Number(e.target.value) || 1)))}
                  className="w-20 px-2 py-1 text-xs font-mono text-center bg-white border border-slate-300 rounded-lg"
                />
              </div>
            )}
          </div>

          {/* 2. Asesmen Formatif (Studi Kasus) */}
          <div className="space-y-1.5 pb-3 border-b border-slate-200">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={includeFormative}
                onChange={(e) => setIncludeFormative(e.target.checked)}
                className="w-4 h-4 accent-teal-600 rounded"
              />
              2. Asesmen Formatif (Studi Kasus Kontekstual)
            </label>
            {includeFormative && (
              <p className="text-[11px] text-slate-500 pl-6 leading-relaxed">
                Otomatis menyusun skenario Studi Kasus dunia kerja SMK, Ceklis Penilaian Diri, dan Jurnal Refleksi.
              </p>
            )}
          </div>

          {/* 3. Asesmen Sumatif */}
          <div className="space-y-2">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={includeSumatif}
                onChange={(e) => setIncludeSumatif(e.target.checked)}
                className="w-4 h-4 accent-teal-600 rounded"
              />
              3. Asesmen Sumatif (Evaluasi Akhir)
            </label>
            {includeSumatif && (
              <div className="grid grid-cols-5 gap-1.5 pl-6 pt-1">
                <div>
                  <span className="block text-[11px] text-slate-500">PG</span>
                  <input
                    type="number"
                    min={0}
                    max={20}
                    value={pgCount}
                    onChange={(e) => setPgCount(Math.max(0, Math.min(20, Number(e.target.value) || 0)))}
                    className="w-full px-1.5 py-1 text-xs font-mono text-center bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <span className="block text-[11px] text-slate-500">PGK</span>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    value={pgkCount}
                    onChange={(e) => setPgkCount(Math.max(0, Math.min(10, Number(e.target.value) || 0)))}
                    className="w-full px-1.5 py-1 text-xs font-mono text-center bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <span className="block text-[11px] text-slate-500">B/S</span>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    value={bsmCount}
                    onChange={(e) => setBsmCount(Math.max(0, Math.min(10, Number(e.target.value) || 0)))}
                    className="w-full px-1.5 py-1 text-xs font-mono text-center bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <span className="block text-[11px] text-slate-500">Jodoh</span>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    value={jodohCount}
                    onChange={(e) => setJodohCount(Math.max(0, Math.min(10, Number(e.target.value) || 0)))}
                    className="w-full px-1.5 py-1 text-xs font-mono text-center bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <span className="block text-[11px] text-slate-500">Uraian</span>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    value={uraianCount}
                    onChange={(e) => setUraianCount(Math.max(0, Math.min(10, Number(e.target.value) || 0)))}
                    className="w-full px-1.5 py-1 text-xs font-mono text-center bg-white border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 flex items-start justify-between gap-2.5 text-xs text-rose-800">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <p className="leading-relaxed">{errorMsg}</p>
            </div>
            <button
              type="submit"
              disabled={isGenerating}
              className="px-2.5 py-1 rounded-lg bg-rose-100 hover:bg-rose-200 text-rose-800 font-semibold whitespace-nowrap shrink-0"
            >
              Coba Lagi
            </button>
          </div>
        )}

        <button
          type="submit"
          disabled={isGenerating}
          className="w-full py-3 px-4 bg-[#0f2942] hover:bg-[#163a5c] disabled:opacity-60 text-white text-sm font-semibold rounded-xl transition-colors flex items-center justify-center gap-2"
        >
          {isGenerating ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Menyusun Soal dari Tujuan Pembelajaran...
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4 text-teal-300" />
              Generate Soal dari TP
            </>
          )}
        </button>
      </form>

      {/* Right: Preview & Apply Panel */}
      <div className="lg:col-span-7 space-y-5">
        {!previewBundle ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-teal-50 text-teal-700 flex items-center justify-center mx-auto">
              <FileText className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-slate-900">
              Pratinjau Soal Generatif Belum Dibuat
            </h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
              Isi Mata Pelajaran, Topik, dan Tujuan Pembelajaran (TP) di panel sebelah kiri, lalu klik{' '}
              <strong>Generate Soal dari TP</strong> untuk menyusun butir Asesmen Awal, Formatif,
              dan Sumatif secara otomatis.
            </p>
          </div>
        ) : (
          <>
            {/* Action Apply Bar */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-emerald-700 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  Instrumen Generatif Siap Diterapkan
                </p>
                <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                  {previewBundle.initialQuestions.length} Awal (PG) ·{' '}
                  {previewBundle.formative.caseScenario ? '1 Studi Kasus' : '0 Kasus'} ·{' '}
                  {previewBundle.sumatifQuestions.length} Sumatif (
                  PG {previewBundle.sumatifQuestions.filter((q) => q.type === 'pg').length}, PGK{' '}
                  {previewBundle.sumatifQuestions.filter((q) => q.type === 'pgk').length}, B/S{' '}
                  {previewBundle.sumatifQuestions.filter((q) => q.type === 'bsm').length}, Jodoh{' '}
                  {previewBundle.sumatifQuestions.filter((q) => q.type === 'jodoh').length}, Uraian{' '}
                  {previewBundle.sumatifQuestions.filter((q) => q.type === 'uraian').length})
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {targetMode === 'new' ? (
                  <button
                    type="button"
                    onClick={handleApplyAsNewPackage}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl"
                  >
                    <PlusCircle className="w-4 h-4" />
                    Simpan sebagai Paket Baru
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => handleApplyToExistingPackage('append')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0f2942] hover:bg-[#163a5c] rounded-xl"
                    >
                      <PlusCircle className="w-4 h-4" />
                      Tambahkan ke Paket
                    </button>
                    <button
                      type="button"
                      onClick={() => handleApplyToExistingPackage('replace')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-xl"
                    >
                      <RefreshCw className="w-4 h-4" />
                      Ganti Isi Paket
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Preview Tabs */}
            <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-200/70 rounded-xl">
              <button
                type="button"
                onClick={() => setPreviewTab('awal')}
                className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors ${
                  previewTab === 'awal'
                    ? 'bg-white text-[#0f2942] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Asesmen Awal ({previewBundle.initialQuestions.length})
              </button>
              <button
                type="button"
                onClick={() => setPreviewTab('formatif')}
                className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors ${
                  previewTab === 'formatif'
                    ? 'bg-white text-[#0f2942] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Formatif (Studi Kasus)
              </button>
              <button
                type="button"
                onClick={() => setPreviewTab('sumatif')}
                className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors ${
                  previewTab === 'sumatif'
                    ? 'bg-white text-[#0f2942] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Sumatif ({previewBundle.sumatifQuestions.length})
              </button>
            </div>

            {/* Preview Content */}
            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
              {previewTab === 'awal' && (
                <div className="space-y-4">
                  {previewBundle.initialQuestions.length === 0 ? (
                    <p className="text-xs text-slate-500">Asesmen awal tidak dipilih untuk digenerate.</p>
                  ) : (
                    previewBundle.initialQuestions.map((q, idx) => {
                      const qType = q.type || 'pg';
                      return (
                        <div key={q.id} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-mono font-bold text-[#0f2942]">
                              Awal #{idx + 1} · {qType.toUpperCase()}
                            </span>
                            {q.points && (
                              <span className="font-mono font-semibold text-teal-700">
                                {q.points} poin
                              </span>
                            )}
                          </div>
                          <p className="text-sm font-semibold text-slate-900 whitespace-pre-line">
                            {q.prompt}
                          </p>

                          {(qType === 'pg' || qType === 'pgk') && (
                            <ul className="space-y-1 text-xs">
                              {(q.options || []).map((opt, oIdx) => {
                                const isCorrect =
                                  qType === 'pg'
                                    ? q.correctOptionId === opt.id
                                    : (q.correctOptionIds || []).includes(opt.id);
                                return (
                                  <li
                                    key={opt.id}
                                    className={`flex items-center justify-between gap-2 ${
                                      isCorrect ? 'font-bold text-emerald-700' : 'text-slate-600'
                                    }`}
                                  >
                                    <span>
                                      {String.fromCharCode(65 + oIdx)}. {opt.text}{' '}
                                      {isCorrect ? '(Kunci Benar)' : ''}
                                    </span>
                                    {typeof opt.score === 'number' && !q.correctOptionId && (
                                      <span className="font-mono text-teal-700 font-semibold shrink-0">
                                        Skor {opt.score}
                                      </span>
                                    )}
                                  </li>
                                );
                              })}
                            </ul>
                          )}

                          {qType === 'bsm' && (
                            <ul className="space-y-1 text-xs text-slate-700">
                              {(q.statements || []).map((st, sIdx) => (
                                <li key={st.id} className="flex items-center justify-between gap-2">
                                  <span>
                                    {sIdx + 1}. {st.text}
                                  </span>
                                  <span className="font-semibold text-teal-700 shrink-0">
                                    [{st.isTrue ? 'Benar' : 'Salah'}]
                                  </span>
                                </li>
                              ))}
                            </ul>
                          )}

                          {qType === 'uraian' && (
                            <div className="text-xs text-slate-600 space-y-1">
                              <p>
                                <strong>Kata kunci:</strong> {(q.keywords || []).join(', ') || '-'}
                              </p>
                              <p>
                                <strong>Rubrik:</strong> {q.rubricHint || '-'}
                              </p>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {previewTab === 'formatif' && (
                <div className="space-y-4">
                  {(previewBundle.formative.caseScenario || previewBundle.formative.caseTitle) && (
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                      <p className="text-xs font-semibold text-teal-700">Studi Kasus Kontekstual</p>
                      <h4 className="text-sm font-bold text-slate-900">
                        {previewBundle.formative.caseTitle || 'Studi Kasus'}
                      </h4>
                      <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                        {previewBundle.formative.caseScenario || '-'}
                      </p>
                      <p className="text-xs font-semibold text-slate-800 pt-1">
                        Instruksi: {previewBundle.formative.casePrompt || '-'}
                      </p>
                    </div>
                  )}

                  {(previewBundle.formative.questions || []).length > 0 && (
                    <div className="space-y-3">
                      <p className="text-xs font-bold text-slate-800">
                        Latihan Formatif Terstruktur ({(previewBundle.formative.questions || []).length} butir):
                      </p>
                      {(previewBundle.formative.questions || []).map((fq, idx) => (
                        <div key={fq.id} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-mono font-bold text-[#0f2942]">
                              Formatif #{idx + 1} · {fq.type.toUpperCase()}
                            </span>
                            <span className="font-mono font-semibold text-teal-700">
                              {fq.points} poin
                            </span>
                          </div>
                          <p className="text-sm font-semibold text-slate-900 whitespace-pre-line">
                            {fq.prompt}
                          </p>
                          {(fq.type === 'pg' || fq.type === 'pgk') && (
                            <ul className="space-y-1 text-xs">
                              {(fq.options || []).map((opt, oIdx) => {
                                const isCorrect =
                                  fq.type === 'pg'
                                    ? fq.correctOptionId === opt.id
                                    : (fq.correctOptionIds || []).includes(opt.id);
                                return (
                                  <li
                                    key={opt.id}
                                    className={isCorrect ? 'font-bold text-emerald-700' : 'text-slate-600'}
                                  >
                                    {String.fromCharCode(65 + oIdx)}. {opt.text}{' '}
                                    {isCorrect ? '(Kunci Benar)' : ''}
                                  </li>
                                );
                              })}
                            </ul>
                          )}
                          {fq.type === 'bsm' && (
                            <ul className="space-y-1 text-xs text-slate-700">
                              {(fq.statements || []).map((st, sIdx) => (
                                <li key={st.id} className="flex items-center justify-between gap-2">
                                  <span>
                                    {sIdx + 1}. {st.text}
                                  </span>
                                  <span className="font-semibold text-teal-700 shrink-0">
                                    [{st.isTrue ? 'Benar' : 'Salah'}]
                                  </span>
                                </li>
                              ))}
                            </ul>
                          )}
                          {fq.type === 'uraian' && (
                            <div className="text-xs text-slate-600 space-y-1">
                              <p>
                                <strong>Kata kunci:</strong> {(fq.keywords || []).join(', ') || '-'}
                              </p>
                              <p>
                                <strong>Rubrik:</strong> {fq.rubricHint || '-'}
                              </p>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {previewBundle.formative.checklistItems.length > 0 && (
                    <div>
                      <p className="text-xs font-bold text-slate-800 mb-1.5">Ceklis Penilaian Diri:</p>
                      <ul className="space-y-1 text-xs text-slate-700 list-disc pl-5">
                        {previewBundle.formative.checklistItems.map((c) => (
                          <li key={c.id}>{c.text}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {previewBundle.formative.reflectionQuestions.length > 0 && (
                    <div>
                      <p className="text-xs font-bold text-slate-800 mb-1.5">Jurnal Refleksi:</p>
                      <ul className="space-y-1 text-xs text-slate-700 list-decimal pl-5">
                        {previewBundle.formative.reflectionQuestions.map((r) => (
                          <li key={r.id}>{r.question}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {previewTab === 'sumatif' && (
                <div className="space-y-4">
                  {previewBundle.sumatifQuestions.length === 0 ? (
                    <p className="text-xs text-slate-500">Asesmen sumatif tidak dipilih untuk digenerate.</p>
                  ) : (
                    previewBundle.sumatifQuestions.map((sq, idx) => (
                      <div key={sq.id} className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-mono font-bold text-[#0f2942]">
                            Soal #{idx + 1} · {sq.type.toUpperCase()}
                          </span>
                          <span className="font-mono font-semibold text-teal-700">
                            {sq.points} poin
                          </span>
                        </div>
                        <p className="text-sm font-semibold text-slate-900 whitespace-pre-line">
                          {sq.prompt}
                        </p>

                        {(sq.type === 'pg' || sq.type === 'pgk') && (
                          <ul className="space-y-1 text-xs">
                            {(sq.options || []).map((opt, oIdx) => {
                              const isCorrect =
                                sq.type === 'pg'
                                  ? sq.correctOptionId === opt.id
                                  : (sq.correctOptionIds || []).includes(opt.id);
                              return (
                                <li
                                  key={opt.id}
                                  className={isCorrect ? 'font-bold text-emerald-700' : 'text-slate-600'}
                                >
                                  {String.fromCharCode(65 + oIdx)}. {opt.text}{' '}
                                  {isCorrect ? '(Kunci Benar)' : ''}
                                </li>
                              );
                            })}
                          </ul>
                        )}

                        {sq.type === 'bsm' && (
                          <ul className="space-y-1 text-xs text-slate-700">
                            {(sq.statements || []).map((st, sIdx) => (
                              <li key={st.id} className="flex items-center justify-between gap-2">
                                <span>
                                  {sIdx + 1}. {st.text}
                                </span>
                                <span className="font-semibold text-teal-700 shrink-0">
                                  [{st.isTrue ? 'Benar' : 'Salah'}]
                                </span>
                              </li>
                            ))}
                          </ul>
                        )}

                        {sq.type === 'jodoh' && (
                          <ul className="space-y-1.5 text-xs text-slate-700">
                            {(sq.matchingPairs || []).map((mp, mIdx) => (
                              <li key={mp.id} className="flex flex-wrap items-center gap-2 bg-white p-2 rounded-lg border border-slate-200">
                                <span className="font-semibold text-[#0f2942]">
                                  {mIdx + 1}. {mp.leftText}
                                </span>
                                <span className="text-teal-600 font-bold">↔</span>
                                <span className="text-emerald-700 font-medium">{mp.rightText}</span>
                              </li>
                            ))}
                          </ul>
                        )}

                        {sq.type === 'uraian' && (
                          <div className="text-xs text-slate-600 space-y-1">
                            <p>
                              <strong>Kata kunci:</strong> {(sq.keywords || []).join(', ') || '-'}
                            </p>
                            <p>
                              <strong>Rubrik:</strong> {sq.rubricHint || '-'}
                            </p>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
