import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { DEMO_DOCUMENTS } from "../src/modules/demo/demo.data.js";
import { DEMO_EMAIL } from "../src/modules/demo/demo.service.js";
import { prisma, resetDatabase } from "./setup/db.js";

const app = createApp();

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

const startDemo = () => request(app).post("/api/auth/demo");

describe("one-click demo", () => {
  it("reports that the demo is enabled", async () => {
    const res = await request(app).get("/api/auth/demo");
    expect(res.body).toEqual({ enabled: true });
  });

  it("opens a ready-to-use demo business without a password", async () => {
    const res = await startDemo();

    expect(res.status).toBe(200);
    expect(res.body.token).toEqual(expect.any(String));
    expect(res.body.admin.workspace.name).toBe("Acme Coffee Co.");

    const docs = await request(app).get("/api/documents").set("Authorization", `Bearer ${res.body.token}`);
    expect(docs.body.documents).toHaveLength(DEMO_DOCUMENTS.length);
    expect(docs.body.documents.every((d: { status: string }) => d.status === "READY")).toBe(true);
  });

  it("answers questions straight away", async () => {
    const { body } = await startDemo();
    const res = await request(app)
      .post("/api/widget/chat")
      .set("X-Widget-Key", body.admin.workspace.widgetKey)
      .send({ visitorId: "demo-visitor-123", message: "Is shipping free on orders over $40?" });

    expect(res.body.canAnswer).toBe(true);
    expect(res.body.sources[0].title).toBe("Shipping policy");
  });

  it("reuses one demo business and heals what visitors changed", async () => {
    const first = await startDemo();
    const auth = { Authorization: `Bearer ${first.body.token}` };
    const docs = await request(app).get("/api/documents").set(auth);
    await request(app).delete(`/api/documents/${docs.body.documents[0].id}`).set(auth);
    await request(app).patch("/api/admin/workspace").set(auth).send({ name: "Vandalised" });

    const second = await startDemo();

    expect(second.body.admin.workspace.id).toBe(first.body.admin.workspace.id);
    expect(second.body.admin.workspace.name).toBe("Acme Coffee Co.");
    expect(await prisma.workspace.count()).toBe(1);
    expect(await prisma.document.count()).toBe(DEMO_DOCUMENTS.length);
  });

  it("clears idle chats from earlier visitors but keeps recent ones", async () => {
    const { body } = await startDemo();
    const workspaceId = body.admin.workspace.id;
    const old = new Date(Date.now() - 60 * 60 * 1000);
    await prisma.conversation.create({ data: { workspaceId, visitorId: "old-visitor-123", updatedAt: old } });
    await prisma.conversation.create({ data: { workspaceId, visitorId: "recent-visitor-1" } });

    await startDemo();

    const left = await prisma.conversation.findMany({ where: { workspaceId }, select: { visitorId: true } });
    expect(left.map((c) => c.visitorId)).toEqual(["recent-visitor-1"]);
  });

  it("handles several first visits at once without duplicates", async () => {
    await Promise.all([startDemo(), startDemo(), startDemo()]);
    expect(await prisma.adminUser.count({ where: { email: DEMO_EMAIL } })).toBe(1);
    expect(await prisma.document.count()).toBe(DEMO_DOCUMENTS.length);
  });

  it("can't be used to sign in with a password", async () => {
    await startDemo();
    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: DEMO_EMAIL, password: "password123" });
    expect(res.status).toBe(401);
  });
});
