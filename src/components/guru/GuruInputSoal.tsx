import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  FilePlus2,
  FileText,
  Layers,
  Loader2,
  PenLine,
  Plus,
  PlusCircle,
  RefreshCw,
  RotateCcw,
  Scale,
  Trash2,
  Wand2,
} from 'lucide-react';
import {
  generateId,
  generateToken,
  getAllAvailableClasses,
  QUESTION_TYPE_LABELS,
  STANDARD_SMK_SUBJECTS,
} from '../../data/seedData';
import {
  AppDatabase,
  AssessmentPackage,
  ChecklistItem,
  FormativeConfig,
  InitialQuestion,
  MatchingPair,
  QuestionType,
  ReadinessRule,
  ReflectionQuestion,
  SumatifQuestion,
  SumatifStatement,
  User,
} from '../../types';

interface GuruInputSoalProps {
  db: AppDatabase;
  teacher: User;
  preselectedPackageId?: string | null;
  preselectedSubjectId?: string | null;
  preselectedKelas?: string | null;
  initialInputMode?: 'form' | 'bulk' | 'ai';
  onGetAuthToken?: () => Promise<string | null>;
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
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', title: string, description?: string) => void;
}

const DEFAULT_READINESS_RULE: ReadinessRule = {
  dasarMaxPercent: 50,
  menengahMaxPercent: 80,
  dasarFeedback:
    'Kesiapan Awal Tingkat Dasar: Pelajari kembali konsep inti materi sebelum melanjutkan ke studi kasus.',
  menengahFeedback:
    'Kesiapan Awal Tingkat Menengah: Pemahaman dasar sudah baik, perkuat analisis pada studi kasus kontekstual.',
  lanjutFeedback:
    'Kesiapan Awal Tingkat Lanjut: Siap mengeksplorasi studi kasus mendalam dan menyusun solusi mandiri.',
};

const EMPTY_FORMATIVE: FormativeConfig = {
  caseTitle: '',
  caseScenario: '',
  casePrompt: '',
  checklistItems: [],
  reflectionQuestions: [],
  questions: [],
};

const QUESTION_TYPES: QuestionType[] = ['pg', 'pgk', 'bsm', 'jodoh', 'uraian'];

function getShortTypeLabel(t: QuestionType): string {
  if (t === 'pg') return 'PG';
  if (t === 'pgk') return 'PG Kompleks';
  if (t === 'bsm') return 'B/S Majemuk';
  if (t === 'jodoh') return 'Menjodohkan';
  return 'Uraian';
}

interface DraftOptionRow {
  tempId: string;
  text: string;
  isCorrect: boolean;
  scaleScore: number;
}

function makeDefaultOptions(): DraftOptionRow[] {
  return [
    { tempId: generateId('opt'), text: '', isCorrect: true, scaleScore: 3 },
    { tempId: generateId('opt'), text: '', isCorrect: false, scaleScore: 2 },
    { tempId: generateId('opt'), text: '', isCorrect: false, scaleScore: 1 },
    { tempId: generateId('opt'), text: '', isCorrect: false, scaleScore: 1 },
  ];
}

function makeDefaultStatements(): SumatifStatement[] {
  return [
    { id: generateId('st'), text: '', isTrue: true },
    { id: generateId('st'), text: '', isTrue: false },
  ];
}

function makeDefaultPairs(): MatchingPair[] {
  return [
    { id: generateId('mp'), leftText: '', rightText: '' },
    { id: generateId('mp'), leftText: '', rightText: '' },
    { id: generateId('mp'), leftText: '', rightText: '' },
  ];
}

function rebalanceSumatifDraft(questions: SumatifQuestion[]): SumatifQuestion[] {
  if (questions.length === 0) return questions;
  const base = Math.floor(100 / questions.length);
  let remainder = 100 - base * questions.length;
  return questions.map((q) => {
    const extra = remainder > 0 ? 1 : 0;
    if (remainder > 0) remainder -= 1;
    return { ...q, points: Math.max(1, base + extra) };
  });
}

function parseBulkPgText(
  rawText: string,
  targetStage: 'awal' | 'formatif' | 'sumatif',
  defaultPoints: number
): { initial: InitialQuestion[]; questions: SumatifQuestion[]; error?: string } {
  const normalized = rawText.replace(/\r\n/g, '\n').trim();
  if (!normalized) {
    return { initial: [], questions: [], error: 'Teks soal masih kosong.' };
  }

  const blocks = normalized
    .split(/\n\s*\n+/)
    .map((b) => b.trim())
    .filter(Boolean);

  const initial: InitialQuestion[] = [];
  const questions: SumatifQuestion[] = [];
  const qPrefix = targetStage === 'formatif' ? 'fq' : 'sq';

  for (const block of blocks) {
    const lines = block
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    if (lines.length === 0) continue;

    const promptLines: string[] = [];
    const options: Array<{ text: string; starred: boolean }> = [];
    let keyLineVal = '';
    let keywordsLine = '';
    let rubricLine = '';

    for (const line of lines) {
      const optMatch = line.match(/^(\*?)\s*([A-Ea-e])[.)]\s+(.+)$/);
      const keyMatch = line.match(/^(?:kunci|jawaban)\s*[:=]\s*(.+)$/i);
      const kwMatch = line.match(/^(?:kata\s*kunci|keywords)\s*[:=]\s*(.+)$/i);
      const rubMatch = line.match(/^(?:rubrik|pedoman)\s*[:=]\s*(.+)$/i);

      if (keyMatch) {
        keyLineVal = keyMatch[1].trim();
      } else if (kwMatch) {
        keywordsLine = kwMatch[1].trim();
      } else if (rubMatch) {
        rubricLine = rubMatch[1].trim();
      } else if (optMatch) {
        options.push({
          starred: optMatch[1] === '*',
          text: optMatch[3].trim(),
        });
      } else if (options.length === 0) {
        promptLines.push(line.replace(/^\d+[.)]\s*/, ''));
      } else {
        // Append continuation line to last option
        options[options.length - 1].text += ` ${line}`;
      }
    }

    const promptText = promptLines.join('\n').trim();
    if (!promptText) continue;

    if (options.length >= 2) {
      const builtOptions = options.map((o) => ({
        id: generateId('so'),
        text: o.text,
      }));

      // Determine correct indices from Kunci line or '*' prefix
      const correctIndices = new Set<number>();
      options.forEach((o, idx) => {
        if (o.starred) correctIndices.add(idx);
      });
      if (keyLineVal) {
        const letters = keyLineVal
          .toUpperCase()
          .split(/[\s,;]+/)
          .map((token) => token.trim())
          .filter(Boolean);
        for (const letter of letters) {
          const code = letter.charCodeAt(0) - 65;
          if (code >= 0 && code < builtOptions.length) {
            correctIndices.add(code);
          }
        }
      }

      if (correctIndices.size === 0) {
        correctIndices.add(0);
      }

      const sortedIdx = Array.from(correctIndices).sort((a, b) => a - b);

      if (targetStage === 'awal') {
        initial.push({
          id: generateId('iq'),
          type: 'pg',
          prompt: promptText,
          points: defaultPoints,
          options: builtOptions.map((o) => ({ id: o.id, text: o.text })),
          correctOptionId: builtOptions[sortedIdx[0]].id,
        });
      } else if (sortedIdx.length > 1) {
        questions.push({
          id: generateId(qPrefix),
          type: 'pgk',
          prompt: promptText,
          points: defaultPoints,
          options: builtOptions,
          correctOptionIds: sortedIdx.map((i) => builtOptions[i].id),
        });
      } else {
        questions.push({
          id: generateId(qPrefix),
          type: 'pg',
          prompt: promptText,
          points: defaultPoints,
          options: builtOptions,
          correctOptionId: builtOptions[sortedIdx[0]].id,
        });
      }
    } else if (targetStage === 'formatif' || targetStage === 'sumatif') {
      questions.push({
        id: generateId(qPrefix),
        type: 'uraian',
        prompt: promptText,
        points: defaultPoints,
        keywords: keywordsLine
          ? keywordsLine
              .split(',')
              .map((k) => k.trim())
              .filter(Boolean)
          : [],
        rubricHint: rubricLine || '',
      });
    }
  }

  if (initial.length === 0 && questions.length === 0) {
    return {
      initial: [],
      questions: [],
      error:
        'Tidak ada soal yang berhasil dibaca. Pisahkan antar soal dengan 1 baris kosong dan gunakan format A. B. C. D. serta Kunci: A.',
    };
  }

  return { initial, questions };
}

export const GuruInputSoal: React.FC<GuruInputSoalProps> = ({
  db,
  teacher,
  preselectedPackageId,
  preselectedSubjectId,
  preselectedKelas,
  initialInputMode = 'form',
  onGetAuthToken,
  onSavePackage,
  onEnsureSubject,
  onEnsureClass,
  onOpenEditor,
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

  // Target package & metadata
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
  const [kelasTarget, setKelasTarget] = useState(
    isKnownClassOption ? initialKelas : allClasses[0] || 'X TKJ 1'
  );
  const [manualKelasTarget, setManualKelasTarget] = useState(isKnownClassOption ? '' : initialKelas);
  const [topic, setTopic] = useState(preselectedPkg?.topic || '');
  const [learningObjectives, setLearningObjectives] = useState(
    preselectedPkg?.learningObjectives || ''
  );
  const [durationMinutes, setDurationMinutes] = useState<number>(
    preselectedPkg?.durationMinutes || 30
  );
  const [packageStatus, setPackageStatus] = useState<'aktif' | 'draf'>(
    preselectedPkg?.status || 'aktif'
  );

  const [identityExpanded, setIdentityExpanded] = useState<boolean>(!preselectedPkg);

  // Composer State (Left Panel) — selalu mulai aktif dari 1. Asesmen Awal
  const [inputMode, setInputMode] = useState<'form' | 'bulk' | 'ai'>(initialInputMode);
  const [composerStage, setComposerStage] = useState<'awal' | 'formatif' | 'sumatif'>('awal');
  const [formatifSubMode, setFormatifSubMode] = useState<'soal' | 'kasus'>('soal');

  // Asesmen Awal, Formatif & Sumatif single-question builder state
  const [awalScoringMode, setAwalScoringMode] = useState<'kunci' | 'skala'>('kunci');
  const [questionType, setQuestionType] = useState<QuestionType>('pg');
  const [promptText, setPromptText] = useState('');
  const [pointsValue, setPointsValue] = useState<number>(10);
  const [optionsRows, setOptionsRows] = useState<DraftOptionRow[]>(makeDefaultOptions);
  const [statementsRows, setStatementsRows] = useState<SumatifStatement[]>(makeDefaultStatements);
  const [pairsRows, setPairsRows] = useState<MatchingPair[]>(makeDefaultPairs);
  const [uraianKeywords, setUraianKeywords] = useState('');
  const [uraianRubric, setUraianRubric] = useState('');

  // Formatif builder state
  const [caseTitleInput, setCaseTitleInput] = useState('');
  const [caseScenarioInput, setCaseScenarioInput] = useState('');
  const [casePromptInput, setCasePromptInput] = useState('');
  const [newChecklistText, setNewChecklistText] = useState('');
  const [newReflectionText, setNewReflectionText] = useState('');

  // Bulk text importer state
  const [bulkStage, setBulkStage] = useState<'awal' | 'formatif' | 'sumatif'>('awal');
  const [bulkPoints, setBulkPoints] = useState<number>(10);
  const [bulkText, setBulkText] = useState('');

  // AI Generator state
  const [aiInitialCount, setAiInitialCount] = useState<number>(2);
  const [aiIncludeFormatif, setAiIncludeFormatif] = useState<boolean>(true);
  const [aiSumatifCount, setAiSumatifCount] = useState<number>(5);
  const [aiDifficulty, setAiDifficulty] = useState<'Dasar' | 'Menengah' | 'HOTS / Kontekstual'>(
    'HOTS / Kontekstual'
  );
  const [aiSelectedTypes, setAiSelectedTypes] = useState<QuestionType[]>([
    'pg',
    'pgk',
    'bsm',
    'jodoh',
    'uraian',
  ]);
  const [aiAdditionalNotes, setAiAdditionalNotes] = useState('');
  const [aiMergeStrategy, setAiMergeStrategy] = useState<'replace' | 'append'>('replace');
  const [aiGenerating, setAiGenerating] = useState(false);

  const [formError, setFormError] = useState('');

  // Draft Bundle State (Right Panel)
  const [draftInitial, setDraftInitial] = useState<InitialQuestion[]>([]);
  const [draftFormative, setDraftFormative] = useState<FormativeConfig>(() =>
    structuredClone(EMPTY_FORMATIVE)
  );
  const [draftSumatif, setDraftSumatif] = useState<SumatifQuestion[]>([]);
  const [previewTab, setPreviewTab] = useState<'awal' | 'formatif' | 'sumatif'>('awal');

  const resolvedKelasTarget = (
    classInputMode === 'manual' ? manualKelasTarget : kelasTarget
  ).trim();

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

  const handleSelectTargetPackage = (val: string) => {
    setTargetMode(val);
    if (val !== 'new') {
      const pkg = myPackages.find((p) => p.id === val);
      if (pkg) {
        setSubjectInputMode('auto');
        setSelectedSubjectValue(`db:${pkg.subjectId}`);
        const known =
          allClasses.includes(pkg.kelasTarget) ||
          ['Semua Kelas X', 'Semua Kelas XI', 'Semua Kelas XII', 'Semua Kelas'].includes(
            pkg.kelasTarget
          );
        setClassInputMode(known ? 'select' : 'manual');
        if (known) setKelasTarget(pkg.kelasTarget);
        else setManualKelasTarget(pkg.kelasTarget);
        setTopic(pkg.topic);
        setLearningObjectives(pkg.learningObjectives);
        setDurationMinutes(pkg.durationMinutes);
        setPackageStatus(pkg.status);
      }
    }
  };

  const resetQuestionFields = () => {
    setPromptText('');
    setOptionsRows(makeDefaultOptions());
    setStatementsRows(makeDefaultStatements());
    setPairsRows(makeDefaultPairs());
    setUraianKeywords('');
    setUraianRubric('');
    setFormError('');
  };

  const handleAddQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const cleanPrompt = promptText.trim();
    if (!cleanPrompt) {
      setFormError('Teks pertanyaan wajib diisi terlebih dahulu.');
      return;
    }

    if (composerStage === 'awal') {
      const filledOpts = optionsRows.filter((o) => o.text.trim().length > 0);
      if (filledOpts.length < 2) {
        setFormError('Isi minimal 2 pilihan jawaban untuk soal Asesmen Awal.');
        return;
      }

      const builtOptions = filledOpts.map((o) => ({
        id: generateId('opt'),
        text: o.text.trim(),
        ...(awalScoringMode === 'skala' ? { score: Math.max(0, Number(o.scaleScore) || 1) } : {}),
      }));

      let correctOptionId: string | undefined;
      if (awalScoringMode === 'kunci') {
        const correctIdx = filledOpts.findIndex((o) => o.isCorrect);
        correctOptionId = builtOptions[correctIdx >= 0 ? correctIdx : 0].id;
      }

      const newInitial: InitialQuestion = {
        id: generateId('iq'),
        type: 'pg',
        prompt: cleanPrompt,
        points: Math.max(1, Number(pointsValue) || 10),
        options: builtOptions,
        correctOptionId,
      };

      setDraftInitial((prev) => [...prev, newInitial]);
      setPreviewTab('awal');
      resetQuestionFields();
      onNotify('success', 'Soal Asesmen Awal ditambahkan', `${draftInitial.length + 1} butir di daftar draft.`);
      return;
    }

    const isFormatifQuestion = composerStage === 'formatif';
    const safePoints = Math.max(1, Number(pointsValue) || 20);
    const builtQuestion: SumatifQuestion = {
      id: generateId(isFormatifQuestion ? 'fq' : 'sq'),
      type: questionType,
      prompt: cleanPrompt,
      points: safePoints,
    };

    if (questionType === 'pg') {
      const filledOpts = optionsRows.filter((o) => o.text.trim().length > 0);
      if (filledOpts.length < 2) {
        setFormError('Pilihan Ganda membutuhkan minimal 2 opsi jawaban terisi.');
        return;
      }
      const builtOpts = filledOpts.map((o) => ({ id: generateId('so'), text: o.text.trim() }));
      const correctIdx = filledOpts.findIndex((o) => o.isCorrect);
      builtQuestion.options = builtOpts;
      builtQuestion.correctOptionId = builtOpts[correctIdx >= 0 ? correctIdx : 0].id;
    } else if (questionType === 'pgk') {
      const filledOpts = optionsRows.filter((o) => o.text.trim().length > 0);
      if (filledOpts.length < 2) {
        setFormError('Pilihan Ganda Kompleks membutuhkan minimal 2 opsi terisi.');
        return;
      }
      const builtOpts = filledOpts.map((o) => ({ id: generateId('so'), text: o.text.trim() }));
      const checkedIds = filledOpts
        .map((o, idx) => (o.isCorrect ? builtOpts[idx].id : null))
        .filter((id): id is string => Boolean(id));
      if (checkedIds.length === 0) {
        setFormError('Centang minimal 1 kunci jawaban benar pada PG Kompleks.');
        return;
      }
      builtQuestion.options = builtOpts;
      builtQuestion.correctOptionIds = checkedIds;
    } else if (questionType === 'bsm') {
      const filledStatements = statementsRows.filter((s) => s.text.trim().length > 0);
      if (filledStatements.length < 1) {
        setFormError('Isi minimal 1 pernyataan Benar/Salah.');
        return;
      }
      builtQuestion.statements = filledStatements.map((s) => ({
        id: generateId('st'),
        text: s.text.trim(),
        isTrue: s.isTrue,
      }));
    } else if (questionType === 'jodoh') {
      const filledPairs = pairsRows.filter(
        (p) => p.leftText.trim().length > 0 && p.rightText.trim().length > 0
      );
      if (filledPairs.length < 2) {
        setFormError('Menjodohkan membutuhkan minimal 2 pasangan premis kiri dan jawaban kanan.');
        return;
      }
      builtQuestion.matchingPairs = filledPairs.map((p) => ({
        id: generateId('mp'),
        leftText: p.leftText.trim(),
        rightText: p.rightText.trim(),
      }));
    } else {
      builtQuestion.keywords = uraianKeywords
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean);
      builtQuestion.rubricHint = uraianRubric.trim();
    }

    if (isFormatifQuestion) {
      const nextCount = (draftFormative.questions || []).length + 1;
      setDraftFormative((prev) => ({
        ...prev,
        questions: [...(prev.questions || []), builtQuestion],
      }));
      setPreviewTab('formatif');
      resetQuestionFields();
      onNotify(
        'success',
        'Soal Latihan Formatif ditambahkan',
        `${nextCount} butir soal formatif di daftar draft.`
      );
      return;
    }

    setDraftSumatif((prev) => [...prev, builtQuestion]);
    setPreviewTab('sumatif');
    resetQuestionFields();
    onNotify('success', 'Soal Sumatif ditambahkan', `${draftSumatif.length + 1} butir di daftar draft.`);
  };

  const handleApplyFormativeCase = () => {
    setFormError('');
    if (!caseTitleInput.trim() && !caseScenarioInput.trim() && !casePromptInput.trim()) {
      setFormError('Isi minimal judul, skenario, atau instruksi studi kasus formatif.');
      return;
    }
    setDraftFormative((prev) => ({
      ...prev,
      caseTitle: caseTitleInput.trim() || prev.caseTitle,
      caseScenario: caseScenarioInput.trim() || prev.caseScenario,
      casePrompt: casePromptInput.trim() || prev.casePrompt,
    }));
    setPreviewTab('formatif');
    onNotify('success', 'Studi kasus formatif disimpan ke draft');
  };

  const handleAddChecklistDraft = () => {
    const clean = newChecklistText.trim();
    if (!clean) return;
    const item: ChecklistItem = { id: generateId('chk'), text: clean };
    setDraftFormative((prev) => ({
      ...prev,
      checklistItems: [...prev.checklistItems, item],
    }));
    setNewChecklistText('');
    setPreviewTab('formatif');
  };

  const handleAddReflectionDraft = () => {
    const clean = newReflectionText.trim();
    if (!clean) return;
    const item: ReflectionQuestion = { id: generateId('ref'), question: clean };
    setDraftFormative((prev) => ({
      ...prev,
      reflectionQuestions: [...prev.reflectionQuestions, item],
    }));
    setNewReflectionText('');
    setPreviewTab('formatif');
  };

  const handleLoadBulkSample = () => {
    setBulkText(
      `1. Ketika menghadapi gangguan koneksi pada switch laboratorium, langkah awal yang tepat dilakukan teknisi adalah...
A. Mengganti seluruh komputer laboratorium
*B. Memeriksa indikator lampu port dan kabel patch cord
C. Menghapus sistem operasi server
D. Mematikan aliran listrik gedung

2. Pilih pernyataan yang merupakan praktik keselamatan kerja (K3LH) saat merakit perangkat keras komputer:
*A. Menggunakan gelang antistatis sebelum menyentuh komponen motherboard
*B. Memastikan catu daya dalam keadaan terlepas dari sumber listrik
C. Menyentuh pin prosesor secara langsung dengan tangan basah
*D. Menempatkan sekrup pada wadah terpisah agar tidak tercecer

3. Jelaskan secara singkat fungsi pembagian segmen VLAN pada jaringan sekolah menengah kejuruan!
Kata Kunci: segmentasi, broadcast, keamanan, trafik
Rubrik: Skor penuh jika menyebutkan pembatasan broadcast domain dan peningkatan keamanan antar unit.`
    );
  };

  const handleImportBulkText = () => {
    setFormError('');
    const result = parseBulkPgText(bulkText, bulkStage, Math.max(1, Number(bulkPoints) || 20));
    if (result.error) {
      setFormError(result.error);
      return;
    }

    if (bulkStage === 'awal') {
      setDraftInitial((prev) => [...prev, ...result.initial]);
      setPreviewTab('awal');
      onNotify(
        'success',
        `${result.initial.length} soal Asesmen Awal diimpor`,
        'Silakan periksa pratinjau di sebelah kanan.'
      );
    } else if (bulkStage === 'formatif') {
      setDraftFormative((prev) => ({
        ...prev,
        questions: [...(prev.questions || []), ...result.questions],
      }));
      setPreviewTab('formatif');
      onNotify(
        'success',
        `${result.questions.length} soal Latihan Formatif diimpor`,
        'Silakan periksa pratinjau di sebelah kanan.'
      );
    } else {
      setDraftSumatif((prev) => [...prev, ...result.questions]);
      setPreviewTab('sumatif');
      onNotify(
        'success',
        `${result.questions.length} soal Sumatif diimpor`,
        'Silakan periksa pratinjau di sebelah kanan.'
      );
    }
    setBulkText('');
  };

  const toggleAiQuestionType = (t: QuestionType) => {
    setAiSelectedTypes((prev) =>
      prev.includes(t) ? (prev.length > 1 ? prev.filter((item) => item !== t) : prev) : [...prev, t]
    );
  };

  const handleGenerateWithAi = async () => {
    setFormError('');
    const cleanTopic = topic.trim();
    const cleanTp = learningObjectives.trim();
    if (!cleanTopic && !cleanTp) {
      setFormError(
        'Isi Topik / Judul Materi atau Tujuan Pembelajaran (TP) terlebih dahulu sebelum menjalankan Generator AI.'
      );
      return;
    }

    setAiGenerating(true);
    try {
      const token = onGetAuthToken ? await onGetAuthToken() : null;
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      const res = await fetch('/api/generate-assessment', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          subjectName: getSubjectName(),
          kelasTarget: resolvedKelasTarget || 'Kelas X SMK',
          topic: cleanTopic,
          learningObjectives: cleanTp,
          initialCount: aiInitialCount,
          includeFormatif: aiIncludeFormatif,
          sumatifCount: aiSumatifCount,
          sumatifTypes: aiSelectedTypes,
          difficulty: aiDifficulty,
          additionalNotes: aiAdditionalNotes.trim(),
        }),
      });

      const rawBody = await res.text();
      let payload: {
        error?: string;
        learningObjectives?: string;
        initialQuestions?: InitialQuestion[];
        formative?: FormativeConfig | null;
        sumatifQuestions?: SumatifQuestion[];
      } = {};
      if (rawBody) {
        try {
          payload = JSON.parse(rawBody) as typeof payload;
        } catch {
          // non-JSON upstream error body
        }
      }

      if (!res.ok) {
        const fallbackDetail =
          res.status === 403
            ? 'Akses ditolak (403). Pastikan proyek/API key di Settings > Secrets sudah memiliki billing aktif dan bukan akun/proyek tanpa kuota.'
            : `Permintaan AI gagal (kode ${res.status}).`;
        const errMsg = payload.error || fallbackDetail;
        setFormError(errMsg);
        onNotify('error', 'Generasi soal AI gagal', errMsg);
        return;
      }

      const genInitial = payload.initialQuestions || [];
      const genFormative = payload.formative || null;
      const genSumatif = payload.sumatifQuestions || [];

      if (!learningObjectives.trim() && payload.learningObjectives) {
        setLearningObjectives(payload.learningObjectives);
      }

      if (aiMergeStrategy === 'append' && totalDraftItems > 0) {
        setDraftInitial((prev) => [...prev, ...genInitial]);
        setDraftSumatif((prev) => [...prev, ...genSumatif]);
        if (genFormative) {
          setDraftFormative((prev) => ({
            caseTitle: prev.caseTitle || genFormative.caseTitle,
            caseScenario: prev.caseScenario || genFormative.caseScenario,
            casePrompt: prev.casePrompt || genFormative.casePrompt,
            checklistItems: [...prev.checklistItems, ...genFormative.checklistItems],
            reflectionQuestions: [...prev.reflectionQuestions, ...genFormative.reflectionQuestions],
            questions: [...(prev.questions || []), ...(genFormative.questions || [])],
          }));
        }
      } else {
        setDraftInitial(genInitial);
        setDraftSumatif(genSumatif);
        setDraftFormative(genFormative ? genFormative : structuredClone(EMPTY_FORMATIVE));
      }

      setPreviewTab(
        genInitial.length > 0 ? 'awal' : genFormative ? 'formatif' : 'sumatif'
      );
      onNotify(
        'success',
        'Draf soal AI berhasil dibuat',
        `${genInitial.length} soal awal, ${genFormative?.questions?.length || 0} latihan formatif, dan ${genSumatif.length} soal sumatif siap ditinjau.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menghubungi server generator AI.';
      setFormError(msg);
      onNotify('error', 'Generasi soal AI gagal', msg);
    } finally {
      setAiGenerating(false);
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

  const formativeQuestions = draftFormative.questions || [];
  const hasCaseOrReflection = Boolean(
    draftFormative.caseScenario ||
      draftFormative.caseTitle ||
      draftFormative.casePrompt ||
      draftFormative.checklistItems.length > 0 ||
      draftFormative.reflectionQuestions.length > 0
  );

  const totalDraftItems =
    draftInitial.length +
    draftSumatif.length +
    formativeQuestions.length +
    (hasCaseOrReflection ? 1 : 0);

  const totalFormativePoints = formativeQuestions.reduce((acc, q) => acc + (q.points || 0), 0);
  const totalSumatifPoints = draftSumatif.reduce((acc, q) => acc + (q.points || 0), 0);

  const handleApplyAsNewPackage = () => {
    if (totalDraftItems === 0) {
      onNotify('warning', 'Daftar soal masih kosong', 'Tambahkan minimal 1 soal atau studi kasus terlebih dahulu.');
      return;
    }
    if (subjectInputMode === 'manual' && !manualSubjectName.trim()) {
      onNotify('error', 'Nama mata pelajaran belum diisi');
      return;
    }
    const finalKelas = resolvedKelasTarget || 'X TKJ 1';
    if (!finalKelas) {
      onNotify('error', 'Kelas target belum dipilih');
      return;
    }

    const subjectId = resolveSubjectId();
    if (!subjectId) return;

    if (classInputMode === 'manual' && onEnsureClass && !finalKelas.toLowerCase().includes('semua')) {
      onEnsureClass(finalKelas);
    }

    const mapelName = getSubjectName();
    const resolvedTopic = topic.trim() || `${mapelName} — Paket Soal Baru`;
    const now = new Date().toISOString();

    const newPkg: AssessmentPackage = {
      id: generateId('pkg'),
      subjectId,
      teacherId: teacher.id,
      kelasTarget: finalKelas,
      topic: resolvedTopic,
      learningObjectives:
        learningObjectives.trim() ||
        `Murid mampu memahami dan menerapkan konsep ${resolvedTopic} pada mata pelajaran ${mapelName}.`,
      durationMinutes: Math.max(5, Number(durationMinutes) || 30),
      token: generateToken(),
      status: packageStatus,
      createdAt: now,
      updatedAt: now,
      initialQuestions: draftInitial,
      readinessRule: { ...DEFAULT_READINESS_RULE },
      formative: {
        caseTitle: draftFormative.caseTitle || `Studi Kasus: ${resolvedTopic}`,
        caseScenario: draftFormative.caseScenario,
        casePrompt: draftFormative.casePrompt,
        checklistItems: draftFormative.checklistItems,
        reflectionQuestions: draftFormative.reflectionQuestions,
        questions: formativeQuestions,
      },
      sumatifQuestions: draftSumatif,
    };

    onSavePackage(newPkg);
    onNotify('success', 'Paket soal baru berhasil disimpan', `Token sumatif: ${newPkg.token}`);
    onOpenEditor(newPkg.id);
  };

  const handleApplyToExistingPackage = (mode: 'append' | 'replace') => {
    if (targetMode === 'new' || totalDraftItems === 0) return;
    const existing = myPackages.find((p) => p.id === targetMode);
    if (!existing) return;

    const hasDraftFormative = Boolean(
      draftFormative.caseTitle ||
        draftFormative.caseScenario ||
        draftFormative.casePrompt ||
        draftFormative.checklistItems.length > 0 ||
        draftFormative.reflectionQuestions.length > 0 ||
        formativeQuestions.length > 0
    );

    const updated: AssessmentPackage = {
      ...existing,
      learningObjectives: learningObjectives.trim() || existing.learningObjectives,
      updatedAt: new Date().toISOString(),
      initialQuestions:
        mode === 'replace'
          ? draftInitial.length > 0
            ? draftInitial
            : existing.initialQuestions
          : [...existing.initialQuestions, ...draftInitial],
      formative: hasDraftFormative
        ? mode === 'replace'
          ? {
              ...existing.formative,
              caseTitle: draftFormative.caseTitle || existing.formative.caseTitle,
              caseScenario: draftFormative.caseScenario || existing.formative.caseScenario,
              casePrompt: draftFormative.casePrompt || existing.formative.casePrompt,
              checklistItems:
                draftFormative.checklistItems.length > 0
                  ? draftFormative.checklistItems
                  : existing.formative.checklistItems,
              reflectionQuestions:
                draftFormative.reflectionQuestions.length > 0
                  ? draftFormative.reflectionQuestions
                  : existing.formative.reflectionQuestions,
              questions:
                formativeQuestions.length > 0
                  ? formativeQuestions
                  : existing.formative.questions || [],
            }
          : {
              ...existing.formative,
              caseTitle: draftFormative.caseTitle || existing.formative.caseTitle,
              caseScenario: draftFormative.caseScenario || existing.formative.caseScenario,
              casePrompt: draftFormative.casePrompt || existing.formative.casePrompt,
              checklistItems: [
                ...existing.formative.checklistItems,
                ...draftFormative.checklistItems,
              ],
              reflectionQuestions: [
                ...existing.formative.reflectionQuestions,
                ...draftFormative.reflectionQuestions,
              ],
              questions: [...(existing.formative.questions || []), ...formativeQuestions],
            }
        : existing.formative,
      sumatifQuestions:
        mode === 'replace'
          ? draftSumatif.length > 0
            ? draftSumatif
            : existing.sumatifQuestions
          : [...existing.sumatifQuestions, ...draftSumatif],
    };

    onSavePackage(updated);
    onNotify(
      'success',
      mode === 'replace' ? 'Isi paket diperbarui' : 'Soal baru ditambahkan ke paket',
      updated.topic
    );
    onOpenEditor(updated.id);
  };

  const handleClearDraftBundle = () => {
    setDraftInitial([]);
    setDraftFormative(structuredClone(EMPTY_FORMATIVE));
    setDraftSumatif([]);
    setPreviewTab('awal');
    onNotify('info', 'Daftar draft dikosongkan');
  };

  const switchStage = (stage: 'awal' | 'formatif' | 'sumatif') => {
    setComposerStage(stage);
    setPreviewTab(stage);
    setPointsValue(stage === 'awal' ? 10 : 20);
    setFormError('');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left Column: Package Identity & Question Composer */}
      <div className="lg:col-span-6 space-y-5">
        {/* Langkah 1: Identitas Paket Target */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="p-2.5 rounded-xl bg-[#0f2942] text-teal-300 shrink-0">
                <FilePlus2 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-bold text-slate-900">
                  1. Identitas Paket & Tujuan
                </h2>
                <p className="text-xs text-slate-500 mt-0.5 truncate">
                  {targetMode === 'new'
                    ? `${getSubjectName()} · ${resolvedKelasTarget || 'Kelas belum dipilih'}${topic.trim() ? ` · ${topic.trim()}` : ''}`
                    : `Menambahkan ke: ${topic || 'Paket Terpilih'} (${resolvedKelasTarget})`}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIdentityExpanded((prev) => !prev)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:text-[#0f2942] bg-slate-100 hover:bg-slate-200 rounded-lg whitespace-nowrap shrink-0"
            >
              {identityExpanded ? 'Ringkas' : 'Ubah'}
              {identityExpanded ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          {identityExpanded && (
            <div className="pt-2 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tujuan Penyimpanan Paket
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

              {targetMode === 'new' && (
                <>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="block text-xs font-semibold text-slate-700">
                        Mata Pelajaran
                      </label>
                      <div className="inline-flex p-0.5 bg-slate-100 rounded-lg">
                        <button
                          type="button"
                          onClick={() => setSubjectInputMode('auto')}
                          className={`px-2 py-0.5 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap ${
                            subjectInputMode === 'auto'
                              ? 'bg-white text-[#0f2942] shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Pilih
                        </button>
                        <button
                          type="button"
                          onClick={() => setSubjectInputMode('manual')}
                          className={`px-2 py-0.5 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap ${
                            subjectInputMode === 'manual'
                              ? 'bg-white text-[#0f2942] shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Baru
                        </button>
                      </div>
                    </div>

                    {subjectInputMode === 'auto' ? (
                      <select
                        value={selectedSubjectValue}
                        onChange={(e) => setSelectedSubjectValue(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
                      >
                        {db.subjects.map((s) => (
                          <option key={s.id} value={`db:${s.id}`}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                        <input
                          type="text"
                          value={manualSubjectName}
                          onChange={(e) => setManualSubjectName(e.target.value)}
                          placeholder="Nama mata pelajaran baru..."
                          className="w-full px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-xl"
                        />
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={manualSubjectCode}
                            onChange={(e) => setManualSubjectCode(e.target.value)}
                            placeholder="Kode"
                            className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-xl"
                          />
                          <input
                            type="text"
                            value={manualSubjectKelompok}
                            onChange={(e) => setManualSubjectKelompok(e.target.value)}
                            placeholder="Kejuruan/Umum"
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-xl"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="block text-xs font-semibold text-slate-700">
                        Kelas / Fase Target
                      </label>
                      <div className="inline-flex p-0.5 bg-slate-100 rounded-lg">
                        <button
                          type="button"
                          onClick={() => setClassInputMode('select')}
                          className={`px-2 py-0.5 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap ${
                            classInputMode === 'select'
                              ? 'bg-white text-[#0f2942] shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Pilih
                        </button>
                        <button
                          type="button"
                          onClick={() => setClassInputMode('manual')}
                          className={`px-2 py-0.5 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap ${
                            classInputMode === 'manual'
                              ? 'bg-white text-[#0f2942] shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          Baru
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
                        value={manualKelasTarget}
                        onChange={(e) => setManualKelasTarget(e.target.value)}
                        placeholder="Contoh: X TKJ 3"
                        className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
                      />
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Topik / Judul Materi
                    </label>
                    <input
                      type="text"
                      value={topic}
                      onChange={(e) => setTopic(e.target.value)}
                      placeholder="Contoh: Konfigurasi VLAN"
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Durasi (Menit)
                      </label>
                      <input
                        type="number"
                        min={5}
                        max={180}
                        value={durationMinutes}
                        onChange={(e) => setDurationMinutes(Number(e.target.value) || 30)}
                        className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Status
                      </label>
                      <select
                        value={packageStatus}
                        onChange={(e) => setPackageStatus(e.target.value as 'aktif' | 'draf')}
                        className="w-full px-2.5 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
                      >
                        <option value="aktif">Aktif</option>
                        <option value="draf">Draf</option>
                      </select>
                    </div>
                  </div>
                </>
              )}

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tujuan Pembelajaran (TP)
                </label>
                <textarea
                  rows={2}
                  value={learningObjectives}
                  onChange={(e) => setLearningObjectives(e.target.value)}
                  placeholder="Contoh: Murid mampu menganalisis konsep dan menerapkan langkah penyelesaian masalah sesuai standar kerja..."
                  className="w-full p-3 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Menjadi acuan kompetensi paket sekaligus bahan utama jika menggunakan Generator AI.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Langkah 2: Susun Soal Asesmen */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div>
              <h3 className="text-base font-bold text-slate-900">2. Susun Soal Asesmen</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {inputMode === 'form'
                  ? 'Input butir soal satu per satu mulai dari Asesmen Awal, Formatif, hingga Sumatif.'
                  : inputMode === 'bulk'
                    ? 'Tempel banyak naskah soal sekaligus dari Word atau dokumen Anda.'
                    : 'Buat rancangan otomatis berdasarkan Topik dan Tujuan Pembelajaran.'}
              </p>
            </div>
            <div className="inline-flex flex-wrap p-1 bg-slate-100 rounded-xl gap-0.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setInputMode('form');
                  setFormError('');
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[38px] ${
                  inputMode === 'form'
                    ? 'bg-white text-[#0f2942] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <PenLine className="w-3.5 h-3.5" />
                Form Satuan
              </button>
              <button
                type="button"
                onClick={() => {
                  setInputMode('bulk');
                  setFormError('');
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[38px] ${
                  inputMode === 'bulk'
                    ? 'bg-white text-[#0f2942] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ClipboardPaste className="w-3.5 h-3.5" />
                Tempel Banyak
              </button>
              <button
                type="button"
                onClick={() => {
                  setInputMode('ai');
                  setFormError('');
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[38px] ${
                  inputMode === 'ai'
                    ? 'bg-[#0f2942] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Wand2 className="w-3.5 h-3.5" />
                Generator AI
              </button>
            </div>
          </div>

          {inputMode === 'form' ? (
            <div className="space-y-4">
              {/* Stage Selector */}
              <div className="space-y-2">
                <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-xl">
                  <button
                    type="button"
                    onClick={() => switchStage('awal')}
                    className={`py-2 px-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap min-h-[40px] ${
                      composerStage === 'awal'
                        ? 'bg-[#0f2942] text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    1. Awal ({draftInitial.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => switchStage('formatif')}
                    className={`py-2 px-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap min-h-[40px] ${
                      composerStage === 'formatif'
                        ? 'bg-[#0f2942] text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    2. Formatif ({formativeQuestions.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => switchStage('sumatif')}
                    className={`py-2 px-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap min-h-[40px] ${
                      composerStage === 'sumatif'
                        ? 'bg-[#0f2942] text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    3. Sumatif ({draftSumatif.length})
                  </button>
                </div>
                <p className="text-[11px] text-slate-500 px-1">
                  {composerStage === 'awal'
                    ? 'Tahap 1: Pemetaan kesiapan belajar murid sebelum materi inti (Pilihan Ganda Kunci atau Skala Bobot 1–3).'
                    : composerStage === 'formatif'
                      ? 'Tahap 2: Latihan soal bertahap serta studi kasus kontekstual, ceklis penilaian diri, dan refleksi.'
                      : 'Tahap 3: Evaluasi penguasaan akhir dalam 5 bentuk soal dengan token pengaman ujian.'}
                </p>
              </div>

              {composerStage === 'formatif' && (
                <div className="grid grid-cols-2 gap-1.5 p-1 bg-teal-50/70 border border-teal-200/80 rounded-xl">
                  <button
                    type="button"
                    onClick={() => {
                      setFormatifSubMode('soal');
                      setFormError('');
                    }}
                    className={`py-1.5 px-2.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                      formatifSubMode === 'soal'
                        ? 'bg-white text-[#0f2942] shadow-xs'
                        : 'text-teal-800 hover:text-[#0f2942]'
                    }`}
                  >
                    Soal Latihan Formatif ({formativeQuestions.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFormatifSubMode('kasus');
                      setFormError('');
                    }}
                    className={`py-1.5 px-2.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                      formatifSubMode === 'kasus'
                        ? 'bg-white text-[#0f2942] shadow-xs'
                        : 'text-teal-800 hover:text-[#0f2942]'
                    }`}
                  >
                    Studi Kasus & Refleksi
                  </button>
                </div>
              )}

              {composerStage === 'formatif' && formatifSubMode === 'kasus' ? (
                <div className="space-y-4">
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Judul Studi Kasus Kontekstual
                      </label>
                      <input
                        type="text"
                        value={caseTitleInput}
                        onChange={(e) => setCaseTitleInput(e.target.value)}
                        placeholder="Contoh: Penanganan Gangguan Jaringan Lab TKJ"
                        className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Narasi / Skenario Kasus
                      </label>
                      <textarea
                        rows={3}
                        value={caseScenarioInput}
                        onChange={(e) => setCaseScenarioInput(e.target.value)}
                        placeholder="Tuliskan konteks permasalahan dunia kerja SMK yang harus dianalisis murid..."
                        className="w-full p-3 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Pertanyaan / Instruksi Analisis Murid
                      </label>
                      <textarea
                        rows={2}
                        value={casePromptInput}
                        onChange={(e) => setCasePromptInput(e.target.value)}
                        placeholder="Jelaskan langkah penyelesaian yang diminta dari murid..."
                        className="w-full p-3 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleApplyFormativeCase}
                      className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-[#0f2942] hover:bg-[#163a5c] rounded-xl inline-flex items-center justify-center gap-1.5"
                    >
                      <PlusCircle className="w-4 h-4 text-teal-300" />
                      Simpan Studi Kasus ke Draft
                    </button>
                  </div>

                  <div className="pt-4 border-t border-slate-100 space-y-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Tambah Butir Ceklis Penilaian Diri
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={newChecklistText}
                          onChange={(e) => setNewChecklistText(e.target.value)}
                          placeholder="Contoh: Saya dapat mengidentifikasi topologi jaringan..."
                          className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-xl"
                        />
                        <button
                          type="button"
                          onClick={handleAddChecklistDraft}
                          className="px-3 py-2 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-xl whitespace-nowrap shrink-0"
                        >
                          + Ceklis
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Tambah Pertanyaan Jurnal Refleksi
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={newReflectionText}
                          onChange={(e) => setNewReflectionText(e.target.value)}
                          placeholder="Contoh: Bagian mana yang masih perlu Anda perdalam?"
                          className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-xl"
                        />
                        <button
                          type="button"
                          onClick={handleAddReflectionDraft}
                          className="px-3 py-2 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-xl whitespace-nowrap shrink-0"
                        >
                          + Refleksi
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleAddQuestion} className="space-y-4">
                  {/* Question Type / Mode Row */}
                  {composerStage === 'awal' ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Mode Penilaian PG Awal
                        </label>
                        <select
                          value={awalScoringMode}
                          onChange={(e) => setAwalScoringMode(e.target.value as 'kunci' | 'skala')}
                          className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
                        >
                          <option value="kunci">Kunci Jawaban Benar</option>
                          <option value="skala">Skala Bobot Kesiapan (1–3)</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Bobot Poin
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={100}
                          value={pointsValue}
                          onChange={(e) => setPointsValue(Math.max(1, Number(e.target.value) || 10))}
                          className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-xl"
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          {composerStage === 'formatif'
                            ? 'Bentuk Soal Latihan Formatif'
                            : 'Bentuk Soal Sumatif'}
                        </label>
                        <select
                          value={questionType}
                          onChange={(e) => {
                            setQuestionType(e.target.value as QuestionType);
                            setFormError('');
                          }}
                          className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
                        >
                          {QUESTION_TYPES.map((t) => (
                            <option key={t} value={t}>
                              {QUESTION_TYPE_LABELS[t]}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Bobot Poin
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={100}
                          value={pointsValue}
                          onChange={(e) => setPointsValue(Math.max(1, Number(e.target.value) || 20))}
                          className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-xl"
                        />
                      </div>
                    </div>
                  )}

                  {/* Prompt */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Teks Pertanyaan / Pokok Soal
                    </label>
                    <textarea
                      rows={3}
                      value={promptText}
                      onChange={(e) => setPromptText(e.target.value)}
                      placeholder="Ketik pertanyaan soal secara lengkap di sini..."
                      className="w-full p-3 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
                    />
                  </div>

                  {/* Options for Awal PG OR Formatif/Sumatif PG & PGK */}
                  {(composerStage === 'awal' || questionType === 'pg' || questionType === 'pgk') && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-700">
                          {composerStage === 'awal' && awalScoringMode === 'skala'
                            ? 'Opsi Jawaban & Bobot Kesiapan'
                            : questionType === 'pgk' && composerStage !== 'awal'
                              ? 'Centang Semua Kunci Jawaban Benar'
                              : 'Pilih 1 Kunci Jawaban Benar'}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setOptionsRows((prev) => [
                              ...prev,
                              {
                                tempId: generateId('opt'),
                                text: '',
                                isCorrect: false,
                                scaleScore: 2,
                              },
                            ])
                          }
                          className="text-xs font-semibold text-teal-700 hover:text-teal-800"
                        >
                          + Tambah Opsi
                        </button>
                      </div>

                      {optionsRows.map((opt, idx) => {
                        const isScaleMode = composerStage === 'awal' && awalScoringMode === 'skala';
                        const isHighlighted = !isScaleMode && opt.isCorrect;
                        return (
                          <div
                            key={opt.tempId}
                            className={`flex items-center gap-2 px-2.5 py-1.5 rounded-xl border transition-colors ${
                              isHighlighted
                                ? 'bg-emerald-50/70 border-emerald-200'
                                : 'bg-transparent border-transparent'
                            }`}
                          >
                            {!isScaleMode && (
                              <input
                                type={
                                  composerStage !== 'awal' && questionType === 'pgk'
                                    ? 'checkbox'
                                    : 'radio'
                                }
                                name="composer-pg-correct"
                                checked={opt.isCorrect}
                                onChange={() => {
                                  if (composerStage !== 'awal' && questionType === 'pgk') {
                                    setOptionsRows((prev) =>
                                      prev.map((row) =>
                                        row.tempId === opt.tempId
                                          ? { ...row, isCorrect: !row.isCorrect }
                                          : row
                                      )
                                    );
                                  } else {
                                    setOptionsRows((prev) =>
                                      prev.map((row) => ({
                                        ...row,
                                        isCorrect: row.tempId === opt.tempId,
                                      }))
                                    );
                                  }
                                }}
                                className="w-4 h-4 accent-teal-600 shrink-0"
                              />
                            )}
                            <span className="text-xs font-mono text-slate-500 w-5 shrink-0">
                              {String.fromCharCode(65 + idx)}.
                            </span>
                            <input
                              type="text"
                              value={opt.text}
                              onChange={(e) =>
                                setOptionsRows((prev) =>
                                  prev.map((row) =>
                                    row.tempId === opt.tempId
                                      ? { ...row, text: e.target.value }
                                      : row
                                  )
                                )
                              }
                              placeholder={`Opsi ${String.fromCharCode(65 + idx)}`}
                              className="flex-1 px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
                            />
                            {isHighlighted && (
                              <span className="text-[11px] font-semibold text-emerald-700 whitespace-nowrap shrink-0">
                                Kunci
                              </span>
                            )}
                            {isScaleMode && (
                              <input
                                type="number"
                                min={0}
                                max={10}
                                value={opt.scaleScore}
                                onChange={(e) =>
                                  setOptionsRows((prev) =>
                                    prev.map((row) =>
                                      row.tempId === opt.tempId
                                        ? { ...row, scaleScore: Number(e.target.value) || 0 }
                                        : row
                                    )
                                  )
                                }
                                title="Bobot kesiapan"
                                className="w-14 px-2 py-2 text-xs font-mono text-center bg-white border border-slate-300 rounded-xl"
                              />
                            )}
                            {optionsRows.length > 2 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setOptionsRows((prev) =>
                                    prev.filter((row) => row.tempId !== opt.tempId)
                                  )
                                }
                                className="p-2 text-slate-400 hover:text-rose-600 shrink-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* BSM Statements */}
                  {composerStage !== 'awal' && questionType === 'bsm' && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-700">
                          Daftar Pernyataan & Kunci Benar/Salah
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setStatementsRows((prev) => [
                              ...prev,
                              { id: generateId('st'), text: '', isTrue: true },
                            ])
                          }
                          className="text-xs font-semibold text-teal-700"
                        >
                          + Tambah Pernyataan
                        </button>
                      </div>
                      {statementsRows.map((st, idx) => (
                        <div key={st.id} className="flex items-center gap-2">
                          <span className="text-xs font-mono text-slate-400 w-5">{idx + 1}.</span>
                          <input
                            type="text"
                            value={st.text}
                            onChange={(e) =>
                              setStatementsRows((prev) =>
                                prev.map((row) =>
                                  row.id === st.id ? { ...row, text: e.target.value } : row
                                )
                              )
                            }
                            placeholder={`Pernyataan ${idx + 1}`}
                            className="flex-1 px-3 py-1.5 text-sm border border-slate-300 rounded-xl"
                          />
                          <select
                            value={st.isTrue ? 'true' : 'false'}
                            onChange={(e) =>
                              setStatementsRows((prev) =>
                                prev.map((row) =>
                                  row.id === st.id
                                    ? { ...row, isTrue: e.target.value === 'true' }
                                    : row
                                )
                              )
                            }
                            className="px-2.5 py-1.5 text-xs font-semibold border border-slate-300 rounded-xl bg-white"
                          >
                            <option value="true">Benar</option>
                            <option value="false">Salah</option>
                          </select>
                          {statementsRows.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setStatementsRows((prev) => prev.filter((row) => row.id !== st.id))
                              }
                              className="p-1.5 text-slate-400 hover:text-rose-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Menjodohkan Pairs */}
                  {composerStage !== 'awal' && questionType === 'jodoh' && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-700">
                          Pasangan Premis Kiri & Jawaban Kanan
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setPairsRows((prev) => [
                              ...prev,
                              { id: generateId('mp'), leftText: '', rightText: '' },
                            ])
                          }
                          className="text-xs font-semibold text-teal-700"
                        >
                          + Tambah Pasangan
                        </button>
                      </div>
                      {pairsRows.map((mp, idx) => (
                        <div key={mp.id} className="grid grid-cols-12 gap-2 items-center">
                          <input
                            type="text"
                            value={mp.leftText}
                            onChange={(e) =>
                              setPairsRows((prev) =>
                                prev.map((row) =>
                                  row.id === mp.id ? { ...row, leftText: e.target.value } : row
                                )
                              )
                            }
                            placeholder={`Kiri ${idx + 1}`}
                            className="col-span-5 px-3 py-1.5 text-xs sm:text-sm border border-slate-300 rounded-xl"
                          />
                          <span className="col-span-1 text-center text-xs font-bold text-teal-600">
                            ↔
                          </span>
                          <input
                            type="text"
                            value={mp.rightText}
                            onChange={(e) =>
                              setPairsRows((prev) =>
                                prev.map((row) =>
                                  row.id === mp.id ? { ...row, rightText: e.target.value } : row
                                )
                              )
                            }
                            placeholder={`Kanan ${idx + 1}`}
                            className="col-span-5 px-3 py-1.5 text-xs sm:text-sm border border-slate-300 rounded-xl"
                          />
                          <div className="col-span-1 flex justify-end">
                            {pairsRows.length > 2 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setPairsRows((prev) => prev.filter((row) => row.id !== mp.id))
                                }
                                className="p-1.5 text-slate-400 hover:text-rose-600"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Uraian Keywords & Rubric */}
                  {composerStage !== 'awal' && questionType === 'uraian' && (
                    <div className="space-y-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Kata Kunci Penilaian (pisahkan koma)
                        </label>
                        <input
                          type="text"
                          value={uraianKeywords}
                          onChange={(e) => setUraianKeywords(e.target.value)}
                          placeholder="vlan, switch, segmentasi, keamanan"
                          className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-xl"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Pedoman / Rubrik Penskoran Guru
                        </label>
                        <input
                          type="text"
                          value={uraianRubric}
                          onChange={(e) => setUraianRubric(e.target.value)}
                          placeholder="Skor penuh jika penjelasan lengkap dan sesuai prosedur."
                          className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl"
                        />
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="submit"
                      className="flex-1 py-2.5 px-4 min-h-[42px] text-xs sm:text-sm font-semibold text-white bg-[#0f2942] hover:bg-[#163a5c] rounded-xl inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                    >
                      <Plus className="w-4 h-4 text-teal-300" />
                      {composerStage === 'awal'
                        ? 'Tambahkan Soal Awal ke Draft'
                        : composerStage === 'formatif'
                          ? 'Tambahkan Soal Formatif ke Draft'
                          : 'Tambahkan Soal Sumatif ke Draft'}
                    </button>
                    {promptText.trim().length > 0 && (
                      <button
                        type="button"
                        onClick={resetQuestionFields}
                        className="px-3.5 py-2.5 min-h-[42px] text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Reset
                      </button>
                    )}
                  </div>
                </form>
              )}
            </div>
          ) : inputMode === 'bulk' ? (
            /* Bulk Importer Mode */
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Masukkan ke Tahap
                  </label>
                  <select
                    value={bulkStage}
                    onChange={(e) => {
                      const nextStage = e.target.value as 'awal' | 'formatif' | 'sumatif';
                      setBulkStage(nextStage);
                      setPreviewTab(nextStage);
                      setBulkPoints(nextStage === 'awal' ? 10 : 20);
                    }}
                    className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-xl"
                  >
                    <option value="awal">1. Asesmen Awal (Pilihan Ganda)</option>
                    <option value="formatif">2. Latihan Formatif (PG / PGK / Uraian)</option>
                    <option value="sumatif">3. Asesmen Sumatif (PG / PGK / Uraian)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Poin Default
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={bulkPoints}
                    onChange={(e) => setBulkPoints(Math.max(1, Number(e.target.value) || 20))}
                    className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-xl"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700">
                    Tempel Naskah Soal (pisahkan tiap soal dengan baris kosong)
                  </label>
                  <button
                    type="button"
                    onClick={handleLoadBulkSample}
                    className="text-[11px] font-semibold text-teal-700 hover:text-teal-800"
                  >
                    Muat Contoh Format
                  </button>
                </div>
                <textarea
                  rows={10}
                  value={bulkText}
                  onChange={(e) => setBulkText(e.target.value)}
                  placeholder={`1. Pertanyaan pertama...\nA. Opsi A\n*B. Opsi B (beri tanda * untuk jawaban benar)\nC. Opsi C\nD. Opsi D\n\n2. Pertanyaan kedua...\nA. Pilihan 1\nB. Pilihan 2\nKunci: B`}
                  className="w-full p-3 text-xs font-mono border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
                />
                <p className="text-[11px] text-slate-500 mt-1.5 leading-relaxed">
                  Gunakan tanda <code className="font-mono font-semibold text-slate-700">*</code> di
                  depan opsi benar (misal <code className="font-mono">*B.</code>) atau baris{' '}
                  <code className="font-mono font-semibold text-slate-700">Kunci: A, C</code> untuk
                  PG Kompleks. Soal tanpa opsi pada Formatif atau Sumatif otomatis masuk sebagai Uraian.
                </p>
              </div>

              <button
                type="button"
                onClick={handleImportBulkText}
                className="w-full py-2.5 px-4 text-xs sm:text-sm font-semibold text-white bg-[#0f2942] hover:bg-[#163a5c] rounded-xl inline-flex items-center justify-center gap-2"
              >
                <ClipboardPaste className="w-4 h-4 text-teal-300" />
                Proses & Masukkan ke Daftar Draft
              </button>
            </div>
          ) : (
            /* AI Generator Mode */
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Soal Awal (PG)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={6}
                    value={aiInitialCount}
                    onChange={(e) =>
                      setAiInitialCount(Math.max(0, Math.min(6, Number(e.target.value) || 0)))
                    }
                    className="w-full px-3 py-2 text-xs font-mono tabular-nums border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Soal Sumatif
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={15}
                    value={aiSumatifCount}
                    onChange={(e) =>
                      setAiSumatifCount(Math.max(1, Math.min(15, Number(e.target.value) || 5)))
                    }
                    className="w-full px-3 py-2 text-xs font-mono tabular-nums border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tingkat Kognitif
                  </label>
                  <select
                    value={aiDifficulty}
                    onChange={(e) =>
                      setAiDifficulty(
                        e.target.value as 'Dasar' | 'Menengah' | 'HOTS / Kontekstual'
                      )
                    }
                    className="w-full px-2.5 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
                  >
                    <option value="Dasar">Dasar</option>
                    <option value="Menengah">Menengah</option>
                    <option value="HOTS / Kontekstual">HOTS / Kontekstual</option>
                  </select>
                </div>
              </div>

              <label className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={aiIncludeFormatif}
                  onChange={(e) => setAiIncludeFormatif(e.target.checked)}
                  className="w-4 h-4 accent-teal-600 rounded shrink-0"
                />
                <span className="text-xs font-semibold text-slate-800">
                  Sertakan Studi Kasus Formatif, Ceklis Penilaian Diri & Refleksi (Tahap 2)
                </span>
              </label>

              <div>
                <span className="block text-xs font-semibold text-slate-700 mb-2">
                  Bentuk Soal Sumatif yang Dihasilkan
                </span>
                <div className="flex flex-wrap gap-2">
                  {QUESTION_TYPES.map((t) => {
                    const active = aiSelectedTypes.includes(t);
                    return (
                      <button
                        key={t}
                        type="button"
                        onClick={() => toggleAiQuestionType(t)}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-xl border transition-colors whitespace-nowrap ${
                          active
                            ? 'bg-teal-50 text-teal-800 border-teal-300'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {getShortTypeLabel(t)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Konteks atau Catatan Tambahan (Opsional)
                </label>
                <textarea
                  rows={2}
                  value={aiAdditionalNotes}
                  onChange={(e) => setAiAdditionalNotes(e.target.value)}
                  placeholder="Contoh: Fokuskan studi kasus pada praktik bengkel/laboratorium SMK dan keselamatan kerja..."
                  className="w-full p-3 text-xs border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
                />
              </div>

              {totalDraftItems > 0 && (
                <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                  <span className="font-semibold text-slate-700">Saat hasil AI masuk ke draft:</span>
                  <div className="inline-flex p-0.5 bg-slate-200/70 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setAiMergeStrategy('replace')}
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap ${
                        aiMergeStrategy === 'replace'
                          ? 'bg-white text-[#0f2942] shadow-xs'
                          : 'text-slate-600'
                      }`}
                    >
                      Ganti Draft
                    </button>
                    <button
                      type="button"
                      onClick={() => setAiMergeStrategy('append')}
                      className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap ${
                        aiMergeStrategy === 'append'
                          ? 'bg-white text-[#0f2942] shadow-xs'
                          : 'text-slate-600'
                      }`}
                    >
                      Tambahkan ke Draft
                    </button>
                  </div>
                </div>
              )}

              <button
                type="button"
                disabled={aiGenerating}
                onClick={handleGenerateWithAi}
                className="w-full py-2.5 px-4 text-xs sm:text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 disabled:opacity-60 rounded-xl inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                {aiGenerating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Sedang Menyusun Soal dengan AI...
                  </>
                ) : (
                  <>
                    <Wand2 className="w-4 h-4" />
                    Buat Draf Soal dengan AI
                  </>
                )}
              </button>
            </div>
          )}

          {formError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-2.5 text-xs text-rose-800">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <p className="leading-relaxed">{formError}</p>
            </div>
          )}
        </div>
      </div>

      {/* Right Column: Sticky Live Draft Preview & Apply */}
      <div className="lg:col-span-6 space-y-4 lg:sticky lg:top-6">
        {/* Action Bar */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-teal-700 flex items-center gap-1.5">
                {totalDraftItems > 0 ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    Draft Soal Siap Disimpan ({totalDraftItems} item)
                  </>
                ) : (
                  <>
                    <Layers className="w-4 h-4" />
                    Pratinjau Draft Soal
                  </>
                )}
              </p>
              <p className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
                {draftInitial.length} Awal · {formativeQuestions.length} Formatif
                {draftFormative.caseScenario || draftFormative.caseTitle ? ' + Kasus' : ''} ·{' '}
                {draftSumatif.length} Sumatif ({totalSumatifPoints} poin)
              </p>
            </div>

            {previewTab === 'formatif' && formativeQuestions.length > 0 && totalFormativePoints !== 100 ? (
              <button
                type="button"
                onClick={() =>
                  setDraftFormative((prev) => ({
                    ...prev,
                    questions: rebalanceSumatifDraft(prev.questions || []),
                  }))
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl whitespace-nowrap"
              >
                <Scale className="w-3.5 h-3.5 text-teal-600" />
                Samakan Bobot Formatif 100
              </button>
            ) : (
              draftSumatif.length > 0 &&
              totalSumatifPoints !== 100 && (
                <button
                  type="button"
                  onClick={() => setDraftSumatif((prev) => rebalanceSumatifDraft(prev))}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl whitespace-nowrap"
                >
                  <Scale className="w-3.5 h-3.5 text-teal-600" />
                  Samakan Bobot 100
                </button>
              )
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100">
            <div className="flex flex-wrap items-center gap-2">
              {targetMode === 'new' ? (
                <button
                  type="button"
                  disabled={totalDraftItems === 0}
                  onClick={handleApplyAsNewPackage}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 min-h-[40px] text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 disabled:opacity-50 rounded-xl whitespace-nowrap"
                >
                  <PlusCircle className="w-4 h-4" />
                  Simpan sebagai Paket Baru
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={totalDraftItems === 0}
                    onClick={() => handleApplyToExistingPackage('append')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[40px] text-xs font-semibold text-white bg-[#0f2942] hover:bg-[#163a5c] disabled:opacity-50 rounded-xl whitespace-nowrap"
                  >
                    <PlusCircle className="w-4 h-4" />
                    Tambahkan ke Paket
                  </button>
                  <button
                    type="button"
                    disabled={totalDraftItems === 0}
                    onClick={() => handleApplyToExistingPackage('replace')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 min-h-[40px] text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 disabled:opacity-50 rounded-xl whitespace-nowrap"
                  >
                    <RefreshCw className="w-4 h-4" />
                    Ganti Isi Paket
                  </button>
                </>
              )}
            </div>

            {totalDraftItems > 0 && (
              <button
                type="button"
                onClick={handleClearDraftBundle}
                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-rose-600 hover:text-rose-700 hover:bg-rose-50 rounded-xl whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Kosongkan
              </button>
            )}
          </div>
        </div>

        {/* Preview Stage Tabs */}
        <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-200/70 rounded-xl">
          <button
            type="button"
            onClick={() => setPreviewTab('awal')}
            className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap min-h-[38px] ${
              previewTab === 'awal'
                ? 'bg-white text-[#0f2942] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            1. Awal ({draftInitial.length})
          </button>
          <button
            type="button"
            onClick={() => setPreviewTab('formatif')}
            className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap min-h-[38px] ${
              previewTab === 'formatif'
                ? 'bg-white text-[#0f2942] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            2. Formatif ({formativeQuestions.length})
          </button>
          <button
            type="button"
            onClick={() => setPreviewTab('sumatif')}
            className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap min-h-[38px] ${
              previewTab === 'sumatif'
                ? 'bg-white text-[#0f2942] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            3. Sumatif ({draftSumatif.length})
          </button>
        </div>

        {/* Preview Content (Hairline dividers instead of nested bordered cards) */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
          {previewTab === 'awal' && (
            <>
              {draftInitial.length === 0 ? (
                <div className="py-8 text-center space-y-3">
                  <FileText className="w-8 h-8 text-slate-300 mx-auto" />
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-slate-800">
                      Belum ada butir Asesmen Awal
                    </p>
                    <p className="text-xs text-slate-500 max-w-sm mx-auto">
                      Isi pertanyaan Pilihan Ganda di panel kiri untuk memetakan kesiapan belajar awal murid.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setInputMode('form');
                      switchStage('awal');
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0f2942] bg-slate-100 hover:bg-slate-200 rounded-xl whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5 text-teal-600" />
                    Susun Asesmen Awal
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-slate-200/80">
                  {draftInitial.map((q, idx) => (
                    <div key={q.id} className="py-4 first:pt-0 last:pb-0 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono font-bold text-[#0f2942]">
                          Awal #{idx + 1} · {q.correctOptionId ? 'PG Kunci' : 'PG Skala'}
                        </span>
                        <div className="flex items-center gap-3">
                          <span className="font-mono font-semibold text-teal-700 tabular-nums">
                            {q.points || 10} poin
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setDraftInitial((prev) => prev.filter((item) => item.id !== q.id))
                            }
                            className="text-rose-600 hover:text-rose-700 p-1"
                            title="Hapus dari draft"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <p className="text-sm font-semibold text-slate-900 whitespace-pre-line">
                        {q.prompt}
                      </p>
                      <ul className="space-y-1 text-xs">
                        {(q.options || []).map((opt, oIdx) => {
                          const isCorrect = q.correctOptionId === opt.id;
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
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {previewTab === 'formatif' && (
            <div className="space-y-5">
              {!draftFormative.caseTitle &&
              !draftFormative.caseScenario &&
              !draftFormative.casePrompt &&
              draftFormative.checklistItems.length === 0 &&
              draftFormative.reflectionQuestions.length === 0 &&
              formativeQuestions.length === 0 ? (
                <div className="py-8 text-center space-y-3">
                  <FileText className="w-8 h-8 text-slate-300 mx-auto" />
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-slate-800">
                      Belum ada instrumen Formatif di draft
                    </p>
                    <p className="text-xs text-slate-500 max-w-sm mx-auto">
                      Tambahkan soal latihan formatif, studi kasus, ceklis penilaian diri, atau pertanyaan refleksi dari panel kiri.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setInputMode('form');
                      switchStage('formatif');
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0f2942] bg-slate-100 hover:bg-slate-200 rounded-xl whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5 text-teal-600" />
                    Susun Soal Formatif
                  </button>
                </div>
              ) : (
                <>
                  {formativeQuestions.length > 0 && (
                    <div className="space-y-3">
                      <p className="text-xs font-bold text-slate-800">
                        Soal Latihan Formatif ({formativeQuestions.length} butir ·{' '}
                        <span className="font-mono tabular-nums text-teal-700">
                          {totalFormativePoints} poin
                        </span>
                        )
                      </p>
                      <div className="divide-y divide-slate-200/80">
                        {formativeQuestions.map((q, idx) => (
                          <div key={q.id} className="py-4 first:pt-0 last:pb-0 space-y-2">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-mono font-bold text-[#0f2942]">
                                Formatif #{idx + 1} · {getShortTypeLabel(q.type)}
                              </span>
                              <div className="flex items-center gap-3">
                                <span className="font-mono font-semibold text-teal-700 tabular-nums">
                                  {q.points} poin
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDraftFormative((prev) => ({
                                      ...prev,
                                      questions: (prev.questions || []).filter(
                                        (item) => item.id !== q.id
                                      ),
                                    }))
                                  }
                                  className="text-rose-600 hover:text-rose-700 p-1"
                                  title="Hapus soal formatif"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                            <p className="text-sm font-semibold text-slate-900 whitespace-pre-line">
                              {q.prompt}
                            </p>

                            {(q.type === 'pg' || q.type === 'pgk') && (
                              <ul className="space-y-1 text-xs">
                                {(q.options || []).map((opt, oIdx) => {
                                  const isCorrect =
                                    q.type === 'pg'
                                      ? q.correctOptionId === opt.id
                                      : (q.correctOptionIds || []).includes(opt.id);
                                  return (
                                    <li
                                      key={opt.id}
                                      className={
                                        isCorrect
                                          ? 'font-bold text-emerald-700'
                                          : 'text-slate-600'
                                      }
                                    >
                                      {String.fromCharCode(65 + oIdx)}. {opt.text}{' '}
                                      {isCorrect ? '(Kunci Benar)' : ''}
                                    </li>
                                  );
                                })}
                              </ul>
                            )}

                            {q.type === 'bsm' && (
                              <ul className="space-y-1 text-xs text-slate-700">
                                {(q.statements || []).map((st, sIdx) => (
                                  <li key={st.id} className="flex items-center justify-between gap-2">
                                    <span>
                                      {sIdx + 1}. {st.text}
                                    </span>
                                    <span
                                      className={`font-semibold shrink-0 ${
                                        st.isTrue ? 'text-emerald-700' : 'text-rose-700'
                                      }`}
                                    >
                                      {st.isTrue ? 'Benar' : 'Salah'}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            )}

                            {q.type === 'jodoh' && (
                              <ul className="space-y-1 text-xs text-slate-700">
                                {(q.matchingPairs || []).map((mp, mIdx) => (
                                  <li key={mp.id}>
                                    {mIdx + 1}. <strong>{mp.leftText}</strong> ↔ {mp.rightText}
                                  </li>
                                ))}
                              </ul>
                            )}

                            {q.type === 'uraian' && (
                              <div className="text-xs text-slate-600 space-y-1">
                                {q.keywords && q.keywords.length > 0 && (
                                  <p>
                                    <span className="font-semibold">Kata kunci:</span>{' '}
                                    <span className="font-mono">{q.keywords.join(', ')}</span>
                                  </p>
                                )}
                                {q.rubricHint && (
                                  <p>
                                    <span className="font-semibold">Rubrik:</span> {q.rubricHint}
                                  </p>
                                )}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {(draftFormative.caseTitle || draftFormative.caseScenario || draftFormative.casePrompt) && (
                    <div className="pt-4 border-t border-slate-200/80 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-bold text-teal-700">Studi Kasus Kontekstual</p>
                        <button
                          type="button"
                          onClick={() =>
                            setDraftFormative((prev) => ({
                              ...prev,
                              caseTitle: '',
                              caseScenario: '',
                              casePrompt: '',
                            }))
                          }
                          className="text-xs text-rose-600 hover:text-rose-700"
                        >
                          Hapus Kasus
                        </button>
                      </div>
                      <h4 className="text-sm font-bold text-slate-900">
                        {draftFormative.caseTitle || 'Studi Kasus'}
                      </h4>
                      {draftFormative.caseScenario && (
                        <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                          {draftFormative.caseScenario}
                        </p>
                      )}
                      {draftFormative.casePrompt && (
                        <p className="text-xs font-semibold text-slate-800 pt-1">
                          Instruksi: {draftFormative.casePrompt}
                        </p>
                      )}
                    </div>
                  )}

                  {draftFormative.checklistItems.length > 0 && (
                    <div className="pt-4 border-t border-slate-200/80 space-y-2">
                      <p className="text-xs font-bold text-slate-800">
                        Ceklis Penilaian Diri ({draftFormative.checklistItems.length})
                      </p>
                      <ul className="divide-y divide-slate-100 text-xs text-slate-700">
                        {draftFormative.checklistItems.map((c, idx) => (
                          <li
                            key={c.id}
                            className="flex items-center justify-between gap-2 py-2"
                          >
                            <span>
                              {idx + 1}. {c.text}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setDraftFormative((prev) => ({
                                  ...prev,
                                  checklistItems: prev.checklistItems.filter(
                                    (item) => item.id !== c.id
                                  ),
                                }))
                              }
                              className="text-rose-600 hover:text-rose-700 shrink-0 p-1"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {draftFormative.reflectionQuestions.length > 0 && (
                    <div className="pt-4 border-t border-slate-200/80 space-y-2">
                      <p className="text-xs font-bold text-slate-800">
                        Pertanyaan Jurnal Refleksi ({draftFormative.reflectionQuestions.length})
                      </p>
                      <ul className="divide-y divide-slate-100 text-xs text-slate-700">
                        {draftFormative.reflectionQuestions.map((r, idx) => (
                          <li
                            key={r.id}
                            className="flex items-center justify-between gap-2 py-2"
                          >
                            <span>
                              {idx + 1}. {r.question}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setDraftFormative((prev) => ({
                                  ...prev,
                                  reflectionQuestions: prev.reflectionQuestions.filter(
                                    (item) => item.id !== r.id
                                  ),
                                }))
                              }
                              className="text-rose-600 hover:text-rose-700 shrink-0 p-1"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {previewTab === 'sumatif' && (
            <>
              {draftSumatif.length === 0 ? (
                <div className="py-8 text-center space-y-3">
                  <FileText className="w-8 h-8 text-slate-300 mx-auto" />
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-slate-800">
                      Belum ada soal Sumatif di draft
                    </p>
                    <p className="text-xs text-slate-500 max-w-sm mx-auto">
                      Tambahkan soal Pilihan Ganda, PG Kompleks, Benar/Salah Majemuk, Menjodohkan, atau Uraian dari panel kiri.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setInputMode('form');
                      switchStage('sumatif');
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0f2942] bg-slate-100 hover:bg-slate-200 rounded-xl whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5 text-teal-600" />
                    Susun Soal Sumatif
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-slate-200/80">
                  {draftSumatif.map((q, idx) => (
                    <div key={q.id} className="py-4 first:pt-0 last:pb-0 space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-mono font-bold text-[#0f2942]">
                          Soal #{idx + 1} · {getShortTypeLabel(q.type)}
                        </span>
                        <div className="flex items-center gap-3">
                          <span className="font-mono font-semibold text-teal-700 tabular-nums">
                            {q.points} poin
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setDraftSumatif((prev) => prev.filter((item) => item.id !== q.id))
                            }
                            className="text-rose-600 hover:text-rose-700 p-1"
                            title="Hapus soal"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <p className="text-sm font-semibold text-slate-900 whitespace-pre-line">
                        {q.prompt}
                      </p>

                      {(q.type === 'pg' || q.type === 'pgk') && (
                        <ul className="space-y-1 text-xs">
                          {(q.options || []).map((opt, oIdx) => {
                            const isCorrect =
                              q.type === 'pg'
                                ? q.correctOptionId === opt.id
                                : (q.correctOptionIds || []).includes(opt.id);
                            return (
                              <li
                                key={opt.id}
                                className={
                                  isCorrect ? 'font-bold text-emerald-700' : 'text-slate-600'
                                }
                              >
                                {String.fromCharCode(65 + oIdx)}. {opt.text}{' '}
                                {isCorrect ? '(Kunci Benar)' : ''}
                              </li>
                            );
                          })}
                        </ul>
                      )}

                      {q.type === 'bsm' && (
                        <ul className="space-y-1 text-xs text-slate-700">
                          {(q.statements || []).map((st, sIdx) => (
                            <li key={st.id} className="flex items-center justify-between gap-2">
                              <span>
                                {sIdx + 1}. {st.text}
                              </span>
                              <span
                                className={`font-semibold shrink-0 ${
                                  st.isTrue ? 'text-emerald-700' : 'text-rose-700'
                                }`}
                              >
                                {st.isTrue ? 'Benar' : 'Salah'}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}

                      {q.type === 'jodoh' && (
                        <ul className="space-y-1 text-xs text-slate-700">
                          {(q.matchingPairs || []).map((mp, mIdx) => (
                            <li key={mp.id}>
                              {mIdx + 1}. <strong>{mp.leftText}</strong> ↔ {mp.rightText}
                            </li>
                          ))}
                        </ul>
                      )}

                      {q.type === 'uraian' && (
                        <div className="text-xs text-slate-600 space-y-1">
                          {q.keywords && q.keywords.length > 0 && (
                            <p>
                              <span className="font-semibold">Kata kunci:</span>{' '}
                              <span className="font-mono">{q.keywords.join(', ')}</span>
                            </p>
                          )}
                          {q.rubricHint && (
                            <p>
                              <span className="font-semibold">Rubrik:</span> {q.rubricHint}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
