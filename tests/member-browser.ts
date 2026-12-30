import assert from "node:assert/strict";
import { once } from "node:events";
import type { Browser } from "playwright";
import { app } from "../server/http.ts";
import { Budget } from "../server/audits/budget.ts";
import { Jobs } from "../server/audits/jobs.ts";
import type { Audit, Report } from "../domain/audit.ts";
import en from "../src/locales/en.json" with { type: "json" };
import sample from "../src/demo/before.json" with { type: "json" };

export async function verifyMember(browser: Browser) {
  const budget = new Budget(":memory:");
  const origin = "http://127.0.0.1:4193";
  let active = true;
  let attempts = 0;
  const stored: Audit[] = [];
  const jobs = new Jobs(
    budget,
    async (url, signal) => {
      attempts++;
      if (url.includes("wait"))
        await new Promise<void>((_, reject) =>
          signal.addEventListener("abort", () => reject(Error("Stopped")), { once: true }),
        );
      return sample as Report;
    },
    async (_, audit) => {
      stored.push(audit);
    },
  );
  const prior: Audit = {
    id: "00000000-0000-0000-0000-000000000001",
    url: "https://earlier.example.org",
    created: "2026-01-15T12:00:00Z",
    report: sample as Report,
  };
  const server = app(origin, budget, jobs, {
    user: () => (active ? { user: "member", marker: "test-session" } : undefined),
    login: async () => {
      throw Error("No external login");
    },
    logout: async () => {
      active = false;
    },
    finish: async () => {
      throw Error("No OAuth redirect");
    },
    save: async () => {},
    track: async () => true,
    history: async (_, cursor) =>
      cursor ? { audits: [prior], tracked: [] } : { audits: stored, tracked: [], next: prior.id },
  }).listen(4193, "127.0.0.1");
  await once(server, "listening");
  const page = await browser.newPage({ locale: "en-US" });
  page.setDefaultTimeout(5000);
  try {
    await page.goto(origin);
    await page.locator(".history summary").click();
    await page.getByText(en.more).click();
    await page.getByText(prior.url).waitFor();
    const submit = async (url: string) => {
      await page.locator(".hero .primary").click();
      await page.locator("#url").fill(url);
      await page.locator("[name=permission]").check();
      await page.locator("dialog button[type=submit]").click();
    };
    await submit("https://wait.example.org/");
    await page.getByRole("button", { name: en.cancel, exact: true }).click();
    await page.getByRole("dialog").getByText(en.cancelled, { exact: false }).waitFor();
    assert.equal(stored.length, 0);
    await page.keyboard.press("Escape");
    await submit("https://save.example.org/");
    await page.getByText(en.repeat, { exact: true }).waitFor();
    assert.equal(stored.length, 1);
    await page.getByRole("button", { name: en.track, exact: true }).click();
    await page.getByRole("button", { name: en.tracked, exact: true }).waitFor();
    active = false;
    const response = page.waitForResponse((r) => r.url().endsWith("/api/audits"));
    await submit("https://expired.example.org/");
    assert.equal((await response).status(), 401);
    await page.getByText(en.login, { exact: false }).waitFor();
    assert.equal(await page.locator(".history").count(), 0);
    assert.equal(attempts, 2);
    assert.equal(stored.length, 1);
    console.log("Member flow: pagination, cancellation, save, tracking and expiry passed");
  } finally {
    await page.close();
    server.close();
    budget.close();
  }
}
