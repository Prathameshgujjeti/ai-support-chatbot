/**
 * Splits long text into overlapping chunks for embedding.
 *
 * Why chunks: a whole document is too broad to match a specific question, and
 * too long to send to the model every time. Chunks of a few paragraphs match
 * questions precisely and keep prompts small.
 *
 * Why overlap: a sentence that answers a question may sit on a chunk boundary.
 * Repeating the end of each chunk at the start of the next keeps it intact.
 *
 * The splitter prefers natural boundaries: paragraphs first, then sentences,
 * then words, and only cuts mid-word for absurdly long "words".
 */

export interface ChunkOptions {
  /** Target maximum characters per chunk (default 1200, roughly 250 words). */
  maxChars?: number;
  /** Characters of the previous chunk repeated at the start of the next (default 200). */
  overlap?: number;
}

/** Collapses runs of spaces and blank lines left over from PDF/HTML extraction. */
export function normalizeText(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t\f\v\u00a0]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function chunkText(text: string, options: ChunkOptions = {}): string[] {
  const maxChars = options.maxChars ?? 1200;
  const overlap = Math.min(options.overlap ?? 200, Math.floor(maxChars / 2));

  const normalized = normalizeText(text);
  if (!normalized) return [];

  // Leave room for the overlap and the joining space, so no chunk exceeds maxChars.
  const pieces = splitIntoPieces(normalized, maxChars - overlap - 1);
  const chunks: string[] = [];
  let current = "";

  for (const piece of pieces) {
    if (current && current.length + 1 + piece.length > maxChars) {
      chunks.push(current.trim());
      current = tail(current, overlap);
    }
    current += (current ? " " : "") + piece.trim();
  }
  if (current.trim()) chunks.push(current.trim());

  return chunks;
}

/** Breaks text into pieces no longer than `limit`, on the most natural boundary available. */
function splitIntoPieces(text: string, limit: number): string[] {
  const result: string[] = [];
  for (const paragraph of text.split(/\n{2,}/)) {
    if (paragraph.length <= limit) {
      result.push(paragraph);
      continue;
    }
    for (const sentence of paragraph.split(/(?<=[.!?])\s+/)) {
      if (sentence.length <= limit) {
        result.push(sentence);
        continue;
      }
      result.push(...splitByWords(sentence, limit));
    }
  }
  return result.filter((piece) => piece.trim().length > 0);
}

function splitByWords(text: string, limit: number): string[] {
  const parts: string[] = [];
  let current = "";
  for (const word of text.split(/\s+/)) {
    if (word.length > limit) {
      if (current) parts.push(current);
      for (let i = 0; i < word.length; i += limit) parts.push(word.slice(i, i + limit));
      current = "";
    } else if (current.length + word.length + 1 > limit) {
      parts.push(current);
      current = word;
    } else {
      current = current ? `${current} ${word}` : word;
    }
  }
  if (current) parts.push(current);
  return parts;
}

/** The last `length` characters of `text`, starting at a word boundary. */
function tail(text: string, length: number): string {
  if (length <= 0) return "";
  const slice = text.slice(-length);
  const firstSpace = slice.indexOf(" ");
  return firstSpace === -1 ? slice : slice.slice(firstSpace + 1);
}
