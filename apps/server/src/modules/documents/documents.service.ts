/**
 * Document ingestion: store a document, then chunk and embed it.
 *
 * Creating a document returns immediately with status PENDING; the slow part
 * (embedding) runs in the background and moves it to READY or FAILED. The
 * admin panel polls the status. For high volume this background step would
 * move to a job queue (e.g. SQS or BullMQ); the function boundary is already
 * in place for that.
 */
import { randomUUID } from "node:crypto";
import type { Document, DocumentSource, Prisma } from "../../generated/prisma/client.js";
import { badRequest, notFound } from "../../lib/errors.js";
import { logger } from "../../lib/logger.js";
import { prisma } from "../../lib/prisma.js";
import { getEmbeddingProvider } from "../ai/index.js";
import { chunkText } from "./chunker.js";

/** Fields returned to the admin panel (the full text and vectors stay server-side). */
export const documentSelect = {
  id: true,
  title: true,
  source: true,
  sourceUrl: true,
  status: true,
  error: true,
  chunkCount: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.DocumentSelect;

export type DocumentSummary = Prisma.DocumentGetPayload<{ select: typeof documentSelect }>;

/** Largest amount of text accepted per document (about 100 pages). */
const MAX_TEXT_CHARS = 300_000;

export interface NewDocument {
  workspaceId: string;
  title: string;
  source: DocumentSource;
  text: string;
  sourceUrl?: string;
}

export interface CreatedDocument {
  document: DocumentSummary;
  /** Resolves when background processing finishes. Routes ignore it; tests await it. */
  processing: Promise<void>;
}

export async function createDocument(input: NewDocument): Promise<CreatedDocument> {
  const text = input.text.trim();
  if (!text) throw badRequest("No readable text was found in this document");
  if (text.length > MAX_TEXT_CHARS) {
    throw badRequest(`Document is too long (${text.length.toLocaleString()} characters, limit 300,000)`);
  }

  const document = await prisma.document.create({
    data: {
      workspaceId: input.workspaceId,
      title: input.title,
      source: input.source,
      sourceUrl: input.sourceUrl ?? null,
      text,
    },
    select: documentSelect,
  });

  return { document, processing: processDocument(document.id) };
}

/**
 * Chunks and embeds a document, replacing any previous chunks.
 * Never throws: failures are recorded on the document for the admin to see.
 */
export async function processDocument(documentId: string): Promise<void> {
  const document = await prisma.document.update({
    where: { id: documentId },
    data: { status: "PROCESSING", error: null },
  });

  try {
    const chunks = chunkText(document.text ?? "");
    if (chunks.length === 0) throw new Error("No readable text was found in this document");

    const vectors = await getEmbeddingProvider().embedDocuments(chunks);
    await replaceChunks(document, chunks, vectors);

    await prisma.document.update({
      where: { id: documentId },
      data: { status: "READY", chunkCount: chunks.length },
    });
    logger.info({ documentId, chunks: chunks.length }, "Document processed");
  } catch (error) {
    logger.error({ err: error, documentId }, "Document processing failed");
    await prisma.document
      .update({
        where: { id: documentId },
        data: { status: "FAILED", chunkCount: 0, error: describeError(error) },
      })
      .catch(() => undefined); // The document may have been deleted meanwhile.
  }
}

async function replaceChunks(document: Document, chunks: string[], vectors: number[][]): Promise<void> {
  await prisma.$transaction([
    prisma.documentChunk.deleteMany({ where: { documentId: document.id } }),
    // Prisma has no vector type, so chunks are inserted with parameterised raw SQL.
    ...chunks.map(
      (content, index) => prisma.$executeRaw`
        INSERT INTO "DocumentChunk" ("id", "documentId", "workspaceId", "chunkIndex", "content", "embedding")
        VALUES (${randomUUID()}, ${document.id}, ${document.workspaceId}, ${index}, ${content},
                ${toVectorLiteral(vectors[index])}::vector)`,
    ),
  ]);
}

/** pgvector's text format: "[0.1,0.2,...]". */
export function toVectorLiteral(vector: number[] | undefined): string {
  if (!vector) throw new Error("Missing embedding for chunk");
  return `[${vector.join(",")}]`;
}

function describeError(error: unknown): string {
  if (error instanceof Error && error.message) return error.message.slice(0, 500);
  return "Processing failed";
}

// --- Queries scoped to a workspace ---------------------------------------

export function listDocuments(workspaceId: string): Promise<DocumentSummary[]> {
  return prisma.document.findMany({
    where: { workspaceId },
    orderBy: { createdAt: "desc" },
    select: documentSelect,
  });
}

export async function getDocument(workspaceId: string, id: string): Promise<DocumentSummary> {
  const document = await prisma.document.findFirst({ where: { id, workspaceId }, select: documentSelect });
  if (!document) throw notFound("Document not found");
  return document;
}

export async function deleteDocument(workspaceId: string, id: string): Promise<void> {
  const { count } = await prisma.document.deleteMany({ where: { id, workspaceId } });
  if (count === 0) throw notFound("Document not found");
}

export async function reprocessDocument(workspaceId: string, id: string): Promise<CreatedDocument> {
  await getDocument(workspaceId, id);
  const processing = processDocument(id);
  const document = await prisma.document.findUniqueOrThrow({ where: { id }, select: documentSelect });
  return { document, processing };
}
