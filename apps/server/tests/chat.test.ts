import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { prisma, resetDatabase } from "./setup/db.js";
import { addTextDocument, registerAdmin, type TestAdmin } from "./setup/helpers.js";

const app = createApp();
let admin: TestAdmin;

const VISITOR = "visitor-1234567890";

beforeEach(async () => {
  await resetDatabase();
  admin = await registerAdmin(app, "owner@acme.test");
  await addTextDocument(
    app,
    admin,
    "Shipping policy",
    "Shipping: we ship coffee orders within 2 business days. Delivery inside India takes 3 to 5 business days. Orders over Rs 999 ship free.",
  );
  await addTextDocument(
    app,
    admin,
    "Returns",
    "Returns: unopened coffee bags can be returned within 14 days for a full refund. Opened bags cannot be returned.",
  );
});
afterAll(() => prisma.$disconnect());

function chat(body: Record<string, unknown>, key = admin.widgetKey) {
  return request(app).post("/api/widget/chat").set("X-Widget-Key", key).send(body);
}

describe("POST /api/widget/chat", () => {
  it("answers from the business's documents and cites the source", async () => {
    const res = await chat({ visitorId: VISITOR, message: "How long does shipping and delivery take?" });

    expect(res.status).toBe(200);
    expect(res.body.canAnswer).toBe(true);
    expect(res.body.suggestHandoff).toBe(false);
    expect(res.body.answer).toContain("business days");
    expect(res.body.sources).toEqual([{ documentId: expect.any(String), title: "Shipping policy" }]);
  });

  it("admits it doesn't know, offers a human and flags the question", async () => {
    const res = await chat({ visitorId: VISITOR, message: "Do you sell electric scooters?" });

    expect(res.status).toBe(200);
    expect(res.body.canAnswer).toBe(false);
    expect(res.body.suggestHandoff).toBe(true);
    expect(res.body.sources).toEqual([]);

    const flagged = await prisma.message.findMany({ where: { unanswered: true } });
    expect(flagged.map((m) => m.content)).toEqual(["Do you sell electric scooters?"]);
  });

  it("saves the conversation and continues it", async () => {
    const first = await chat({ visitorId: VISITOR, message: "How long does shipping and delivery take?" });
    const second = await chat({
      visitorId: VISITOR,
      conversationId: first.body.conversationId,
      message: "Can I return opened coffee bags?",
    });

    expect(second.body.conversationId).toBe(first.body.conversationId);
    const messages = await prisma.message.findMany({
      where: { conversationId: first.body.conversationId },
      orderBy: { createdAt: "asc" },
    });
    expect(messages.map((m) => m.role)).toEqual(["USER", "ASSISTANT", "USER", "ASSISTANT"]);
    expect(messages[1]?.sources).toEqual([expect.objectContaining({ title: "Shipping policy" })]);
  });

  it("won't let a visitor continue someone else's conversation", async () => {
    const first = await chat({ visitorId: VISITOR, message: "How long does shipping and delivery take?" });
    const res = await chat({
      visitorId: "another-visitor-123",
      conversationId: first.body.conversationId,
      message: "hello",
    });
    expect(res.status).toBe(404);
  });

  it("only searches the visitor's business, never another one", async () => {
    const rival = await registerAdmin(app, "owner@rival.test", "Rival Beans");
    const res = await chat({ visitorId: VISITOR, message: "How long does shipping take?" }, rival.widgetKey);

    expect(res.body.canAnswer).toBe(false);
  });

  it("rejects a missing or unknown widget key", async () => {
    const missing = await request(app).post("/api/widget/chat").send({ visitorId: VISITOR, message: "hi" });
    const unknown = await chat({ visitorId: VISITOR, message: "hi" }, "not-a-real-key");

    expect(missing.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(unknown.body.error.code).toBe("INVALID_WIDGET_KEY");
  });

  it("validates the message", async () => {
    const empty = await chat({ visitorId: VISITOR, message: "   " });
    const tooLong = await chat({ visitorId: VISITOR, message: "a".repeat(2001) });

    expect(empty.status).toBe(400);
    expect(tooLong.status).toBe(400);
  });

  it("can be called from any website (CORS)", async () => {
    const res = await request(app)
      .options("/api/widget/chat")
      .set("Origin", "https://some-business.example")
      .set("Access-Control-Request-Method", "POST")
      .set("Access-Control-Request-Headers", "content-type,x-widget-key");

    expect(res.status).toBe(204);
    expect(res.headers["access-control-allow-origin"]).toBe("https://some-business.example");
  });
});

describe("GET /api/widget/config", () => {
  it("returns the business name and welcome message", async () => {
    const res = await request(app).get("/api/widget/config").set("X-Widget-Key", admin.widgetKey);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ name: "Acme Coffee Co.", welcomeMessage: "Hi! How can I help you today?" });
  });
});
