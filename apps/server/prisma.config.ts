/**
 * Prisma CLI configuration (migrate, generate, seed, studio).
 *
 * Prisma 7 no longer loads `.env` on its own, so it is read here with Node's
 * built-in loader. Variables already set in the environment win, which lets
 * tests and Docker point the CLI at a different database.
 */
import { existsSync } from "node:fs";
import { defineConfig } from "prisma/config";

const envFile = new URL(".env", import.meta.url);
if (existsSync(envFile)) {
  process.loadEnvFile(envFile);
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // Not required by `prisma generate`, so builds work without a database URL.
    url: process.env.DATABASE_URL ?? "",
  },
});
