import { useLocale } from "../locales/useLocale.ts";
import { demo } from "./config.ts";
export function Hero({
  reset,
  open,
  ready,
}: {
  ready: boolean;
  reset: () => void;
  open: () => void;
}) {
  const t = useLocale();
  return (
    <section className="hero">
      <div className="sky" aria-hidden="true">
        <div className="horizon" />
      </div>
      <div>
        <h1>
          {t.hero}
          <br />
          {t.made} {t.clear}
        </h1>
        <p>{t.intro}</p>
        <div className="actions">
          <button type="button" className="primary" disabled={!ready} onClick={demo ? reset : open}>
            {demo ? t.demo : ready ? t.run : t.waiting}{" "}
            <span aria-hidden="true">{demo ? "↓" : "↗"}</span>
          </button>
          <button type="button" className="outline" onClick={demo ? open : reset}>
            {demo ? t.local : t.demo} <span aria-hidden="true">{demo ? "↗" : "↓"}</span>
          </button>
        </div>
      </div>
    </section>
  );
}
export function HowItWorks() {
  const t = useLocale();
  return (
    <section id="how">
      <h2>{t.how}</h2>
      <div>
        {[
          [t.howOne, t.one],
          [t.howTwo, t.two],
          [t.howThree, t.three],
        ].map(([heading, text], i) => (
          <article key={heading}>
            <b>0{i + 1}</b>
            <h3>{heading}</h3>
            <p>{text}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
