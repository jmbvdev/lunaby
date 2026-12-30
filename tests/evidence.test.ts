import test from "node:test";
import assert from "node:assert/strict";
import { analyze, inspect, launch } from "../server/scanner/analyze.ts";
import { snapshot } from "../server/scanner/snapshot.ts";
import { compare } from "../domain/audit.ts";

const page = (body: string) =>
  `<!doctype html><html lang="en"><title>Fixture</title><body><main>${body}</main></body></html>`;

test("inert HTML preserves button names and excludes active SVG content", async () => {
  const html = page(
    '<input type="button" value="Save"><input type="submit" value="Send"><button><svg role="img" aria-label="Save"></svg></button>',
  );
  const browser = await launch();
  try {
    const tab = await browser.newPage({ offline: true });
    await tab.setContent(html);
    const original = await inspect(tab);
    await tab.setContent(snapshot(html));
    const transformed = await inspect(tab);
    assert.deepEqual(transformed.findings, original.findings);
    assert.equal(original.findings.length, 0);
    assert.doesNotMatch(
      snapshot(
        '<svg><script>alert()</script><foreignObject>private</foreignObject><use href="link"/></svg>',
      ),
      /script|foreignObject|private|href/,
    );
  } finally {
    await browser.close();
  }
});
test("live evidence excludes user text, values, names and page-provided attributes", async () => {
  const report = await analyze(
    page(
      '<textarea id="PRIVATE_ID">PRIVATE_TEXT</textarea><input name="PRIVATE_NAME" value="PRIVATE_VALUE"><button aria-label="PRIVATE_LABEL">PRIVATE_CONTENT</button>',
    ),
  );
  assert.ok(report.findings.some((f) => f.rule === "label"));
  assert.doesNotMatch(JSON.stringify(report), /PRIVATE_/);
  assert.match(report.findings[0].elements[0].selector, /nth-child/);
});
test("manual checks preserve rule and locator separately from violations", async () => {
  const report = await analyze(
    page('<p style="background:linear-gradient(to right,#fff,#eee)">Preview</p>'),
  );
  assert.equal(report.manual?.length, report.review);
  assert.ok(report.manual?.some((f) => f.rule === "color-contrast" && f.elements[0].selector));
});
test("comparison covers nodes beyond the five examples and handles shifts", async () => {
  const images = (fixed: number) =>
    Array.from(
      { length: 10 },
      (_, i) => `<img width="40" height="40" src="./item.svg" ${i < fixed ? 'alt="Item"' : ""}>`,
    ).join("");
  const before = await analyze(page(images(0)));
  const after = await analyze(page(images(9)));
  const change = compare(before, after).changes.find((c) => c.rule === "image-alt");
  assert.deepEqual(change, { rule: "image-alt", before: 10, after: 1, removed: 9, added: 0 });
});
