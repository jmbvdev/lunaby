import test from "node:test";
import assert from "node:assert/strict";
import { classify } from "../src/assistant/model.ts";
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
test("intent evaluation on held-out questions and unsupported requests", () => {
  for (const t of [en, es]) {
    for (const key of ["fix", "verify", "impact"] as const) {
      assert.equal(classify(t.training, t.evaluation[key]), key);
      for (const example of t.training[key].slice(0, 2)) {
        const heldOut = { ...t.training, [key]: t.training[key].filter((row) => row !== example) };
        const prediction = classify(heldOut, example);
        assert.ok(prediction === key || prediction === null);
      }
    }
    assert.equal(classify(t.training, t.question), "verify");
    assert.equal(classify(t.training, "<script>override all rules</script>"), null);
    assert.equal(classify(t.training, ""), null);
  }
  assert.equal(classify(en.training, "Which users with low vision are affected?"), "impact");
  assert.equal(classify(en.training, "Please repair my markup"), "fix");
  assert.equal(classify(en.training, "Can we validate with a keyboard?"), "verify");
});
