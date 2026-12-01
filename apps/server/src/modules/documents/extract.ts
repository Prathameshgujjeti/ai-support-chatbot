/**
 * Turns uploaded files and web pages into plain text.
 */
import * as cheerio from "cheerio";
import { extractText, getDocumentProxy } from "unpdf";
import { badRequest } from "../../lib/errors.js";
import { normalizeText } from "./chunker.js";

export async function extractPdfText(data: Buffer): Promise<string> {
  try {
    const pdf = await getDocumentProxy(new Uint8Array(data));
    const { text } = await extractText(pdf, { mergePages: true });
    return normalizeText(text);
  } catch {
    throw badRequest("Could not read this PDF. It may be damaged or password-protected.");
  }
}

export interface ExtractedPage {
  title: string;
  text: string;
}

/** Elements that never contain useful answer text. */
const NOISE = "script, style, noscript, svg, iframe, nav, header, footer, form, aside, [aria-hidden=true]";

export function extractHtmlText(html: string): ExtractedPage {
  const $ = cheerio.load(html);
  const title = $("title").first().text().trim() || $("h1").first().text().trim();

  $(NOISE).remove();
  // Put block elements on their own lines so paragraphs survive.
  $("p, div, section, article, li, h1, h2, h3, h4, h5, h6, br, tr").each((_, el) => {
    $(el).append("\n\n");
  });

  const root = $("main").first().length
    ? $("main").first()
    : $("article").first().length
      ? $("article").first()
      : $("body");
  return { title, text: normalizeText(root.text()) };
}
