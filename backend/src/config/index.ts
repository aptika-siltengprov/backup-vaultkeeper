import dotenv from "dotenv";

dotenv.config();

interface Config {
  nodeEnv: string;
  port: number;
  corsOrigin: string;
  rateLimitWindowMs: number;
  rateLimitMaxRequests: number;
  isDev: boolean;
  isProd: boolean;
}

function getEnvVar(key: string, defaultValue?: string): string {
  const value = process.env[key] || defaultValue;
  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

const nodeEnv = getEnvVar("NODE_ENV", "development");

export const config: Config = {
  nodeEnv,
  port: Number(getEnvVar("PORT", "3000")),
  corsOrigin: getEnvVar("CORS_ORIGIN", "http://localhost:5173"),
  rateLimitWindowMs: Number(getEnvVar("RATE_LIMIT_WINDOW_MS", "900000")),
  rateLimitMaxRequests: Number(getEnvVar("RATE_LIMIT_MAX_REQUESTS", "100")),
  isDev: nodeEnv === "development",
  isProd: nodeEnv === "production",
};
