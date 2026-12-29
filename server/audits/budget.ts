import { DatabaseSync } from "node:sqlite";
import { randomUUID, randomBytes, createHmac } from "node:crypto";

export class Budget {
  private db: DatabaseSync;
  private key: string;
  constructor(file: string) {
    this.db = new DatabaseSync(file);
    this.db.exec(`PRAGMA busy_timeout=1000;
  CREATE TABLE IF NOT EXISTS limits (name TEXT PRIMARY KEY, used INTEGER);
  CREATE TABLE IF NOT EXISTS salt (id INTEGER PRIMARY KEY, secret TEXT);
  CREATE TABLE IF NOT EXISTS usage (id TEXT PRIMARY KEY, actor TEXT, day TEXT, lease INTEGER);`);
    this.db.prepare("INSERT OR IGNORE INTO salt VALUES(1,?)").run(randomBytes(32).toString("hex"));
    this.key = String(this.db.prepare("SELECT secret FROM salt").get()?.secret);
  }
  allow(name: string, max: number) {
    const key = new Date().toISOString().slice(0, 10) + name;
    return (
      this.db
        .prepare(
          "INSERT INTO limits VALUES(?,1) ON CONFLICT(name) DO UPDATE SET used=used+1 WHERE used<?",
        )
        .run(key, max).changes === 1
    );
  }
  anonymous(address: string) {
    return `guest:${createHmac("sha256", this.key).update(address).digest("hex")}`;
  }
  reserve(actor: string, now = Date.now()) {
    const day = new Date(now).toISOString().slice(0, 10);
    this.db.exec("BEGIN IMMEDIATE");
    try {
      this.db
        .prepare("DELETE FROM usage WHERE day < ? AND actor NOT LIKE 'guest:%' AND lease < ?")
        .run(day, now);
      const counts = this.db
        .prepare(`SELECT count(*) FILTER(WHERE day=?) AS total,
    count(*) FILTER(WHERE actor=? AND (day=? OR actor LIKE 'guest:%')) AS personal,
    count(*) FILTER(WHERE lease>?) AS busy FROM usage`)
        .get(day, actor, day, now);
      if (!counts) throw Error("Budget unavailable");
      const guest = actor.startsWith("guest:");
      if (Number(counts.personal) >= (guest ? 2 : 3)) return guest ? "register" : "daily";
      if (Number(counts.total) >= 10) return "capacity";
      if (counts.busy) return "busy";
      if (
        !guest &&
        this.db
          .prepare(
            "INSERT INTO limits VALUES('allReports',1) ON CONFLICT(name) DO UPDATE SET used=used+1 WHERE used<1000",
          )
          .run().changes !== 1
      )
        return "capacity";
      const id = randomUUID();
      this.db.prepare("INSERT INTO usage VALUES (?,?,?,?)").run(id, actor, day, now + 60000);
      return { id };
    } finally {
      this.db.exec("COMMIT");
    }
  }
  release(id: string) {
    this.db.prepare("UPDATE usage SET lease=0 WHERE id=?").run(id);
  }
  close() {
    this.db.close();
  }
}
