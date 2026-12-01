/**
 * Answers a website visitor's question.
 *
 *   1. Find (or start) the visitor's conversation and save their message.
 *   2. Embed the question and retrieve the most relevant chunks.
 *   3. If nothing relevant is found, don't call the model at all: the bot
 *      can't know the answer, so it offers a human straight away.
 *   4. Otherwise ask the model for a grounded, structured answer.
 *   5. Save the reply with its sources. Questions the bot couldn't answer are
 *      flagged so the business can see gaps in its documents.
 */
import type { Prisma } from "../../generated/prisma/client.js";
import { env } from "../../config/env.js";
import { notFound } from "../../lib/errors.js";
import { logger } from "../../lib/logger.js";
import { prisma } from "../../lib/prisma.js";
import { getChatProvider, getEmbeddingProvider, type ChatTurn, type GroundedAnswer } from "../ai/index.js";
import { searchChunks, type RetrievedChunk } from "./retrieval.js";

/** How many earlier messages are sent to the model for follow-up questions. */
const HISTORY_MESSAGES = 6;

export const NO_ANSWER_REPLY =
  "I'm not sure about that one. Would you like me to connect you with someone from our team?";

const ERROR_REPLY =
  "Sorry, I'm having trouble answering right now. Would you like me to connect you with someone from our team?";

export interface VisitorMessageInput {
  workspace: { id: string; name: string };
  visitorId: string;
  conversationId?: string;
  message: string;
}

export interface SourceRef {
  documentId: string;
  title: string;
}

export interface ChatReply {
  conversationId: string;
  messageId: string;
  answer: string;
  canAnswer: boolean;
  sources: SourceRef[];
  /** True when the widget should offer to hand over to a human. */
  suggestHandoff: boolean;
}

export async function answerVisitorMessage(input: VisitorMessageInput): Promise<ChatReply> {
  const conversation = await findOrStartConversation(input);
  const history = await recentHistory(conversation.id);

  const userMessage = await prisma.message.create({
    data: { conversationId: conversation.id, role: "USER", content: input.message },
  });

  const chunks = await retrieve(input.workspace.id, input.message);
  const result = await generate(input.workspace.name, input.message, chunks, history);

  const sources = pickSources(result, chunks);
  const sourcesJson: Prisma.InputJsonValue = sources.map((chunk) => ({
    chunkId: chunk.chunkId,
    documentId: chunk.documentId,
    title: chunk.title,
    similarity: Number(chunk.similarity.toFixed(4)),
  }));

  const [assistantMessage] = await prisma.$transaction([
    prisma.message.create({
      data: {
        conversationId: conversation.id,
        role: "ASSISTANT",
        content: result.answer,
        sources: sourcesJson,
      },
    }),
    ...(result.canAnswer
      ? []
      : [prisma.message.update({ where: { id: userMessage.id }, data: { unanswered: true } })]),
    prisma.conversation.update({ where: { id: conversation.id }, data: { updatedAt: new Date() } }),
  ]);

  return {
    conversationId: conversation.id,
    messageId: assistantMessage.id,
    answer: result.answer,
    canAnswer: result.canAnswer,
    sources: dedupeByDocument(sources),
    suggestHandoff: !result.canAnswer,
  };
}

async function findOrStartConversation(input: VisitorMessageInput) {
  if (input.conversationId) {
    const existing = await prisma.conversation.findFirst({
      where: { id: input.conversationId, workspaceId: input.workspace.id, visitorId: input.visitorId },
    });
    if (!existing) throw notFound("Conversation not found");
    return existing;
  }
  return prisma.conversation.create({
    data: { workspaceId: input.workspace.id, visitorId: input.visitorId },
  });
}

async function recentHistory(conversationId: string): Promise<ChatTurn[]> {
  const messages = await prisma.message.findMany({
    where: { conversationId },
    orderBy: { createdAt: "desc" },
    take: HISTORY_MESSAGES,
    select: { role: true, content: true },
  });
  return messages.reverse().map((m) => ({
    role: m.role === "USER" ? ("user" as const) : ("assistant" as const),
    content: m.content,
  }));
}

async function retrieve(workspaceId: string, question: string): Promise<RetrievedChunk[]> {
  const embedding = await getEmbeddingProvider().embedQuery(question);
  return searchChunks(workspaceId, embedding, {
    limit: env.RAG_TOP_K,
    minSimilarity: env.RAG_MIN_SIMILARITY,
  });
}

async function generate(
  businessName: string,
  question: string,
  chunks: RetrievedChunk[],
  history: ChatTurn[],
): Promise<GroundedAnswer> {
  if (chunks.length === 0) return { answer: NO_ANSWER_REPLY, canAnswer: false, sourceRefs: [] };

  try {
    return await getChatProvider().answer({
      businessName,
      question,
      history,
      // Passages are numbered 1..n; the model cites them by these refs.
      passages: chunks.map((chunk, index) => ({
        ref: String(index + 1),
        title: chunk.title,
        content: chunk.content,
      })),
    });
  } catch (error) {
    // Keep the conversation going for the visitor, and record the failure.
    logger.error({ err: error }, "Chat provider failed");
    return { answer: ERROR_REPLY, canAnswer: false, sourceRefs: [] };
  }
}

function pickSources(answer: GroundedAnswer, chunks: RetrievedChunk[]): RetrievedChunk[] {
  if (!answer.canAnswer) return [];
  const byRef = new Map(chunks.map((chunk, index) => [String(index + 1), chunk]));
  return answer.sourceRefs.map((ref) => byRef.get(ref)).filter((chunk): chunk is RetrievedChunk => !!chunk);
}

function dedupeByDocument(chunks: RetrievedChunk[]): SourceRef[] {
  const seen = new Map<string, SourceRef>();
  for (const chunk of chunks) {
    if (!seen.has(chunk.documentId))
      seen.set(chunk.documentId, { documentId: chunk.documentId, title: chunk.title });
  }
  return [...seen.values()];
}
