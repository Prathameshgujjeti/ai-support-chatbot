/** Shared helpers for integration tests. */
import type { Express } from "express";
import request from "supertest";
import { prisma } from "../../src/lib/prisma.js";

export interface TestAdmin {
  token: string;
  workspaceId: string;
  widgetKey: string;
}

/** Registers a new business + admin and returns its token and widget key. */
export async function registerAdmin(
  app: Express,
  email: string,
  businessName = "Acme Coffee Co.",
): Promise<TestAdmin> {
  const res = await request(app)
    .post("/api/auth/register")
    .send({ businessName, name: "Test Admin", email, password: "correct-horse-battery" });
  if (res.status !== 201) throw new Error(`register failed: ${res.status} ${JSON.stringify(res.body)}`);
  return {
    token: res.body.token,
    workspaceId: res.body.admin.workspace.id,
    widgetKey: res.body.admin.workspace.widgetKey,
  };
}

/** Waits until background processing has finished for a document. */
export async function waitForDocument(id: string, timeoutMs = 5000) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const document = await prisma.document.findUniqueOrThrow({ where: { id } });
    if (document.status === "READY" || document.status === "FAILED") return document;
    if (Date.now() > deadline) throw new Error(`Document ${id} still ${document.status}`);
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

/** Adds a text document through the API and waits until it is processed. */
export async function addTextDocument(app: Express, admin: TestAdmin, title: string, text: string) {
  const res = await request(app)
    .post("/api/documents/text")
    .set("Authorization", `Bearer ${admin.token}`)
    .send({ title, text });
  if (res.status !== 202) throw new Error(`add document failed: ${res.status} ${JSON.stringify(res.body)}`);
  return waitForDocument(res.body.document.id);
}
