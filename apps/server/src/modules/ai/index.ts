/**
 * Picks the AI providers configured by `AI_PROVIDER` and `EMBEDDING_PROVIDER`.
 *
 * Providers are created on first use, so the server starts (and the health
 * checks pass) even before API keys are added. A missing key produces a clear
 * 503 error the first time the feature is actually used.
 */
import { env } from "../../config/env.js";
import { AppError } from "../../lib/errors.js";
import { ClaudeChatProvider } from "./claude.js";
import { GeminiChatProvider, GeminiEmbeddingProvider } from "./gemini.js";
import { MockChatProvider, MockEmbeddingProvider } from "./mock.js";
import type { ChatProvider, EmbeddingProvider } from "./types.js";

export * from "./types.js";

let embeddingProvider: EmbeddingProvider | undefined;
let chatProvider: ChatProvider | undefined;

function missingKey(variable: string): AppError {
  return new AppError(503, "AI_NOT_CONFIGURED", `The AI service is not configured. Set ${variable}.`);
}

export function getEmbeddingProvider(): EmbeddingProvider {
  if (!embeddingProvider) {
    switch (env.EMBEDDING_PROVIDER) {
      case "gemini":
        if (!env.GEMINI_API_KEY) throw missingKey("GEMINI_API_KEY");
        embeddingProvider = new GeminiEmbeddingProvider(env.GEMINI_API_KEY, env.GEMINI_EMBEDDING_MODEL);
        break;
      case "mock":
        embeddingProvider = new MockEmbeddingProvider();
        break;
    }
  }
  return embeddingProvider;
}

export function getChatProvider(): ChatProvider {
  if (!chatProvider) {
    switch (env.AI_PROVIDER) {
      case "gemini":
        if (!env.GEMINI_API_KEY) throw missingKey("GEMINI_API_KEY");
        chatProvider = new GeminiChatProvider(env.GEMINI_API_KEY, env.GEMINI_MODEL);
        break;
      case "claude":
        if (!env.ANTHROPIC_API_KEY) throw missingKey("ANTHROPIC_API_KEY");
        chatProvider = new ClaudeChatProvider(env.ANTHROPIC_API_KEY, env.CLAUDE_MODEL);
        break;
      case "mock":
        chatProvider = new MockChatProvider();
        break;
    }
  }
  return chatProvider;
}
