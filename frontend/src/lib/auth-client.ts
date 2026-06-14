import { createAuthClient } from 'better-auth/react'
import { usernameClient } from 'better-auth/client/plugins'

export const authClient = createAuthClient({
  baseURL: '/api/auth/ba',
  plugins: [usernameClient()],
})
export const { useSession } = authClient
