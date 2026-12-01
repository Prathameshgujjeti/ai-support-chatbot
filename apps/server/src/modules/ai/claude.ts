/**
 * Anthropic Claude provider (answers).
 *
 * Uses structured outputs, so the reply is validated against the same schema
 * as every other provider. Server-side fallbacks are switched on: if Claude
 * declines a request for safety reasons, the API automatically retries it on a
 * suitable fallback model instead of returning nothing.
 *
 * Claude does not create embeddings; pair it with `EMBEDDING_PROVIDER=gemini`.
 */
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { buildQuestionMessage, buildSystemPrompt } from "./prompt.js";
import { groundedAnswerSchema, type AnswerRequest, type ChatProvider, type GroundedAnswer } from "./types.js";

const CANNOT_ANSWER: GroundedAnswer = {
  answer: "I'm not able to help with that one. Would you like me to connect you with a team member?",
  canAnswer: false,
  sourceRefs: [],
};

export class ClaudeChatProvider implements ChatProvider {
  readonly name = "claude";
  private readonly client: Anthropic;

  constructor(
    apiKey: string,
    private readonly model: string,
  ) {
    this.client = new Anthropic({ apiKey });
  }

  async answer(request: AnswerRequest): Promise<GroundedAnswer> {
    const response = await this.client.beta.messages.parse({
      model: this.model,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      // Support replies are short and grounded in given text; low effort keeps them fast and cheap.
      output_config: { effort: "low", format: betaZodOutputFormat(groundedAnswerSchema) },
      system: buildSystemPrompt(request.businessName),
      messages: [
        ...request.history.map((turn) => ({ role: turn.role, content: turn.content })),
        { role: "user", content: buildQuestionMessage(request) },
      ],
    });

    if (response.stop_reason === "refusal" || !response.parsed_output) return CANNOT_ANSWER;
    return response.parsed_output;
  }
}
