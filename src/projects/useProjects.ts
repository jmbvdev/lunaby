import { useEffect, useRef, useState } from "react";
import type { Audit, History } from "../../domain/audit.ts";
import { api } from "../audits/api.ts";

const empty: History = { audits: [], tracked: [] };
export function useProjects(marker: string, fail: (e: unknown) => void) {
  const [history, setHistory] = useState(empty);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  useEffect(() => {
    if (!marker) return;
    const controller = new AbortController();
    api<History>("history", undefined, marker, controller.signal)
      .then((page) => {
        if (!controller.signal.aborted)
          setHistory((current) => ({ ...page, audits: merge(current.audits, page.audits) }));
      })
      .catch((e) => {
        if (!controller.signal.aborted) fail(e);
      });
    return () => controller.abort();
  }, [marker, fail]);
  function record(audit: Audit) {
    if (marker) setHistory((current) => ({ ...current, audits: merge([audit], current.audits) }));
  }
  async function update(operation: () => Promise<void>) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    try {
      await operation();
    } catch (e) {
      fail(e);
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  const more = () =>
    update(async () => {
      if (!history.next) return;
      const page = await api<History>(`history?before=${history.next}`, undefined, marker);
      setHistory((old) => ({
        next: page.next,
        audits: merge(old.audits, page.audits),
        tracked: [
          ...old.tracked,
          ...page.tracked.filter(
            (row) => !old.tracked.some((item) => item.rule === row.rule && item.url === row.url),
          ),
        ],
      }));
    });
  function toggle(audit: Audit, rule: string) {
    return update(async () => {
      const url = audit.url;
      const matches = (item: History["tracked"][number]) => item.url === url && item.rule === rule;
      const active = !history.tracked.some(matches);
      await api("track", { id: audit.id, rule, active }, marker);
      setHistory((old) => ({
        ...old,
        tracked: active
          ? [...old.tracked, { url, rule }]
          : old.tracked.filter((item) => !matches(item)),
      }));
    });
  }
  return { history, busy, record, more, toggle };
}
function merge(first: Audit[], second: Audit[]) {
  return [...new Map([...first, ...second].map((a) => [a.id, a])).values()].sort(
    (a, b) => b.created.localeCompare(a.created) || b.id.localeCompare(a.id),
  );
}
