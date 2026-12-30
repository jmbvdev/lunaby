import type { Audit } from "../../domain/audit.ts";
import type { Language } from "../locales/useLocale.ts";
import { useLocale } from "../locales/useLocale.ts";
import type { useProjects } from "./useProjects.ts";
export function ProjectHistory({
  projects,
  select,
  language,
}: {
  projects: ReturnType<typeof useProjects>;
  select: (audit: Audit) => void;
  language: Language;
}) {
  const { history, more, busy } = projects;
  const t = useLocale();
  return (
    <details className="history">
      <summary>{t.history}</summary>
      <p>{history.audits.length ? t.recent : t.empty}</p>
      {[...new Set(history.audits.map((a) => a.url))].map((url) => (
        <div key={url}>
          <strong>{url}</strong>
          {history.audits
            .filter((a) => a.url === url)
            .map((a) => (
              <button type="button" key={a.id} onClick={() => select(a)}>
                {new Date(a.created).toLocaleString(language)} · {a.report.findings.length}{" "}
                {a.report.findings.length === 1 ? t.issue : t.issues}
              </button>
            ))}
          {history.tracked
            .filter((item) => item.url === url)
            .map((item) => (
              <code key={item.rule}>
                {t.tracked} · {item.rule}
              </code>
            ))}
        </div>
      ))}
      {history.next && (
        <button type="button" className="outline" disabled={busy} onClick={more}>
          {t.more}
        </button>
      )}
    </details>
  );
}
