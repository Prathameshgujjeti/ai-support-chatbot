import request from "supertest";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";
import { prisma, resetDatabase } from "./setup/db.js";

const app = createApp();

const newAccount = {
  businessName: "Acme Coffee Co.",
  name: "Asha Patil",
  email: "Asha@Example.com",
  password: "correct-horse-battery",
};

beforeEach(resetDatabase);
afterAll(() => prisma.$disconnect());

describe("POST /api/auth/register", () => {
  it("creates a workspace and admin, and returns a token", async () => {
    const res = await request(app).post("/api/auth/register").send(newAccount);

    expect(res.status).toBe(201);
    expect(res.body.token).toEqual(expect.any(String));
    expect(res.body.admin).toMatchObject({
      email: "asha@example.com", // normalised to lowercase
      name: "Asha Patil",
      workspace: { name: "Acme Coffee Co.", handoffEmail: "asha@example.com" },
    });
    expect(res.body.admin.workspace.widgetKey).toEqual(expect.any(String));
    expect(res.body.admin).not.toHaveProperty("passwordHash");
  });

  it("stores a hash, never the plain password", async () => {
    await request(app).post("/api/auth/register").send(newAccount);

    const admin = await prisma.adminUser.findUniqueOrThrow({ where: { email: "asha@example.com" } });
    expect(admin.passwordHash).not.toBe(newAccount.password);
    expect(admin.passwordHash).toMatch(/^\$2[aby]\$\d{2}\$/);
  });

  it("rejects a duplicate email with 409", async () => {
    await request(app).post("/api/auth/register").send(newAccount);
    const res = await request(app)
      .post("/api/auth/register")
      .send({ ...newAccount, email: "asha@example.com" });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("CONFLICT");
  });

  it("validates the body", async () => {
    const res = await request(app)
      .post("/api/auth/register")
      .send({ ...newAccount, email: "not-an-email", password: "short" });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    const paths = res.body.error.details.map((issue: { path: string }) => issue.path);
    expect(paths).toEqual(expect.arrayContaining(["email", "password"]));
  });
});

describe("POST /api/auth/login", () => {
  beforeEach(async () => {
    await request(app).post("/api/auth/register").send(newAccount);
  });

  it("returns a token for the right password", async () => {
    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: "asha@example.com", password: newAccount.password });

    expect(res.status).toBe(200);
    expect(res.body.token).toEqual(expect.any(String));
  });

  it("gives the same error for a wrong password and an unknown email", async () => {
    const wrongPassword = await request(app)
      .post("/api/auth/login")
      .send({ email: "asha@example.com", password: "wrong-password" });
    const unknownEmail = await request(app)
      .post("/api/auth/login")
      .send({ email: "nobody@example.com", password: "wrong-password" });

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body).toEqual(unknownEmail.body);
  });
});

describe("GET /api/auth/me", () => {
  it("returns the signed-in admin", async () => {
    const { body } = await request(app).post("/api/auth/register").send(newAccount);

    const res = await request(app).get("/api/auth/me").set("Authorization", `Bearer ${body.token}`);

    expect(res.status).toBe(200);
    expect(res.body.admin.email).toBe("asha@example.com");
  });

  it("rejects a missing or invalid token", async () => {
    const missing = await request(app).get("/api/auth/me");
    const invalid = await request(app).get("/api/auth/me").set("Authorization", "Bearer not-a-token");

    expect(missing.status).toBe(401);
    expect(invalid.status).toBe(401);
  });

  it("rejects the token of an admin who has been deleted", async () => {
    const { body } = await request(app).post("/api/auth/register").send(newAccount);
    await prisma.adminUser.delete({ where: { id: body.admin.id } });

    const res = await request(app).get("/api/auth/me").set("Authorization", `Bearer ${body.token}`);

    expect(res.status).toBe(401);
  });
});
