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
