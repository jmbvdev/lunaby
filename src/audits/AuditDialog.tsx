import type { Account } from "../accounts/useSession.ts";
import { useLocale } from "../locales/useLocale.ts";
import { demo, repo } from "../landing/config.ts";
import type { AuditState } from "./useAudit.ts";
export function AuditDialog({ audit, account }: { audit: AuditState; account: Account }) {
  const { dialog, loading, start, current } = audit;
  const { session, error, auth } = account;
  const t = useLocale();
  return (
    <dialog ref={dialog} aria-labelledby="dialog-title" onClose={audit.onClose}>
      <div className="bar">
        <h2 id="dialog-title">{demo ? t.local : t.run}</h2>
        <button type="button" onClick={() => dialog.current?.close()} aria-label={t.close}>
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
            key={current?.id ?? "new"}
            defaultValue={current?.url ?? ""}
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
          <div role="status">{loading && t.background}</div>
          {loading && audit.ticket && (
            <button type="button" className="outline" onClick={audit.cancel}>
              {t.cancel}
            </button>
          )}
          {audit.dialogOpen && error && (
            <div role="alert">
              {t[error]}{" "}
              <button type="button" onClick={() => audit.select()}>
                {t.demo}
              </button>
            </div>
          )}
          {error === "register" && session.enabled && (
            <button type="button" onClick={auth}>
              {t.signIn}
            </button>
          )}
        </form>
      )}
    </dialog>
  );
}
