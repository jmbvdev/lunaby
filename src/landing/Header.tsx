import { useLocale, type Language } from "../locales/useLocale.ts";
import type { Account } from "../accounts/useSession.ts";
import { repo, appRoot } from "./config.ts";
export function Header({
  account,
  light,
  setLight,
  language,
  setLanguage,
}: {
  account: Account;
  light: boolean;
  setLight: (value: boolean) => void;
  language: Language;
  setLanguage: (value: Language) => void;
}) {
  const { session, auth } = account;
  const t = useLocale();
  return (
    <>
      <a className="skip" href="#report">
        {t.skip}
      </a>
      <header>
        <div className="wrap">
          <a href="#top" className="brand">
            <img src={new URL("moon.svg", appRoot).href} width="38" height="38" alt="" />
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
    </>
  );
}
