/**
 * Shared Prisma client.
 *
 * One client per process. In development, `tsx watch` re-imports modules on
 * every change, so the client is cached on `globalThis` to avoid opening a new
 * connection pool on each reload.
 */
import { PrismaClient } from "@prisma/client";
import { isProduction } from "../config/env.js";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma = globalForPrisma.prisma ?? new PrismaClient();

if (!isProduction) {
  globalForPrisma.prisma = prisma;
}
