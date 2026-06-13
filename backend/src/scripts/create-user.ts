process.env.BYPASS_SIGNUP_LIMIT = "true";
import { createUser } from "../services/create-user-service.js";

function parseArgs(argv: string[]): Record<string, string> {
  const args: Record<string, string> = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith("--")) {
      const key = arg.slice(2);
      const value = argv[i + 1];
      if (value && !value.startsWith("--")) {
        args[key] = value;
        i++;
      }
    }
  }
  return args;
}

function printUsage(): void {
  console.error(
    "Usage: npx tsx src/scripts/create-user.ts --email <email> --password <password> --name <name> [--username <username>]",
  );
}

export async function main(argv: string[]): Promise<void> {
  const args = parseArgs(argv);

  const email = args.email;
  const password = args.password;
  const name = args.name;

  if (!email || !password || !name) {
    printUsage();
    process.exit(1);
    return;
  }

  const result = await createUser({
    email,
    password,
    name,
    username: args.username,
  });

  if (result.ok) {
    console.log(`User created successfully (ID: ${result.userId})`);
    process.exit(0);
  } else {
    console.error(`Failed to create user: ${result.error}`);
    process.exit(1);
  }
}

const isMain = process.argv[1]?.endsWith("create-user.ts");
if (isMain) {
  main(process.argv.slice(2));
}
