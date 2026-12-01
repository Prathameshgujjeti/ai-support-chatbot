/**
 * One-click public demo.
 *
 * When DEMO_MODE=true, anyone can open a shared "Acme Coffee Co." workspace
 * without signing up, which is ideal for portfolio visitors and client calls.
 *
 * - The demo admin has a random, never-stored password, so nobody can sign
 *   in to it with a password; the only way in is this endpoint.
 * - Every demo sign-in "self-heals" the workspace: settings go back to the
 *   defaults, any deleted or failed sample document is restored, and chats
 *   idle for 15+ minutes are cleared, so one visitor can't break or clutter
 *   the demo for the next.
 */
import { randomUUID } from "node:crypto";
import { hashPassword } from "../../lib/auth.js";
import { logger } from "../../lib/logger.js";
import { prisma } from "../../lib/prisma.js";
import { authResultFor, type AuthResult } from "../auth/auth.service.js";
import { createDocument, processDocument } from "../documents/documents.service.js";
import { DEMO_BUSINESS, DEMO_DOCUMENTS } from "./demo.data.js";

/** Reserved address (example.com never receives mail), so no real user can claim it. */
export const DEMO_EMAIL = "demo@supportbot.example.com";

/** Demo conversations idle for longer than this are removed when the next visitor arrives. */
export const DEMO_CHAT_TTL_MS = 15 * 60 * 1000;

/** Serialises concurrent first visits so the demo is only created once. */
let pending: Promise<string> | null = null;

export async function startDemoSession(): Promise<AuthResult> {
  pending ??= ensureDemoWorkspace().finally(() => {
    pending = null;
  });
  return authResultFor(await pending);
}

/** Creates or repairs the demo workspace and returns the demo admin's ID. */
async function ensureDemoWorkspace(): Promise<string> {
  let admin = await prisma.adminUser.findUnique({ where: { email: DEMO_EMAIL } });

  if (!admin) {
    admin = await prisma.adminUser.create({
      data: {
        email: DEMO_EMAIL,
        name: "Demo Visitor",
        passwordHash: await hashPassword(randomUUID()),
        workspace: { create: { name: DEMO_BUSINESS.name, welcomeMessage: DEMO_BUSINESS.welcomeMessage } },
      },
    });
    logger.info("Demo workspace created");
  } else {
    await prisma.workspace.update({
      where: { id: admin.workspaceId },
      data: { name: DEMO_BUSINESS.name, welcomeMessage: DEMO_BUSINESS.welcomeMessage, handoffEmail: null },
    });
  }

  // Keep the shared demo tidy: chats from earlier visitors expire once idle.
  await prisma.conversation.deleteMany({
    where: { workspaceId: admin.workspaceId, updatedAt: { lt: new Date(Date.now() - DEMO_CHAT_TTL_MS) } },
  });

  const existing = await prisma.document.findMany({
    where: { workspaceId: admin.workspaceId },
    select: { id: true, title: true, status: true },
  });

  const work: Promise<void>[] = [];
  for (const sample of DEMO_DOCUMENTS) {
    const document = existing.find((d) => d.title === sample.title);
    if (!document) {
      const created = await createDocument({
        workspaceId: admin.workspaceId,
        title: sample.title,
        source: "TEXT",
        text: sample.text,
      });
      work.push(created.processing);
    } else if (document.status === "FAILED") {
      work.push(processDocument(document.id));
    }
  }
  // Wait so the first visitor lands on a demo that can already answer.
  await Promise.all(work);

  return admin.id;
}
