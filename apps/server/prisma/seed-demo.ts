/** Idempotent sample knowledge; only new or failed documents consume embeddings. */
import { prisma } from "../src/lib/prisma.js";
import { DEMO_DOCUMENTS } from "../src/modules/demo/demo.data.js";
import { createDocument, processDocument } from "../src/modules/documents/documents.service.js";
const documents: [string, string][] = DEMO_DOCUMENTS.map((d) => [d.title, d.text]);
async function main() {
  // db:seed:demo runs the base account seed before this script.
  const admin = await prisma.adminUser.findUniqueOrThrow({
    where: { email: process.env.SEED_ADMIN_EMAIL ?? "demo@example.com" },
  });
  for (const [title, text] of documents) {
    const existing = await prisma.document.findFirst({ where: { workspaceId: admin.workspaceId, title } });
    if (!existing) {
      const result = await createDocument({
        workspaceId: admin.workspaceId,
        title,
        text,
        source: "TEXT",
      });
      await result.processing;
      if (
        (
          await prisma.document.findFirstOrThrow({
            where: { id: result.document.id, workspaceId: admin.workspaceId },
          })
        ).status !== "READY"
      )
        throw new Error(`Embedding failed: ${title}`);
    } else if (existing.status === "FAILED") {
      await processDocument(existing.id);
      if (
        (
          await prisma.document.findFirstOrThrow({
            where: { id: existing.id, workspaceId: admin.workspaceId },
          })
        ).status !== "READY"
      )
        throw new Error(`Embedding failed: ${title}`);
    }
  }
}
main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
