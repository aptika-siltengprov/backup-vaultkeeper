import { vi } from 'vitest'

export function makeConfigOverride(
  mode: 'password' | 'full',
  original: { config: Record<string, unknown> },
) {
  return {
    config: {
      ...original.config,
      authMode: mode,
    },
  }
}

export async function buildApp() {
  vi.resetModules()
  const { app } = await import('../app.js')
  return app
}
