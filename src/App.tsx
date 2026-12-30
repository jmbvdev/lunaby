import { useState, useEffect } from "react";
import type { Report as Data } from "../domain/audit.ts";
import { useSession, type Account } from "./accounts/useSession.ts";
import { useAudit } from "./audits/useAudit.ts";
import { AuditDialog } from "./audits/AuditDialog.tsx";
import { useProjects } from "./projects/useProjects.ts";
import { ProjectHistory } from "./projects/ProjectHistory.tsx";
import { Header } from "./landing/Header.tsx";
import { demo, repo, appRoot, syncLocation } from "./landing/config.ts";
import { Hero, HowItWorks } from "./landing/Hero.tsx";
import { useLocale, type Language } from "./locales/useLocale.ts";
import before from "./demo/before.json";
import after from "./demo/after.json";
import { initialLanguage, Locale, messages } from "./locales/useLocale.ts";
import { Report } from "./reports/Report.tsx";
const samples = [before, after] as Data[];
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
  useEffect(() => {
    document.documentElement.lang = language;
    document.title = t.meta;
    syncLocation(language, t.meta, t.description);
    document.querySelector('meta[name="description"]')?.setAttribute("content", t.description);
    try {
      localStorage.setItem("language", language);
    } catch {}
  }, [language, t]);
  const account = useSession(demo);
  return (
    <Locale.Provider value={t}>
      <Header
        account={account}
        light={light}
        setLight={setLight}
        language={language}
        setLanguage={setLanguage}
      />
      <Workspace key={account.session.marker} account={account} language={language} />
      <footer className="wrap">
        Lunaby <a href={repo}>GitHub ↗</a>
      </footer>
    </Locale.Provider>
  );
}

function Workspace({ account, language }: { account: Account; language: Language }) {
  const t = useLocale();
  const { session, error } = account;
  const projects = useProjects(session.marker, account.fail);
  const { history } = projects;
  const audit = useAudit(account, projects.record);
  const { current, last, stage, setStage, cached, open, focusReport, report } = audit;
  const reset = () => audit.select();
  const previous = current
    ? (history.audits.find((a) => a.url === current.url && a.created < current.created) ?? last)
        ?.report
    : stage
      ? samples[0]
      : undefined;
  return (
    <>
      <main className="wrap">
        {!audit.dialogOpen && error && (
          <div role="alert">
            {t[error]}{" "}
            {!account.ready && (
              <button type="button" onClick={() => location.reload()}>
                {t.retry}
              </button>
            )}
            <button type="button" onClick={reset}>
              {t.demo}
            </button>
          </div>
        )}
        <Hero reset={reset} open={open} ready={account.ready} />
        {audit.minimized && (
          <div className="notice" role="status">
            {audit.loading ? (
              t.working
            ) : !error && current ? (
              <button type="button" onClick={focusReport}>
                {t.viewResult}
              </button>
            ) : null}
          </div>
        )}
        {session.signedIn && (
          <ProjectHistory projects={projects} select={audit.select} language={language} />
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
                href={new URL(stage ? "samples/after.html" : "samples/before.html", appRoot).href}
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
            toggle={
              session.signedIn && current ? (rule) => projects.toggle(current, rule) : undefined
            }
            tracking={history.tracked
              .filter((item) => item.url === current?.url)
              .map((item) => item.rule)}
          />
        </section>
        <HowItWorks />
      </main>
      <AuditDialog audit={audit} account={account} />
    </>
  );
}
