/**
 * Offline providers that need no API key.
 *
 * - `MockEmbeddingProvider` hashes words into a fixed-size vector, so texts
 *   that share words end up close together. Crude, but deterministic, which is
 *   exactly what tests need.
 * - `MockChatProvider` "answers" by quoting the best passage.
 *
 * Used by the test suite and handy for working on the UI without a key.
 */
import {
  EMBEDDING_DIMENSIONS,
  type AnswerRequest,
  type ChatProvider,
  type EmbeddingProvider,
  type GroundedAnswer,
} from "./types.js";

const STOP_WORDS = new Set(
  "a an and are as at be but by can do does for from how i in is it me my of on or our please so that the this to was we what when where which who why will with you your".split(
    " ",
  ),
);

function tokenize(text: string): string[] {
  return (text.toLowerCase().match(/[a-z0-9]+/g) ?? []).filter((word) => !STOP_WORDS.has(word));
}

/** FNV-1a string hash. */
function hash(word: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < word.length; i++) {
    h ^= word.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function bagOfWordsVector(text: string): number[] {
  const vector = new Array<number>(EMBEDDING_DIMENSIONS).fill(0);
  for (const word of tokenize(text)) {
    const index = hash(word) % EMBEDDING_DIMENSIONS;
    vector[index] = (vector[index] ?? 0) + 1;
  }
  // pgvector can't compute cosine distance for an all-zero vector.
  const isEmpty = !vector.some((value) => value !== 0);
  if (isEmpty) vector[0] = 1e-6;
  return vector;
}

export class MockEmbeddingProvider implements EmbeddingProvider {
  readonly name = "mock";

  async embedDocuments(texts: string[]): Promise<number[][]> {
    return texts.map(bagOfWordsVector);
  }

  async embedQuery(text: string): Promise<number[]> {
    return bagOfWordsVector(text);
  }
}

export class MockChatProvider implements ChatProvider {
  readonly name = "mock";

  async answer(request: AnswerRequest): Promise<GroundedAnswer> {
    const best = request.passages[0];
    if (!best) {
      return {
        answer: "I'm not sure about that. Would you like me to connect you with a team member?",
        canAnswer: false,
        sourceRefs: [],
      };
    }
    const excerpt = best.content.length > 300 ? `${best.content.slice(0, 300)}…` : best.content;
    return { answer: `From "${best.title}": ${excerpt}`, canAnswer: true, sourceRefs: [best.ref] };
  }
}
