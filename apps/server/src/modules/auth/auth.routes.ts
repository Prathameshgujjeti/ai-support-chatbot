/**
 * Auth endpoints.
 *
 * - `POST /api/auth/register`  Create a workspace and its first admin. Returns a token.
 * - `POST /api/auth/login`     Exchange email + password for a token.
 * - `GET  /api/auth/me`        The signed-in admin and their workspace.
 * - `GET  /api/auth/demo`      Whether the one-click public demo is enabled.
 * - `POST /api/auth/demo`      Open the shared demo workspace (only when DEMO_MODE=true).
 *
 * Register and login are rate-limited per IP to slow down password guessing.
 */
import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { env, isTest } from "../../config/env.js";
import { notFound } from "../../lib/errors.js";
import { currentAdmin, requireAuth } from "../../middleware/requireAuth.js";
import { parse } from "../../middleware/validate.js";
import { startDemoSession } from "../demo/demo.service.js";
import { loginSchema, registerSchema } from "./auth.schemas.js";
import { getProfile, login, register } from "./auth.service.js";

export const authRouter = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skip: () => isTest,
  message: { error: { code: "RATE_LIMITED", message: "Too many attempts. Try again in a few minutes." } },
});

authRouter.post("/register", authLimiter, async (req, res) => {
  const result = await register(parse(req.body, registerSchema));
  res.status(201).json(result);
});

authRouter.post("/login", authLimiter, async (req, res) => {
  const result = await login(parse(req.body, loginSchema));
  res.json(result);
});

authRouter.get("/me", requireAuth, async (req, res) => {
  const admin = await getProfile(currentAdmin(req).id);
  if (!admin) throw notFound("Admin not found");
  res.json({ admin });
});

authRouter.get("/demo", (_req, res) => {
  res.json({ enabled: env.DEMO_MODE });
});

authRouter.post("/demo", authLimiter, async (_req, res) => {
  if (!env.DEMO_MODE) throw notFound("The public demo is not enabled");
  res.json(await startDemoSession());
});
