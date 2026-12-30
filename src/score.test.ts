import assert from "node:assert/strict";
import { test } from "node:test";
import { convertScore, formatDuration } from "./score.ts";

test("convertScore clamps and scales listening", () => {
  assert.equal(convertScore(-5, "listening"), 5);
  assert.equal(convertScore(0, "listening"), 5);
  assert.equal(convertScore(6, "listening"), 5);
  assert.equal(convertScore(93, "listening"), 495);
  assert.equal(convertScore(100, "listening"), 495);
  const mid = convertScore(50, "listening");
  assert.equal(mid % 5, 0);
  assert.ok(mid > 200 && mid < 300);
});

test("convertScore clamps and scales reading", () => {
  assert.equal(convertScore(0, "reading"), 5);
  assert.equal(convertScore(9, "reading"), 5);
  assert.equal(convertScore(97, "reading"), 495);
  assert.equal(convertScore(100, "reading"), 495);
  const mid = convertScore(53, "reading");
  assert.equal(mid % 5, 0);
  assert.ok(mid > 200 && mid < 300);
});

test("formatDuration pads mm:ss", () => {
  assert.equal(formatDuration(0), "00:00");
  assert.equal(formatDuration(65), "01:05");
  assert.equal(formatDuration(3601), "60:01");
});
