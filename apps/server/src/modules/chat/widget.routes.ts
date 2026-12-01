/**
 * Public endpoints used by the chat widget on a business's website.
 *
 * The widget identifies the business with its public widget key in the
 * `X-Widget-Key` header. The key is not a secret (it sits in the page's HTML);
 * it only says which workspace the visitor is talking to. Abuse is limited by
 * per-IP rate limits and input size limits.
 *
 * - `GET  /api/widget/config`  Business name and welcome message for the widget header
 * - `POST /api/widget/chat`    Send a visitor message, get the bot's answer
 */
import { requestHandoff } from "./handoff.service.js";
import cors from "cors";
import { Router, type Request } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { isTest } from "../../config/env.js";
import { AppError } from "../../lib/errors.js";
import { prisma } from "../../lib/prisma.js";
import { parse } from "../../middleware/validate.js";
import { answerVisitorMessage } from "./chat.service.js";

export const widgetRouter = Router();

// Any website may embed the widget, so these routes allow every origin.
// No cookies are used, so credentials stay disabled.
widgetRouter.use(cors({ origin: true, credentials: false, maxAge: 86_400 }));

const chatLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skip: () => isTest,
  message: {
    error: { code: "RATE_LIMITED", message: "You're sending messages too quickly. Please wait a moment." },
  },
});

const chatSchema = z.object({
  /** Random ID the widget stores in the visitor's browser. */
  visitorId: z.string().trim().min(8).max(64),
  conversationId: z.string().trim().min(1).max(64).optional(),
  message: z
    .string()
    .trim()
    .min(1, "Message is empty")
    .max(2000, "Message is too long (2000 characters max)"),
});

async function workspaceFromKey(req: Request) {
  const key = req.header("x-widget-key")?.trim();
  if (!key) throw new AppError(401, "MISSING_WIDGET_KEY", "Missing X-Widget-Key header");

  const workspace = await prisma.workspace.findUnique({
    where: { widgetKey: key },
    select: { id: true, name: true, welcomeMessage: true },
  });
  if (!workspace) throw new AppError(401, "INVALID_WIDGET_KEY", "Unknown widget key");
  return workspace;
}

widgetRouter.get("/config", async (req, res) => {
  const workspace = await workspaceFromKey(req);
  res.json({ name: workspace.name, welcomeMessage: workspace.welcomeMessage });
});

widgetRouter.post("/chat", chatLimiter, async (req, res) => {
  const workspace = await workspaceFromKey(req);
  const body = parse(req.body, chatSchema);

  const reply = await answerVisitorMessage({
    workspace,
    visitorId: body.visitorId,
    conversationId: body.conversationId,
    message: body.message,
  });
  res.json(reply);
});

const handoffSchema = z.object({
  visitorId: z.string().trim().min(8).max(64),
  conversationId: z.string().trim().min(1).max(64),
  email: z.email().max(254),
  note: z.string().trim().max(2000).optional(),
});
widgetRouter.post("/handoff", chatLimiter, async (req, res) => {
  const workspace = await workspaceFromKey(req);
  res.json({ handoff: await requestHandoff(workspace.id, parse(req.body, handoffSchema)) });
});
