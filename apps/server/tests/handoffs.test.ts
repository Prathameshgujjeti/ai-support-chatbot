/** Handoffs must preserve tenant boundaries even when notification delivery fails. */
import request from "supertest";
import { afterAll, afterEach, beforeEach, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { setMailer, type NotificationMail } from "../src/lib/mailer.js";
import { prisma, resetDatabase } from "./setup/db.js";
import { registerAdmin, type TestAdmin } from "./setup/helpers.js";
const app = createApp();
let admin: TestAdmin;
let other: TestAdmin;
let conversationId: string;
let sent: NotificationMail[];
let restore: () => void;
const body = () => ({
  visitorId: "visitor-123456",
  conversationId,
  email: "visitor@example.com",
  note: "<Please help>",
});
const handoff = (key = admin.widgetKey, data = body()) =>
  request(app).post("/api/widget/handoff").set("X-Widget-Key", key).send(data);
beforeEach(async () => {
  await resetDatabase();
  admin = await registerAdmin(app, "owner@example.com");
  other = await registerAdmin(app, "other@example.com");
  const conversation = await prisma.conversation.create({
    data: {
      workspaceId: admin.workspaceId,
      visitorId: "visitor-123456",
      messages: {
        create: [
          { role: "USER", content: "Where is my order?" },
          { role: "ASSISTANT", content: "Let me connect you." },
        ],
      },
    },
  });
  conversationId = conversation.id;
  sent = [];
  restore = setMailer({
    async send(mail) {
      sent.push(mail);
    },
  });
});
afterEach(() => restore());
afterAll(() => prisma.$disconnect());
it("sends escaped transcript, falls back to admins, and updates a repeat request", async () => {
  expect((await handoff()).status).toBe(200);
  expect(sent[0]).toMatchObject({ to: ["owner@example.com"], replyTo: "visitor@example.com" });
  expect(sent[0]?.text).toContain("ASSISTANT: Let me connect you.");
  expect(sent[0]?.html).toContain("&lt;Please help&gt;");
  const row = await prisma.handoffRequest.findFirstOrThrow();
  expect(row.notifiedAt).not.toBeNull();
  expect(
    (await handoff(admin.widgetKey, { ...body(), email: "new@example.com", note: "Updated" })).status,
  ).toBe(200);
  expect(await prisma.handoffRequest.count()).toBe(1);
  expect(await prisma.conversation.findUniqueOrThrow({ where: { id: conversationId } })).toMatchObject({
    status: "HANDED_OFF",
    visitorEmail: "new@example.com",
  });
});
it("uses the configured handoff email and survives SMTP failure", async () => {
  await prisma.workspace.update({
    where: { id: admin.workspaceId },
    data: { handoffEmail: "team@example.com" },
  });
  await handoff();
  expect(sent[0]?.to).toEqual(["team@example.com"]);
  const undo = setMailer({
    async send() {
      throw new Error("SMTP down");
    },
  });
  try {
    expect((await handoff()).status).toBe(200);
    expect((await prisma.handoffRequest.findFirstOrThrow()).notifiedAt).toBeNull();
  } finally {
    undo();
  }
});
it("rejects missing keys, invalid input, foreign workspaces and foreign visitors", async () => {
  expect((await request(app).post("/api/widget/handoff").send(body())).status).toBe(401);
  expect((await handoff(admin.widgetKey, { ...body(), email: "invalid" })).status).toBe(400);
  expect((await handoff(other.widgetKey)).status).toBe(404);
  expect((await handoff(admin.widgetKey, { ...body(), visitorId: "another-visitor" })).status).toBe(404);
  expect(await prisma.handoffRequest.count()).toBe(0);
});
it("lists, counts, resolves and reopens only the current workspace's handoffs", async () => {
  await handoff();
  const auth = { Authorization: `Bearer ${admin.token}` },
    foreign = { Authorization: `Bearer ${other.token}` };
  const list = await request(app).get("/api/admin/handoffs").set(auth);
  expect(list.body.handoffs).toHaveLength(1);
  const id: string = list.body.handoffs[0].id;
  expect((await request(app).get("/api/admin/handoffs")).status).toBe(401);
  expect((await request(app).get("/api/admin/handoffs").set(foreign)).body.handoffs).toEqual([]);
  expect((await request(app).post(`/api/admin/handoffs/${id}/resolve`).set(foreign).send({})).status).toBe(
    404,
  );
  expect((await request(app).get("/api/admin/stats").set(auth)).body.openHandoffs).toBe(1);
  expect((await request(app).post(`/api/admin/handoffs/${id}/resolve`).set(auth).send({})).status).toBe(204);
  expect((await request(app).get("/api/admin/handoffs").set(auth)).body.handoffs).toEqual([]);
  expect(
    (await request(app).get("/api/admin/handoffs?includeResolved=true").set(auth)).body.handoffs,
  ).toHaveLength(1);
  expect(
    (await request(app).post(`/api/admin/handoffs/${id}/resolve`).set(auth).send({ resolved: false })).status,
  ).toBe(204);
  expect((await request(app).get("/api/admin/handoffs").set(auth)).body.handoffs).toHaveLength(1);
});
it("serves the embeddable script with cross-origin and caching headers", async () => {
  const response = await request(app).get("/widget.js").set("Origin", "https://another-business.example");
  expect(response.status).toBe(200);
  expect(response.headers["cross-origin-resource-policy"]).toBe("cross-origin");
  expect(response.headers["cache-control"]).toBe("public, max-age=3600");
  expect(response.text).toContain("attachShadow");
});
