import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { TanStackRouterVite } from '@tanstack/router-plugin/vite'
import path from 'node:path'
import fs from 'node:fs'

function parseEnvFile(filePath: string): Record<string, string> {
  if (!fs.existsSync(filePath)) return {}
  const content = fs.readFileSync(filePath, 'utf8')
  const result: Record<string, string> = {}
  for (const line of content.split('\n')) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const eq = trimmed.indexOf('=')
    if (eq > 0) {
      const key = trimmed.slice(0, eq).trim()
      let val = trimmed.slice(eq + 1).trim()
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1)
      }
      result[key] = val
    }
  }
  return result
}

export default defineConfig(({ mode }) => {
  // Load env from monorepo root (.env) as well as apps/frontend (.env) without prefix restriction
  const rootDir = path.resolve(import.meta.dirname, '../..')
  const fileEnv = {
    ...parseEnvFile(path.resolve(rootDir, '.env')),
    ...parseEnvFile(path.resolve(rootDir, `.env.${mode}`)),
    ...parseEnvFile(path.resolve(process.cwd(), '.env')),
    ...parseEnvFile(path.resolve(process.cwd(), `.env.${mode}`)),
  }
  for (const [key, val] of Object.entries(fileEnv)) {
    process.env[key] = val
  }

  const env = {
    ...process.env,
    ...loadEnv(mode, rootDir, ''),
    ...loadEnv(mode, process.cwd(), ''),
    ...fileEnv,
  }

  const port = Number(env.VITE_PORT || env.FRONTEND_PORT || 5173)
  const backendPort = env.BACKEND_PORT || env.PORT || '3000'
  const backendUrl = env.VITE_BACKEND_URL || `http://localhost:${backendPort}`

  return {
    plugins: [TanStackRouterVite(), react(), tailwindcss()],
    resolve: {
      alias: {
        '@': new URL('./src', import.meta.url).pathname,
      },
    },
    server: {
      port,
      strictPort: false, // will try next port automatically if busy, or change VITE_PORT in .env
      proxy: {
        '/api': {
          target: backendUrl,
          changeOrigin: true,
        },
        '/uploads': {
          target: backendUrl,
          changeOrigin: true,
        },
      },
    },
  }
})
