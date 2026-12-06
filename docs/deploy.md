# Deploying Zuihitsu

Three pieces (ADR 0003):

| Piece | Platform | Config in repo |
| --- | --- | --- |
| Web app (`web/`) | Vercel | `web/vercel.json` |
| Grading service (`grading/`) | Fly.io | `grading/Dockerfile`, `grading/fly.toml` |
| Postgres | Neon (any managed Postgres with SSL works) | none |

Secrets live only in each platform's secret storage. Nothing secret is in the repo.

## How the pieces connect

- **Migrations run on every Vercel build.** `web/vercel.json` sets the build command to `pnpm db:migrate && pnpm db:import-openjlpt && pnpm build`: migrations, then the (idempotent) import of the vendored OpenJLPT snapshot. Both run against that environment's `DATABASE_URL`, and a failed migration or import fails the deploy. Migrations must be additive: the old deployment keeps serving until the new one is promoted.
- **Only the web app can call the grading service.** Both sides share `GRADING_SHARED_SECRET`. The web app sends `Authorization: Bearer <secret>` and the grading service answers `401` to any `/grade` call without it. It refuses to start if the secret is unset. `/health` stays open for Fly's health check, and FastAPI's `/docs` and `/openapi.json` are switched off.
- **Submit can take about 4 minutes.** Grading is up to two LLM calls of 120 s each (one retry), and the web app's grading client waits up to 300 s. `/prompt` (whose Server Action submits) sets `export const maxDuration = 300` in `web/src/app/prompt/page.tsx`. On Vercel that needs Fluid compute (on by default for new projects; Hobby allows up to 300 s, Pro up to 800 s). If the plan's limit is lower, the function is cut off first and the Learner sees a generic failure, while the reserved grading is held for 15 minutes (`RESERVATION_MS` in `web/src/lib/daily-limit.ts`) and then stops counting.
- **SSL to Postgres** comes from the connection string. Use `?sslmode=verify-full` (Neon's certificates are publicly trusted). `sslmode=require` also works, but node-postgres prints a deprecation warning for it.

## Environment variables

### Vercel (project root directory `web`)

Set these for **Production** (and for **Preview** too if you use preview deploys, ideally with a separate database such as a Neon branch, because previews also run migrations).

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Neon connection string, e.g. `postgresql://user:pass@ep-xxx.us-east-1.aws.neon.tech/neondb?sslmode=verify-full` |
| `BETTER_AUTH_URL` | The public URL of the app, e.g. `https://zuihitsu.vercel.app` (no trailing slash) |
| `BETTER_AUTH_SECRET` | Random, at least 32 chars: `openssl rand -base64 32` |
| `GRADING_SERVICE_URL` | `https://<fly-app>.fly.dev` |
| `GRADING_SHARED_SECRET` | Random: `openssl rand -hex 32`. Must equal the Fly secret of the same name. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD` | Your email provider's SMTP settings. For example, Resend uses `smtp.resend.com`, `465`, `true`, `resend`, and an API key. |
| `MAIL_FROM` | e.g. `Zuihitsu <no-reply@your-verified-domain>` (the domain must be verified with the email provider) |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Optional. Without them the Google button is hidden. Redirect URI: `<BETTER_AUTH_URL>/api/auth/callback/google` (see `docs/agents/dev-notes.md`). |
| `ADMIN_EMAILS` | The admin allow-list: comma-separated emails (case-insensitive) that can open `/admin` (Reports, daily grading limit), e.g. `you@example.com`. Sign in with one of them by magic link or Google. Unset means nobody can. Changing it needs a redeploy. |

### Fly.io (app from `grading/fly.toml`)

| Variable | Where | Value |
| --- | --- | --- |
| `GRADING_SHARED_SECRET` | `fly secrets` | Same value as on Vercel |
| `ANTHROPIC_API_KEY` | `fly secrets` | Anthropic API key |
| `GRADING_LLM_MODEL` | `[env]` in `fly.toml` | Claude model id. **Confirm it** against Anthropic's current model list before going live. The default `claude-sonnet-5-5` is unverified. |

Leave `ANTHROPIC_BASE_URL` unset in production. It exists only to point at the E2E stub.

## First deploy

Prerequisites: accounts on Vercel, Fly.io (`fly` CLI, `fly auth login`), Neon, an Anthropic API key, and an SMTP provider with a verified sender domain.

1. **Database.** Create a Neon project (region `us-east-1`, near Vercel's `iad1`) and copy its connection string. Change `sslmode=require` to `sslmode=verify-full`.
2. **Grading service.** From `grading/`:
   ```sh
   fly apps create <fly-app>          # then set `app = "<fly-app>"` in fly.toml if it differs
   fly secrets set GRADING_SHARED_SECRET=<secret> ANTHROPIC_API_KEY=<key> --stage
   fly deploy
   curl https://<fly-app>.fly.dev/health                     # {"ok":true}
   curl -X POST https://<fly-app>.fly.dev/grade -i | head -1  # HTTP/2 401
   ```
3. **Web app.** In Vercel, import the GitHub repo and set **Root Directory** to `web` (it uses the root `pnpm-lock.yaml`). Add the variables above, then deploy. The build log should show the migrations (`applied 0001_essays.sql` on the first deploy).
4. **Google (optional).** Add the production redirect URI to the OAuth client.
5. Run the **smoke check** below.

## Later deploys

- Web: push to the production branch. Vercel migrates, then builds.
- Grading: `cd grading && fly deploy`. Rotating the shared secret means setting it on both sides: Fly first (`fly secrets set`), then Vercel and a redeploy. Grading fails until both sides match.

## Production smoke check

On the production URL, in a private window:

1. Sign in by magic link. The email arrives from `MAIL_FROM`, and the link signs you in.
2. Choose a Learner Level.
3. Write an Essay on the Prompt within the length range, using some Target Items, and submit it.
4. See a Grade. The Target Items show Satisfied, Attempted or Missing as judged by the real Claude model: `fly logs` shows `POST /grade ... 200`, and Anthropic's console shows the request.
5. Signed in with an `ADMIN_EMAILS` address, `/admin` shows Reports and the daily grading limit. Signed in with any other address, it's a 404.

If grading fails: `fly logs` shows `401` when the shared secrets differ, and `502` when the Anthropic call failed (bad key or wrong model id).
