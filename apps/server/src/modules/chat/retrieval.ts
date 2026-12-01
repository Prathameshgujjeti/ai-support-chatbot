/**
 * Semantic search over a workspace's document chunks (the "R" in RAG).
 *
 * The question's embedding is compared with every chunk embedding using
 * pgvector's cosine distance operator `<=>`, served by the HNSW index.
 * Similarity = 1 - distance, so 1.0 means identical meaning.
 */
import { prisma } from "../../lib/prisma.js";
import { toVectorLiteral } from "../documents/documents.service.js";

export interface RetrievedChunk {
  chunkId: string;
  documentId: string;
  title: string;
  content: string;
  /** Cosine similarity, 0 (unrelated) to 1 (identical). */
  similarity: number;
}

export async function searchChunks(
  workspaceId: string,
  queryEmbedding: number[],
  options: { limit: number; minSimilarity: number },
): Promise<RetrievedChunk[]> {
  const vector = toVectorLiteral(queryEmbedding);

  const rows = await prisma.$queryRaw<RetrievedChunk[]>`
    SELECT c."id"         AS "chunkId",
           c."documentId" AS "documentId",
           d."title"      AS "title",
           c."content"    AS "content",
           (1 - (c."embedding" <=> ${vector}::vector))::float8 AS "similarity"
    FROM "DocumentChunk" c
    JOIN "Document" d ON d."id" = c."documentId"
    WHERE c."workspaceId" = ${workspaceId}
      AND d."status" = 'READY'
      AND c."embedding" IS NOT NULL
    ORDER BY c."embedding" <=> ${vector}::vector
    LIMIT ${options.limit}`;

  return rows.filter((row) => row.similarity >= options.minSimilarity);
}
