import { useEffect, useRef, useState } from "react";
import type { Audit, History, Report as Data } from "../domain/audit.ts";
import { api, scan } from "./audits/api.ts";
import before from "./demo/before.json";
import after from "./demo/after.json";
import { initialLanguage, Locale, messages } from "./locales/useLocale.ts";
import { Report } from "./reports/Report.tsx";

const repo = "https://github.com/jmbvdev/lunaby";
const demo = import.meta.env.MODE === "demo";
const samples = [before, after] as Data[];
const errors = ["invalid", "daily", "register", "busy", "capacity", "failed", "login"] as const;
const empty: History = { audits: [], tracked: [] };
export function App() {
  const [language, setLanguage] = useState(initialLanguage);
  const t = messages[language];
  const [light, setLight] = useState(() => {
    try {
      return localStorage.getItem("theme") === "light";
    } catch {
      return false;
    }
  });
  useEffect(() => {
    const theme = light ? "light" : "dark";
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem("theme", theme);
    } catch {}
  }, [light]);
  const [session, setSession] = useState({ enabled: false, signedIn: false });
  const [history, setHistory] = useState(empty);
  const [current, show] = useState<Audit>();
  const [last, setLast] = useState<Audit>();
  const [cached, setCached] = useState(false);
  const [stage, setStage] = useState(0);
  const [error, setError] = useState<(typeof errors)[number] | "unavailable" | null>(null);
  const [loading, setLoading] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const report = useRef<HTMLElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    document.documentElement.lang = language;
    document.title = t.meta;
    document.querySelector('meta[name="description"]')?.setAttribute("content", t.description);
    try {
      localStorage.setItem("language", language);
    } catch {}
  }, [language, t]);
  useEffect(() => {
    if (demo) return;
    api<typeof session>("session")
      .then((info) => {
        setSession(info);
        if (info.signedIn) return api<History>("history").then(setHistory);
        if (location.search === "?login=failed") setError("login");
      })
      .catch(() => setError("unavailable"));
  }, []);
  function focusReport() {
    dialog.current?.close();
    requestAnimationFrame(() => {
      report.current?.focus({ preventScroll: true });
      report.current?.scrollIntoView();
    });
  }
  function reset() {
    show(undefined);
    setStage(0);
    setError(null);
    focusReport();
  }
  function fail(e: unknown) {
    const code = errors.find((code) => e instanceof Error && code === e.message);
    setError(code ?? "unavailable");
    if (code === "login") {
      setSession({ enabled: true, signedIn: false });
      setHistory(empty);
      show(undefined);
      setLast(undefined);
    }
  }
  async function start(form: HTMLFormElement) {
    const url = String(new FormData(form).get("url"));
    setLoading(true);
    setError(null);
    try {
      const result = await scan({ url, authorized: true, fresh: !!current });
      setLast(
        current?.url === result.audit.url && current.id !== result.audit.id ? current : undefined,
      );
      show(result.audit);
      setCached(result.cached);
      if (session.signedIn)
        setHistory((old) => ({
          ...old,
          audits: [result.audit, ...old.audits.filter((a) => a.id !== result.audit.id)].slice(0, 8),
        }));
      focusReport();
    } catch (e) {
      fail(e);
    } finally {
      setLoading(false);
    }
  }
  async function auth() {
    try {
      if (session.signedIn) {
        await api("logout", {});
        location.replace("/");
      } else location.assign((await api<{ url: string }>("login", {})).url);
    } catch (e) {
      fail(e);
    }
  }
  async function toggle(rule: string) {
    if (!current) return;
    const url = current.url;
    const matches = (item: History["tracked"][number]) => item.url === url && item.rule === rule;
    const active = !history.tracked.some(matches);
    try {
      await api("track", { id: current.id, rule, active });
      setHistory((old) => ({
        ...old,
        tracked: active
          ? [...old.tracked, { url, rule }]
          : old.tracked.filter((item) => !matches(item)),
      }));
    } catch (e) {
      fail(e);
    }
  }
  const previous = current
    ? (history.audits.find((a) => a.url === current.url && a.created < current.created) ?? last)
        ?.report
    : stage
      ? samples[0]
      : undefined;
  function open() {
    setError(null);
    input.current?.form?.reset();
    if (input.current) input.current.value = current?.url ?? "";
    dialog.current?.showModal();
  }
  const alert = error && (
    <div role="alert">
      {t[error]}{" "}
      <button type="button" onClick={reset}>
        {t.demo}
      </button>
    </div>
  );
  return (
    <Locale.Provider value={t}>
      <a className="skip" href="#report">
        {t.skip}
      </a>
      <header>
        <div className="wrap">
          <a href="#top" className="brand">
            <img src="./moon.svg" width="38" height="38" alt="" />
            Lunaby
          </a>
          <nav>
            <a href="#how">{t.how}</a>
            <button
              type="button"
              className="theme"
              onClick={() => setLight(!light)}
              aria-label={light ? t.dark : t.light}
              title={light ? t.dark : t.light}
            >
              <svg
                width="21"
                height="21"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                aria-hidden="true"
              >
                {light ? (
                  <path d="M21 14A9 9 0 0 1 10 3a8 8 0 0 0 11 11Z" />
                ) : (
                  <>
                    <circle cx="12" cy="12" r="4" />
                    <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" />
                  </>
                )}
              </svg>
            </button>
            <fieldset className="switch" aria-label={t.language}>
              {(["en", "es"] as const).map((lang) => (
                <button
                  type="button"
                  key={lang}
                  lang={lang}
                  aria-pressed={lang === language}
                  onClick={() => setLanguage(lang)}
                >
                  {lang.toUpperCase()}
                </button>
              ))}
            </fieldset>
            {session.enabled ? (
              <button type="button" className="dark" onClick={auth}>
                {session.signedIn ? t.signOut : t.signIn}
              </button>
            ) : (
              <a className="github" href={repo} target="_blank" rel="noreferrer">
                GitHub ↗
              </a>
            )}
          </nav>
        </div>
      </header>
      <main className="wrap">
        {alert}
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
              <button type="button" className="primary" onClick={demo ? reset : open}>
                {demo ? t.demo : t.run} <span aria-hidden="true">{demo ? "↓" : "↗"}</span>
              </button>
              <button type="button" className="outline" onClick={demo ? open : reset}>
                {demo ? t.local : t.demo} <span aria-hidden="true">{demo ? "↗" : "↓"}</span>
              </button>
            </div>
          </div>
        </section>
        {session.signedIn && (
          <details className="history">
            <summary>{t.history}</summary>
            <p>{history.audits.length ? t.recent : t.empty}</p>
            {[...new Set(history.audits.map((a) => a.url))].map((url) => (
              <div key={url}>
                <strong>{url}</strong>
                {history.audits
                  .filter((a) => a.url === url)
                  .map((a) => (
                    <button
                      type="button"
                      key={a.id}
                      onClick={() => {
                        show(a);
                        setLast(undefined);
                        setCached(false);
                        focusReport();
                      }}
                    >
                      {new Date(a.created).toLocaleString(language)} · {a.report.findings.length}{" "}
                      {t.issues}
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
          </details>
        )}
        <section
          className="report"
          id="report"
          ref={report}
          tabIndex={-1}
          aria-labelledby="report-title"
        >
          <div className="bar">
            <div className="identity">
              <span className="site" aria-hidden="true">
                {current ? "◎" : "◒"}
              </span>
              <div>
                <small>{current ? t.report : t.sample}</small>
                <h2 id="report-title">{current?.url ?? "Orbit Supply"}</h2>
              </div>
            </div>
            {current ? (
              <div className="actions">
                <button type="button" className="primary" onClick={open}>
                  {t.repeat}
                </button>
                <button type="button" onClick={reset}>
                  {t.demo}
                </button>
              </div>
            ) : (
              <div className="switch">
                {[t.original, t.after].map((label, i) => (
                  <button
                    type="button"
                    key={label}
                    aria-pressed={stage === i}
                    onClick={() => setStage(i)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>
          {!current ? (
            <div className="note">
              {t.demoNote}{" "}
              <a
                href={stage ? "./samples/after.html" : "./samples/before.html"}
                target="_blank"
                rel="noreferrer"
              >
                {t.source} ↗
              </a>
            </div>
          ) : (
            <div className="note">
              {new Date(current.created).toLocaleString(language)} {cached && t.cached}
            </div>
          )}
          <Report
            key={current?.id ?? stage}
            report={current?.report ?? samples[stage]}
            previous={previous}
            sample={!current}
            compareFix={() => {
              setStage(1);
              focusReport();
            }}
            toggle={session.signedIn && current ? toggle : undefined}
            tracking={history.tracked
              .filter((item) => item.url === current?.url)
              .map((item) => item.rule)}
          />
        </section>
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
      </main>
      <footer className="wrap">
        Lunaby <a href={repo}>GitHub ↗</a>
      </footer>
      <dialog
        ref={dialog}
        aria-labelledby="dialog-title"
        onCancel={(e) => {
          if (loading) e.preventDefault();
        }}
      >
        <div className="bar">
          <h2 id="dialog-title">{demo ? t.local : t.run}</h2>
          <button
            type="button"
            disabled={loading}
            onClick={() => dialog.current?.close()}
            aria-label={t.close}
          >
            ×
          </button>
        </div>
        {demo ? (
          <>
            <p>{t.localNote}</p>
            <pre>
              <code>{`git clone ${repo}.git\ncd lunaby\nnpm ci\nnpm run build\nnpm start`}</code>
            </pre>
            <a href={`${repo}#setup`}>{t.setup} ↗</a>
          </>
        ) : (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void start(event.currentTarget);
            }}
          >
            <label htmlFor="url">{t.url}</label>
            <input
              ref={input}
              type="url"
              name="url"
              id="url"
              placeholder="https://example.org"
              maxLength={512}
              required
              disabled={loading}
            />
            <p>
              {t.policy} {session.signedIn ? t.member : t.guest}
            </p>
            <label className="consent">
              <input type="checkbox" name="permission" required disabled={loading} />
              {t.consent}
            </label>
            <button type="submit" className="primary" disabled={loading}>
              {loading ? t.working : t.run}
            </button>
            <div role="status">{loading && t.working}</div>
            {alert}
            {error === "register" && session.enabled && (
              <button type="button" onClick={auth}>
                {t.signIn}
              </button>
            )}
          </form>
        )}
      </dialog>
    </Locale.Provider>
  );
}
