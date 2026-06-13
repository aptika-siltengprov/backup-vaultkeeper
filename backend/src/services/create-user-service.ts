import { auth } from "../auth.js";

export interface CreateUserArgs {
  email: string;
  password: string;
  name: string;
  username?: string;
}

export interface CreateUserResult {
  ok: true;
  userId: string;
}

export interface CreateUserError {
  ok: false;
  error: string;
}

export async function createUser(
  args: CreateUserArgs,
): Promise<CreateUserResult | CreateUserError> {
  try {
    const response = await auth.api.signUpEmail({
      body: {
        email: args.email,
        password: args.password,
        name: args.name,
        ...(args.username ? { username: args.username } : {}),
      },
    });
    return { ok: true, userId: response.user.id };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, error: message };
  }
}
