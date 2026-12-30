import { useEffect, useRef, useState } from "react";
import type { Audit } from "../../domain/audit.ts";
import { scan, api } from "./api.ts";
import type { Account } from "../accounts/useSession.ts";

export function useAudit(account: Account, record: (audit: Audit) => void) {
  const [current, show] = useState<Audit>();
  const [last, setLast] = useState<Audit>();
  const [cached, setCached] = useState(false);
  const [stage, setStage] = useState(0);
  const [ticket, setTicket] = useState("");
  const [loading, setLoading] = useState(false);
  const [minimized, minimize] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const report = useRef<HTMLElement>(null);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  function focusReport() {
    dialog.current?.close();
    requestAnimationFrame(() => {
      report.current?.focus({ preventScroll: true });
      report.current?.scrollIntoView();
    });
  }
  function select(audit?: Audit) {
    show(audit);
    setLast(undefined);
    setCached(false);
    setStage(0);
    account.setError(null);
    focusReport();
  }
  function open() {
    account.setError(null);
    if (!loading) dialog.current?.querySelector("form")?.reset();
    minimize(false);
    dialog.current?.showModal();
    setDialogOpen(true);
  }
  async function cancel() {
    if (!ticket) return;
    try {
      await api("cancel", { id: ticket }, account.session.marker);
    } catch (error) {
      account.fail(error);
    }
  }
  async function start(form: HTMLFormElement) {
    if (request.current || !account.ready) return;
    const url = String(new FormData(form).get("url"));
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    account.setError(null);
    try {
      const result = await scan(
        { url, authorized: true, fresh: !!current },
        account.session.marker,
        controller.signal,
        setTicket,
      );
      if (controller.signal.aborted) return;
      setLast(
        current?.url === result.audit.url && current.id !== result.audit.id ? current : undefined,
      );
      show(result.audit);
      setCached(result.cached);
      record(result.audit);
      if (dialog.current?.open) focusReport();
    } catch (e) {
      if (!controller.signal.aborted) account.fail(e);
    } finally {
      request.current = null;
      setTicket("");
      setLoading(false);
    }
  }
  return {
    current,
    last,
    cached,
    stage,
    setStage,
    loading,
    ticket,
    cancel,
    minimized,
    dialogOpen,
    onClose() {
      setDialogOpen(false);
      minimize(loading);
    },
    dialog,
    report,
    focusReport,
    open,
    start,
    select,
  };
}
export type AuditState = ReturnType<typeof useAudit>;
