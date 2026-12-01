/**
 * Protects admin routes.
 *
 * Expects `Authorization: Bearer <token>`. On success, `req.admin` holds the
 * signed-in admin, including the `workspaceId` every admin query must filter by.
 */
import type { Request, RequestHandler } from "express";
import { verifyAdminToken } from "../lib/auth.js";
import { unauthorized } from "../lib/errors.js";
import { prisma } from "../lib/prisma.js";
import type { AuthenticatedAdmin } from "../types/express.js";

export const requireAuth: RequestHandler = async (req, _res, next) => {
  const header = req.headers.authorization;
  const token = header?.startsWith("Bearer ") ? header.slice("Bearer ".length).trim() : undefined;
  if (!token) throw unauthorized();

  const payload = verifyAdminToken(token);
  if (!payload) throw unauthorized("Invalid or expired token");

  // Re-check the database so deleted admins lose access straight away.
  const admin = await prisma.adminUser.findUnique({
    where: { id: payload.sub },
    select: { id: true, email: true, name: true, workspaceId: true },
  });
  if (!admin || admin.workspaceId !== payload.workspaceId) throw unauthorized("Invalid or expired token");

  req.admin = admin;
  next();
};

/** Returns `req.admin`, for handlers mounted behind `requireAuth`. */
export function currentAdmin(req: Request): AuthenticatedAdmin {
  if (!req.admin) throw unauthorized();
  return req.admin;
}
