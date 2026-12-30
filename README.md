# Lunaby

Accessibility made clearer.

[Explore the bilingual demo](https://jmbvdev.github.io/lunaby/) · [Before](public/samples/before.html) · [After](public/samples/after.html)

Lunaby connects an axe-core rule to a piece of HTML, an explanation and a way to check a change. The public portfolio demo reads two checked-in reports. The local TypeScript server can scan authorized public HTTPS pages. Optional Supabase accounts add private project history.

## Two-minute walkthrough

1. **0:00–0:25** Open the demo and select Orbit Supply. The original scan has five failing rules. Open the critical button finding and inspect `#cart`. The cart icon is hidden from the accessibility tree.
2. **0:25–0:55** Ask “Who does this affect?” and “How can I test this?”. The on-device classifier chooses reviewed guidance for that finding. Compare it with the original axe evidence.
3. **0:55–1:25** Inspect the change to `<button id="cart" aria-label="View cart">`. The link below the snippet opens the second saved scan. Four rules remain. The change addresses the button name only. Open the manual review and compare the cart icon with its accessible name. An incomplete rule still needs a human decision.
4. **1:25–2:00** Reproduce the comparison with `npm run samples`. To test your own fix, run the local app, submit an authorized page, change the HTML on that site and select **Re-audit**. Use the keyboard and a screen reader to verify the interaction.

The demo requires no account, automation or inference to browse. Only submitting a question runs classification. The sample pages contain deliberate accessibility defects. Never use a clean report as a WCAG certificate.

## Setup

Use Node.js 24.14+ with npm and an installed Google Chrome that supports sandboxed Playwright sessions. The browser runs as a regular user. No model download, billing account or cloud service is required for local guest use.

```sh
npm ci
npm run build
npm start
```

Open [the local server](http://127.0.0.1:4173). The API and UI share that origin. Rebuild after UI edits. `npm run build:demo` replaces `dist` with the static experience. Run `npm run build` again to restore the scan form. The Vite dev server alone has no API.

## Optional accounts

Use a **new, dedicated Supabase Free project**. Leave billing and paid add-ons off. If Free is unavailable, skip this section. No secret belongs in a browser bundle, Git, screenshots or chat.

1. In Supabase, run [db/schema.sql](db/schema.sql) once in the SQL Editor. It creates a private schema, policies and a restricted login called `lunaby_api`. The project administrator is needed only for provisioning. Use an administrator connection and the interactive psql command `\password lunaby_api` to set a unique password. If you have no psql, the SQL Editor can instead run `alter role lunaby_api password 'REPLACE_WITH_RANDOM_PASSWORD';` in a private project. Be aware of SQL history. Never use the administrator password for the app.
2. Copy the project URL and **publishable** key from Connect / API Keys. Choose the shared **session pooler** connection, port 5432, replace the username prefix `postgres` with `lunaby_api` and keep the project reference suffix. Use the role password, URL-encoded. TLS certificate verification is required. Omit query parameters.
3. Enable GitHub under Authentication → Providers. Copy the exact callback URL. [Register a GitHub OAuth App](https://github.com/settings/applications/new) with homepage `http://127.0.0.1:4173` and that Supabase callback, normally `https://PROJECT_REF.supabase.co/auth/v1/callback`. Put the GitHub client ID and secret **only in Supabase**. Set Supabase Site URL to `http://127.0.0.1:4173` and allow `http://127.0.0.1:4173/api/callback` as a redirect. [Provider setup](https://supabase.com/docs/guides/auth/social-login/auth-github).
4. Copy [.env.example](.env.example) to `.env` locally and fill its three variables. Run `node --env-file=.env server/index.ts` after building. Never prefix these variables with `VITE_`. The app rejects partial configuration. No service-role key is needed.
5. Sign in, scan a permitted page, track a finding and sign out. A second account should see an empty history. Test the real redirect and role connection before relying on hosted auth. CI checks the database policies against ephemeral PostgreSQL with synthetic users.

OAuth uses PKCE with a single-use five-minute verifier. Credentials remain in the server process. The browser receives a random HttpOnly SameSite=Lax session cookie with a lifetime capped at 55 minutes. Restarting invalidates sessions. Loopback uses HTTP. Remote hosting requires HTTPS, Secure cookies, a verified origin and a separate deployment review.

## Architecture

```text
src/App.tsx → src/audits/api.ts → server/http.ts → server/audits/jobs.ts
       │                                │           ├─ budget.ts → SQLite
       ├─ reports → assistant           │           ├─ scanner → pinned HTTPS → inert DOM → Chrome → axe
       └─ demo/*.json                   └─ accounts └─ projects → PostgreSQL with RLS
domain/audit.ts → shared data types and rule comparison, no I/O
```

The React root owns locale and theme. Account changes remount the workspace to clear private state. Accounts, projects, audits, reports and landing features own their state and presentation. The server separates HTTP policy, admission, scanning and storage. The typed domain has no React, database or browser imports. Tests in `tests/` cross these boundaries using synthetic data.

The normalized URL identifies a project for its owner. Load older pages of eight reports to include earlier projects and comparisons. A tracked issue is keyed by owner, URL and rule ID. Comparison shows rule changes and affected element counts. For up to 100 nodes per rule, it also compares numeric DOM positions. Reordering elements can change their positions. Larger or legacy reports fall back to counts. The inspector shows up to five examples per rule, including incomplete checks when the report provides them.

## API

See [domain/audit.ts](domain/audit.ts) for `Submission`, `Ticket`, `Job`, `Audit`, `History` and `Report`. The client and server share these types. POST requests require a matching Origin and `application/json`. State-changing routes use server-side validation. Responses use JSON except redirects.

| Route | Request | Result |
| --- | --- | --- |
| GET /api/session | — | `{ enabled, signedIn, marker }` |
| POST /api/login | `{}` | GitHub authorization URL |
| GET /api/callback | one-time code and cookie | Redirect to local UI |
| POST /api/logout | `{}` | Invalidate local session |
| POST /api/audits | `{ url, authorized: true, fresh: boolean }` | 202 with `{ id, cached }` |
| GET /api/audits/:id | Matching owner cookie | Running, cancelled, failed or done with an audit |
| GET /api/history | Signed in, optional `?before=<id>` | Own audits, tracked rules and optional next cursor |
| POST /api/track | `{ id, rule, active }` | Update a finding from an owned audit |
| POST /api/cancel | `{ id }` | Whether the owner stopped a running audit before persistence |

Authenticated requests after sign-in must echo the session marker in `X-Lunaby-Session`. The HttpOnly cookie remains the credential. An expired or replaced session returns 401 before a new scan can consume guest capacity. Closing the dialog leaves the job running. Stopping a job keeps the reservation, interrupts fetching or closes the browser and prevents saving the result. DNS, parser and browser startup may finish before the stop takes effect.

Invalid input returns 400, unauthenticated access 401, wrong origin 403, missing jobs 404, limits 429 and unavailable dependencies 503. Jobs are asynchronous and in memory. Restarting loses running jobs and cache. Failed attempts consume capacity.

## Safety and scope

- Submit only non-sensitive pages you have permission to test. No crawling. Only standard HTTPS hostnames with public IPv4 addresses are accepted. Credentials, query strings, fragments, redirects, compressed responses and non-HTML responses are rejected. The resolved address is checked and pinned to the TLS request. One request carries no user cookies. The destination sees the server’s outgoing IP.
- Responses are capped at 384 KiB. DNS and HTTP timeouts are 3 and 6 seconds. A separate parsing worker has a 2-second timeout and a 64 MiB old-generation limit. The snapshot rejects over 2,500 nodes or depth 60. Scripts, frames, editable field values and external resources are removed or blocked. Button values and a restricted subset of SVG labels and geometry stay in the offline analysis. A fresh sandboxed Chrome context is offline with requests blocked. Browser launch and inspection have separate 10 and 15 second timeouts.
- axe runs A/AA tags through WCAG 2.2 at 1280 × 800. External CSS, JavaScript-rendered content, full SVG rendering, iframes, live interactions and assistive technology behavior are outside this snapshot. Stripping resources can change layout, visibility and contrast. Incomplete checks need manual review. Counts are rule counts.
- Never expose the loopback server through a tunnel. A public scanner would also need network egress enforcement, hard process limits, a verified trusted proxy and durable distributed admission. An authorization checkbox records the user's assertion in the request only. It cannot prove ownership.
- Guest reports are accessible for five minutes under a random visitor cookie. Expired cache entries are pruned on the next submission. The guest quota stores a keyed address digest, never the raw address. Local users share the loopback allowance. Member reports retain public URLs. Keep secrets out of URL paths. New scans store numeric selectors, structural HTML with masked attributes and axe rule descriptions. Only the trusted sample generator retains verbatim evidence. Earlier stored reports are unchanged. They remain in PostgreSQL until removed by the project owner. Deleting a Supabase user cascades to their reports and tracking records. No telemetry or page contents are sent to a model.
- The API role uses transaction-local owner context and RLS. Only server-verified session identities set it. Keep the connection string private. The role itself is trusted to set that context. Never distribute it. Back up the private schema and quota file before maintenance.

## Costs and admission

The single-node budget in `.data/budget.sqlite` uses `BEGIN IMMEDIATE` before outbound audit work. It allows two guest attempts per address over the lifetime of the installation, three per member per UTC day, ten total per UTC day and one active 60-second lease. Identical jobs coalesce. A five-minute cache is scoped to the visitor or account. Re-audit bypasses completed entries. Storage failures deny new work. Keep one persistent volume. Additional counters allow 20 login starts and 40 project requests per day, with a lifetime cap of 1,000 member reservations and a 96,000-byte serialized report limit. These limits control app traffic only. They cannot reserve upstream capacity for other clients.

| Service | Decision and published limits checked 2026-12-29 |
| --- | --- |
| [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) and [Actions](https://docs.github.com/en/billing/concepts/product-billing/github-actions) | Public noncommercial demo only. Standard public runners. 1 GB site limit and 100 GB monthly soft bandwidth limit. No auth or API hosted here. |
| [Supabase Free](https://supabase.com/pricing) | Optional. 500 MB database, 5 GB egress, 50,000 monthly active users, two active projects, possible pause after a week of inactivity. GitHub OAuth avoids reliance on [restricted default email](https://supabase.com/docs/guides/auth/auth-smtp). |
| [Browser Run](https://developers.cloudflare.com/browser-run/pricing/) and [Workers](https://developers.cloudflare.com/workers/platform/limits/) | Free tier has 10 browser minutes per day, three concurrent browsers and 10 ms Worker CPU per invocation. This Node, SQLite and local Chrome server requires a different runtime. No Cloudflare account or billing configured. |
| [Workers AI](https://developers.cloudflare.com/workers-ai/platform/pricing/) and [Chrome Prompt API](https://developer.chrome.com/docs/ai/prompt-api) | 10,000 free neurons per day on Workers AI. Chrome may require a separate model download and 22 GB free disk. Neither is required or contacted. |

Free plans can change. Recheck terms and quotas before connecting a provider. The deployed demo makes no inference or database requests to a third party.

## Assistance and evaluation

The small local multinomial naive Bayes model classifies a question into impact, fix or verification. It uses bilingual training phrases, additive smoothing and an abstention margin. Only the selected rule ID and validated topic select reviewed copy. Five sample rules have specific guidance. Other rules use general advice and the original axe reference. Raw evidence stays in English. Ambiguous or unknown vocabulary falls back to topic buttons. The classifier cannot add findings, execute instructions or generate patches. It does not understand arbitrary questions.

`tests/model.test.ts` checks matching locale structures, 60 held-out questions across both languages, leave-one-out cases, unsupported input and abstention. These fixtures are regression tests. They do not estimate real-world accuracy.

## Verification and release

- `npm run check` runs Biome, TypeScript, unit and integration tests and a production build.
- `npm run e2e` exercises the production UI with synthetic server responses. `npm run build:demo` followed by `npm run e2e -- --demo` verifies the static version. Isolated Chrome sessions cover keyboard navigation, locale and theme persistence, comparison, questions, dialogs, overflow, axe, console, CDP Issues and network failures. Screenshots stay in ignored `test-results/`.
- CI adds a fresh PostgreSQL 17 service. `CI_POSTGRES=1` is reserved for that disposable database. Do not point the schema test at persistent data.
- The workflow verifies PRs and publishes only `dist/` from the demo build on main. No server credentials are required by CI. Recovery uses a reviewed revert and a fresh green run. Keep the last working Pages deployment if checks fail. The static build emits a [Spanish page](https://jmbvdev.github.io/lunaby/es/), reciprocal language links and a sitemap. The sample fixtures are excluded from indexing.
