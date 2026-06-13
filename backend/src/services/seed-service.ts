import { auth, db } from "../auth.js";
import { config } from "../config/index.js";
import { logger } from "../utils/logger.js";

const OWNER_EMAIL = "owner@mail.local";

export async function seedOwner(): Promise<void> {
  const { authOwnerPassword } = config;

  if (!authOwnerPassword) {
    logger.info("Owner seeding skipped: AUTH_OWNER_PASSWORD is not set");
    return;
  }

  try {
    const owner = db.prepare("SELECT id FROM user WHERE email = ?").get(OWNER_EMAIL);
    if (owner) {
      logger.info(`Owner account already exists (${OWNER_EMAIL})`);
      return;
    }
  } catch (error) {
    logger.error("Failed to query database for owner account during seeding check", error);
    throw error;
  }

  try {
    logger.info("Owner account not found. Seeding owner account...");

    await auth.api.signUpEmail({
      body: {
        email: OWNER_EMAIL,
        name: "Owner",
        password: authOwnerPassword,
      },
    });

    logger.info("Owner account successfully seeded");
  } catch (error) {
    logger.error("Failed to seed owner account", error);
    throw error;
  }
}
