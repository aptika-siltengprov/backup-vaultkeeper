import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { TanStackRouterVite } from '@tanstack/router-plugin/vite'
import path from 'node:path'

export default defineConfig(({ mode }) => {
  // Load env from monorepo root (.env) as well as apps/frontend (.env) without prefix restriction
  const rootDir = path.resolve(import.meta.dirname, '../..')
  const env = {
    ...loadEnv(mode, rootDir, ''),
    ...loadEnv(mode, process.cwd(), ''),
    ...process.env,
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
