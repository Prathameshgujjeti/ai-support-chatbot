/** Test helpers for working with the test database. */
import { prisma } from "../../src/lib/prisma.js";

/** Empties every table, so each test starts from a clean database. */
export async function resetDatabase(): Promise<void> {
  await prisma.$executeRawUnsafe(`
    TRUNCATE "Workspace", "AdminUser", "Document", "DocumentChunk",
             "Conversation", "Message", "HandoffRequest"
    RESTART IDENTITY CASCADE`);
}

export { prisma };
