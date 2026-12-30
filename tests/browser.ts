import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { once } from "node:events";
import { verifyMember } from "./member-browser.ts";
import { app } from "../server/http.ts";
import { Jobs } from "../server/audits/jobs.ts";
import { Budget } from "../server/audits/budget.ts";
import { launch, inspect } from "../server/scanner/analyze.ts";
import en from "../src/locales/en.json" with { type: "json" };
import es from "../src/locales/es.json" with { type: "json" };
import sample from "../src/demo/before.json" with { type: "json" };
import type { Report } from "../domain/audit.ts";

const demo = process.argv.includes("--demo");
const live = process.env.SMOKE_URL;
const origin = live ?? "http://127.0.0.1:4189";
const budget = new Budget(":memory:");
const jobs = new Jobs(
  budget,
  async (url) => {
    if (url.includes("error")) throw Error("Fixture failure");
    return sample as Report;
  },
  async () => {},
);
const server = app(origin, budget, jobs);
if (!live) {
  server.listen(4189, "127.0.0.1");
  await once(server, "listening");
}
await mkdir("test-results", { recursive: true });
const browser = await launch();
const failures: string[] = [];
try {
  const context = await browser.newContext({
    locale: "en-US",
    viewport: { width: 1440, height: 950 },
  });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send("Audits.enable");
  cdp.on("Audits.issueAdded", ({ issue }) => failures.push(issue.code));
  page.on("pageerror", (error) => failures.push(error.message));
  page.on("console", (message) => {
    if (["warning", "error"].includes(message.type())) failures.push(message.text());
  });
  page.on("requestfailed", (request) =>
    failures.push(`${request.url()} ${request.failure()?.errorText}`),
  );
  page.on("response", (response) => {
    if (response.status() >= 400) failures.push(String(response.status()) + response.url());
  });
  page.setDefaultTimeout(6000);
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  async function verify(name: string) {
    await page.evaluate(() => document.fonts.ready.then(() => true));
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    if (overflow) failures.push(`${name} horizontal overflow`);
    await page.screenshot({ path: `test-results/${name}.png`, fullPage: true });
    const result = await inspect(page);
    for (const f of result.findings)
      failures.push([name, f.rule, f.elements[0].selector, f.elements[0].reason].join(" "));
    console.log(name, result.passed, "passed", result.review, "review");
  }
  const response = await page.goto(origin);
  assert.equal(response?.status(), 200);
  await button(en.demo).first().waitFor();
  await verify("desktop");
  await page.keyboard.press("Tab");
  assert.equal(await page.evaluate(() => document.activeElement?.textContent), en.skip);
  await page.keyboard.press("Enter");
  assert.equal(await page.evaluate(() => document.activeElement?.id), "report");
  await page.locator("#question").fill(en.question);
  await page.locator("#question").press("Enter");
  await page.getByText(en.guide["button-name"][3]).waitFor();
  await button(en.fix).click();
  await page.getByText(en.compareFix, { exact: false }).click();
  await page
    .locator(".diff")
    .getByText(/button-name/)
    .waitFor();
  assert.equal(await page.locator(".list button").count(), 4);
  await page.locator(".manual > details > summary").click();
  await page.getByText(en.manualCart).waitFor();
  await page.locator(".manual pre").filter({ hasText: "#cart" }).waitFor();
  await verify("manual");
  await button(en.original).click();
  await page.locator(".list button").nth(2).click();
  await button(en.light).click();
  await page.setViewportSize({ width: 820, height: 970 });
  await verify("tablet");
  const favicon = page.locator('link[rel="icon"]');
  const iconURL = await favicon.evaluate((link: HTMLLinkElement) => link.href);
  await button("ES").click();
  await button(es.dark).waitFor();
  assert.equal(await favicon.evaluate((link: HTMLLinkElement) => link.href), iconURL);
  await page.setViewportSize({ width: 375, height: 812 });
  // Chromium refreshes the favicon on history.replaceState. Inspect the new page
  // before navigating away, so the test itself cannot cancel that request.
  await verify("spanish");
  await page.waitForLoadState("networkidle");
  await page.reload();
  await button(es.dark).waitFor();
  await verify("mobile");
  if (demo) {
    assert.ok(new URL(page.url()).pathname.endsWith("/es/"));
    const canonical = await page.locator('link[rel="canonical"]').getAttribute("href");
    assert.equal(canonical, "https://jmbvdev.github.io/lunaby/es/");
    assert.equal(await page.locator("link[hreflang]").count(), 3);
    const document = await page.request.get(page.url());
    const html = await document.text();
    assert.match(html, /<html lang="es">/);
    assert.ok(html.includes(es.meta) && html.includes(es.description));
    assert.equal(
      await page
        .locator(".brand img")
        .evaluate((image: HTMLImageElement) => image.naturalWidth > 0),
      true,
    );
  }
  await button(es.dark).click();
  await page.setViewportSize({ width: 320, height: 710 });
  await verify("small");
  await button(demo ? es.local : es.run).click();
  await page.getByRole("dialog").waitFor();
  await page.keyboard.press("Escape");
  assert.equal(await page.getByRole("dialog").count(), 0);
  await button(demo ? es.local : es.run).click();
  if (!demo) {
    await page.locator("#url").fill("https://example.org");
    await page.locator("[name=permission]").check();
    await page.getByRole("dialog").getByRole("button", { name: es.run }).click();
    await page.keyboard.press("Escape");
    assert.equal(await page.getByRole("dialog").count(), 0);
    await button(es.repeat).waitFor();
    await button(es.viewResult).click();
    await button(es.repeat).click();
    await page.locator("#url").fill("https://error.example.org");
    await page.locator("[name=permission]").check();
    await page.getByRole("dialog").getByRole("button", { name: es.run }).click();
    await page.getByRole("dialog").getByRole("alert").waitFor();
  }
  if (!live && !demo) await verifyMember(browser);
  console.log("diagnostics", failures);
  assert.deepEqual(failures, []);
} finally {
  await browser.close();
  server.close();
  budget.close();
}
