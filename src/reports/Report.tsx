import { Comparison } from "./Comparison.tsx";
import { ManualReview } from "./ManualReview.tsx";
import { useState } from "react";
import type { Finding, Report as Data } from "../../domain/audit.ts";
import { Advice } from "../assistant/Advice.tsx";
import { useLocale } from "../locales/useLocale.ts";

type Props = {
  report: Data;
  previous?: Data;
  sample: boolean;
  compareFix: () => void;
  tracking?: string[];
  toggle?: (rule: string) => void;
};
export function Report({ report, previous, sample, compareFix, tracking, toggle }: Props) {
  const t = useLocale();
  const [selected, select] = useState("");
  const finding = report.findings.find((f) => f.rule === selected) ?? report.findings[0];
  const guide = (f: Finding) =>
    Object.hasOwn(t.guide, f.rule) ? t.guide[f.rule as keyof typeof t.guide] : t.guide.other;
  const title = (f: Finding) =>
    guide(f)[0] || t.manualNames[f.rule as keyof typeof t.manualNames] || f.rule;
  const tracked = tracking?.includes(finding?.rule);
  return (
    <>
      {previous && <Comparison previous={previous} report={report} sample={sample} />}
      <div className="metrics">
        {[
          [report.findings.length === 1 ? t.issue : t.issues, report.findings.length],
          [report.passed === 1 ? t.onePass : t.passed, report.passed],
          [t.review, report.review],
        ].map(([label, count]) => (
          <div key={label}>
            <b>{count}</b>
            {label}
          </div>
        ))}
      </div>
      {!!report.manual?.length && <ManualReview items={report.manual} />}
      {finding ? (
        <div className="inspector">
          <div className="list">
            {report.findings.map((f) => (
              <button
                type="button"
                key={f.rule}
                aria-pressed={finding.rule === f.rule}
                onClick={() => select(f.rule)}
              >
                <span className={`pill ${f.impact}`}>{t[f.impact]}</span>
                <strong>{title(f)}</strong>
                <span aria-hidden="true">›</span>
              </button>
            ))}
          </div>
          <article key={finding.rule}>
            <div className="rule">
              <code>{finding.rule}</code>{" "}
              {finding.tags.map((tag) => (
                <span key={tag}>
                  WCAG {tag.slice(4, 6).split("").join(".")}.{tag.slice(6)}
                </span>
              ))}
              {toggle && (
                <button type="button" aria-pressed={tracked} onClick={() => toggle(finding.rule)}>
                  {tracked ? t.tracked : t.track}
                </button>
              )}
            </div>
            <h3>{title(finding)}</h3>
            <p>{guide(finding)[1]}</p>
            {!sample && finding.positions && <p>{t.limitedEvidence}</p>}
            <h4>
              {t.evidence} · {finding.elements.length}/{finding.count}
            </h4>
            {finding.elements.map((element, index) => (
              <div key={element.selector + String(index)}>
                <pre>
                  <code>
                    {element.selector}
                    {"\n"}
                    {element.html}
                  </code>
                </pre>
                <details>
                  <summary>{t.details}</summary>
                  <p lang="en">
                    {finding.title} · {element.reason}
                  </p>
                </details>
              </div>
            ))}
            <Advice
              guide={guide(finding)}
              compareFix={sample && finding.rule === "button-name" ? compareFix : undefined}
            />
            <a href={finding.help} target="_blank" rel="noreferrer">
              {t.docs} ↗
            </a>
          </article>
        </div>
      ) : (
        <p className="notice">{t.allClear}</p>
      )}
      <footer>
        axe-core {report.version} · {t.scope}
      </footer>
    </>
  );
}
