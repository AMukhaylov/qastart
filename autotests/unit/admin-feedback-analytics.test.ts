import assert from "node:assert/strict";
import test from "node:test";
import { calculateFeedbackMetrics } from "../../src/lib/admin-feedback-analytics.ts";

test("feedback metrics use available ratings and preserve empty state", () => {
  const empty = calculateFeedbackMetrics([]);
  assert.equal(empty.ratingCount, 0);
  assert.equal(empty.average, null);
  assert.equal(empty.median, null);
  assert.deepEqual(empty.distribution, Array(10).fill(0));

  const metrics = calculateFeedbackMetrics([
    { kind: "lesson", rating: 8, difficulty: "hard" },
    { kind: "lesson", rating: 10, difficulty: "too_hard" },
    { kind: "course", rating: null, difficulty: null },
  ]);
  assert.equal(metrics.ratingCount, 2);
  assert.equal(metrics.average, 9);
  assert.equal(metrics.median, 9);
  assert.equal(metrics.distribution[7], 1);
  assert.equal(metrics.distribution[9], 1);
  assert.equal(metrics.lessonCount, 2);
  assert.deepEqual(metrics.difficultyDistribution, [
    { value: "too_easy", count: 0 },
    { value: "normal", count: 0 },
    { value: "hard", count: 1 },
    { value: "too_hard", count: 1 },
  ]);
});

test("median averages the middle ratings for an even number of reviews", () => {
  const metrics = calculateFeedbackMetrics([
    { kind: "lesson", rating: 6, difficulty: "normal" },
    { kind: "lesson", rating: 10, difficulty: "normal" },
  ]);
  assert.equal(metrics.median, 8);
});
