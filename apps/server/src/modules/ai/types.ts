/**
 * Provider-neutral AI interfaces.
 *
 * The rest of the app only talks to these interfaces, so the AI vendor can be
 * changed with one environment variable (`AI_PROVIDER`, `EMBEDDING_PROVIDER`)
 * and no code changes. Each business can pick the provider that fits its
 * budget: a free tier for demos, a premium model for production.
 */
import { z } from "zod";

/**
 * Size of every embedding vector. Must match `vector(768)` in the database
 * migration; changing it requires a new migration and re-processing documents.
 */
export const EMBEDDING_DIMENSIONS = 768;

export interface EmbeddingProvider {
  readonly name: string;
  /** Embeds document chunks for storage. Returns one vector per input, in order. */
  embedDocuments(texts: string[]): Promise<number[][]>;
  /** Embeds a visitor's question for searching. */
  embedQuery(text: string): Promise<number[]>;
}

/** A retrieved passage the model may use to answer. */
export interface ContextPassage {
  /** Short reference shown to the model, e.g. "1". */
  ref: string;
  title: string;
  content: string;
}

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

export interface AnswerRequest {
  businessName: string;
  question: string;
  passages: ContextPassage[];
  /** Earlier turns of this conversation, oldest first. */
  history: ChatTurn[];
}

/** The structured result every chat provider must return. */
export const groundedAnswerSchema = z.object({
  /** The reply shown to the visitor. */
  answer: z.string(),
  /** False when the passages don't contain the answer. Triggers the human handoff offer. */
  canAnswer: z.boolean(),
  /** `ref` values of the passages the answer relied on. */
  sourceRefs: z.array(z.string()),
});

export type GroundedAnswer = z.infer<typeof groundedAnswerSchema>;

export interface ChatProvider {
  readonly name: string;
  answer(request: AnswerRequest): Promise<GroundedAnswer>;
}
