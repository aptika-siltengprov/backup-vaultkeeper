import { db } from "../auth.js";
import bcrypt from "bcryptjs";

export interface ResetPasswordArgs {
  email: string;
  newPassword: string;
}

export interface ResetPasswordResult {
  ok: true;
}

export interface ResetPasswordError {
  ok: false;
  error: string;
}

export async function resetPassword(
  args: ResetPasswordArgs,
): Promise<ResetPasswordResult | ResetPasswordError> {
  try {
    const user = db
      .prepare("SELECT id FROM user WHERE email = ?")
      .get(args.email) as { id: string } | undefined;

    if (!user) {
      return { ok: false, error: "User not found" };
    }

    const hashedPassword = await bcrypt.hash(args.newPassword, 10);

    db.prepare(
      "UPDATE account SET password = ? WHERE userId = ? AND providerId = 'credential'",
    ).run(hashedPassword, user.id);

    return { ok: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, error: message };
  }
}
