import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.test.ts'],
    globalSetup: ['./vitest.globalSetup.ts'],
    fileParallelism: false,
    restoreMocks: true,
    env: {
      NODE_ENV: 'test',
      BETTER_AUTH_SECRET: 'test-integration-secret-key-at-least-32-chars',
      BETTER_AUTH_URL: 'http://localhost:3000/api/auth/ba',
      AUTH_MODE: 'password',
      AUTH_OWNER_PASSWORD: 'test-owner-password',
      DATABASE_PATH: 'data/test-task-manager.db',
    },
  },
})
