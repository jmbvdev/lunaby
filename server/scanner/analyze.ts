import axe from "axe-core";
import { chromium, type Page } from "playwright";
import { impacts, type Finding, type Report } from "../../domain/audit.ts";
import { Worker } from "node:worker_threads";
function prepare(html: string) {
  return new Promise<string>((resolve, reject) => {
    const worker = new Worker(new URL("./parse.ts", import.meta.url), {
      workerData: html,
      resourceLimits: { maxOldGenerationSizeMb: 64 },
    });
    const timer = setTimeout(() => {
      void worker.terminate();
      reject(Error("Parse timeout"));
    }, 2000);
    worker.once("error", reject);
    worker.once("message", resolve);
    worker.once("exit", () => {
      clearTimeout(timer);
      reject(Error("Parser stopped"));
    });
  });
}

export function launch() {
  return chromium.launch({ channel: "chrome", chromiumSandbox: true, timeout: 10000 });
}

export async function inspect(page: Page): Promise<Report> {
  await page.evaluate(axe.source);
  return page.evaluate(async (order) => {
    const data = await (window as unknown as Window & { axe: typeof axe }).axe.run(document, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] },
    });
    const findings: Finding[] = data.violations.map((v) => ({
      rule: v.id,
      impact: v.impact ?? "unknown",
      title: v.help,
      help: v.helpUrl,
      tags: v.tags.filter((tag) => /^wcag\d{3,4}$/.test(tag)),
      count: v.nodes.length,
      elements: v.nodes.slice(0, 5).map((node) => ({
        selector: node.target.join(" ").slice(0, 160),
        html: node.html.slice(0, 220),
        reason: node.failureSummary?.slice(0, 420) ?? v.description,
      })),
    }));
    findings.sort(
      (a, b) => order.indexOf(a.impact) - order.indexOf(b.impact) || a.rule.localeCompare(b.rule),
    );
    return {
      version: data.testEngine.version,
      findings,
      passed: data.passes.length,
      review: data.incomplete.length,
    };
  }, impacts);
}

export async function analyze(html: string) {
  const content = await prepare(html);
  const browser = await launch();
  const timeout = setTimeout(() => void browser.close().catch(() => {}), 15000);
  try {
    const context = await browser.newContext({
      offline: true,
      serviceWorkers: "block",
      viewport: { width: 1280, height: 800 },
    });
    await context.route("**/*", (route) => route.abort());
    const page = await context.newPage();
    await page.setContent(content, { timeout: 5000 });
    return await inspect(page);
  } finally {
    clearTimeout(timeout);
    await browser.close();
  }
}
