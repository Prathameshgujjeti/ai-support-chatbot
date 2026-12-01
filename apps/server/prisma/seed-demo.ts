/** Idempotent sample knowledge; only new or failed documents consume embeddings. */
import { prisma } from "../src/lib/prisma.js";
import { createDocument, processDocument } from "../src/modules/documents/documents.service.js";
const documents: [string, string][] = [
  [
    "Acme FAQ",
    "Acme Coffee Co. sells freshly roasted whole bean and ground coffee. Our House Blend has notes of chocolate and caramel. We offer decaf and oat milk. Contact support for allergens before ordering.",
  ],
  [
    "Acme Shipping",
    "We ship coffee within 2 business days. Standard delivery takes 3–5 business days. Shipping is free on orders over $40, otherwise $5. We currently ship within the United States.",
  ],
  [
    "Acme Returns",
    "Unopened coffee can be returned within 14 days of delivery. Email support with your order number before returning. Damaged or incorrect orders are replaced free of charge. Refunds arrive in 5–10 business days.",
  ],
  [
    "Acme Opening Hours",
    "Our café at 123 Market Street is open Monday to Friday 7am–6pm, Saturday 8am–5pm and Sunday 9am–3pm. Holiday hours may differ. Online orders are accepted at any time.",
  ],
];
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
