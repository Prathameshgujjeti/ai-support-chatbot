import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    globalSetup: ["tests/setup/globalSetup.ts"],
    // Test files share one database, so run them one at a time.
    fileParallelism: false,
    // Integration tests hit a real database; give slow machines some headroom.
    testTimeout: 15_000,
    hookTimeout: 30_000,
    // Tests get a valid config without needing a real .env file.
    env: {
      NODE_ENV: "test",
      LOG_LEVEL: "silent",
      DATABASE_URL: "postgresql://postgres:postgres@localhost:5433/chatbot_test",
      JWT_SECRET: "test-secret-that-is-at-least-32-characters-long",
      // Offline, deterministic AI so tests never need an API key.
      AI_PROVIDER: "mock",
      EMBEDDING_PROVIDER: "mock",
      DEMO_MODE: "true",
      // The mock embeddings are crude word overlap, so use a lower relevance bar.
      RAG_MIN_SIMILARITY: "0.15",
    },
  },
});
