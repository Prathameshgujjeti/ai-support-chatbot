/**
 * Health checks.
 *
 * - `GET /health`       Liveness: the process is up. Used by Docker and load balancers.
 * - `GET /health/ready` Readiness: the database is reachable, so requests can be served.
 */
import { Router } from "express";
import { prisma } from "../../lib/prisma.js";

export const healthRouter = Router();

healthRouter.get("/", (_req, res) => {
  res.json({ status: "ok", uptimeSeconds: Math.round(process.uptime()) });
});

healthRouter.get("/ready", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: "ready", database: "ok" });
  } catch {
    res.status(503).json({ status: "not_ready", database: "unreachable" });
  }
});
