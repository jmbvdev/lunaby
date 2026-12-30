import { compare, type Report } from "../../domain/audit.ts";
import { useLocale } from "../locales/useLocale.ts";

export function Comparison({
  previous,
  report,
  sample,
}: {
  previous: Report;
  report: Report;
  sample: boolean;
}) {
  const t = useLocale();
  const diff = compare(previous, report);
  return (
    <section className="diff" role="status">
      <strong>{t.compare}</strong>
      <ul>
        {(
          [
            [t.cleared, diff.cleared],
            [t.newIssues, diff.added],
            [t.still, diff.recurring],
          ] as const
        ).map(([label, ids]) => (
          <li key={String(label)}>
            {label} <b>{ids.length}</b>
          </li>
        ))}
      </ul>
      {diff.cleared.concat(diff.added).map((rule) => (
        <div key={rule}>
          {diff.cleared.includes(rule) ? "−" : "+"} <code>{rule}</code>
        </div>
      ))}
      {sample && (
        <pre>
          <code>+ aria-label="View cart"</code>
        </pre>
      )}
      {diff.changes.length > 0 && (
        <>
          <h4>{t.changed}</h4>
          {diff.changes.map((change) => (
            <div key={change.rule}>
              <code>{change.rule}</code> · {t.affected} {change.before} → {change.after}
              {change.removed !== null && (
                <div>
                  {t.removedPositions} {change.removed} · {t.addedPositions} {change.added}
                </div>
              )}
            </div>
          ))}
          <p>{t.positionNote}</p>
        </>
      )}
    </section>
  );
}
