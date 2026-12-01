/**
 * Prisma client factory.
 *
 * Prisma 7 talks to Postgres through a driver adapter (`pg`) instead of a
 * bundled query engine, so every client needs a connection string up front.
 * This module has no dependency on the app config, so seed scripts and test
 * setup can create clients for other databases too.
 */
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client.js";

export function createPrismaClient(connectionString: string): PrismaClient {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}
