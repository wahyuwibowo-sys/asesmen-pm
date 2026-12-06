export type UserRole = 'admin' | 'guru' | 'murid';

export type ReadinessLevel = 'Dasar' | 'Menengah' | 'Lanjut';

export type SumatifQuestionType = 'pg' | 'pgk' | 'bsm' | 'jodoh' | 'uraian';
export type QuestionType = SumatifQuestionType;

export interface User {
  id: string;
  name: string;
  username: string;
  password: string;
  role: UserRole;
  identityNumber?: string; // NIP for guru, NISN for murid
  kelas?: string; // e.g., "X TKJ 1", "X APHPI 1"
  subjectIds?: string[]; // assigned subjects for guru
  linkedEmail?: string; // optional Google email for Firebase RBAC linking
  createdAt: string;
}

export interface Subject {
  id: string;
  code: string;
  name: string;
  kelompok: string; // e.g., "Umum", "Kejuruan", "Muatan Lokal"
  description: string;
}

export interface SchoolSettings {
  schoolName: string;
  address: string;
  academicYear: string;
  semester: 'Ganjil' | 'Genap';
  principalName: string;
  principalNip: string;
  customLogoDataUrl: string | null;
}

export interface InitialOption {
  id: string;
  text: string;
  score?: number;
}

export interface InitialQuestion {
  id: string;
  type?: QuestionType;
  prompt: string;
  points?: number;
  options?: InitialOption[];
  correctOptionId?: string;
  correctOptionIds?: string[];
  statements?: SumatifStatement[];
  matchingPairs?: MatchingPair[];
  keywords?: string[];
  rubricHint?: string;
}

export interface ReadinessRule {
  dasarMaxPercent: number;
  menengahMaxPercent: number;
  dasarFeedback: string;
  menengahFeedback: string;
  lanjutFeedback: string;
}

export interface ChecklistItem {
  id: string;
  text: string;
}

export interface ReflectionQuestion {
  id: string;
  question: string;
}

export interface FormativeConfig {
  caseTitle: string;
  caseScenario: string;
  casePrompt: string;
  checklistItems: ChecklistItem[];
  reflectionQuestions: ReflectionQuestion[];
  questions?: SumatifQuestion[];
}

export interface SumatifOption {
  id: string;
  text: string;
}

export interface SumatifStatement {
  id: string;
  text: string;
  isTrue: boolean;
}

export interface MatchingPair {
  id: string;
  leftText: string;
  rightText: string;
}

export interface SumatifQuestion {
  id: string;
  type: SumatifQuestionType;
  prompt: string;
  points: number;
  // For PG & PGK
  options?: SumatifOption[];
  correctOptionId?: string;
  correctOptionIds?: string[];
  // For Benar / Salah Majemuk
  statements?: SumatifStatement[];
  // For Menjodohkan
  matchingPairs?: MatchingPair[];
  // For Uraian Singkat / Studi Kasus
  keywords?: string[];
  rubricHint?: string;
}

export interface AssessmentPackage {
  id: string;
  subjectId: string;
  teacherId: string;
  kelasTarget: string; // e.g. "X TKJ 1" or "Semua Kelas X"
  topic: string;
  learningObjectives: string;
  durationMinutes: number;
  token: string;
  status: 'aktif' | 'draf';
  createdAt: string;
  updatedAt: string;
  initialQuestions: InitialQuestion[];
  readinessRule: ReadinessRule;
  formative: FormativeConfig;
  sumatifQuestions: SumatifQuestion[];
}

export type SumatifAnswerValue =
  | string // PG optionId or Uraian text
  | string[] // PGK optionIds
  | Record<string, boolean> // BSM statementId -> boolean
  | Record<string, string>; // Menjodohkan pairId -> chosen pairId

export interface Stage1Result {
  completedAt: string;
  answers: Record<string, SumatifAnswerValue>;
  score: number;
  maxScore: number;
  percent: number;
  level: ReadinessLevel;
}

export interface Stage2Result {
  completedAt: string;
  caseAnalysis: string;
  checkedItemIds: string[];
  reflectionAnswers: Record<string, string>;
  questionAnswers?: Record<string, SumatifAnswerValue>;
  practiceScore?: number;
  practiceMaxScore?: number;
  teacherComment?: string;
}

export interface Stage3Result {
  startedAt: string;
  completedAt: string;
  answers: Record<string, SumatifAnswerValue>;
  autoScore: number;
  finalScore: number;
  maxScore: number;
  tabViolations: number;
  violationLogs: string[];
  uraianScores?: Record<string, number>;
}

export interface StudentAttempt {
  id: string;
  packageId: string;
  studentId: string;
  updatedAt: string;
  stage1?: Stage1Result;
  stage2?: Stage2Result;
  stage3?: Stage3Result;
}

export interface AppDatabase {
  version: number;
  school: SchoolSettings;
  classes?: string[];
  users: User[];
  subjects: Subject[];
  packages: AssessmentPackage[];
  attempts: StudentAttempt[];
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'warning' | 'info';
  title: string;
  description?: string;
}
