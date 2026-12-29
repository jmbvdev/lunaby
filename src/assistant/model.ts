export const topics = ["impact", "fix", "verify"] as const;
export type Topic = (typeof topics)[number];
type Training = Record<Topic | "stop", string[]>;
const words = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .match(/[a-z]{3,}/g) ?? [];

// Multinomial naive Bayes with equal class priors and additive smoothing.
// Never expose markup, selector text, or generated prose to the classifier.
export function classify(training: Training, question: string): Topic | null {
  const vocab = new Set<string>();
  const classes = topics.map((topic) => {
    const counts = new Map<string, number>();
    const tokens = training[topic].flatMap(words);
    for (const token of tokens) {
      vocab.add(token);
      counts.set(token, (counts.get(token) ?? 0) + 1);
    }
    return { topic, counts, total: tokens.length };
  });
  const input = [...new Set(words(question.slice(0, 160)))]
    .filter((token) => !training.stop.includes(token))
    .filter((token) => token.length > 3 || token === "why" || token === "who" || token === "fix")
    .filter((word) => vocab.has(word) && classes.filter((c) => c.counts.has(word)).length === 1);
  if (!input.length) return null;
  const scores = classes
    .map((c) => ({
      topic: c.topic,
      score: input.reduce(
        (sum, w) => sum + Math.log(((c.counts.get(w) ?? 0) + 1) / (c.total + vocab.size)),
        0,
      ),
    }))
    .sort((a, b) => b.score - a.score);
  return scores[0].score - scores[1].score > 0.45 ? scores[0].topic : null;
}
