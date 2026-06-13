import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

export async function setup() {
  const dataDir = path.resolve(process.cwd(), "data");
  const dbPath = path.join(dataDir, "auth.db");

  // Clean up existing test database
  if (fs.existsSync(dbPath)) {
    fs.unlinkSync(dbPath);
  }

  // Ensure data directory exists
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  // Run Better Auth migration to create schema
  // We explicitly run it with AUTH_MODE=full so the schema includes the username plugin fields
  // The migration CLI is interactive, so we pipe "y" to auto-confirm
  try {
    execSync("npx auth@latest migrate", {
      input: "y\n",
      stdio: ["pipe", "inherit", "inherit"],
      cwd: process.cwd(),
      timeout: 30000,
      env: {
        ...process.env,
        AUTH_MODE: "full",
      },
    });
    console.log("✓ Database schema created");
  } catch (error) {
    console.error("✗ Failed to create database schema:", error);
    throw error;
  }
}

export async function teardown() {
  // Optional: clean up test database after all tests
  // Uncomment if you want to clean up after tests
  // const dbPath = path.join(path.resolve(process.cwd(), "data"), "auth.db");
  // if (fs.existsSync(dbPath)) {
  //   fs.unlinkSync(dbPath);
  // }
}
