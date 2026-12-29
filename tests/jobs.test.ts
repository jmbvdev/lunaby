import assert from "node:assert/strict";
import test from "node:test";
import { Budget } from "../server/audits/budget.ts";
import { Jobs } from "../server/audits/jobs.ts";
import { app } from "../server/http.ts";
import { once } from "node:events";
import type { Report } from "../domain/audit.ts";
import { setImmediate } from "node:timers/promises";

const report: Report = { findings: [], version: "fixture", review: 0, passed: 1 };
test("a single lease, lifetime guest limit, UTC member limit and hard global ceiling", () => {
  const db = new Budget(":memory:");
  const spend = (user: string, day = 0, expected = "busy") => {
    const slot = db.reserve(user, day);
    assert.ok(typeof slot === "object");
    assert.equal(db.reserve("other", day), expected);
    db.release(slot.id);
  };
  const guest = db.anonymous("fixture");
  spend(guest);
  spend(guest);
  assert.equal(db.reserve(guest, 86400000), "register");
  for (let i = 0; i < 3; i++) spend("member");
  assert.equal(db.reserve("member", 0), "daily");
  for (let i = 0; i < 4; i++) spend(String(i));
  spend("last", 0, "capacity");
  assert.equal(db.reserve("other", 0), "capacity");
  spend("member", 86400000);
  db.close();
});
test("job ownership, deduplication, fresh run and fail-closed persistence", async () => {
  const budget = new Budget(":memory:");
  const jobs = new Jobs(
    budget,
    async () => report,
    async () => {
      throw Error("offline");
    },
  );
  const input = { url: "https://example.org", authorized: true, fresh: false } as const;
  assert.equal(jobs.submit("a", { ...input, authorized: false as true }), "invalid");
  const ticket = jobs.submit("a", input);
  assert.ok(typeof ticket === "object");
  assert.deepEqual(jobs.submit("a", input), { ...ticket, cached: true });
  assert.equal(jobs.read("b", ticket.id), undefined);
  await setImmediate();
  assert.equal(jobs.read("a", ticket.id)?.state, "failed");
  const guest = jobs.submit("guest:a", input);
  assert.ok(typeof guest === "object");
  await setImmediate();
  assert.deepEqual(jobs.submit("guest:a", input), { ...guest, cached: true });
  const latest = jobs.submit("guest:a", { ...input, fresh: true });
  assert.ok(typeof latest === "object");
  assert.notEqual(latest.id, guest.id);
  await setImmediate();
  assert.deepEqual(jobs.submit("guest:a", input), { ...latest, cached: true });
  await setImmediate();
  budget.close();
});
test("HTTP requires same origin, returns a ticket and serves the completed report", async (t) => {
  const budget = new Budget(":memory:");
  const jobs = new Jobs(
    budget,
    async () => report,
    async () => {},
  );
  const origin = "http://127.0.0.1:4179";
  const server = app(origin, budget, jobs).listen(4179, "127.0.0.1");
  await once(server, "listening");
  t.after(() => {
    server.close();
    budget.close();
  });
  const url = `${origin}/api/audits`;
  const options = {
    method: "POST",
    body: JSON.stringify({ url: "https://example.org", authorized: true, fresh: false }),
  };
  assert.equal((await fetch(url, options)).status, 403);
  const res = await fetch(url, {
    ...options,
    headers: { origin, "Content-Type": "application/json" },
  });
  assert.equal(res.status, 202);
  const ticket = (await res.json()) as { id: string };
  assert.equal((await fetch(`${url}/${ticket.id}`)).status, 404);
  const cookie = res.headers.get("set-cookie")?.split(";")[0] ?? "";
  const result = await fetch(`${url}/${ticket.id}`, { headers: { cookie } });
  assert.equal(((await result.json()) as { state: string }).state, "done");
  assert.equal((await fetch(`${origin}/api/history`)).status, 401);
});
