import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { prisma, resetDatabase } from "./setup/db.js";
import { addTextDocument, registerAdmin, type TestAdmin } from "./setup/helpers.js";

const app = createApp();
let admin: TestAdmin;
const auth = () => ({ Authorization: `Bearer ${admin.token}` });

function chat(message: string, visitorId = "visitor-1234567890", conversationId?: string) {
  return request(app)
    .post("/api/widget/chat")
    .set("X-Widget-Key", admin.widgetKey)
    .send({ visitorId, message, conversationId });
}

beforeEach(async () => {
  await resetDatabase();
  admin = await registerAdmin(app, "owner@acme.test");
  await addTextDocument(
    app,
    admin,
    "Shipping policy",
    "Shipping: we ship coffee orders within 2 business days. Delivery takes 3 to 5 business days.",
  );
});
afterAll(() => prisma.$disconnect());

describe("admin API", () => {
  it("requires a login", async () => {
    const res = await request(app).get("/api/admin/stats");
    expect(res.status).toBe(401);
  });

  it("reports dashboard stats", async () => {
    await chat("How long does shipping and delivery take?");
    await chat("Do you sell scooters?", "visitor-abcdefghij");

    const res = await request(app).get("/api/admin/stats").set(auth());

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      documents: { total: 1, ready: 1, failed: 0 },
      last30Days: { conversations: 2, questions: 2, unanswered: 1, answerRate: 0.5 },
      openUnanswered: 1,
      openHandoffs: 0,
    });
  });

  it("lists conversations with a preview and shows full history", async () => {
    const first = await chat("How long does shipping and delivery take?");
    await chat("And delivery?", "visitor-1234567890", first.body.conversationId);
    await chat("Do you sell scooters?", "visitor-abcdefghij");

    const list = await request(app).get("/api/admin/conversations?pageSize=10").set(auth());
    expect(list.body.total).toBe(2);
    const shipping = list.body.items.find((c: { id: string }) => c.id === first.body.conversationId);
    expect(shipping).toMatchObject({
      firstQuestion: "How long does shipping and delivery take?",
      messageCount: 4,
    });
    expect(
      list.body.items.find((c: { id: string }) => c.id !== first.body.conversationId).hasUnanswered,
    ).toBe(true);

    const detail = await request(app)
      .get(`/api/admin/conversations/${first.body.conversationId}`)
      .set(auth());
    expect(detail.body.conversation.messages.map((m: { role: string }) => m.role)).toEqual([
      "USER",
      "ASSISTANT",
      "USER",
      "ASSISTANT",
    ]);
  });

  it("lists unanswered questions and lets the admin resolve them", async () => {
    await chat("Do you sell scooters?");

    const open = await request(app).get("/api/admin/unanswered").set(auth());
    expect(open.body.questions.map((q: { content: string }) => q.content)).toEqual(["Do you sell scooters?"]);

    const id = open.body.questions[0].id;
    expect((await request(app).post(`/api/admin/unanswered/${id}/resolve`).set(auth())).status).toBe(204);

    expect((await request(app).get("/api/admin/unanswered").set(auth())).body.questions).toEqual([]);
    const all = await request(app).get("/api/admin/unanswered?includeResolved=true").set(auth());
    expect(all.body.questions[0].resolvedAt).not.toBeNull();
  });

  it("updates workspace settings", async () => {
    const res = await request(app)
      .patch("/api/admin/workspace")
      .set(auth())
      .send({ name: "Acme Roasters", welcomeMessage: "Hey there! Ask me about coffee.", handoffEmail: "" });

    expect(res.status).toBe(200);
    expect(res.body.workspace).toMatchObject({
      name: "Acme Roasters",
      welcomeMessage: "Hey there! Ask me about coffee.",
      handoffEmail: null,
    });

    const bad = await request(app).patch("/api/admin/workspace").set(auth()).send({ handoffEmail: "nope" });
    expect(bad.status).toBe(400);
  });

  it("never shows another business's data", async () => {
    const first = await chat("Do you sell scooters?");
    const rival = await registerAdmin(app, "owner@rival.test", "Rival Beans");
    const rivalAuth = { Authorization: `Bearer ${rival.token}` };

    const conversation = await request(app)
      .get(`/api/admin/conversations/${first.body.conversationId}`)
      .set(rivalAuth);
    const unanswered = await request(app).get("/api/admin/unanswered").set(rivalAuth);
    const questionId = (await prisma.message.findFirstOrThrow({ where: { unanswered: true } })).id;
    const resolve = await request(app).post(`/api/admin/unanswered/${questionId}/resolve`).set(rivalAuth);

    expect(conversation.status).toBe(404);
    expect(unanswered.body.questions).toEqual([]);
    expect(resolve.status).toBe(404);
  });
});
