/**
 * Application logger (pino).
 *
 * Pretty, colourised output in development; single-line JSON in production so
 * logs can be shipped to CloudWatch or any log aggregator as-is.
 */
import { pino } from "pino";
import { env, isProduction } from "../config/env.js";

export const logger = pino({
  level: env.LOG_LEVEL,
  // Never write secrets or credentials to logs.
  redact: {
    paths: ["req.headers.authorization", "req.headers.cookie", "*.password", "*.passwordHash"],
    censor: "[redacted]",
  },
  ...(isProduction
    ? {}
    : {
        transport: {
          target: "pino-pretty",
          options: { colorize: true, translateTime: "HH:MM:ss", ignore: "pid,hostname" },
        },
      }),
});
