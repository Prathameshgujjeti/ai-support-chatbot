/**
 * Environment configuration.
 *
 * All environment variables are read and validated once, here, at startup.
 * The rest of the code imports the typed `env` object and never touches
 * `process.env` directly. If a required variable is missing or invalid the
 * process exits immediately with a readable error instead of failing later.
 */
import { z } from "zod";

/** Comma-separated list → trimmed string array (empty entries removed). */
const csv = z
  .string()
  .default("")
  .transform((value) =>
    value
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean),
  );

/** Optional string that treats "" the same as "not set". */
const optionalString = z
  .string()
  .optional()
  .transform((value) => (value ? value : undefined));

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),

  /** Origins allowed to call the admin API (the admin panel). */
  CORS_ORIGINS: csv,

  DATABASE_URL: z.string().url(),

  /** Secret used to sign admin JWTs. Use a long random string in production. */
  JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters"),
  JWT_EXPIRES_IN: z.string().default("7d"),

  // --- AI providers --------------------------------------------------------
  /**
   * Which model writes the answers.
   *   gemini  Google Gemini API (has a free tier; good for demos)
   *   claude  Anthropic Claude API (paid; best quality for production)
   *   mock    No AI: quotes the best-matching passage. Used by tests and offline dev.
   */
  AI_PROVIDER: z.enum(["gemini", "claude", "mock"]).default("gemini"),
  /** Which model turns text into vectors. `mock` works offline without a key. */
  EMBEDDING_PROVIDER: z.enum(["gemini", "mock"]).default("gemini"),

  GEMINI_API_KEY: optionalString,
  // Flash Lite: 500 free requests/day vs 20 for full Flash. Override for higher quality.
  GEMINI_MODEL: z.string().default("gemini-3.5-flash-lite"),
  GEMINI_EMBEDDING_MODEL: z.string().default("gemini-embedding-001"),

  ANTHROPIC_API_KEY: optionalString,
  CLAUDE_MODEL: z.string().default("claude-opus-5-5"),

  /** Enables the public one-click demo (POST /api/auth/demo). Off by default; never enable for real clients. */
  DEMO_MODE: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),

  // --- RAG tuning --------------------------------------------------------
  RAG_TOP_K: z.coerce.number().int().min(1).max(20).default(5),
  /** Minimum cosine similarity (0–1) for a chunk to count as relevant. */
  RAG_MIN_SIMILARITY: z.coerce.number().min(0).max(1).default(0.35),

  // --- Email (human handoff) -------------------------------------------
  SMTP_HOST: z.string().default("localhost"),
  SMTP_PORT: z.coerce.number().int().positive().default(1025),
  SMTP_USER: optionalString,
  SMTP_PASS: optionalString,
  SMTP_FROM: z.string().default("Support Bot <bot@example.com>"),
});

export type Env = z.infer<typeof envSchema>;

function loadEnv(): Env {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `  - ${issue.path.join(".")}: ${issue.message}`)
      .join("\n");
    // The logger depends on env, so plain console output is used here.
    console.error(`Invalid environment configuration:\n${issues}`);
    process.exit(1);
  }
  return parsed.data;
}

export const env = loadEnv();

export const isProduction = env.NODE_ENV === "production";
export const isTest = env.NODE_ENV === "test";
