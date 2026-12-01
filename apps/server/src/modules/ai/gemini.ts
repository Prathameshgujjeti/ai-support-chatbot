/**
 * Google Gemini provider (embeddings and answers).
 *
 * Gemini's API has a free tier, which makes it a good default for demos.
 * Note: on the free tier Google may use requests to improve its products, so
 * use demo documents only, never confidential customer data.
 */
import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { buildQuestionMessage, buildSystemPrompt } from "./prompt.js";
import { withRetry } from "./retry.js";
import {
  EMBEDDING_DIMENSIONS,
  groundedAnswerSchema,
  type AnswerRequest,
  type ChatProvider,
  type EmbeddingProvider,
  type GroundedAnswer,
} from "./types.js";

/** The Gemini embeddings endpoint accepts at most 100 texts per request. */
const EMBED_BATCH_SIZE = 100;

const answerJsonSchema = z.toJSONSchema(groundedAnswerSchema);

export class GeminiEmbeddingProvider implements EmbeddingProvider {
  readonly name = "gemini";
  private readonly client: GoogleGenAI;

  constructor(
    apiKey: string,
    private readonly model: string,
  ) {
    this.client = new GoogleGenAI({ apiKey });
  }

  async embedDocuments(texts: string[]): Promise<number[][]> {
    const vectors: number[][] = [];
    for (let i = 0; i < texts.length; i += EMBED_BATCH_SIZE) {
      vectors.push(...(await this.embed(texts.slice(i, i + EMBED_BATCH_SIZE), "RETRIEVAL_DOCUMENT")));
    }
    return vectors;
  }

  async embedQuery(text: string): Promise<number[]> {
    const [vector] = await this.embed([text], "RETRIEVAL_QUERY");
    if (!vector) throw new Error("Gemini returned no embedding");
    return vector;
  }

  private async embed(texts: string[], taskType: string): Promise<number[][]> {
    const response = await withRetry("Gemini embedding", () =>
      this.client.models.embedContent({
        model: this.model,
        contents: texts,
        config: { taskType, outputDimensionality: EMBEDDING_DIMENSIONS },
      }),
    );
    const vectors = (response.embeddings ?? []).map((embedding) => embedding.values ?? []);
    if (vectors.length !== texts.length || vectors.some((v) => v.length !== EMBEDDING_DIMENSIONS)) {
      throw new Error(`Gemini returned ${vectors.length} embeddings for ${texts.length} texts`);
    }
    return vectors;
  }
}

export class GeminiChatProvider implements ChatProvider {
  readonly name = "gemini";
  private readonly client: GoogleGenAI;

  constructor(
    apiKey: string,
    private readonly model: string,
  ) {
    this.client = new GoogleGenAI({ apiKey });
  }

  async answer(request: AnswerRequest): Promise<GroundedAnswer> {
    // The whole call is retried, including parsing, so a malformed reply gets a second chance.
    return withRetry("Gemini answer", () => this.generate(request));
  }

  private async generate(request: AnswerRequest): Promise<GroundedAnswer> {
    const response = await this.client.models.generateContent({
      model: this.model,
      contents: [
        ...request.history.map((turn) => ({
          role: turn.role === "assistant" ? "model" : "user",
          parts: [{ text: turn.content }],
        })),
        { role: "user", parts: [{ text: buildQuestionMessage(request) }] },
      ],
      config: {
        systemInstruction: buildSystemPrompt(request.businessName),
        responseMimeType: "application/json",
        responseJsonSchema: answerJsonSchema,
        maxOutputTokens: 2048,
      },
    });

    return groundedAnswerSchema.parse(JSON.parse(response.text ?? ""));
  }
}
