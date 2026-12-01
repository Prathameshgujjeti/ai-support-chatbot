# Roadmap

The project is built in small, shippable phases. Each phase ends with working,
tested code and an updated README.

## Phase 0: Project setup ✅

- [x] Folder structure (`apps/server`, `apps/admin`, `apps/widget`, `docs`)
- [x] TypeScript + Express 5 server with validated environment config
- [x] Structured logging (pino), central error handling, security headers, CORS
- [x] Health endpoints (`/health`, `/health/ready`)
- [x] Prisma schema with pgvector for embeddings
- [x] Docker Compose: PostgreSQL + pgvector, Mailpit (local email inbox), server
- [x] Test setup (Vitest + Supertest), linting and formatting

## Phase 1: Workspaces and admin auth ✅

- [x] Workspace (one per business) with a public widget key
- [x] Admin sign-up / login with hashed passwords (bcrypt) and JWT
- [x] `requireAuth` middleware scoped to the admin's workspace
- [x] Rate limiting on login and sign-up
- [x] Seed script with a demo workspace and admin user
- [x] Integration tests against a real test database

## Phase 2: Document ingestion (the "R" in RAG) ✅

- [x] Upload PDFs, .txt and .md files (multer, 10 MB and type limits)
- [x] Paste text directly
- [x] Import a public web page by URL (HTML to clean text, SSRF protection)
- [x] Split text into overlapping chunks
- [x] Pluggable embeddings (Gemini, or an offline mock) stored in pgvector
- [x] Track document status: `PENDING → PROCESSING → READY / FAILED`
- [x] List, re-process and delete documents, scoped to each business

## Phase 3: Chat ✅

- [x] `POST /api/widget/chat`: embed the question, retrieve top-k chunks
- [x] Grounded prompt: answer **only** from the retrieved context, cite sources, resist prompt injection
- [x] Pluggable answer providers: Gemini (free tier), Claude (premium), mock (offline)
- [x] Structured output: `{ answer, canAnswer, sourceRefs }`
- [x] Skip the model entirely when nothing relevant is found
- [x] Save conversations and messages; flag unanswered questions
- [x] Rate limiting per IP; open CORS for the widget only
- [ ] Streaming replies over Server-Sent Events
- [ ] More providers (OpenAI, Groq, Ollama)

## Phase 4: Human handoff

- [x] When the bot can't answer (or the visitor asks for a human), ask for an email
- [x] Create a handoff request and email the business (Nodemailer, SMTP)
- [x] Mark the conversation as `HANDED_OFF`

## Phase 5: Admin API ✅

- [x] Conversations list (paginated) and detail (chat history with sources)
- [x] Unanswered questions list, with "mark resolved" / reopen
- [x] Dashboard stats (conversations, questions, answer rate, open gaps)
- [x] Workspace settings (name, welcome message, handoff email)
- [x] Handoff requests list (with Phase 4)

## Phase 6: Admin panel (`apps/admin`) ✅

- [x] React 19 + Vite + TypeScript + Tailwind CSS v4 + TanStack Query
- [x] Sign in / create account
- [x] Dashboard with stats and a set-up checklist
- [x] Documents: drag-and-drop upload, paste text, import URL, live status
- [x] Conversations and unanswered questions
- [x] "Try your bot" playground
- [x] Settings page with the copy-paste embed snippet
- [x] Responsive (mobile menu)

## Phase 7: Embeddable widget (`apps/widget`)

- [x] Small script tag: `<script src=".../widget.js" data-key="..."></script>`
- [x] Shadow DOM so the widget's styles never clash with the host site
- [x] Chat bubble, message list, typing indicator, handoff form

## Phase 8: Production and AWS

- [ ] Production Docker images for all apps
- [x] Deploy guide: ECS Fargate (or a single EC2 instance) + RDS PostgreSQL with pgvector
- [x] CI with GitHub Actions: lint, typecheck, test, build
- [ ] Live demo link, screenshots and a short demo video in the README

- [x] Free demo deployment guide (Render + Neon + Vercel/Netlify) and repeatable Acme seed
- [x] API Docker image builds and includes the widget (admin uses static hosting)
