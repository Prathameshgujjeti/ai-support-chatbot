/**
 * Runs once before the test suite.
 *
 * Creates the `chatbot_test` database (if needed) on the Docker Compose
 * Postgres and applies all migrations, so integration tests run against the
 * real schema without touching development data.
 *
 * Requires `docker compose up -d db`.
 */
import { execSync } from "node:child_process";
import { createPrismaClient } from "../../src/lib/prisma-client.js";

export const TEST_DATABASE_URL = "postgresql://postgres:postgres@localhost:5433/chatbot_test";

export default async function globalSetup(): Promise<void> {
  const adminUrl = new URL(TEST_DATABASE_URL);
  adminUrl.pathname = "/postgres";
  const admin = createPrismaClient(adminUrl.toString());

  try {
    const rows = await admin.$queryRaw<{ exists: boolean }[]>`
      SELECT EXISTS (SELECT 1 FROM pg_database WHERE datname = 'chatbot_test') AS "exists"`;
    if (!rows[0]?.exists) {
      await admin.$executeRawUnsafe(`CREATE DATABASE "chatbot_test"`);
    }
  } catch (error) {
    throw new Error('Could not reach the test database. Start it with "docker compose up -d db".', {
      cause: error,
    });
  } finally {
    await admin.$disconnect();
  }

  execSync("npx prisma migrate deploy", {
    env: { ...process.env, DATABASE_URL: TEST_DATABASE_URL },
    stdio: "ignore",
  });
}
