process.env.BYPASS_SIGNUP_LIMIT = 'true'
import { createUser } from '../services/auth-service.js'

function parseArgs(argv: string[]): Record<string, string> {
  const args: Record<string, string> = {}
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg.startsWith('--')) {
      const key = arg.slice(2)
      const value = argv[i + 1]
      if (value && !value.startsWith('--')) {
        args[key] = value
        i++
      }
    }
  }
  return args
}

function printUsage(): void {
  console.error(
    'Usage: npx tsx src/scripts/create-user.ts --email <email> --password <password> --name <name> [--username <username>]',
  )
}

export async function main(argv: string[]): Promise<void> {
  const args = parseArgs(argv)

  const email = args.email
  const password = args.password
  const name = args.name

  if (!email || !password || !name) {
    printUsage()
    process.exit(1)
    return
  }

  try {
    const userId = await createUser({
      email,
      password,
      name,
      username: args.username,
    })
    console.log(`User created successfully (ID: ${userId})`)
    process.exit(0)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    console.error(`Failed to create user: ${message}`)
    process.exit(1)
  }
}

const isMain = process.argv[1]?.endsWith('create-user.ts')
if (isMain) {
  void main(process.argv.slice(2))
}
