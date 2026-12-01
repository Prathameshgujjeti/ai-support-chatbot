/**
 * Shared Prisma client.
 *
 * One client per process. In development, `tsx watch` re-imports modules on
 * every change, so the client is cached on `globalThis` to avoid opening a new
 * connection pool on each reload.
 */
import { env, isProduction } from "../config/env.js";
import type { PrismaClient } from "../generated/prisma/client.js";
import { createPrismaClient } from "./prisma-client.js";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma = globalForPrisma.prisma ?? createPrismaClient(env.DATABASE_URL);

if (!isProduction) {
  globalForPrisma.prisma = prisma;
}
