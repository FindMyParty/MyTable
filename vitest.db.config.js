import { defineConfig } from 'vitest/config'

// Runs against the local backend (npm run setup).
export default defineConfig({
  test: {
    include: ['supabase/tests/**/*.test.js'],
    globalSetup: ['supabase/tests/globalSetup.js'],
    testTimeout: 20_000,
    hookTimeout: 30_000,
  },
})
