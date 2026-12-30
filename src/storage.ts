import type { AttemptRecord } from "./types.ts";

const HISTORY_KEY = "toeic:v1:history";

export function loadHistory(): AttemptRecord[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveAttempt(record: AttemptRecord): AttemptRecord[] {
  const list = [record, ...loadHistory()];
  localStorage.setItem(HISTORY_KEY, JSON.stringify(list));
  return list;
}

export function deleteAttempt(id: string): AttemptRecord[] {
  const list = loadHistory().filter((item) => item.id !== id);
  localStorage.setItem(HISTORY_KEY, JSON.stringify(list));
  return list;
}

export function clearHistory(): void {
  localStorage.removeItem(HISTORY_KEY);
}

export function exportHistoryJson(): string {
  return JSON.stringify(loadHistory(), null, 2);
}

export function importHistoryJson(raw: string): { ok: boolean; count: number; error?: string } {
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return { ok: false, count: 0, error: "Dữ liệu không phải là danh sách hợp lệ." };
    }
    const existing = loadHistory();
    const seen = new Set(existing.map((x) => x.id));
    const added: AttemptRecord[] = [];
    for (const item of parsed) {
      if (
        item &&
        typeof item.id === "string" &&
        typeof item.year === "number" &&
        typeof item.test === "number" &&
        (item.skill === "listening" || item.skill === "reading") &&
        typeof item.correct === "number" &&
        typeof item.total === "number" &&
        !seen.has(item.id)
      ) {
        seen.add(item.id);
        added.push(item as AttemptRecord);
      }
    }
    const merged = [...added, ...existing].sort((a, b) =>
      b.timestamp.localeCompare(a.timestamp)
    );
    localStorage.setItem(HISTORY_KEY, JSON.stringify(merged));
    return { ok: true, count: added.length };
  } catch {
    return { ok: false, count: 0, error: "Không thể đọc tệp JSON." };
  }
}

const DICTATION_KEY = "toeic:v1:dictation";

export interface DictationProgress {
  inputs: Record<string, string>;
  checkedGroups: Record<string, boolean>;
  updatedAt: string;
  correctBlanks?: number;
  totalBlanks?: number;
}

export function loadAllDictationProgress(): Record<string, DictationProgress> {
  try {
    const raw = localStorage.getItem(DICTATION_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function loadDictationProgress(year: number, test: number): DictationProgress | null {
  const all = loadAllDictationProgress();
  return all[`${year}-${test}`] ?? null;
}

export function saveDictationProgress(year: number, test: number, prog: DictationProgress): void {
  const all = loadAllDictationProgress();
  all[`${year}-${test}`] = prog;
  localStorage.setItem(DICTATION_KEY, JSON.stringify(all));
}

export function clearDictationProgress(year: number, test: number): void {
  const all = loadAllDictationProgress();
  delete all[`${year}-${test}`];
  localStorage.setItem(DICTATION_KEY, JSON.stringify(all));
}
