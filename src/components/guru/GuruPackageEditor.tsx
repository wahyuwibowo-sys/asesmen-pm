import React, { useState } from 'react';
import {
  ArrowLeft,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Download,
  FilePlus2,
  FileText,
  Layers,
  Plus,
  Save,
  SlidersHorizontal,
  Trash2,
  Wand2,
} from 'lucide-react';
import {
  generateId,
  getInitialQuestionType,
  QUESTION_TYPE_LABELS,
} from '../../data/seedData';
import {
  AssessmentPackage,
  InitialQuestion,
  QuestionType,
  Subject,
  SumatifQuestion,
  SumatifQuestionType,
} from '../../types';
import { downloadJsonFile } from '../../utils/storage';

interface GuruPackageEditorProps {
  pkg: AssessmentPackage;
  subject?: Subject;
  onSave: (updated: AssessmentPackage) => void;
  onBack: () => void;
  onOpenInputSoal?: (pkgId: string, mode?: 'form' | 'bulk' | 'ai') => void;
  onNotify: (type: 'success' | 'error' | 'warning' | 'info', title: string, description?: string) => void;
}

const QUESTION_TYPES: QuestionType[] = ['pg', 'pgk', 'bsm', 'jodoh', 'uraian'];

function getShortTypeLabel(t: QuestionType): string {
  if (t === 'pg') return 'PG';
  if (t === 'pgk') return 'PG Kompleks';
  if (t === 'bsm') return 'B/S Majemuk';
  if (t === 'jodoh') return 'Menjodohkan';
  return 'Uraian';
}

function createNewSumatifLikeQuestion(
  type: QuestionType,
  prefix: string,
  defaultPrompt: string,
  defaultPoints: number
): SumatifQuestion {
  const optA = generateId('so');
  const optB = generateId('so');
  const optC = generateId('so');
  const optD = generateId('so');

  const base: SumatifQuestion = {
    id: generateId(prefix),
    type,
    prompt: defaultPrompt,
    points: defaultPoints,
  };

  if (type === 'pg') {
    base.options = [
      { id: optA, text: 'Pilihan A' },
      { id: optB, text: 'Pilihan B' },
      { id: optC, text: 'Pilihan C' },
      { id: optD, text: 'Pilihan D' },
    ];
    base.correctOptionId = optA;
  } else if (type === 'pgk') {
    base.options = [
      { id: optA, text: 'Pernyataan 1' },
      { id: optB, text: 'Pernyataan 2' },
      { id: optC, text: 'Pernyataan 3' },
      { id: optD, text: 'Pernyataan 4' },
    ];
    base.correctOptionIds = [optA, optB];
  } else if (type === 'bsm') {
    base.statements = [
      { id: generateId('st'), text: 'Pernyataan evaluasi pertama...', isTrue: true },
      { id: generateId('st'), text: 'Pernyataan evaluasi kedua...', isTrue: false },
    ];
  } else if (type === 'jodoh') {
    base.matchingPairs = [
      { id: generateId('mp'), leftText: 'Konsep / Premis 1', rightText: 'Pasangan Jawaban 1' },
      { id: generateId('mp'), leftText: 'Konsep / Premis 2', rightText: 'Pasangan Jawaban 2' },
      { id: generateId('mp'), leftText: 'Konsep / Premis 3', rightText: 'Pasangan Jawaban 3' },
    ];
  } else {
    base.keywords = ['kata kunci 1', 'kata kunci 2'];
    base.rubricHint = 'Jelaskan kriteria jawaban lengkap untuk penilaian uraian.';
  }

  return base;
}

function switchQuestionType(q: SumatifQuestion, nextType: QuestionType): SumatifQuestion {
  if (q.type === nextType) return q;
  const fresh = createNewSumatifLikeQuestion(nextType, 'tmp', q.prompt, q.points);
  return {
    ...fresh,
    id: q.id,
    prompt: q.prompt,
    points: q.points,
    options:
      (nextType === 'pg' || nextType === 'pgk') && q.options && q.options.length >= 2
        ? q.options
        : fresh.options,
    correctOptionId:
      nextType === 'pg'
        ? q.correctOptionId || q.options?.[0]?.id || fresh.correctOptionId
        : undefined,
    correctOptionIds:
      nextType === 'pgk'
        ? q.correctOptionIds && q.correctOptionIds.length > 0
          ? q.correctOptionIds
          : q.options && q.options.length >= 2
            ? [q.options[0].id, q.options[1].id]
            : fresh.correctOptionIds
        : undefined,
    statements:
      nextType === 'bsm' && q.statements && q.statements.length > 0
        ? q.statements
        : fresh.statements,
    matchingPairs:
      nextType === 'jodoh' && q.matchingPairs && q.matchingPairs.length > 0
        ? q.matchingPairs
        : fresh.matchingPairs,
    keywords:
      nextType === 'uraian' && q.keywords && q.keywords.length > 0 ? q.keywords : fresh.keywords,
    rubricHint: nextType === 'uraian' && q.rubricHint ? q.rubricHint : fresh.rubricHint,
  };
}

interface SharedQuestionEditorProps {
  index: number;
  labelPrefix: string;
  question: SumatifQuestion;
  lockType?: boolean;
  onChange: (updater: (q: SumatifQuestion) => SumatifQuestion) => void;
  onRemove: () => void;
}

const SharedQuestionEditor: React.FC<SharedQuestionEditorProps> = ({
  index,
  labelPrefix,
  question: q,
  lockType = false,
  onChange,
  onRemove,
}) => {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-mono font-bold text-[#0f2942]">
            {labelPrefix} #{index + 1}
          </span>
          <span className="text-slate-400">·</span>
          {lockType ? (
            <span className="px-2.5 py-1 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-lg">
              {QUESTION_TYPE_LABELS[q.type]}
            </span>
          ) : (
            <select
              value={q.type}
              onChange={(e) => onChange((prev) => switchQuestionType(prev, e.target.value as QuestionType))}
              aria-label="Bentuk soal"
              className="px-2.5 py-1 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-lg focus:outline-none focus:border-teal-600"
            >
              {QUESTION_TYPES.map((t) => (
                <option key={t} value={t}>
                  {QUESTION_TYPE_LABELS[t]}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-slate-500">Bobot Poin:</span>
            <input
              type="number"
              min={1}
              max={100}
              value={q.points}
              onChange={(e) =>
                onChange((prev) => ({
                  ...prev,
                  points: Math.max(1, Number(e.target.value)),
                }))
              }
              className="w-16 px-2 py-1 text-xs font-mono text-center border border-slate-300 rounded-lg"
            />
          </div>
          <button
            type="button"
            onClick={onRemove}
            className="text-xs text-rose-600 hover:text-rose-700 inline-flex items-center gap-1 whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Hapus
          </button>
        </div>
      </div>

      <textarea
        rows={3}
        value={q.prompt}
        onChange={(e) => onChange((prev) => ({ ...prev, prompt: e.target.value }))}
        className="w-full p-3 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
      />

      {/* PG Editor */}
      {q.type === 'pg' && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-600">
              Pilih 1 Kunci Jawaban Benar
            </span>
            <button
              type="button"
              onClick={() =>
                onChange((prev) => ({
                  ...prev,
                  options: [...(prev.options || []), { id: generateId('so'), text: 'Opsi baru' }],
                }))
              }
              className="text-xs font-semibold text-teal-700"
            >
              + Tambah Opsi
            </button>
          </div>
          {(q.options || []).map((opt, optIdx) => {
            const isKey = q.correctOptionId === opt.id;
            return (
              <div
                key={opt.id}
                className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl border transition-colors ${
                  isKey
                    ? 'bg-emerald-50/70 border-emerald-200'
                    : 'bg-transparent border-transparent'
                }`}
              >
                <input
                  type="radio"
                  name={`pg-key-${q.id}`}
                  checked={isKey}
                  onChange={() => onChange((prev) => ({ ...prev, correctOptionId: opt.id }))}
                  className="w-4 h-4 accent-teal-600 shrink-0"
                />
                <span className="text-xs font-mono text-slate-500 w-5 shrink-0">
                  {String.fromCharCode(65 + optIdx)}.
                </span>
                <input
                  type="text"
                  value={opt.text}
                  onChange={(e) =>
                    onChange((prev) => ({
                      ...prev,
                      options: (prev.options || []).map((o) =>
                        o.id === opt.id ? { ...o, text: e.target.value } : o
                      ),
                    }))
                  }
                  className="flex-1 px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
                />
                {isKey && (
                  <span className="text-[11px] font-semibold text-emerald-700 whitespace-nowrap shrink-0">
                    Kunci
                  </span>
                )}
                {(q.options || []).length > 2 && (
                  <button
                    type="button"
                    onClick={() =>
                      onChange((prev) => ({
                        ...prev,
                        options: (prev.options || []).filter((o) => o.id !== opt.id),
                      }))
                    }
                    className="p-1.5 text-slate-400 hover:text-rose-600 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* PGK Editor */}
      {q.type === 'pgk' && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-600">
              Centang Semua Jawaban Benar (Lebih dari 1)
            </span>
            <button
              type="button"
              onClick={() =>
                onChange((prev) => ({
                  ...prev,
                  options: [
                    ...(prev.options || []),
                    { id: generateId('so'), text: 'Pernyataan baru' },
                  ],
                }))
              }
              className="text-xs font-semibold text-teal-700"
            >
              + Tambah Opsi
            </button>
          </div>
          {(q.options || []).map((opt, optIdx) => {
            const isChecked = (q.correctOptionIds || []).includes(opt.id);
            return (
              <div
                key={opt.id}
                className={`flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl border transition-colors ${
                  isChecked
                    ? 'bg-emerald-50/70 border-emerald-200'
                    : 'bg-transparent border-transparent'
                }`}
              >
                <input
                  type="checkbox"
                  checked={isChecked}
                  onChange={() =>
                    onChange((prev) => {
                      const current = prev.correctOptionIds || [];
                      const next = current.includes(opt.id)
                        ? current.filter((id) => id !== opt.id)
                        : [...current, opt.id];
                      return { ...prev, correctOptionIds: next };
                    })
                  }
                  className="w-4 h-4 accent-teal-600 rounded shrink-0"
                />
                <span className="text-xs font-mono text-slate-500 w-5 shrink-0">{optIdx + 1}.</span>
                <input
                  type="text"
                  value={opt.text}
                  onChange={(e) =>
                    onChange((prev) => ({
                      ...prev,
                      options: (prev.options || []).map((o) =>
                        o.id === opt.id ? { ...o, text: e.target.value } : o
                      ),
                    }))
                  }
                  className="flex-1 px-3 py-1.5 text-sm bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
                />
                {isChecked && (
                  <span className="text-[11px] font-semibold text-emerald-700 whitespace-nowrap shrink-0">
                    Kunci
                  </span>
                )}
                {(q.options || []).length > 2 && (
                  <button
                    type="button"
                    onClick={() =>
                      onChange((prev) => ({
                        ...prev,
                        options: (prev.options || []).filter((o) => o.id !== opt.id),
                        correctOptionIds: (prev.correctOptionIds || []).filter(
                          (id) => id !== opt.id
                        ),
                      }))
                    }
                    className="p-1.5 text-slate-400 hover:text-rose-600 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* BSM Editor */}
      {q.type === 'bsm' && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-600">
              Daftar Pernyataan & Kunci Benar/Salah
            </span>
            <button
              type="button"
              onClick={() =>
                onChange((prev) => ({
                  ...prev,
                  statements: [
                    ...(prev.statements || []),
                    { id: generateId('st'), text: 'Pernyataan baru...', isTrue: true },
                  ],
                }))
              }
              className="text-xs font-semibold text-teal-700"
            >
              + Tambah Pernyataan
            </button>
          </div>
          {(q.statements || []).map((st, sIdx) => (
            <div key={st.id} className="flex flex-col sm:flex-row sm:items-center gap-2">
              <div className="flex items-center gap-2 flex-1">
                <span className="text-xs font-mono text-slate-400 w-5">{sIdx + 1}.</span>
                <input
                  type="text"
                  value={st.text}
                  onChange={(e) =>
                    onChange((prev) => ({
                      ...prev,
                      statements: (prev.statements || []).map((item) =>
                        item.id === st.id ? { ...item, text: e.target.value } : item
                      ),
                    }))
                  }
                  className="flex-1 px-3 py-1.5 text-sm border border-slate-300 rounded-xl"
                />
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <select
                  value={st.isTrue ? 'true' : 'false'}
                  onChange={(e) =>
                    onChange((prev) => ({
                      ...prev,
                      statements: (prev.statements || []).map((item) =>
                        item.id === st.id ? { ...item, isTrue: e.target.value === 'true' } : item
                      ),
                    }))
                  }
                  className="px-3 py-1.5 text-xs font-semibold border border-slate-300 rounded-xl bg-white"
                >
                  <option value="true">Kunci: Benar</option>
                  <option value="false">Kunci: Salah</option>
                </select>
                {(q.statements || []).length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      onChange((prev) => ({
                        ...prev,
                        statements: (prev.statements || []).filter((item) => item.id !== st.id),
                      }))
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

      {/* Menjodohkan Editor */}
      {q.type === 'jodoh' && (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-600">
              Pasangan Premis Kiri & Jawaban Kanan (Sisi kanan diacak otomatis untuk murid)
            </span>
            <button
              type="button"
              onClick={() =>
                onChange((prev) => ({
                  ...prev,
                  matchingPairs: [
                    ...(prev.matchingPairs || []),
                    {
                      id: generateId('mp'),
                      leftText: 'Premis kiri baru...',
                      rightText: 'Pasangan kanan baru...',
                    },
                  ],
                }))
              }
              className="text-xs font-semibold text-teal-700 whitespace-nowrap"
            >
              + Tambah Pasangan
            </button>
          </div>
          {(q.matchingPairs || []).map((mp, mpIdx) => (
            <div key={mp.id} className="grid grid-cols-1 md:grid-cols-12 gap-2 items-center">
              <div className="md:col-span-5 flex items-center gap-2">
                <span className="text-xs font-mono text-slate-400 w-5">{mpIdx + 1}.</span>
                <input
                  type="text"
                  value={mp.leftText}
                  onChange={(e) =>
                    onChange((prev) => ({
                      ...prev,
                      matchingPairs: (prev.matchingPairs || []).map((item) =>
                        item.id === mp.id ? { ...item, leftText: e.target.value } : item
                      ),
                    }))
                  }
                  placeholder="Premis / Konsep Kiri"
                  className="flex-1 px-3 py-1.5 text-sm border border-slate-300 rounded-xl"
                />
              </div>
              <div className="hidden md:flex md:col-span-1 justify-center text-xs font-bold text-teal-600">
                ↔
              </div>
              <div className="md:col-span-6 flex items-center gap-2">
                <input
                  type="text"
                  value={mp.rightText}
                  onChange={(e) =>
                    onChange((prev) => ({
                      ...prev,
                      matchingPairs: (prev.matchingPairs || []).map((item) =>
                        item.id === mp.id ? { ...item, rightText: e.target.value } : item
                      ),
                    }))
                  }
                  placeholder="Pasangan Jawaban Kanan"
                  className="flex-1 px-3 py-1.5 text-sm border border-slate-300 rounded-xl"
                />
                {(q.matchingPairs || []).length > 2 && (
                  <button
                    type="button"
                    onClick={() =>
                      onChange((prev) => ({
                        ...prev,
                        matchingPairs: (prev.matchingPairs || []).filter((item) => item.id !== mp.id),
                      }))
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

      {/* Uraian Editor */}
      {q.type === 'uraian' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Kata Kunci Penilaian Otomatis (pisahkan koma)
            </label>
            <input
              type="text"
              value={(q.keywords || []).join(', ')}
              onChange={(e) =>
                onChange((prev) => ({
                  ...prev,
                  keywords: e.target.value
                    .split(',')
                    .map((k) => k.trim())
                    .filter(Boolean),
                }))
              }
              placeholder="if, suhu, else, normal"
              className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-xl"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              Pedoman / Rubrik Penskoran Guru
            </label>
            <input
              type="text"
              value={q.rubricHint || ''}
              onChange={(e) => onChange((prev) => ({ ...prev, rubricHint: e.target.value }))}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl"
            />
          </div>
        </div>
      )}
    </div>
  );
};

export const GuruPackageEditor: React.FC<GuruPackageEditorProps> = ({
  pkg,
  subject,
  onSave,
  onBack,
  onOpenInputSoal,
  onNotify,
}) => {
  const [draft, setDraft] = useState<AssessmentPackage>(() => structuredClone(pkg));
  const [activeTab, setActiveTab] = useState<'awal' | 'formatif' | 'sumatif'>('awal');
  const [showReadinessRule, setShowReadinessRule] = useState(false);

  const handleSaveAll = () => {
    onSave({
      ...draft,
      updatedAt: new Date().toISOString(),
    });
    onNotify('success', 'Instrumen asesmen tersimpan', 'Perubahan soal 3 tahap telah diperbarui.');
  };

  // --- TAB 1: ASESMEN AWAL HANDLERS ---
  const addInitialQuestion = (type: QuestionType) => {
    if (type === 'pg') {
      const optA = generateId('opt');
      const optB = generateId('opt');
      const optC = generateId('opt');
      const newQ: InitialQuestion = {
        id: generateId('iq'),
        type: 'pg',
        prompt: 'Pertanyaan pemetaan kesiapan awal baru...',
        points: 10,
        options: [
          { id: optA, text: 'Belum memahami konsep dasar', score: 1 },
          { id: optB, text: 'Memahami sebagian dengan bantuan contoh', score: 2 },
          { id: optC, text: 'Memahami dan siap menerapkan secara mandiri', score: 3 },
        ],
      };
      setDraft((prev) => ({
        ...prev,
        initialQuestions: [...prev.initialQuestions, newQ],
      }));
      return;
    }

    const base = createNewSumatifLikeQuestion(
      type,
      'iq',
      'Tuliskan pertanyaan pemetaan kesiapan awal di sini...',
      10
    );
    const newQ: InitialQuestion = {
      id: base.id,
      type: base.type,
      prompt: base.prompt,
      points: base.points,
      options: base.options?.map((o) => ({ id: o.id, text: o.text })),
      correctOptionId: base.correctOptionId,
      correctOptionIds: base.correctOptionIds,
      statements: base.statements,
      keywords: base.keywords,
      rubricHint: base.rubricHint,
    };
    setDraft((prev) => ({
      ...prev,
      initialQuestions: [...prev.initialQuestions, newQ],
    }));
  };

  const updateInitialQuestion = (qId: string, updater: (q: InitialQuestion) => InitialQuestion) => {
    setDraft((prev) => ({
      ...prev,
      initialQuestions: prev.initialQuestions.map((q) => (q.id === qId ? updater(q) : q)),
    }));
  };

  const removeInitialQuestion = (qId: string) => {
    setDraft((prev) => ({
      ...prev,
      initialQuestions: prev.initialQuestions.filter((q) => q.id !== qId),
    }));
  };

  const switchInitialQuestionType = (q: InitialQuestion, nextType: QuestionType): InitialQuestion => {
    const curType = getInitialQuestionType(q);
    if (curType === nextType) return q;
    const asSumatif: SumatifQuestion = {
      id: q.id,
      type: curType,
      prompt: q.prompt,
      points: q.points || 10,
      options: q.options?.map((o) => ({ id: o.id, text: o.text })),
      correctOptionId: q.correctOptionId,
      correctOptionIds: q.correctOptionIds,
      statements: q.statements,
      keywords: q.keywords,
      rubricHint: q.rubricHint,
    };
    const converted = switchQuestionType(asSumatif, nextType);
    return {
      id: converted.id,
      type: converted.type,
      prompt: converted.prompt,
      points: converted.points,
      options: converted.options?.map((o, idx) => ({
        id: o.id,
        text: o.text,
        score: nextType === 'pg' ? idx + 1 : undefined,
      })),
      correctOptionId: converted.correctOptionId,
      correctOptionIds: converted.correctOptionIds,
      statements: converted.statements,
      keywords: converted.keywords,
      rubricHint: converted.rubricHint,
    };
  };

  // --- TAB 2: FORMATIF & REFLEKSI HANDLERS ---
  const addChecklistItem = () => {
    setDraft((prev) => ({
      ...prev,
      formative: {
        ...prev.formative,
        checklistItems: [
          ...prev.formative.checklistItems,
          { id: generateId('chk'), text: 'Pernyataan ceklis penilaian diri baru...' },
        ],
      },
    }));
  };

  const addReflectionQuestion = () => {
    setDraft((prev) => ({
      ...prev,
      formative: {
        ...prev.formative,
        reflectionQuestions: [
          ...prev.formative.reflectionQuestions,
          { id: generateId('ref'), question: 'Pertanyaan refleksi belajar baru...' },
        ],
      },
    }));
  };

  const formativeQuestions = draft.formative.questions || [];

  const addFormativeQuestion = (type: QuestionType) => {
    const newQ = createNewSumatifLikeQuestion(
      type,
      'fq',
      'Tuliskan soal latihan formatif di sini...',
      20
    );
    setDraft((prev) => ({
      ...prev,
      formative: {
        ...prev.formative,
        questions: [...(prev.formative.questions || []), newQ],
      },
    }));
  };

  const updateFormativeQuestion = (qId: string, updater: (q: SumatifQuestion) => SumatifQuestion) => {
    setDraft((prev) => ({
      ...prev,
      formative: {
        ...prev.formative,
        questions: (prev.formative.questions || []).map((q) => (q.id === qId ? updater(q) : q)),
      },
    }));
  };

  const removeFormativeQuestion = (qId: string) => {
    setDraft((prev) => ({
      ...prev,
      formative: {
        ...prev.formative,
        questions: (prev.formative.questions || []).filter((q) => q.id !== qId),
      },
    }));
  };

  // --- TAB 3: ASESMEN SUMATIF HANDLERS ---
  const addSumatifQuestion = (type: SumatifQuestionType) => {
    const newQ = createNewSumatifLikeQuestion(
      type,
      'sq',
      'Tuliskan pokok soal sumatif di sini...',
      20
    );
    setDraft((prev) => ({
      ...prev,
      sumatifQuestions: [...prev.sumatifQuestions, newQ],
    }));
  };

  const updateSumatifQuestion = (qId: string, updater: (q: SumatifQuestion) => SumatifQuestion) => {
    setDraft((prev) => ({
      ...prev,
      sumatifQuestions: prev.sumatifQuestions.map((q) => (q.id === qId ? updater(q) : q)),
    }));
  };

  const removeSumatifQuestion = (qId: string) => {
    setDraft((prev) => ({
      ...prev,
      sumatifQuestions: prev.sumatifQuestions.filter((q) => q.id !== qId),
    }));
  };

  const totalFormativePoints = formativeQuestions.reduce((acc, q) => acc + (q.points || 0), 0);
  const totalSumatifPoints = draft.sumatifQuestions.reduce((acc, q) => acc + (q.points || 0), 0);

  return (
    <div className="space-y-6">
      {/* Editor Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="p-2 text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-xl shrink-0"
            title="Kembali ke daftar paket"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <p className="text-xs font-medium text-teal-700 truncate">
              {subject?.name || 'Mapel'} · {draft.kelasTarget} · Token: {draft.token}
            </p>
            <h2 className="text-lg font-bold text-slate-900 truncate">{draft.topic}</h2>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onOpenInputSoal && (
            <>
              <button
                type="button"
                onClick={() => onOpenInputSoal(draft.id, 'form')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-xl whitespace-nowrap"
              >
                <FilePlus2 className="w-4 h-4 text-teal-600" />
                Input Soal
              </button>
              <button
                type="button"
                onClick={() => onOpenInputSoal(draft.id, 'ai')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0f2942] hover:bg-[#163a5c] rounded-xl whitespace-nowrap"
              >
                <Wand2 className="w-4 h-4 text-teal-300" />
                Generator AI
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() =>
              downloadJsonFile(
                draft,
                `paket-${draft.topic.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`
              )
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl whitespace-nowrap"
          >
            <Download className="w-4 h-4 text-teal-600" />
            Ekspor JSON
          </button>
          <button
            type="button"
            onClick={handleSaveAll}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-xl whitespace-nowrap"
          >
            <Save className="w-4 h-4" />
            Simpan Instrumen
          </button>
        </div>
      </div>

      {/* 3-Tab Switcher */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-1.5 bg-slate-200/70 rounded-2xl">
        <button
          type="button"
          onClick={() => setActiveTab('awal')}
          className={`flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-semibold transition-colors ${
            activeTab === 'awal'
              ? 'bg-white text-[#0f2942] shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Layers className="w-4 h-4 text-teal-600" />
          1. Asesmen Awal PG ({draft.initialQuestions.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('formatif')}
          className={`flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
            activeTab === 'formatif'
              ? 'bg-white text-[#0f2942] shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <FileText className="w-4 h-4 text-teal-600 shrink-0" />
          2. Formatif ({formativeQuestions.length} Soal)
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('sumatif')}
          className={`flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-semibold transition-colors ${
            activeTab === 'sumatif'
              ? 'bg-white text-[#0f2942] shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <CheckSquare className="w-4 h-4 text-teal-600" />
          3. Asesmen Sumatif ({draft.sumatifQuestions.length})
        </button>
      </div>

      {/* TAB 1: ASESMEN AWAL */}
      {activeTab === 'awal' && (
        <div className="space-y-5">
          {/* Collapsible Readiness Classification Rules */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowReadinessRule((prev) => !prev)}
              className="w-full px-5 py-4 flex flex-wrap items-center justify-between gap-3 text-left hover:bg-slate-50/70 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2 rounded-xl bg-slate-100 text-[#0f2942] shrink-0">
                  <SlidersHorizontal className="w-4 h-4 text-teal-600" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-slate-900">
                    Aturan Pemetaan Kesiapan Awal Otomatis
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                    Dasar ≤ {draft.readinessRule.dasarMaxPercent}% · Menengah ≤{' '}
                    {draft.readinessRule.menengahMaxPercent}% · Lanjut &gt;{' '}
                    {draft.readinessRule.menengahMaxPercent}%
                  </p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 whitespace-nowrap shrink-0">
                {showReadinessRule ? 'Tutup Pengaturan' : 'Ubah Ambang & Rekomendasi'}
                {showReadinessRule ? (
                  <ChevronUp className="w-4 h-4" />
                ) : (
                  <ChevronDown className="w-4 h-4" />
                )}
              </span>
            </button>

            {showReadinessRule && (
              <div className="px-5 pb-5 pt-3 border-t border-slate-100 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Batas Maksimal Kategori Dasar (%)
                    </label>
                    <input
                      type="number"
                      min={10}
                      max={80}
                      value={draft.readinessRule.dasarMaxPercent}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          readinessRule: {
                            ...p.readinessRule,
                            dasarMaxPercent: Number(e.target.value),
                          },
                        }))
                      }
                      className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Batas Maksimal Kategori Menengah (%)
                    </label>
                    <input
                      type="number"
                      min={20}
                      max={99}
                      value={draft.readinessRule.menengahMaxPercent}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          readinessRule: {
                            ...p.readinessRule,
                            menengahMaxPercent: Number(e.target.value),
                          },
                        }))
                      }
                      className="w-full px-3.5 py-2 text-sm font-mono border border-slate-300 rounded-xl"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-amber-800 mb-1">
                      Rekomendasi Tingkat Dasar
                    </label>
                    <textarea
                      rows={3}
                      value={draft.readinessRule.dasarFeedback}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          readinessRule: { ...p.readinessRule, dasarFeedback: e.target.value },
                        }))
                      }
                      className="w-full p-2.5 text-xs border border-slate-300 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-sky-800 mb-1">
                      Rekomendasi Tingkat Menengah
                    </label>
                    <textarea
                      rows={3}
                      value={draft.readinessRule.menengahFeedback}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          readinessRule: { ...p.readinessRule, menengahFeedback: e.target.value },
                        }))
                      }
                      className="w-full p-2.5 text-xs border border-slate-300 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-emerald-800 mb-1">
                      Rekomendasi Tingkat Lanjut
                    </label>
                    <textarea
                      rows={3}
                      value={draft.readinessRule.lanjutFeedback}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          readinessRule: { ...p.readinessRule, lanjutFeedback: e.target.value },
                        }))
                      }
                      className="w-full p-2.5 text-xs border border-slate-300 rounded-xl"
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Initial Questions Toolbar (PG Only) */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Bank Soal Asesmen Awal — Pilihan Ganda ({draft.initialQuestions.length} butir)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Asesmen awal menggunakan bentuk Pilihan Ganda (PG) dengan Skala Bobot Kesiapan (1–3) atau Kunci Jawaban Benar.
              </p>
            </div>
            <button
              type="button"
              onClick={() => addInitialQuestion('pg')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0f2942] hover:bg-[#163a5c] rounded-xl whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah Soal Pilihan Ganda (PG)
            </button>
          </div>

          {/* Initial Questions List */}
          <div className="space-y-4">
            {draft.initialQuestions.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">
                Belum ada soal asesmen awal. Klik tombol Tambah Soal Pilihan Ganda (PG) di atas untuk menambahkan butir pemetaan awal.
              </div>
            ) : (
              draft.initialQuestions.map((q, idx) => {
                const qType = getInitialQuestionType(q);
                const isWeightedPg = qType === 'pg' && !q.correctOptionId;

                if (!isWeightedPg) {
                  const adapted: SumatifQuestion = {
                    id: q.id,
                    type: qType,
                    prompt: q.prompt,
                    points: q.points || 10,
                    options: (q.options || []).map((o) => ({ id: o.id, text: o.text })),
                    correctOptionId: q.correctOptionId,
                    correctOptionIds: q.correctOptionIds,
                    statements: q.statements,
                    matchingPairs: q.matchingPairs,
                    keywords: q.keywords,
                    rubricHint: q.rubricHint,
                  };
                  return (
                    <div key={q.id} className="space-y-1">
                      <SharedQuestionEditor
                        index={idx}
                        labelPrefix="Butir Awal"
                        question={adapted}
                        lockType={qType === 'pg'}
                        onChange={(updater) => {
                          const next = updater(adapted);
                          updateInitialQuestion(q.id, () => ({
                            id: next.id,
                            type: next.type,
                            prompt: next.prompt,
                            points: next.points,
                            options: next.options?.map((o) => ({ id: o.id, text: o.text })),
                            correctOptionId: next.correctOptionId,
                            correctOptionIds: next.correctOptionIds,
                            statements: next.statements,
                            matchingPairs: next.matchingPairs,
                            keywords: next.keywords,
                            rubricHint: next.rubricHint,
                          }));
                        }}
                        onRemove={() => removeInitialQuestion(q.id)}
                      />
                      {qType === 'pg' && (
                        <div className="flex justify-end px-2">
                          <button
                            type="button"
                            onClick={() =>
                              updateInitialQuestion(q.id, (prev) => ({
                                ...prev,
                                correctOptionId: undefined,
                                options: (prev.options || []).map((o, oIdx) => ({
                                  ...o,
                                  score: o.score ?? oIdx + 1,
                                })),
                              }))
                            }
                            className="text-[11px] font-semibold text-teal-700 hover:underline"
                          >
                            Ubah PG ini ke Mode Skala Bobot Kesiapan (1–3)
                          </button>
                        </div>
                      )}
                    </div>
                  );
                }

                // Weighted PG (Skala Bobot Kesiapan 1-3)
                const opts = q.options || [];
                return (
                  <div key={q.id} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono font-bold text-[#0f2942]">Butir Awal #{idx + 1}</span>
                        <span className="text-slate-400">·</span>
                        <span className="px-2.5 py-1 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-lg">
                          Pilihan Ganda (Skala Bobot)
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            updateInitialQuestion(q.id, (prev) => ({
                              ...prev,
                              points: prev.points || 10,
                              correctOptionId: prev.options?.[0]?.id,
                            }))
                          }
                          className="text-[11px] font-semibold text-slate-600 hover:text-teal-700 underline ml-1"
                        >
                          Pakai Kunci Benar (10 poin)
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeInitialQuestion(q.id)}
                        className="text-xs text-rose-600 hover:text-rose-700 inline-flex items-center gap-1 whitespace-nowrap"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Hapus
                      </button>
                    </div>

                    <textarea
                      rows={2}
                      value={q.prompt}
                      onChange={(e) =>
                        updateInitialQuestion(q.id, (prev) => ({ ...prev, prompt: e.target.value }))
                      }
                      className="w-full p-3 text-sm border border-slate-300 rounded-xl focus:outline-none focus:border-teal-600"
                    />

                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-600">
                          Opsi Jawaban & Bobot Skor Kesiapan (Skala Berjenjang)
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            updateInitialQuestion(q.id, (prev) => ({
                              ...prev,
                              options: [
                                ...(prev.options || []),
                                { id: generateId('opt'), text: 'Opsi baru...', score: 2 },
                              ],
                            }))
                          }
                          className="text-xs font-semibold text-teal-700 hover:text-teal-800"
                        >
                          + Tambah Opsi
                        </button>
                      </div>

                      {opts.map((opt, optIdx) => (
                        <div key={opt.id} className="flex items-center gap-2">
                          <span className="text-xs font-mono text-slate-400 w-5">{optIdx + 1}.</span>
                          <input
                            type="text"
                            value={opt.text}
                            onChange={(e) =>
                              updateInitialQuestion(q.id, (prev) => ({
                                ...prev,
                                options: (prev.options || []).map((o) =>
                                  o.id === opt.id ? { ...o, text: e.target.value } : o
                                ),
                              }))
                            }
                            className="flex-1 px-3 py-1.5 text-sm border border-slate-300 rounded-xl"
                          />
                          <div className="flex items-center gap-1 shrink-0">
                            <span className="text-[11px] text-slate-500">Bobot:</span>
                            <input
                              type="number"
                              min={0}
                              max={10}
                              value={opt.score ?? 1}
                              onChange={(e) =>
                                updateInitialQuestion(q.id, (prev) => ({
                                  ...prev,
                                  options: (prev.options || []).map((o) =>
                                    o.id === opt.id ? { ...o, score: Number(e.target.value) } : o
                                  ),
                                }))
                              }
                              className="w-14 px-2 py-1.5 text-xs font-mono text-center border border-slate-300 rounded-xl"
                            />
                          </div>
                          {opts.length > 2 && (
                            <button
                              type="button"
                              onClick={() =>
                                updateInitialQuestion(q.id, (prev) => ({
                                  ...prev,
                                  options: (prev.options || []).filter((o) => o.id !== opt.id),
                                }))
                              }
                              className="p-1.5 text-slate-400 hover:text-rose-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 2: FORMATIF (STUDI KASUS & REFLEKSI) */}
      {activeTab === 'formatif' && (
        <div className="space-y-6">
          {/* Skenario Studi Kasus Kontekstual */}
          <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Asesmen Formatif: Studi Kasus Kontekstual
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Murid menganalisis kasus dunia kerja/kehidupan nyata SMK untuk melatih kemampuan mengaplikasi konsep sebelum evaluasi sumatif.
              </p>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Judul Studi Kasus</label>
              <input
                type="text"
                value={draft.formative.caseTitle}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    formative: { ...p.formative, caseTitle: e.target.value },
                  }))
                }
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Narasi / Konteks Permasalahan Nyata
              </label>
              <textarea
                rows={4}
                value={draft.formative.caseScenario}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    formative: { ...p.formative, caseScenario: e.target.value },
                  }))
                }
                placeholder="Gambarkan situasi dunia kerja/kehidupan nyata di SMK sebagai bahan analisis murid..."
                className="w-full p-3 text-sm border border-slate-300 rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Instruksi / Pertanyaan Analisis Solusi untuk Murid
              </label>
              <textarea
                rows={3}
                value={draft.formative.casePrompt}
                onChange={(e) =>
                  setDraft((p) => ({
                    ...p,
                    formative: { ...p.formative, casePrompt: e.target.value },
                  }))
                }
                className="w-full p-3 text-sm border border-slate-300 rounded-xl"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Checklist Penilaian Diri */}
            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900">Ceklis Penilaian Diri</h3>
                <button
                  type="button"
                  onClick={addChecklistItem}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-teal-700 bg-teal-50 hover:bg-teal-100 rounded-xl"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tambah Butir
                </button>
              </div>
              <div className="space-y-2.5">
                {draft.formative.checklistItems.map((item, idx) => (
                  <div key={item.id} className="flex items-start gap-2">
                    <span className="text-xs font-mono text-slate-400 mt-2.5">{idx + 1}.</span>
                    <input
                      type="text"
                      value={item.text}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          formative: {
                            ...p.formative,
                            checklistItems: p.formative.checklistItems.map((c) =>
                              c.id === item.id ? { ...c, text: e.target.value } : c
                            ),
                          },
                        }))
                      }
                      className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-xl"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((p) => ({
                          ...p,
                          formative: {
                            ...p.formative,
                            checklistItems: p.formative.checklistItems.filter((c) => c.id !== item.id),
                          },
                        }))
                      }
                      className="p-2 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Pertanyaan Jurnal Refleksi */}
            <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900">Pertanyaan Jurnal Refleksi</h3>
                <button
                  type="button"
                  onClick={addReflectionQuestion}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-teal-700 bg-teal-50 hover:bg-teal-100 rounded-xl"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tambah Pertanyaan
                </button>
              </div>
              <div className="space-y-2.5">
                {draft.formative.reflectionQuestions.map((rq, idx) => (
                  <div key={rq.id} className="flex items-start gap-2">
                    <span className="text-xs font-mono text-slate-400 mt-2.5">{idx + 1}.</span>
                    <textarea
                      rows={2}
                      value={rq.question}
                      onChange={(e) =>
                        setDraft((p) => ({
                          ...p,
                          formative: {
                            ...p.formative,
                            reflectionQuestions: p.formative.reflectionQuestions.map((r) =>
                              r.id === rq.id ? { ...r, question: e.target.value } : r
                            ),
                          },
                        }))
                      }
                      className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-xl"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((p) => ({
                          ...p,
                          formative: {
                            ...p.formative,
                            reflectionQuestions: p.formative.reflectionQuestions.filter(
                              (r) => r.id !== rq.id
                            ),
                          },
                        }))
                      }
                      className="p-2 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Bank Soal Latihan Formatif */}
          <div className="space-y-5">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Bank Soal Latihan Formatif ({formativeQuestions.length} butir · Total Bobot{' '}
                  <span className="font-mono tabular-nums">{totalFormativePoints}</span> poin)
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Latihan soal bertahap untuk umpan balik belajar murid di Tahap 2 (mendukung 5 bentuk soal: PG, PG Kompleks, B/S Majemuk, Menjodohkan, dan Uraian).
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {QUESTION_TYPES.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => addFormativeQuestion(t)}
                    className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-white bg-[#0f2942] hover:bg-[#163a5c] rounded-xl whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {getShortTypeLabel(t)}
                  </button>
                ))}
              </div>
            </div>

            {formativeQuestions.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-xs text-slate-500">
                Belum ada soal latihan formatif. Gunakan tombol di atas untuk menambahkan soal PG, PG Kompleks, Benar/Salah Majemuk, Menjodohkan, atau Uraian.
              </div>
            ) : (
              formativeQuestions.map((q, idx) => (
                <SharedQuestionEditor
                  key={q.id}
                  index={idx}
                  labelPrefix="Soal Formatif"
                  question={q}
                  onChange={(updater) => updateFormativeQuestion(q.id, updater)}
                  onRemove={() => removeFormativeQuestion(q.id)}
                />
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 3: ASESMEN SUMATIF */}
      {activeTab === 'sumatif' && (
        <div className="space-y-5">
          {/* Toolbar Add Question by Type */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Bank Soal Sumatif ({draft.sumatifQuestions.length} butir · Total Bobot {totalSumatifPoints} poin)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Mendukung 5 bentuk soal: Pilihan Ganda, PG Kompleks, Benar/Salah, Menjodohkan, dan Uraian.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {QUESTION_TYPES.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => addSumatifQuestion(t)}
                  className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-white bg-[#0f2942] hover:bg-[#163a5c] rounded-xl whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {getShortTypeLabel(t)}
                </button>
              ))}
            </div>
          </div>

          {draft.sumatifQuestions.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-xs text-slate-500">
              Belum ada soal sumatif. Gunakan tombol di atas untuk menambahkan soal PG, PG Kompleks,
              Benar/Salah Majemuk, Menjodohkan, atau Uraian.
            </div>
          ) : (
            draft.sumatifQuestions.map((q, idx) => (
              <SharedQuestionEditor
                key={q.id}
                index={idx}
                labelPrefix="Soal"
                question={q}
                onChange={(updater) => updateSumatifQuestion(q.id, updater)}
                onRemove={() => removeSumatifQuestion(q.id)}
              />
            ))
          )}
        </div>
      )}
    </div>
  );
};
