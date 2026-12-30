import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { target, pin } from "../server/scanner/fetch.ts";
import { snapshot } from "../server/scanner/snapshot.ts";
import { analyze } from "../server/scanner/analyze.ts";
import { compare } from "../domain/audit.ts";

test("accepts only public HTTPS hostnames without credentials, queries or fragments", () => {
  assert.equal(target("https://example.org").href, "https://example.org/");
  for (const value of [
    "file:///tmp",
    "https://[::1]",
    "http://example.org",
    "https://a.internal",
    "https://localhost",
    "https://127.1",
    "https://2130706433",
    "https://example.org:8080",
    "https://alice@example.org",
    "https://example.org/?x",
    "https://example.org/#x",
  ])
    assert.throws(() => target(value));
  for (const ip of [
    "127.0.0.1",
    "10.1.1.1",
    "172.16.0.1",
    "192.168.1.1",
    "169.254.169.254",
    "168.63.129.16",
    "100.64.0.1",
    "::1",
    "0.0.0.0",
    "224.0.0.1",
  ])
    assert.throws(() => pin(["8.8.8.8", ip]));
  assert.equal(pin(["8.8.8.8"]), "8.8.8.8");
});
test("removes active content, navigation and form values and bounds DOM work", () => {
  const html = snapshot(
    '<meta http-equiv="refresh"><iframe></iframe><script>alert()</script><input value="private"><img src="url" onerror="bad"><svg></svg>',
  );
  assert.doesNotMatch(html, /refresh|iframe|script|private|url|onerror/);
  assert.match(snapshot('<head id="special"><title>test</title></head>'), /default-src 'none'/);
  assert.match(html, /default-src 'none'/);
  assert.throws(() => snapshot("<p>".repeat(3000)));
  assert.throws(() => snapshot("<div>".repeat(70)));
});
test("reproduces both reports and isolates the single fixed rule", async () => {
  const reports = [];
  for (const stage of ["before", "after"]) {
    const report = await analyze(await readFile(`public/samples/${stage}.html`, "utf8"), true);
    assert.deepEqual(report, JSON.parse(await readFile(`src/demo/${stage}.json`, "utf8")));
    reports.push(report);
  }
  assert.deepEqual(compare(reports[0], reports[1]).cleared, ["button-name"]);
  assert.deepEqual(compare(reports[1], reports[0]).added, ["button-name"]);
});
