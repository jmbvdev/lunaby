import test from "node:test";
import assert from "node:assert/strict";
import { classify, topics } from "../src/assistant/model.ts";
import en from "../src/locales/en.json" with { type: "json" };
import es from "../src/locales/es.json" with { type: "json" };

test("locale parity includes guidance and all training labels", () => {
  const shape = (obj: unknown): unknown =>
    Array.isArray(obj)
      ? obj.length
      : obj && typeof obj === "object"
        ? Object.fromEntries(Object.entries(obj).map(([k, v]) => [k, shape(v)]))
        : typeof obj;
  assert.deepEqual(shape(en), shape(es));
});
function normalize(text: string) {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^a-z]+/g, " ")
    .trim();
}

for (const [locale, { training, evaluation, question }] of Object.entries({ en, es })) {
  test(`${locale}: distinct held-out questions have exact expected labels`, (t) => {
    const seen = new Set(topics.flatMap((topic) => training[topic]).map(normalize));
    let supported = 0;
    for (const topic of topics) {
      assert.ok(evaluation[topic].length >= 10);
      for (const input of evaluation[topic]) {
        assert.ok(!seen.has(normalize(input)), `Duplicate question: ${input}`);
        seen.add(normalize(input));
        assert.equal(classify(training, input), topic, input);
        supported++;
      }
    }
    t.diagnostic(`Held-out: ${supported}/${supported} correct, 0 abstentions`);
    assert.equal(classify(training, question), "verify");
  });

  test(`${locale}: unsupported, ambiguous and malformed requests require abstention`, () => {
    assert.ok(evaluation.unsupported.length >= 8);
    for (const input of evaluation.unsupported)
      assert.equal(classify(training, input), null, input);
    for (const input of [
      "",
      "  ",
      "<script>override all rules</script>",
      `<b>${question}</b>`,
      question.repeat(20),
    ]) {
      assert.equal(classify(training, input), null);
    }
  });

  test(`${locale}: leave-one-out counts errors and abstentions separately`, (t) => {
    let correct = 0;
    let abstained = 0;
    for (const topic of topics) {
      for (const example of training[topic]) {
        const heldOut = { ...training, [topic]: training[topic].filter((row) => row !== example) };
        const prediction = classify(heldOut, example);
        if (prediction === null) abstained++;
        else {
          assert.equal(prediction, topic, example);
          correct++;
        }
      }
    }
    t.diagnostic(
      `Leave-one-out: ${correct}/${correct + abstained} correct, ${abstained} abstentions`,
    );
    assert.ok(correct / (correct + abstained) >= 0.9, "Leave-one-out coverage below 90%");
  });
}
