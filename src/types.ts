export interface TextPair {
  en: string;
  vi?: string;
}

export interface Question {
  n: number;
  part: number;
  group: string | null;
  stem: TextPair | null;
  choices: Record<string, TextPair>;
  answer: string;
  answerSource: string;
  explanation?: string;
  image?: string;
}

export interface TranscriptTurn {
  en: string;
  vi?: string;
}

export interface Group {
  id: string;
  range: [number, number];
  passage?: string;
  kind?: string;
  transcript?: TranscriptTurn[];
}

export interface SkillStats {
  viPct: number;
  expCount: number;
  groups: number;
  txMismatch: number;
}

export interface SkillData {
  ok: boolean;
  errors: string[];
  warnings?: string[];
  stats?: SkillStats;
  questions: Question[];
  groups: Group[];
}

export interface TestData {
  year: number;
  test: number;
  audio: string | null;
  listening: SkillData;
  reading: SkillData;
}

export interface IndexTest {
  n: number;
  listening: { ok: boolean; audio: string | null };
  reading: { ok: boolean };
}

export interface IndexYear {
  year: number;
  tests: IndexTest[];
}

export interface IndexData {
  years: IndexYear[];
}

export type SkillKind = "listening" | "reading";

export interface AttemptRecord {
  id: string;
  timestamp: string;
  year: number;
  test: number;
  skill: SkillKind;
  answers: Record<number, string>;
  correct: number;
  total: number;
  scaledScore: number;
  elapsedSec: number;
}

export type DictationPartSegment = string | { b: string };

export interface DictationItem {
  i: number;
  label?: string;
  parts: DictationPartSegment[];
  vi?: string;
}

export interface DictationGroup {
  id: string;
  items: DictationItem[];
}

export interface DictationPart {
  part: number;
  groups: DictationGroup[];
}

export interface DictationTestData {
  ok: boolean;
  year: number;
  test: number;
  items: number;
  blanks: number;
  audioDir: string | null;
  parts: DictationPart[];
}

export interface DictationIndexTest {
  n: number;
  ok: boolean;
  items: number;
  blanks: number;
  audioDir: string | null;
}

export interface DictationIndexData {
  years: Array<{ year: number; tests: DictationIndexTest[] }>;
}
