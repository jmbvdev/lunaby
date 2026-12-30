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

export async function inspect(page: Page, synthetic = false): Promise<Report> {
  await page.evaluate(axe.source);
  return page.evaluate(
    async ({ order, synthetic }) => {
      const data = await (window as unknown as Window & { axe: typeof axe }).axe.run(document, {
        elementRef: true,
        runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] },
      });
      // A DOM position contains only sibling indices. Never retain user text, IDs or input values.
      function position(element?: Element) {
        const parts: number[] = [];
        for (let node = element; node; node = node.parentElement ?? undefined) {
          let index = 1;
          for (let prev = node.previousElementSibling; prev; prev = prev.previousElementSibling)
            index++;
          parts.unshift(index);
        }
        return parts.join(".");
      }
      function describe(element?: Element) {
        const tag = element?.localName;
        const name =
          tag &&
          /^(html|head|body|main|nav|header|footer|section|article|form|label|button|input|img|a|div|span|p|textarea|select|option|table|tr|th|td|ul|ol|li|fieldset|legend|svg|h[1-6])$/.test(
            tag,
          )
            ? tag
            : "element";
        const attrs = [
          "role",
          "type",
          "alt",
          "title",
          "aria-label",
          "aria-labelledby",
          "aria-hidden",
        ].filter((key) => element?.hasAttribute(key));
        return `<${name}${attrs.map((key) => ` ${key}="…"`).join("")}>`;
      }
      const summarize = (v: (typeof data.violations)[number]): Finding => ({
        rule: v.id,
        impact: v.impact ?? "unknown",
        title: v.help,
        help: v.helpUrl,
        tags: v.tags.filter((tag) => /^wcag\d{3,4}$/.test(tag)),
        count: v.nodes.length,
        positions: v.nodes.slice(0, 100).map((node) => position(node.element)),
        elements: v.nodes.slice(0, 5).map((node) =>
          synthetic
            ? {
                selector: node.target.join(" ").slice(0, 160),
                html: node.html.slice(0, 220),
                reason: node.failureSummary?.slice(0, 420) ?? v.description,
              }
            : {
                selector: position(node.element)
                  .split(".")
                  .map((i) => `:nth-child(${i})`)
                  .join(" > "),
                html: describe(node.element),
                reason: v.description,
              },
        ),
      });
      const findings = data.violations.map(summarize);
      findings.sort(
        (a, b) => order.indexOf(a.impact) - order.indexOf(b.impact) || a.rule.localeCompare(b.rule),
      );
      return {
        version: data.testEngine.version,
        findings,
        passed: data.passes.length,
        review: data.incomplete.length,
        manual: data.incomplete.map(summarize),
      };
    },
    { order: impacts, synthetic },
  );
}

export async function analyze(html: string, synthetic = false, signal?: AbortSignal) {
  signal?.throwIfAborted();
  const content = await prepare(html);
  signal?.throwIfAborted();
  const browser = await launch();
  const stop = () => void browser.close().catch(() => {});
  signal?.addEventListener("abort", stop, { once: true });
  const timeout = setTimeout(() => void browser.close().catch(() => {}), 15000);
  try {
    signal?.throwIfAborted();
    const context = await browser.newContext({
      offline: true,
      serviceWorkers: "block",
      viewport: { width: 1280, height: 800 },
    });
    await context.route("**/*", (route) => route.abort());
    const page = await context.newPage();
    await page.setContent(content, { timeout: 5000 });
    return await inspect(page, synthetic);
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", stop);
    await browser.close();
  }
}
