/**
 * Seeds a demo workspace and admin so you can log in right away.
 *
 *   npm run db:seed
 *
 * Safe to run more than once: existing records are left as they are.
 * The demo credentials are for local development only.
 */
import bcrypt from "bcryptjs";
import { createPrismaClient } from "../src/lib/prisma-client.js";

const DEMO_EMAIL = process.env.SEED_ADMIN_EMAIL ?? "demo@example.com";
const DEMO_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? "demo-password-123";

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error("DATABASE_URL is not set. Copy .env.example to .env first.");
}

const prisma = createPrismaClient(databaseUrl);

async function main(): Promise<void> {
  const existing = await prisma.adminUser.findUnique({ where: { email: DEMO_EMAIL } });
  if (existing) {
    console.log(`Demo admin ${DEMO_EMAIL} already exists, nothing to do.`);
    return;
  }

  const admin = await prisma.adminUser.create({
    data: {
      email: DEMO_EMAIL,
      name: "Demo Admin",
      passwordHash: await bcrypt.hash(DEMO_PASSWORD, 12),
      workspace: {
        create: {
          name: "Acme Coffee Co.",
          handoffEmail: DEMO_EMAIL,
          welcomeMessage: "Hi! Ask me anything about Acme Coffee: orders, shipping or our beans.",
        },
      },
    },
    include: { workspace: true },
  });

  console.log("Seeded demo data:");
  console.log(`  Admin login:  ${DEMO_EMAIL} / ${DEMO_PASSWORD}`);
  console.log(`  Widget key:   ${admin.workspace.widgetKey}`);
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
