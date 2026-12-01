# Architecture

## Overview

```
┌──────────────────────┐        ┌──────────────────────┐
│  Business website     │        │  Admin panel (React)  │
│  + chat widget (JS)   │        │  docs, chats, gaps    │
└──────────┬───────────┘        └──────────┬───────────┘
           │ widget key                     │ JWT
           ▼                                ▼
┌──────────────────────────────────────────────────────┐
│                 API server (Express + TS)             │
│                                                      │
│  ingestion ──► chunking ──► embeddings (Gemini)      │
│                                   │                  │
│  chat ──► retrieve top-k ◄────────┘                  │
│     └──► LLM (grounded answer) ──► handoff email     │
└──────────┬──────────────────────────────┬────────────┘
           ▼                              ▼
   PostgreSQL + pgvector              SMTP (email)
```

## How a question is answered (RAG)

1. **Ingest.** An admin uploads a PDF, pastes text, or imports a web page. The
   server extracts plain text and splits it into overlapping chunks of a few
   hundred words.
2. **Embed.** Each chunk is turned into a 768-dimension vector (Gemini
   embeddings by default) and stored in the `DocumentChunk.embedding` column
   (pgvector).
3. **Retrieve.** When a visitor asks a question, the question is embedded the
   same way and the closest chunks from that business's workspace are found
   with cosine distance (`<=>`), using an HNSW index.
4. **Generate.** If no chunk is relevant enough, the model isn't called at
   all. Otherwise the chunks go to the configured model (Gemini or Claude) with
   strict instructions to answer only from them. It returns a structured
   result: the answer, whether it could answer, and which sources it used.
5. **Hand off.** If no chunk is relevant enough, or Claude says it can't answer,
   the question is flagged as unanswered and the visitor is offered a human.
   The business gets an email with the conversation.

## Key decisions

| Decision | Why |
|---|---|
| PostgreSQL + pgvector instead of a separate vector DB | One database to run, back up and pay for. Vectors live next to the data they belong to, so per-business filtering is a plain `WHERE`. |
| Pluggable AI providers | Answers and embeddings sit behind small interfaces (`src/modules/ai`). Gemini's free tier suits demos, Claude suits production, and a mock provider lets tests run offline. Each business can choose by budget. |
| Structured output | Every provider returns the same validated `{ answer, canAnswer, sourceRefs }`, so handoff decisions never depend on parsing free text. |
| Passages are data, not instructions | The system prompt tells the model to ignore instructions inside documents or visitor messages, limiting prompt injection. |
| SSRF-safe URL import | Only public http(s) addresses are fetched, every redirect is re-checked, and size and time are capped. |
| Multi-tenant by `workspaceId` | Every table that holds business data carries `workspaceId`, and every query filters on it. |
| Prisma + raw SQL for vectors | Prisma handles normal tables and migrations. The `vector` type isn't supported natively, so inserts and similarity search use typed raw SQL. |
| Each app has its own `package.json` | Server, admin and widget build and deploy independently, and each Docker image only contains what it needs. |

## Data model

- **Workspace**: one business. Holds the public `widgetKey` and the handoff email address.
- **AdminUser**: a person who manages a workspace.
- **Document**: an uploaded file, pasted text or imported page, with a processing status.
- **DocumentChunk**: a piece of a document's text plus its embedding.
- **Conversation**: one chat session from a website visitor.
- **Message**: a single user or assistant message. User messages the bot couldn't answer are flagged `unanswered`.
- **HandoffRequest**: a request for a human, with the visitor's email and resolution status.

See [`apps/server/prisma/schema.prisma`](../apps/server/prisma/schema.prisma) for the full schema.
