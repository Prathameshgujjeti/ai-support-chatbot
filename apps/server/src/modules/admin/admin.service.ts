/**
 * Data for the admin panel: dashboard stats, chat history, unanswered
 * questions and workspace settings. Every query is scoped to one workspace.
 */
import type { Prisma } from "../../generated/prisma/client.js";
import { notFound } from "../../lib/errors.js";
import { prisma } from "../../lib/prisma.js";

const DAY_MS = 24 * 60 * 60 * 1000;

export interface DashboardStats {
  documents: { total: number; ready: number; failed: number };
  /** Activity in the last 30 days. */
  last30Days: {
    conversations: number;
    questions: number;
    unanswered: number;
    /** Share of questions the bot answered, 0–1 (null when there were none). */
    answerRate: number | null;
  };
  /** Unanswered questions nobody has handled yet. */
  openUnanswered: number;
  openHandoffs: number;
}

export async function getStats(workspaceId: string): Promise<DashboardStats> {
  const since = new Date(Date.now() - 30 * DAY_MS);
  const recentUserMessages: Prisma.MessageWhereInput = {
    role: "USER",
    createdAt: { gte: since },
    conversation: { workspaceId },
  };

  const [documentsByStatus, conversations, questions, unanswered, openUnanswered] = await Promise.all([
    prisma.document.groupBy({ by: ["status"], where: { workspaceId }, _count: { _all: true } }),
    prisma.conversation.count({ where: { workspaceId, createdAt: { gte: since } } }),
    prisma.message.count({ where: recentUserMessages }),
    prisma.message.count({ where: { ...recentUserMessages, unanswered: true } }),
    prisma.message.count({ where: { unanswered: true, resolvedAt: null, conversation: { workspaceId } } }),
  ]);

  const countFor = (status: string) =>
    documentsByStatus.find((row) => row.status === status)?._count._all ?? 0;

  return {
    documents: {
      total: documentsByStatus.reduce((sum, row) => sum + row._count._all, 0),
      ready: countFor("READY"),
      failed: countFor("FAILED"),
    },
    last30Days: {
      conversations,
      questions,
      unanswered,
      answerRate: questions === 0 ? null : (questions - unanswered) / questions,
    },
    openUnanswered,
    openHandoffs: await prisma.handoffRequest.count({ where: { workspaceId, resolvedAt: null } }),
  };
}

export interface ConversationListItem {
  id: string;
  visitorId: string;
  visitorEmail: string | null;
  status: string;
  createdAt: Date;
  updatedAt: Date;
  messageCount: number;
  /** The visitor's first message, as a preview. */
  firstQuestion: string | null;
  /** Has a question the bot couldn't answer that nobody has resolved yet. */
  hasUnanswered: boolean;
}

export interface Page<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
}

export async function listConversations(
  workspaceId: string,
  page: number,
  pageSize: number,
): Promise<Page<ConversationListItem>> {
  const where: Prisma.ConversationWhereInput = { workspaceId };
  const [total, rows] = await Promise.all([
    prisma.conversation.count({ where }),
    prisma.conversation.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        _count: { select: { messages: true } },
        messages: {
          where: { role: "USER" },
          orderBy: { createdAt: "asc" },
          take: 1,
          select: { content: true },
        },
      },
    }),
  ]);

  const unansweredIds = new Set(
    (
      await prisma.message.findMany({
        where: { conversationId: { in: rows.map((r) => r.id) }, unanswered: true, resolvedAt: null },
        select: { conversationId: true },
        distinct: ["conversationId"],
      })
    ).map((m) => m.conversationId),
  );

  return {
    page,
    pageSize,
    total,
    items: rows.map((row) => ({
      id: row.id,
      visitorId: row.visitorId,
      visitorEmail: row.visitorEmail,
      status: row.status,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      messageCount: row._count.messages,
      firstQuestion: row.messages[0]?.content ?? null,
      hasUnanswered: unansweredIds.has(row.id),
    })),
  };
}

export async function getConversation(workspaceId: string, id: string) {
  const conversation = await prisma.conversation.findFirst({
    where: { id, workspaceId },
    include: {
      messages: {
        orderBy: { createdAt: "asc" },
        select: { id: true, role: true, content: true, unanswered: true, sources: true, createdAt: true },
      },
    },
  });
  if (!conversation) throw notFound("Conversation not found");
  return conversation;
}

export function listUnanswered(workspaceId: string, includeResolved: boolean) {
  return prisma.message.findMany({
    where: {
      unanswered: true,
      ...(includeResolved ? {} : { resolvedAt: null }),
      conversation: { workspaceId },
    },
    orderBy: { createdAt: "desc" },
    take: 200,
    select: { id: true, content: true, createdAt: true, resolvedAt: true, conversationId: true },
  });
}

export async function setUnansweredResolved(workspaceId: string, messageId: string, resolved: boolean) {
  const { count } = await prisma.message.updateMany({
    where: { id: messageId, unanswered: true, conversation: { workspaceId } },
    data: { resolvedAt: resolved ? new Date() : null },
  });
  if (count === 0) throw notFound("Question not found");
}

const workspaceSelect = {
  id: true,
  name: true,
  widgetKey: true,
  handoffEmail: true,
  welcomeMessage: true,
} satisfies Prisma.WorkspaceSelect;

export function getWorkspace(workspaceId: string) {
  return prisma.workspace.findUniqueOrThrow({ where: { id: workspaceId }, select: workspaceSelect });
}

export interface WorkspaceUpdate {
  name?: string;
  handoffEmail?: string | null;
  welcomeMessage?: string;
}

export function updateWorkspace(workspaceId: string, data: WorkspaceUpdate) {
  return prisma.workspace.update({ where: { id: workspaceId }, data, select: workspaceSelect });
}
