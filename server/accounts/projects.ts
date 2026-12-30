import type pg from "pg";
import type { Audit, History } from "../../domain/audit.ts";

export function projects(pool: pg.Pool) {
  async function scoped<T>(owner: string, work: (client: pg.PoolClient) => Promise<T>) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("select set_config('lunaby.owner',$1,true)", [owner]);
      const result = await work(client);
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
  return {
    save: (owner: string, audit: Audit) =>
      scoped(owner, async (client) => {
        await client.query("insert into lunaby.audits values($1,$2,$3,$4,$5)", [
          audit.id,
          owner,
          audit.url,
          audit.created,
          audit.report,
        ]);
      }),
    history: (owner: string, before?: string): Promise<History> =>
      scoped(owner, async (client) => {
        const { rows } = await client.query<Audit>(
          `select id,url,created,report from lunaby.audits
          where $1::uuid is null or (created,id)<(select created,id from lunaby.audits where id=$1)
          order by created desc,id desc limit 9`,
          [before ?? null],
        );
        const audits = rows.slice(0, 8);
        const tracked = await client.query(
          "select url,rule from lunaby.tracked where url=any($1::text[])",
          [audits.map((a) => a.url)],
        );
        return {
          audits,
          tracked: tracked.rows,
          ...(rows.length > 8 ? { next: audits[7].id } : {}),
        };
      }),
    track: (owner: string, id: string, rule: string, active: boolean) =>
      scoped(owner, async (client) => {
        const { rows } = await client.query<Audit>(
          "select url,report from lunaby.audits where id=$1",
          [id],
        );
        if (!rows[0]?.report.findings.some((f) => f.rule === rule)) return false;
        const params = [owner, rows[0].url, rule];
        await client.query(
          active
            ? "insert into lunaby.tracked values($1,$2,$3) on conflict do nothing"
            : "delete from lunaby.tracked where owner=$1 and url=$2 and rule=$3",
          params,
        );
        return true;
      }),
  };
}
