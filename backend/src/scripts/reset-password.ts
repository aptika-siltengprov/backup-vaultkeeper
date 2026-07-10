import { resetPassword } from '../services/auth-service.js'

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
    'Usage: npx tsx src/scripts/reset-password.ts --email <email> --new-password <new-password>',
  )
}

export async function main(argv: string[]): Promise<void> {
  const args = parseArgs(argv)

  const email = args.email
  const newPassword = args['new-password']

  if (!email || !newPassword) {
    printUsage()
    process.exit(1)
    return
  }

  try {
    await resetPassword(email, newPassword)
    console.log('Password reset successfully')
    process.exit(0)
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    console.error(`Failed to reset password: ${message}`)
    process.exit(1)
  }
}

const isMain = process.argv[1]?.replace(/\.[jt]s$/, '').endsWith('reset-password')
if (isMain) {
  void main(process.argv.slice(2))
}

