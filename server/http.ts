import { randomBytes } from "node:crypto";
import { createServer, type IncomingMessage } from "node:http";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";
import type { Submission } from "../domain/audit.ts";
import type { accounts } from "./accounts/auth.ts";
import type { Jobs } from "./audits/jobs.ts";
import type { Budget } from "./audits/budget.ts";

async function body(req: IncomingMessage) {
  let text = "";
  for await (const chunk of req) {
    text += chunk;
    if (text.length > 2048) throw Error("Body too large");
  }
  return JSON.parse(text);
}
const mime: Record<string, string> = {
  ".js": "text/javascript",
  ".css": "text/css",
  ".html": "text/html",
  ".woff2": "font/woff2",
  ".svg": "image/svg+xml",
};
export function app(
  origin: string,
  budget: Budget,
  jobs: Jobs,
  auth?: ReturnType<typeof accounts>,
) {
  return createServer({ requestTimeout: 10000, headersTimeout: 5000 }, async (req, res) => {
    const send = (status: number, data: unknown) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(data));
    };
    const redirect = (url: string) => {
      res.writeHead(303, { Location: url });
      res.end();
    };
    const cookie = (value: string, seconds: number) =>
      res.setHeader(
        "Set-Cookie",
        `lunaby=${value}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${seconds}${origin.startsWith("https:") ? "; Secure" : ""}`,
      );
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
    );
    if (req.headers.host !== new URL(origin).host) return send(403, "origin");
    const post = req.method === "POST";
    if (
      post &&
      (req.headers.origin !== origin || req.headers["content-type"] !== "application/json")
    )
      return send(403, "origin");
    if (!post && req.method !== "GET") return send(405, "method");
    try {
      const url = new URL(req.url ?? "/", origin);
      const path = url.pathname;
      if (!post && !path.startsWith("/api/")) {
        const file = path === "/" || path === "/es/" ? `${path}index.html` : path;
        const type = mime[extname(file)];
        if (
          !type ||
          !/^\/((?:es\/)?index\.html|[a-z-]+\.svg|(?:assets|samples)\/[\w.-]+)$/.test(file)
        )
          return send(404, "missing");
        const content = await readFile(`dist${file}`).catch(() => null);
        if (!content) return send(404, "missing");
        res.writeHead(200, { "Content-Type": type });
        return res.end(content);
      }
      const token = req.headers.cookie?.match(/(?:^|; *)lunaby=([a-f0-9]{64})/)?.[1] ?? "";
      const session = auth?.user(token);
      const user = session?.user;
      const guest = req.headers.cookie?.match(/(?:^|; *)visitor=([a-f0-9]{64})/)?.[1];
      const identity = guest ?? randomBytes(32).toString("hex");
      const owner = user ?? `guest:${identity}`;
      if (path === "/api/session" && !post)
        return send(200, { enabled: !!auth, signedIn: !!user, marker: session?.marker ?? "" });
      if (auth && path === "/api/login" && post) {
        if (!budget.allow("login", 20)) return send(429, "capacity");
        const login = await auth.login();
        cookie(login.id, 300);
        return send(200, { url: login.url });
      }
      if (auth && path === "/api/callback" && !post) {
        try {
          cookie(await auth.finish(token, url.searchParams.get("code") ?? ""), 3300);
          return redirect("/");
        } catch {
          cookie("", 0);
          return redirect("/?login=failed");
        }
      }
      // A stale tab must never switch identities or spend a guest slot silently.
      if ((req.headers["x-lunaby-session"] ?? "") !== (session?.marker ?? ""))
        return send(401, "login");
      if (auth && path === "/api/logout" && post) {
        cookie("", 0);
        await auth.logout(token);
        return send(200, true);
      }
      if (path === "/api/audits" && post) {
        if (!user && !guest)
          res.setHeader(
            "Set-Cookie",
            `visitor=${identity}; HttpOnly; SameSite=Strict; Path=/; Max-Age=1800`,
          );
        const ticket = jobs.submit(
          owner,
          (await body(req)) as Submission,
          user ?? budget.anonymous(req.socket.remoteAddress ?? "unknown"),
        );
        if (typeof ticket === "string") return send(ticket === "invalid" ? 400 : 429, ticket);
        return send(202, ticket);
      }
      if (post && path === "/api/cancel") {
        const { id } = await body(req);
        if (typeof id !== "string") return send(400, "invalid");
        return send(200, jobs.cancel(owner, id));
      }
      if (path.startsWith("/api/audits/") && !post) {
        const job = jobs.read(owner, path.slice(12));
        return job ? send(200, job) : send(404, "expired");
      }
      if (!user || !auth) return send(401, "login");
      if (!budget.allow("projects", 40)) return send(429, "capacity");
      if (path === "/api/history" && !post) {
        const before = url.searchParams.get("before");
        if (before && !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(before))
          return send(400, "invalid");
        return send(200, await auth.history(user, before || undefined));
      }
      if (path === "/api/track" && post) {
        const { id, rule, active } = await body(req);
        if (
          typeof id !== "string" ||
          !/^[-a-f0-9]{36}$/.test(id) ||
          typeof rule !== "string" ||
          typeof active !== "boolean" ||
          !(await auth.track(user, id, rule, active))
        )
          return send(400, "invalid");
        return send(200, true);
      }
      return send(404, "missing");
    } catch (error) {
      send(error instanceof SyntaxError ? 400 : 503, "unavailable");
    }
  });
}
