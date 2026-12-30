import { useCallback, useEffect, useState } from "react";
import type { Session } from "../../domain/audit.ts";
import { api } from "../audits/api.ts";

const guest: Session = { enabled: false, signedIn: false, marker: "" };
const errors = [
  "invalid",
  "daily",
  "register",
  "busy",
  "capacity",
  "failed",
  "login",
  "cancelled",
] as const;
export type Problem = (typeof errors)[number] | "unavailable";
export function useSession(demo: boolean) {
  const [session, setSession] = useState(guest);
  const [ready, setReady] = useState(demo);
  const [error, setError] = useState<Problem | null>(null);
  const fail = useCallback((error: unknown) => {
    const code = errors.find((key) => error instanceof Error && key === error.message);
    if (code === "login") setSession({ ...guest, enabled: true });
    setError(code ?? "unavailable");
  }, []);
  useEffect(() => {
    if (demo) return;
    const controller = new AbortController();
    api<Session>("session", undefined, "", controller.signal)
      .then((info) => {
        if (controller.signal.aborted) return;
        setSession(info);
        setReady(true);
        if (location.search === "?login=failed") setError("login");
      })
      .catch((e) => {
        if (!controller.signal.aborted) fail(e);
      });
    return () => controller.abort();
  }, [demo, fail]);
  async function auth() {
    try {
      if (session.signedIn) {
        await api("logout", {}, session.marker);
        location.replace("/");
      } else location.assign((await api<{ url: string }>("login", {})).url);
    } catch (e) {
      fail(e);
    }
  }
  return { session, ready, error, setError, fail, auth };
}
export type Account = ReturnType<typeof useSession>;
