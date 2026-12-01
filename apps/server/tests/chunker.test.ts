import { describe, expect, it } from "vitest";
import { chunkText, normalizeText } from "../src/modules/documents/chunker.js";

const sentence = (n: number) => `This is sentence number ${n} about our coffee and shipping policy.`;
const paragraph = (from: number, count: number) =>
  Array.from({ length: count }, (_, i) => sentence(from + i)).join(" ");

describe("normalizeText", () => {
  it("collapses extra spaces and blank lines", () => {
    expect(normalizeText("  Hello   world \r\n\r\n\r\n\n Next\tline  ")).toBe("Hello world\n\nNext line");
  });
});

describe("chunkText", () => {
  it("returns nothing for empty text", () => {
    expect(chunkText("   \n\n ")).toEqual([]);
  });

  it("keeps short text as one chunk", () => {
    expect(chunkText("Short FAQ answer.")).toEqual(["Short FAQ answer."]);
  });

  it("never exceeds the max size", () => {
    const text = [paragraph(1, 20), paragraph(21, 20), paragraph(41, 20)].join("\n\n");
    const chunks = chunkText(text, { maxChars: 500, overlap: 100 });

    expect(chunks.length).toBeGreaterThan(3);
    for (const chunk of chunks) expect(chunk.length).toBeLessThanOrEqual(500);
  });

  it("covers every sentence of the input", () => {
    const text = paragraph(1, 40);
    const joined = chunkText(text, { maxChars: 400, overlap: 80 }).join(" ");

    for (let n = 1; n <= 40; n++) expect(joined).toContain(sentence(n));
  });

  it("repeats the end of each chunk at the start of the next", () => {
    const chunks = chunkText(paragraph(1, 30), { maxChars: 400, overlap: 100 });
    for (let i = 1; i < chunks.length; i++) {
      const previousEnd = chunks[i - 1]!.slice(-40);
      const firstWords = chunks[i]!.slice(0, 120);
      // The tail of one chunk reappears near the start of the next.
      expect(firstWords).toContain(previousEnd.split(" ").slice(-2).join(" "));
    }
  });

  it("splits a single huge word instead of looping forever", () => {
    const chunks = chunkText("x".repeat(2500), { maxChars: 1000, overlap: 100 });
    expect(chunks.join("").replace(/\s/g, "").length).toBeGreaterThanOrEqual(2500);
    for (const chunk of chunks) expect(chunk.length).toBeLessThanOrEqual(1000);
  });
});
