# AI Customer Support Chatbot

[![CI](https://github.com/Prathameshgujjeti/ai-support-chatbot/actions/workflows/ci.yml/badge.svg)](https://github.com/Prathameshgujjeti/ai-support-chatbot/actions/workflows/ci.yml)

An AI support assistant that answers customer questions from a business's own
documents (PDFs, help articles, website pages), and hands the conversation to a
human by email when it can't answer.

Businesses upload their documents in an admin panel and add one script tag to
their website. Visitors get instant, accurate answers grounded in that
business's content, not generic AI guesses.

## 🚀 Live demo

**Try it: [prathamesh-ai-chatbot.vercel.app](https://prathamesh-ai-chatbot.vercel.app)**

1. Click **Try the live demo**: no sign-up, it opens a sample business ("Acme Coffee Co.") with its FAQ, shipping, returns and opening-hours documents already loaded.
2. Open **Try your bot** and ask, for example, *"Is shipping free?"* or *"Can I return an opened bag?"*. Answers come from the documents, with sources.
3. Ask something the documents don't cover (*"Do you sell espresso machines?"*) to see the human handoff, then check **Unanswered** and **Conversations**.

Want your own private workspace? Use **Create an account** instead, and upload your own FAQ or PDF.

API: [ai-support-chatbot-api.onrender.com](https://ai-support-chatbot-api.onrender.com/health/ready).
Runs on free tiers (Vercel, Render, Neon, Gemini): the API sleeps when idle, so the
first request can take ~50 seconds to wake up. Please don't upload confidential documents.

![Admin dashboard](docs/screenshots/dashboard.jpg)

| Try your bot | Knowledge base |
|---|---|
| ![The bot answering from documents and offering a human when it can't](docs/screenshots/playground.jpg) | ![Documents page with upload, paste and URL import](docs/screenshots/documents.jpg) |

---

## Features

| | Feature | Status |
|---|---|---|
| 📄 | Upload PDFs, text and web pages as the bot's knowledge | ✅ Done |
| 🔎 | Retrieval-augmented generation (RAG) with PostgreSQL + pgvector | ✅ Done |
| 🤖 | Grounded answers with sources; Gemini (free tier) or Claude | ✅ Done |
| 🔌 | Switch AI provider with one setting, no code changes | ✅ Done |
| 🛡️ | Prompt-injection rules, SSRF-safe URL import, per-business data isolation | ✅ Done |
| 🙋 | Human handoff with email notification when the bot can't answer | ✅ Done |
| 📊 | Admin panel: dashboard, documents, chat history, unanswered questions | ✅ Done |
| 🧪 | "Try your bot" playground for instant demos | ✅ Done |
| 💬 | Embeddable chat widget (one `<script>` tag) | ✅ Done |
| 🏢 | Multi-tenant: one deployment serves many businesses | ✅ Done |
| 🐳 | Docker Compose for local dev, ready for AWS | ✅ Done |

## Tech stack

| Layer | Technology |
|---|---|
| API server | Node.js 22, TypeScript (strict), Express 5, Zod |
| Database | PostgreSQL 17, pgvector (HNSW index), Prisma ORM |
| AI | Google Gemini (answers + embeddings, free tier) or Anthropic Claude (answers); pluggable |
| Admin panel | React 19, Vite, TypeScript, Tailwind CSS v4, React Router, TanStack Query |
| Widget | Framework-free TypeScript, Shadow DOM |
| Email | Nodemailer (SMTP); Mailpit locally |
| Quality | Vitest, Supertest, ESLint, Prettier |
| DevOps | Docker, Docker Compose, AWS (ECS / RDS) |

## How it works

```
Visitor asks a question
        │
        ▼
 Embed the question ──► Find the most similar document chunks (pgvector)
        │
        ▼
 The AI model answers using only those chunks
        │
        ├── Answered ──────────► reply with sources
        └── Can't answer ──────► flag question + offer a human → email the business
```

More detail, including the data model and design decisions, is in
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Project structure

```
.
├── apps/
│   ├── server/              # API: ingestion, RAG, chat, handoff
│   │   ├── prisma/          # Database schema and migrations
│   │   ├── src/
│   │   │   ├── config/      # Validated environment variables
│   │   │   ├── lib/         # Logger, Prisma client, error types
│   │   │   ├── middleware/  # Error handling, validation
│   │   │   ├── modules/     # Feature modules (health, auth, documents, chat…)
│   │   │   ├── app.ts       # Express app factory (used by tests)
│   │   │   └── index.ts     # Entry point with graceful shutdown
│   │   └── tests/
│   ├── admin/               # React admin panel
│   └── widget/              # Embeddable chat widget (Phase 7)
├── docs/
│   ├── ARCHITECTURE.md
│   └── ROADMAP.md
└── docker-compose.yml       # PostgreSQL + pgvector, Mailpit, API server
```

## Getting started

### Prerequisites

- Node.js 22+
- Docker Desktop

### 1. Start the database and email inbox

```bash
docker compose up -d db mailpit
```

PostgreSQL runs on `localhost:5433`, and the Mailpit inbox (catches all
outgoing email) is at http://localhost:8025.

### 2. Configure and run the API

```bash
cd apps/server
cp .env.example .env      # then add GEMINI_API_KEY (or set the AI providers to mock)
npm install
npm run db:generate       # generate the Prisma client into src/generated
npx prisma migrate deploy # create the tables
npm run db:seed           # optional: demo workspace + admin
npm run dev
```

The seed creates a demo admin you can log in with: `demo@example.com` /
`demo-password-123` (local development only).

The API runs at http://localhost:4000. Check it with:

```bash
curl http://localhost:4000/health/ready
# {"status":"ready","database":"ok"}
```

### 3. Run the admin panel

```bash
cd apps/admin
npm install
npm run dev
```

Open http://localhost:5173 and sign in with the demo account, or create a new
one. Add a document, then ask it questions on the **Try your bot** page.

### Or run the API in Docker

```bash
docker compose up --build
```

## Environment variables

All variables are validated at startup, and the server refuses to start with a
clear message if one is missing or invalid. See
[`apps/server/.env.example`](apps/server/.env.example) for the full list.

| Variable | Description |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string |
| `JWT_SECRET` | Secret for admin login tokens (32+ characters) |
| `AI_PROVIDER` | Who writes answers: `gemini` (default), `claude` or `mock` |
| `EMBEDDING_PROVIDER` | Who creates embeddings: `gemini` (default) or `mock` |
| `GEMINI_API_KEY` | Free key from [Google AI Studio](https://aistudio.google.com/apikey) |
| `ANTHROPIC_API_KEY` / `CLAUDE_MODEL` | Only for `AI_PROVIDER=claude` |
| `RAG_TOP_K` / `RAG_MIN_SIMILARITY` | How many chunks to retrieve, and how relevant they must be |
| `SMTP_*` | Email server for handoff notifications |

## Scripts (in `apps/server`)

| Command | What it does |
|---|---|
| `npm run dev` | Start with hot reload |
| `npm run build` / `npm start` | Compile to `dist/` and run it |
| `npm test` | Run the test suite (needs `docker compose up -d db`; uses a separate `chatbot_test` database) |
| `npm run db:seed:demo` | Seed the demo account and four realistic documents, safely repeatable |
| `npm run db:seed` | Create the demo workspace and admin |
| `npm run typecheck` | Type-check without emitting |
| `npm run lint` / `npm run format` | ESLint / Prettier |
| `npm run db:migrate` | Create and apply a new migration |
| `npm run db:studio` | Browse the database in Prisma Studio |

## API

| Method | Path | Description |
|---|---|---|
| `GET` | `/health` | Liveness check |
| `GET` | `/health/ready` | Readiness check (database reachable) |
| `POST` | `/api/auth/register` | Create a business workspace and its first admin |
| `POST` | `/api/auth/login` | Log in; returns a JWT |
| `GET` | `/api/auth/me` | The signed-in admin and workspace (`Authorization: Bearer <token>`) |
| `GET` | `/api/documents` | List documents and their processing status |
| `POST` | `/api/documents/upload` | Upload a PDF, .txt or .md file (multipart field `file`) |
| `POST` | `/api/documents/text` | Add pasted text `{ title, text }` |
| `POST` | `/api/documents/url` | Import a public web page `{ url }` |
| `POST` | `/api/documents/:id/reprocess` | Chunk and embed again |
| `DELETE` | `/api/documents/:id` | Delete a document |
| `GET` | `/api/widget/config` | Widget name and welcome message (`X-Widget-Key` header) |
| `POST` | `/api/widget/chat` | Ask a question `{ visitorId, conversationId?, message }` |
| `GET` | `/widget.js` | Embeddable widget bundle |
| `POST` | `/api/widget/handoff` | Request a human `{ visitorId, conversationId, email, note? }` |
| `GET` | `/api/admin/handoffs` | Open handoffs (`?includeResolved=true` for all) |
| `POST` | `/api/admin/handoffs/:id/resolve` | Resolve; `{ resolved: false }` reopens |
| `GET` | `/api/admin/stats` | Dashboard numbers |
| `GET` | `/api/admin/conversations` | Chat history (`?page=&pageSize=`) |
| `GET` | `/api/admin/conversations/:id` | One conversation with sources |
| `GET` | `/api/admin/unanswered` | Questions the bot couldn't answer |
| `POST` | `/api/admin/unanswered/:id/resolve` | Mark handled (`{ resolved: false }` reopens) |
| `GET` / `PATCH` | `/api/admin/workspace` | Business settings and widget key |

Admin routes need `Authorization: Bearer <token>`. Widget routes need the
business's public `X-Widget-Key` and can be called from any website.

Example:

```bash
curl -X POST http://localhost:4000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"demo@example.com","password":"demo-password-123"}'
```

Ask the bot a question:

```bash
curl -X POST http://localhost:4000/api/widget/chat \
  -H "Content-Type: application/json" \
  -H "X-Widget-Key: YOUR_WIDGET_KEY" \
  -d '{"visitorId":"visitor-123456","message":"What time do you open?"}'
```

```json
{
  "conversationId": "cmx4kncbq0005s14oms2qqwgb",
  "answer": "We open at 8 am and close at 9 pm every day.",
  "canAnswer": true,
  "sources": [{ "documentId": "cmx4kn9ey0001s14oc1e71027", "title": "Cafe FAQ" }],
  "suggestHandoff": false
}
```

Errors always use the same shape:

```json
{ "error": { "code": "NOT_FOUND", "message": "Document not found" } }
```

## Build and try the widget

```sh
cd apps/widget
npm ci
npm run typecheck && npm run build
mkdir -p ../server/public
cp dist/widget.js ../server/public/widget.js
```

Start the API, replace `REPLACE_WITH_WIDGET_KEY` in `apps/widget/demo.html`
with the key from Settings, then serve the demo with `npm run dev` in
`apps/widget` and open `/demo.html`. Host styles deliberately conflict to
exercise Shadow DOM isolation. Widget storage is scoped by API origin and key.
Local email appears in Mailpit at http://localhost:8025. The admin Handoffs page
supports resolve/reopen and links to the full conversation.

Docker builds from the repository root:
`docker build -f apps/server/Dockerfile .` (Compose is already configured).
For a free demo and AWS guidance, see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Roadmap

1. ✅ Project setup
2. ✅ Workspaces and admin auth
3. ✅ Document ingestion and embeddings
4. ✅ Chat (RAG) with pluggable AI providers
5. ✅ Human handoff by email
6. ✅ Admin API
7. ✅ Admin panel
8. ✅ Embeddable widget
9. ✅ CI and deployment guide; live deployment pending

Full checklist: [docs/ROADMAP.md](docs/ROADMAP.md)

## Author

**Prathamesh Gujjeti** ([@prathameshgujjeti](https://github.com/prathameshgujjeti)),
Flutter and full-stack developer (React, TypeScript, Node.js, PostgreSQL, AWS).
Available for freelance projects: AI chatbots, web and mobile apps.
