# Demo deployment

Use demo data only. Free plans have quotas, sleep and cold starts; they are not
an availability promise. No deployment is performed by these instructions.

## Neon database

Create a free Neon project (PostgreSQL 17). Copy its direct connection string
with `sslmode=require` into `DATABASE_URL`; keep credentials out of Git. In the
SQL editor run `CREATE EXTENSION IF NOT EXISTS vector;` (the initial migration
also enables it). See [Neon's pgvector guide](https://neon.com/docs/extensions/pgvector).

## Render API

**Quickest:** Render → **New → Blueprint** → select this repository. It reads
[`render.yaml`](../render.yaml) and only asks for `DATABASE_URL`,
`CORS_ORIGINS` and `GEMINI_API_KEY`; a `JWT_SECRET` is generated for you.

**Manually:** Connect this repository as a Docker web service, select Free, set Dockerfile
path to `apps/server/Dockerfile`, and leave the build context at the repository
root. The image builds the widget and server. Its start command runs
`prisma migrate deploy` before the server. Set health check to `/health/ready`.
[Free services sleep after 15 minutes](https://render.com/docs/free), so open the
API before giving a demo and allow time for it to wake.

Set these environment variables in Render's dashboard:

| Variable | Value |
|---|---|
| NODE_ENV | production |
| PORT | 4000 (or Render's assigned port) |
| LOG_LEVEL | info |
| DATABASE_URL | Neon direct connection URL with TLS |
| JWT_SECRET | Fresh output of `openssl rand -base64 48`; never the sample secret |
| JWT_EXPIRES_IN | 7d |
| CORS_ORIGINS | Exact HTTPS admin origin, no trailing slash; comma separate additional origins |
| AI_PROVIDER | gemini (or mock for an offline demo) |
| EMBEDDING_PROVIDER | gemini (or mock, consistently with your ingested documents) |
| GEMINI_API_KEY | Your own key when using Gemini |
| GEMINI_MODEL | gemini-3.5-flash-lite, or a model available to your account |
| GEMINI_EMBEDDING_MODEL | gemini-embedding-001; must output 768 dimensions |
| RAG_TOP_K | 5 |
| RAG_MIN_SIMILARITY | 0.35 (0.15 for mock) |
| SMTP_HOST | Your SMTP relay hostname |
| SMTP_PORT | Relay port; see free-plan limitation below |
| SMTP_USER / SMTP_PASS | Relay credentials; omit both for an unauthenticated local relay only |
| SMTP_FROM | Verified sender, e.g. `Acme Support <support@example.com>` |
| ANTHROPIC_API_KEY / CLAUDE_MODEL | Only with AI_PROVIDER=claude; Claude is paid |

Render Free [blocks outbound SMTP on ports 25, 465 and 587](https://render.com/articles/can-i-send-email-over-smtp-from-render).
The $0 app still records handoffs and displays them in the admin, but email needs
a relay supporting an allowed alternative port within its own free quota, or a
paid Render service. Check your relay's current plan before promising a fully
free email demo. Failed notifications are logged and `notifiedAt` remains null.
Local Mailpit verifies the full email flow without a paid provider.

Gemini free quotas vary by model and account. Use demo content only, check your
current quotas, and avoid automated traffic. Switching embedding providers
requires reprocessing documents. Do not expose real customer documents in a
public portfolio demo.

## Seed demo content

On a trusted local machine, install server dependencies and point DATABASE_URL
at the demo database using a temporary environment file. Set your configured
embedding provider and a fresh `SEED_ADMIN_PASSWORD` (and optionally
`SEED_ADMIN_EMAIL`). Run from apps/server:

```sh
npm ci
npx prisma generate
npx prisma migrate deploy
npm run db:seed:demo
```

This creates the demo account and four Acme Coffee Co. documents: FAQ, shipping,
returns and opening hours. Existing ready documents are skipped; failed documents
are retried. Runs are sequential to limit embedding traffic. Run only one seed
process at a time. Keep demo credentials private unless deliberately sharing a
public, disposable sandbox. Seed scripts require development dependencies and
are run locally, not in the pruned runtime image.

## Vercel or Netlify admin

Set project root/base directory to `apps/admin`, install with `npm ci`, build
with `npm run build`, and publish `dist`. Set `VITE_API_URL` to the Render HTTPS
origin **before building**. Vercel uses the included `vercel.json` SPA rewrite;
Netlify uses `public/_redirects`. Refresh `/conversations` to verify routing.
See [Vercel rewrites](https://vercel.com/docs/routing/rewrites).
Set CORS_ORIGINS on Render to this admin origin and redeploy the API.

In Settings & embed, copy the script tag to a website. It should point at
`https://API_HOST/widget.js` and use the same API host in `data-api`. The widget
is served with cross-origin resource policy and a one-hour cache. Test a chat,
an unanswered question, a handoff, and admin resolve/reopen before sharing.

## Production on AWS

Run the API container on ECS Fargate behind an ALB or on App Runner. Use RDS
PostgreSQL with [pgvector support](https://aws.amazon.com/about-aws/whats-new/2023/10/amazon-rds-postgresql-pgvector-hnsw-indexing/),
private networking and managed backups. Store secrets in Secrets Manager.
Publish the admin bundle and optionally widget.js through S3 + CloudFront;
configure SPA fallback, HTTPS, CORS and the widget's cross-origin headers.
Run migrations once per release before swapping traffic, and move background
ingestion/email retries to a durable queue for reliable production delivery.
