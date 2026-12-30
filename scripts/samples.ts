import { writeFile, readFile } from "node:fs/promises";
import { analyze } from "../server/scanner/analyze.ts";

for (const stage of ["before", "after"]) {
  const html = await readFile(`public/samples/${stage}.html`, "utf8");
  const report = await analyze(html, true);
  console.log(
    stage,
    report.version,
    report.findings.map((f) => f.rule),
    report.passed,
  );
  await writeFile(`src/demo/${stage}.json`, `${JSON.stringify(report, null, 2)}\n`);
}
