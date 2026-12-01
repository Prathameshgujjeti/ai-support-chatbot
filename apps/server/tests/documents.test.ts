import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { isPrivateAddress } from "../src/modules/documents/safeFetch.js";
import { prisma, resetDatabase } from "./setup/db.js";
import { registerAdmin, waitForDocument, type TestAdmin } from "./setup/helpers.js";

const app = createApp();
let admin: TestAdmin;

const SHIPPING_POLICY = `Shipping policy

We ship all coffee orders within 2 business days. Delivery inside India takes 3 to 5 business days.

Orders over Rs 999 ship free. Smaller orders have a flat Rs 79 shipping fee.`;

beforeEach(async () => {
  await resetDatabase();
  admin = await registerAdmin(app, "owner@acme.test");
});
afterAll(() => prisma.$disconnect());

const auth = () => ({ Authorization: `Bearer ${admin.token}` });

describe("adding documents", () => {
  it("stores pasted text, then chunks and embeds it in the background", async () => {
    const res = await request(app)
      .post("/api/documents/text")
      .set(auth())
      .send({ title: "Shipping", text: SHIPPING_POLICY });

    expect(res.status).toBe(202);
    expect(res.body.document).toMatchObject({ title: "Shipping", source: "TEXT" });

    const document = await waitForDocument(res.body.document.id);
    expect(document.status).toBe("READY");
    expect(document.chunkCount).toBeGreaterThan(0);

    const rows = await prisma.$queryRaw<{ withEmbedding: number }[]>`
      SELECT count(*)::int AS "withEmbedding" FROM "DocumentChunk"
      WHERE "documentId" = ${document.id} AND "embedding" IS NOT NULL`;
    expect(rows[0]?.withEmbedding).toBe(document.chunkCount);
  });

  it("accepts a .txt upload and uses the file name as the title", async () => {
    const res = await request(app)
      .post("/api/documents/upload")
      .set(auth())
      .attach("file", Buffer.from(SHIPPING_POLICY), "shipping_policy.txt");

    expect(res.status).toBe(202);
    expect(res.body.document.title).toBe("shipping policy");
    expect((await waitForDocument(res.body.document.id)).status).toBe("READY");
  });

  it("rejects unsupported file types", async () => {
    const res = await request(app)
      .post("/api/documents/upload")
      .set(auth())
      .attach("file", Buffer.from("MZ..."), "virus.exe");

    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/PDF, .txt and .md/);
  });

  it("rejects a PDF it cannot read", async () => {
    const res = await request(app)
      .post("/api/documents/upload")
      .set(auth())
      .attach("file", Buffer.from("not really a pdf"), "broken.pdf");

    expect(res.status).toBe(400);
    expect(res.body.error.message).toMatch(/Could not read this PDF/);
  });

  it("requires a login", async () => {
    const res = await request(app).post("/api/documents/text").send({ title: "x", text: "y" });
    expect(res.status).toBe(401);
  });
});

describe("importing a URL", () => {
  it.each([
    ["http://localhost:4000/health", "local server"],
    ["http://127.0.0.1/", "loopback IP"],
    ["http://169.254.169.254/latest/meta-data/", "cloud metadata endpoint"],
    ["http://10.0.0.5/", "private network"],
    ["http://[::1]/", "IPv6 loopback"],
  ])("blocks %s (%s)", async (url) => {
    const res = await request(app).post("/api/documents/url").set(auth()).send({ url });

    expect(res.status).toBe(400);
    expect(await prisma.document.count()).toBe(0);
  });

  it("only allows http and https", async () => {
    const res = await request(app).post("/api/documents/url").set(auth()).send({ url: "file:///etc/passwd" });
    expect(res.status).toBe(400);
  });

  it("classifies addresses correctly", () => {
    expect(isPrivateAddress("192.168.1.10")).toBe(true);
    expect(isPrivateAddress("::ffff:127.0.0.1")).toBe(true);
    expect(isPrivateAddress("8.8.8.8")).toBe(false);
    expect(isPrivateAddress("::ffff:8.8.8.8")).toBe(false);
    expect(isPrivateAddress("2606:4700:4700::1111")).toBe(false);
  });
});

describe("managing documents", () => {
  it("lists, re-processes and deletes documents", async () => {
    const created = await request(app)
      .post("/api/documents/text")
      .set(auth())
      .send({ title: "Shipping", text: SHIPPING_POLICY });
    const id = created.body.document.id;
    await waitForDocument(id);

    const list = await request(app).get("/api/documents").set(auth());
    expect(list.body.documents).toHaveLength(1);
    expect(list.body.documents[0]).not.toHaveProperty("text");

    const reprocess = await request(app).post(`/api/documents/${id}/reprocess`).set(auth());
    expect(reprocess.status).toBe(202);
    expect((await waitForDocument(id)).status).toBe("READY");

    const removed = await request(app).delete(`/api/documents/${id}`).set(auth());
    expect(removed.status).toBe(204);
    expect(await prisma.documentChunk.count()).toBe(0);
  });

  it("keeps each business's documents private", async () => {
    const created = await request(app)
      .post("/api/documents/text")
      .set(auth())
      .send({ title: "Shipping", text: SHIPPING_POLICY });
    const other = await registerAdmin(app, "owner@rival.test", "Rival Beans");
    const otherAuth = { Authorization: `Bearer ${other.token}` };

    const read = await request(app).get(`/api/documents/${created.body.document.id}`).set(otherAuth);
    const remove = await request(app).delete(`/api/documents/${created.body.document.id}`).set(otherAuth);
    const list = await request(app).get("/api/documents").set(otherAuth);

    expect(read.status).toBe(404);
    expect(remove.status).toBe(404);
    expect(list.body.documents).toEqual([]);
  });
});
