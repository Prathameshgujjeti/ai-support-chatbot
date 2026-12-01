/**
 * Retries short-lived AI provider failures.
 *
 * Hosted models (especially free tiers) occasionally return "overloaded"
 * (503), "rate limited" (429) or a malformed structured reply. These usually
 * succeed a second later, so we retry a couple of times with backoff instead
 * of showing the visitor an error. Permanent errors (bad key, bad request)
 * fail immediately.
 */
import { ZodError } from "zod";
import { logger } from "../../lib/logger.js";

const RETRYABLE_STATUS = new Set([408, 429, 500, 502, 503, 504]);

export function isRetryable(error: unknown): boolean {
  if (error instanceof ZodError || error instanceof SyntaxError) return true; // malformed JSON reply
  if (typeof error === "object" && error !== null) {
    const status =
      (error as { status?: unknown; code?: unknown }).status ?? (error as { code?: unknown }).code;
    if (typeof status === "number") return RETRYABLE_STATUS.has(status);
    const name = (error as { name?: unknown }).name;
    if (name === "TimeoutError" || name === "AbortError") return true;
    const message = String((error as { message?: unknown }).message ?? "");
    if (/fetch failed|ECONNRESET|ETIMEDOUT|overloaded|UNAVAILABLE|RESOURCE_EXHAUSTED/i.test(message))
      return true;
  }
  return false;
}

export async function withRetry<T>(
  label: string,
  fn: () => Promise<T>,
  { attempts = 3, baseDelayMs = 800 }: { attempts?: number; baseDelayMs?: number } = {},
): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn();
    } catch (error) {
      if (attempt >= attempts || !isRetryable(error)) throw error;
      const delay = baseDelayMs * 2 ** (attempt - 1) + Math.floor(Math.random() * 250);
      logger.warn({ err: error, attempt, delay }, `${label} failed, retrying`);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
}
