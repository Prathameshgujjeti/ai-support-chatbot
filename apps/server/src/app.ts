/**
 * Express application factory.
 *
 * Builds the app without starting a server, so tests can import it and send
 * requests with Supertest. `index.ts` is the only place that calls `listen`.
 */
import { fileURLToPath } from "node:url";
import cors from "cors";
import express, { type Express } from "express";
import helmet from "helmet";
import { pinoHttp } from "pino-http";
import { env } from "./config/env.js";
import { logger } from "./lib/logger.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";
import { adminRouter } from "./modules/admin/admin.routes.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { widgetRouter } from "./modules/chat/widget.routes.js";
import { documentsRouter } from "./modules/documents/documents.routes.js";
import { healthRouter } from "./modules/health/health.routes.js";

export function createApp(): Express {
  const app = express();

  // Behind a load balancer (AWS ALB) the client IP comes from X-Forwarded-For.
  app.set("trust proxy", 1);
  app.disable("x-powered-by");

  app.use(helmet());
  app.use(express.json({ limit: "1mb" }));
  app.use(pinoHttp({ logger, autoLogging: { ignore: (req) => req.url?.startsWith("/health") ?? false } }));

  // --- Public routes -----------------------------------------------------
  app.use("/health", healthRouter);
  app.get("/widget.js", (_req, res, next) => {
    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    res.setHeader("Cache-Control", "public, max-age=3600");
    res.sendFile(fileURLToPath(new URL("../public/widget.js", import.meta.url)), (error) => {
      if (error) next(error);
    });
  });
  // Mounted before the admin CORS policy: the widget runs on any website.
  app.use("/api/widget", widgetRouter);

  // --- Admin routes (only the admin panel's origin may call these) --------
  app.use(
    cors({
      // An empty list means "same origin only".
      origin: env.CORS_ORIGINS.length > 0 ? env.CORS_ORIGINS : false,
      credentials: true,
    }),
  );
  app.use("/api/auth", authRouter);
  app.use("/api/documents", documentsRouter);
  app.use("/api/admin", adminRouter);

  // --- Errors (must be last) ---------------------------------------------
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
