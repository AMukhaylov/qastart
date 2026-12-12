export type FeedbackMetricRow = {
  kind: "lesson" | "course";
  rating: number | null;
  difficulty: string | null;
};

export function calculateFeedbackMetrics(rows: FeedbackMetricRow[]) {
  const rated = rows.filter(
    (row): row is FeedbackMetricRow & { rating: number } =>
      typeof row.rating === "number" && Number.isFinite(row.rating),
  );
  const sortedRatings = rated.map((row) => row.rating).sort((a, b) => a - b);
  const distribution = Array.from(
    { length: 10 },
    (_, index) => rated.filter((row) => row.rating === index + 1).length,
  );
  const lessonRows = rows.filter((row) => row.kind === "lesson");
  const difficultyDistribution = ["too_easy", "normal", "hard", "too_hard"].map((value) => ({
    value,
    count: lessonRows.filter((row) => row.difficulty === value).length,
  }));

  return {
    ratingCount: rated.length,
    average: rated.length ? rated.reduce((sum, row) => sum + row.rating, 0) / rated.length : null,
    median: sortedRatings.length
      ? sortedRatings.length % 2
        ? sortedRatings[Math.floor(sortedRatings.length / 2)]!
        : (sortedRatings[sortedRatings.length / 2 - 1]! +
            sortedRatings[sortedRatings.length / 2]!) /
          2
      : null,
    distribution,
    difficultyDistribution,
    lessonCount: lessonRows.length,
  };
}
