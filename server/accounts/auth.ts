import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import pg from "pg";
import { projects } from "./projects.ts";

const nonce = () => randomBytes(32).toString("hex");
export function accounts(origin: string) {
  const { SUPABASE_URL: url, SUPABASE_PUBLISHABLE_KEY: key, DATABASE_URL: db } = process.env;
  if (!url && !key && !db) return;
  if (
    !url ||
    !key ||
    !db ||
    !/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url) ||
    !key.startsWith("sb_publishable_")
  )
    throw Error("Incomplete account configuration");
  const address = new URL(db);
  if (address.search || !/^lunaby_api(\.[a-z0-9]+)?$/.test(address.username))
    throw Error("Expected a limited database role without URL options");
  const pool = new pg.Pool({
    connectionString: db,
    ssl: { rejectUnauthorized: true },
    max: 2,
    connectionTimeoutMillis: 4000,
    statement_timeout: 5000,
  });
  pool.on("error", () => console.error("Database connection lost"));
  const client = () =>
    createClient(url, key, {
      auth: {
        flowType: "pkce",
        autoRefreshToken: false,
        detectSessionInUrl: false,
        persistSession: false,
      },
    });
  const pending = new Map<string, { expires: number; auth: ReturnType<typeof client> }>();
  const sessions = new Map<
    string,
    { expires: number; user: string; marker: string; auth: ReturnType<typeof client> }
  >();
  let day = "",
    starts = 0;
  return {
    ...projects(pool),
    user(id: string) {
      const session = sessions.get(id);
      if (session && session.expires > Date.now())
        return { user: session.user, marker: session.marker };
      sessions.delete(id);
    },
    async login() {
      const today = new Date().toISOString().slice(0, 10);
      if (day !== today) {
        day = today;
        starts = 0;
      }
      if (++starts > 20) throw Error("Login limit");
      for (const map of [pending, sessions])
        for (const [id, item] of map) if (item.expires < Date.now()) map.delete(id);
      const auth = client();
      const { data, error } = await auth.auth.signInWithOAuth({
        provider: "github",
        options: { redirectTo: `${origin}/api/callback`, skipBrowserRedirect: true },
      });
      if (error || !data.url) throw Error("Sign-in unavailable");
      const id = nonce();
      pending.set(id, { auth, expires: Date.now() + 300000 });
      return { id, url: data.url };
    },
    async finish(id: string, code: string) {
      const item = pending.get(id);
      pending.delete(id);
      if (!item || item.expires < Date.now() || !code) throw Error("Expired login");
      const { data, error } = await item.auth.auth.exchangeCodeForSession(code);
      if (error || !data.session || !data.user) throw Error("Invalid login");
      const token = nonce();
      sessions.set(token, {
        auth: item.auth,
        user: data.user.id,
        marker: nonce(),
        expires: Date.now() + Math.min(data.session.expires_in, 3300) * 1000,
      });
      return token;
    },
    async logout(id: string) {
      const session = sessions.get(id);
      sessions.delete(id);
      await session?.auth.auth.signOut({ scope: "local" });
    },
  };
}
