import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { projects } from "../server/accounts/projects.ts";

test("dedicated CI database enforces ownership even when queries omit owner", {
  skip: process.env.CI_POSTGRES !== "1",
}, async () => {
  const config = {
    host: "127.0.0.1",
    port: 5432,
    database: "lunaby_test",
    user: "postgres",
    password: "ci-only",
  };
  const admin = new pg.Client(config);
  await admin.connect();
  const a = randomUUID(),
    b = randomUUID(),
    id = randomUUID();
  await admin.query("create schema auth; create table auth.users(id uuid primary key)");
  await admin.query("insert into auth.users values($1),($2)", [a, b]);
  await admin.query(await readFile("db/schema.sql", "utf8"));
  await admin.query("alter role lunaby_api password 'test-role-only'");
  await admin.end();
  const pool = new pg.Pool({ ...config, user: "lunaby_api", password: "test-role-only", max: 1 });
  const store = projects(pool);
  try {
    const report = JSON.parse(await readFile("src/demo/before.json", "utf8"));
    await store.save(a, {
      id,
      url: "https://example.org/",
      created: new Date().toISOString(),
      report,
    });
    assert.equal(await store.track(a, id, "button-name", true), true);
    assert.equal(await store.track(b, id, "button-name", false), false);
    assert.deepEqual(await store.history(b), { audits: [], tracked: [] });
    assert.equal((await store.history(a)).tracked.length, 1);
    for (let i = 0; i < 9; i++)
      await store.save(a, {
        id: randomUUID(),
        url: "https://example.org/",
        created: "2001-01-01T10:00:00Z",
        report,
      });
    const first = await store.history(a);
    assert.ok(first.next);
    const second = await store.history(a, first.next);
    assert.equal(first.audits.length, 8);
    assert.equal(second.audits.length, 2);
    assert.equal(new Set([...first.audits, ...second.audits].map((a) => a.id)).size, 10);
    assert.deepEqual(await store.history(b, first.next), { audits: [], tracked: [] });
    assert.equal((await pool.query("select * from lunaby.audits")).rowCount, 0);
    await assert.rejects(
      pool.query("insert into lunaby.tracked values($1,'url','rule')", [b]),
      /row-level security/,
    );
  } finally {
    await pool.end();
  }
});
