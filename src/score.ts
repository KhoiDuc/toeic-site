import type { SkillKind } from "./types.ts";

/**
 * Reference TOEIC conversion table (diem quy doi tham khao).
 * Scaled score range: 5 to 495 per section (step 5).
 */
export function convertScore(correct: number, skill: SkillKind): number {
  const c = Math.max(0, Math.min(100, Math.round(correct)));
  if (skill === "listening") {
    if (c <= 6) return 5;
    if (c >= 93) return 495;
    const raw = Math.round(((c - 6) / (93 - 6)) * 490 + 5);
    return Math.min(495, Math.max(5, Math.round(raw / 5) * 5));
  }
  // reading
  if (c <= 9) return 5;
  if (c >= 97) return 495;
  const raw = Math.round(((c - 9) / (97 - 9)) * 490 + 5);
  return Math.min(495, Math.max(5, Math.round(raw / 5) * 5));
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}
