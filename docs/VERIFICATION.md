# Verification — 1 December 2026

No deployment or Git commit was made. Tests and browser checks used mock AI.
The existing development API and database were left running; browser checks
used a separate API on port 4010 and the disposable chatbot_test database.

| Scope | Command / check | Result |
|---|---|---|
| Server | `npm run typecheck && npm run lint && npm run format:check && npm test` | Passed: 7 files, 53 tests |
| Docker | `docker build -f apps/server/Dockerfile -t ai-support-chatbot:local-check .` | Passed; includes widget.js |
| Server build | `npm run build` | Passed |
| Admin | `npm run typecheck && npm run build` | Passed |
| Widget | `npm run typecheck && npm run build` | Passed: one IIFE, 5.16 KB / 2.44 KB gzip |
| Demo seed | `npm run db:seed:demo`, twice with AI_PROVIDER=mock and EMBEDDING_PROVIDER=mock against chatbot_test | Passed: exactly four documents after repeat |
| Browser | Grounded answer with Acme Shipping source | Passed |
| Browser | Handoff form and success confirmation | Passed |
| Mailpit | Visitor email, note, full transcript, Reply-To, HTML | Passed |
| Isolation | Conflicting host button CSS (`!important`) | Passed: widget retained purple button and 16px text |
| Continuity | Reload then submit another message | Passed: one conversation, six messages in database |
| Network failure | Stop temporary API and send | Passed: error shown, draft restored, send re-enabled |
| Keyboard | Opening panel focuses message field | Passed |
| Mobile | Attempted 390px browser viewport | Inconclusive: browser reported 663px; sub-480px layout still needs device verification |

The CI badge uses OWNER/REPOSITORY placeholders because no Git remote is
configured. Replace these after publishing. GitHub-hosted CI has not run here.

`npm audit --json` reported four high findings in the Prisma 6 CLI chain
(@prisma/config, deepmerge-ts, effect, prisma). The server has since moved to
Prisma 7 with the `pg` driver adapter. Prisma 7.10.1 still pins `effect@3.20.0`,
so `apps/server/package.json` overrides it to the patched 3.22.x line;
`npm audit --omit=dev` now reports no vulnerabilities. Remove the override once
Prisma ships a fixed `@prisma/config`.

Optional SSE streaming and additional AI providers were not implemented.

## Files changed by this work

- Handoff backend: `apps/server/src/lib/mailer.ts`,
  `apps/server/src/modules/chat/handoff.service.ts`,
  `apps/server/src/modules/chat/widget.routes.ts`,
  `apps/server/src/modules/admin/admin.routes.ts`,
  `apps/server/src/modules/admin/admin.service.ts`.
- Handoff admin: `apps/admin/src/pages/HandoffsPage.tsx`,
  `apps/admin/src/App.tsx`, `apps/admin/src/components/Layout.tsx`,
  `apps/admin/src/lib/types.ts`. Conversations already had its handoff badge.
- Widget: `apps/widget/src/widget.ts`, `apps/widget/vite.config.ts`,
  `apps/widget/tsconfig.json`, `apps/widget/package.json`,
  `apps/widget/package-lock.json`, `apps/widget/demo.html`,
  `apps/widget/README.md`, `apps/server/src/app.ts`.
- Checks: `apps/server/tests/handoffs.test.ts`,
  `apps/server/tests/admin.test.ts`, `apps/server/eslint.config.js`,
  `apps/server/.prettierignore`, `apps/server/tsconfig.json`.
- Build/dependencies: `apps/server/package.json`,
  `apps/server/package-lock.json`, `apps/server/Dockerfile`,
  `docker-compose.yml`, `.dockerignore`, `.gitignore`.
- CI: `.github/workflows/ci.yml`.
- Demo/deployment: `apps/server/prisma/seed-demo.ts`,
  `apps/admin/vercel.json`, `apps/admin/public/_redirects`,
  `docs/DEPLOYMENT.md`, `README.md`, `docs/ROADMAP.md`, this verification report.

No schema change was needed: the existing HandoffRequest model already holds
all required fields. No applied migration was edited.
