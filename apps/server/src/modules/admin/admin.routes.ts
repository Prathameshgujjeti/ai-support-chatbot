/**
 * Admin panel endpoints (signed-in admins only, scoped to their workspace).
 *
 * - `GET   /api/admin/stats`                        Dashboard numbers
 * - `GET   /api/admin/conversations?page=&pageSize=` Chat history, newest first
 * - `GET   /api/admin/conversations/:id`            One conversation with all messages
 * - `GET   /api/admin/unanswered?includeResolved=`  Questions the bot couldn't answer
 * - `POST  /api/admin/unanswered/:id/resolve`       Mark handled (body `{ resolved: false }` to reopen)
 * - `GET   /api/admin/workspace`                    Business settings and widget key
 * - `PATCH /api/admin/workspace`                    Update name, handoff email, welcome message
 */
import { prisma } from "../../lib/prisma.js";
import { notFound } from "../../lib/errors.js";
import { Router } from "express";
import { z } from "zod";
import { currentAdmin, requireAuth } from "../../middleware/requireAuth.js";
import { parse } from "../../middleware/validate.js";
import {
  getConversation,
  getStats,
  getWorkspace,
  listConversations,
  listUnanswered,
  setUnansweredResolved,
  updateWorkspace,
} from "./admin.service.js";

export const adminRouter = Router();
adminRouter.use(requireAuth);

const idParams = z.object({ id: z.string().min(1) });

const pageQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

const unansweredQuery = z.object({
  includeResolved: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
});

const resolveBody = z.object({ resolved: z.boolean().default(true) });

const workspaceBody = z
  .object({
    name: z.string().trim().min(2).max(100),
    handoffEmail: z
      .union([z.email("Enter a valid email address"), z.literal(""), z.null()])
      .transform((v) => v || null),
    welcomeMessage: z.string().trim().min(1).max(300),
  })
  .partial();

adminRouter.get("/stats", async (req, res) => {
  res.json(await getStats(currentAdmin(req).workspaceId));
});

adminRouter.get("/conversations", async (req, res) => {
  const { page, pageSize } = parse(req.query, pageQuery);
  res.json(await listConversations(currentAdmin(req).workspaceId, page, pageSize));
});

adminRouter.get("/conversations/:id", async (req, res) => {
  const { id } = parse(req.params, idParams);
  res.json({ conversation: await getConversation(currentAdmin(req).workspaceId, id) });
});

adminRouter.get("/unanswered", async (req, res) => {
  const { includeResolved } = parse(req.query, unansweredQuery);
  res.json({ questions: await listUnanswered(currentAdmin(req).workspaceId, includeResolved) });
});

adminRouter.post("/unanswered/:id/resolve", async (req, res) => {
  const { id } = parse(req.params, idParams);
  const { resolved } = parse(req.body ?? {}, resolveBody);
  await setUnansweredResolved(currentAdmin(req).workspaceId, id, resolved);
  res.status(204).end();
});

adminRouter.get("/workspace", async (req, res) => {
  res.json({ workspace: await getWorkspace(currentAdmin(req).workspaceId) });
});

adminRouter.patch("/workspace", async (req, res) => {
  const body = parse(req.body, workspaceBody);
  res.json({ workspace: await updateWorkspace(currentAdmin(req).workspaceId, body) });
});

adminRouter.get("/handoffs", async (req, res) => {
  const { includeResolved } = parse(req.query, unansweredQuery);
  res.json({
    handoffs: await prisma.handoffRequest.findMany({
      where: { workspaceId: currentAdmin(req).workspaceId, ...(includeResolved ? {} : { resolvedAt: null }) },
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
  });
});
adminRouter.post("/handoffs/:id/resolve", async (req, res) => {
  const { id } = parse(req.params, idParams);
  const { resolved } = parse(req.body ?? {}, resolveBody);
  const result = await prisma.handoffRequest.updateMany({
    where: { id, workspaceId: currentAdmin(req).workspaceId },
    data: { resolvedAt: resolved ? new Date() : null },
  });
  if (!result.count) throw notFound("Handoff not found");
  res.status(204).end();
});
