import { betterAuth } from "better-auth";
import Database from "better-sqlite3";
import type { Database as BetterSqlite3Database } from "better-sqlite3";
import { config } from "./config/index.js";
import fs from "node:fs";
import path from "node:path";
import { username } from "better-auth/plugins";

// Ensure data directory exists
const dataDir = path.resolve(process.cwd(), "data");
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

export const db: BetterSqlite3Database = new Database(path.join(dataDir, "auth.db"));

const isFullMode = config.authMode === "full";
const bypassSignUp = process.env.BYPASS_SIGNUP_LIMIT === "true";

export const auth = betterAuth({
  database: db,
  emailAndPassword: {
    enabled: true,
    disableSignUp: isFullMode && !bypassSignUp ? true : undefined,
  },
  plugins: isFullMode ? [username()] : [],
  user: isFullMode
    ? undefined
    : {
        additionalFields: {
          username: {
            type: "string",
            required: false,
          },
        },
      },
  secret: config.betterAuthSecret,
  baseURL: config.betterAuthUrl,
  trustedOrigins: [config.corsOrigin],
});

