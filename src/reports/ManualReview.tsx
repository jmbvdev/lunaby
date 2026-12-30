import type { Finding } from "../../domain/audit.ts";
import { useLocale } from "../locales/useLocale.ts";

export function ManualReview({ items }: { items: Finding[] }) {
  const t = useLocale();
  return (
    <section className="manual">
      <h3>{t.manualTitle}</h3>
      <p>{t.manualIntro}</p>
      {items.map((f) => {
        const name = t.manualNames[f.rule as keyof typeof t.manualNames];
        const instruction =
          f.rule === "label-content-name-mismatch"
            ? t.manualCart
            : f.rule === "color-contrast"
              ? t.manualContrast
              : t.manualDefault;
        return (
          <details key={f.rule}>
            <summary>
              {name ?? f.rule} · {f.count}
            </summary>
            <p>{instruction}</p>
            <code>{f.rule}</code>
            {f.elements.map((e) => (
              <div key={e.selector}>
                <pre>
                  <code>
                    {e.selector}
                    {"\n"}
                    {e.html}
                  </code>
                </pre>
                <details>
                  <summary>{t.details}</summary>
                  <p lang="en">{e.reason}</p>
                </details>
              </div>
            ))}
            <a href={f.help} target="_blank" rel="noreferrer">
              {t.docs} ↗
            </a>
          </details>
        );
      })}
    </section>
  );
}
