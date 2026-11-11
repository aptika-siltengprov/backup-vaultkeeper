import { createAuthClient } from 'better-auth/react'
import { usernameClient } from 'better-auth/client/plugins'

export const authClient = createAuthClient({
  basePath: '/api/auth/ba',
  plugins: [usernameClient()],
})
export const { useSession } = authClient

export const OWNER_EMAIL = 'owner@mail.local'

export async function fetchAuthMode(): Promise<'password' | 'full'> {
  try {
    const res = await fetch('/api/auth/config')
    if (res.ok) {
      const data = (await res.json()) as { mode: 'password' | 'full' }
      return data.mode
    }
    return 'password'
  } catch {
    return 'password'
  }
}
