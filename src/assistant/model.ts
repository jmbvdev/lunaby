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
  if (question.length > 160 || /[<>]/.test(question)) return null;
  const stop = new Set(training.stop.flatMap(words));
  const tokenize = (text: string) => words(text).filter((word) => !stop.has(word));
  const vocab = new Set<string>();
  const classes = topics.map((topic) => {
    const counts = new Map<string, number>();
    const tokens = training[topic].flatMap(tokenize);
    for (const token of tokens) {
      vocab.add(token);
      counts.set(token, (counts.get(token) ?? 0) + 1);
    }
    return { topic, counts, total: tokens.length };
  });
  const input = [...new Set(tokenize(question))].filter((word) => vocab.has(word));
  if (!input.length) return null;
  // Shared terms can qualify a verb ("verify the fix"). Conflicting unique cues
  // instead suggest a compound request that one topic cannot answer.
  const signals = new Map<string, Topic>();
  for (const word of input) {
    const matches = classes.filter((c) => c.counts.has(word));
    if (matches.length === 1) signals.set(word, matches[0].topic);
  }
  if (new Set(signals.values()).size > 1) return null;
  const evidence = signals.size ? [...signals.keys()] : input;
  const scores = classes
    .map((c) => ({
      topic: c.topic,
      score: evidence.reduce(
        (sum, w) => sum + Math.log(((c.counts.get(w) ?? 0) + 1) / (c.total + vocab.size)),
        0,
      ),
    }))
    .sort((a, b) => b.score - a.score);
  return scores[0].score - scores[1].score > 0.45 ? scores[0].topic : null;
}
