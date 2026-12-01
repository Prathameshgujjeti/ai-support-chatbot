import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { isRetryable, withRetry } from "../src/modules/ai/retry.js";

const status = (code: number) => Object.assign(new Error(`HTTP ${code}`), { status: code });

describe("isRetryable", () => {
  it("retries overloads, rate limits and malformed replies", () => {
    expect(isRetryable(status(503))).toBe(true);
    expect(isRetryable(status(429))).toBe(true);
    expect(isRetryable(new SyntaxError("Unexpected end of JSON input"))).toBe(true);
    expect(isRetryable(z.object({ a: z.string() }).safeParse({}).error)).toBe(true);
  });

  it("does not retry permanent errors", () => {
    expect(isRetryable(status(400))).toBe(false);
    expect(isRetryable(status(401))).toBe(false);
    expect(isRetryable(new Error("API key not valid"))).toBe(false);
  });
});

describe("withRetry", () => {
  it("succeeds after a temporary failure", async () => {
    const fn = vi.fn().mockRejectedValueOnce(status(503)).mockResolvedValueOnce("ok");
    await expect(withRetry("test", fn, { baseDelayMs: 1 })).resolves.toBe("ok");
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("gives up after the last attempt", async () => {
    const fn = vi.fn().mockRejectedValue(status(503));
    await expect(withRetry("test", fn, { attempts: 3, baseDelayMs: 1 })).rejects.toThrow("HTTP 503");
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it("fails fast on permanent errors", async () => {
    const fn = vi.fn().mockRejectedValue(status(401));
    await expect(withRetry("test", fn, { baseDelayMs: 1 })).rejects.toThrow("HTTP 401");
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
