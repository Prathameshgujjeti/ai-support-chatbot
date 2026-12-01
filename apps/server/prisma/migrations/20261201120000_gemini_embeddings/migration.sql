-- Keep each document's extracted text so it can be re-processed later.
ALTER TABLE "Document" ADD COLUMN "text" TEXT;

-- Switch embeddings from 1024 to 768 dimensions (Gemini embeddings, provider-neutral size).
-- Vectors of a different size can't be converted, so the column is recreated.
-- Re-process any existing documents after this migration.
DROP INDEX IF EXISTS "DocumentChunk_embedding_hnsw_idx";
ALTER TABLE "DocumentChunk" DROP COLUMN "embedding";
ALTER TABLE "DocumentChunk" ADD COLUMN "embedding" vector(768);

CREATE INDEX "DocumentChunk_embedding_hnsw_idx"
  ON "DocumentChunk" USING hnsw ("embedding" vector_cosine_ops);
