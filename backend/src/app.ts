import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { config } from "./config/index.js";
import { apiRouter } from "./routes/index.js";
import { errorHandler } from "./middlewares/error-handler.js";
import { notFoundHandler } from "./middlewares/not-found-handler.js";
import { requestLogger } from "./middlewares/request-logger.js";
import { toNodeHandler } from "better-auth/node";
import { auth } from "./auth.js";

const app = express();

// 1. CORS runs first with credentials: true
app.use(cors({ origin: config.corsOrigin, credentials: true }));

// 2. Better Auth node handler with bypass for auth configuration endpoint
app.all("/api/auth/*splat", (req, res, next) => {
  if (req.path === "/api/auth/config" || req.path === "/api/auth/config/") {
    return next();
  }
  toNodeHandler(auth)(req, res);
});

// 3. Middlewares that apply to all other routes (and auth config)
app.use(helmet());
app.use(express.json({ limit: "10kb" }));
app.use(express.urlencoded({ extended: true, limit: "10kb" }));

app.use(requestLogger);

const limiter = rateLimit({
  windowMs: config.rateLimitWindowMs,
  max: config.rateLimitMaxRequests,
  standardHeaders: true,
  legacyHeaders: false,
});
app.use(limiter);

// 4. API Router
app.use("/api", apiRouter);

app.use(notFoundHandler);
app.use(errorHandler);

export { app };
