/** Persist handoffs before notifying: SMTP outages must never lose a visitor's request. */
import { notFound } from "../../lib/errors.js";
import { prisma } from "../../lib/prisma.js";
import { getMailer } from "../../lib/mailer.js";
import { logger } from "../../lib/logger.js";
const escapeHtml = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c,
  );
export async function requestHandoff(
  workspaceId: string,
  input: { visitorId: string; conversationId: string; email: string; note?: string },
) {
  const conversation = await prisma.conversation.findFirst({
    where: { id: input.conversationId, workspaceId, visitorId: input.visitorId },
    include: { messages: { orderBy: { createdAt: "asc" } } },
  });
  if (!conversation) throw notFound("Conversation not found");
  const handoff = await prisma.$transaction(async (tx) => {
    await tx.conversation.updateMany({
      where: { id: conversation.id, workspaceId, visitorId: input.visitorId },
      data: { status: "HANDED_OFF", visitorEmail: input.email },
    });
    return tx.handoffRequest.upsert({
      where: { conversationId: conversation.id },
      create: {
        workspaceId,
        conversationId: conversation.id,
        visitorEmail: input.email,
        reason: input.note ?? null,
      },
      update: { visitorEmail: input.email, reason: input.note ?? null, resolvedAt: null, notifiedAt: null },
    });
  });
  try {
    const workspace = await prisma.workspace.findUniqueOrThrow({
      where: { id: workspaceId },
      include: { admins: { select: { email: true } } },
    });
    const text = [
      `Visitor: ${input.email}`,
      `Note: ${input.note ?? "(none)"}`,
      "",
      ...conversation.messages.map((m) => `${m.role}: ${m.content}`),
    ].join("\n");
    await getMailer().send({
      to: workspace.handoffEmail ? [workspace.handoffEmail] : workspace.admins.map((a) => a.email),
      replyTo: input.email,
      subject: `Human support requested — ${workspace.name}`,
      text,
      html: `<h1>Human support requested</h1><pre>${escapeHtml(text)}</pre>`,
    });
    await prisma.handoffRequest.updateMany({
      where: { id: handoff.id, workspaceId },
      data: { notifiedAt: new Date() },
    });
  } catch (error) {
    logger.error({ err: error, handoffId: handoff.id }, "Handoff notification failed");
  }
  return { id: handoff.id };
}
