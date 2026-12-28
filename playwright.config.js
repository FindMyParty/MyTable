import { defineConfig } from '@playwright/test'

// Uses the Chrome/Edge already installed on the machine unless CI asks for
// the bundled browser (E2E_CHANNEL='').
const channel = process.env.E2E_CHANNEL ?? 'msedge'

export default defineConfig({
  testDir: 'e2e',
  timeout: 45_000,
  fullyParallel: true,
  workers: 3,
  reporter: [['list']],
  use: { channel: channel || undefined, trace: 'retain-on-failure' },
  projects: [
    { name: 'portable', testMatch: 'portable*.spec.js' },
  ],
  webServer: [
    { command: 'npm run dev:portable:browser', url: 'http://localhost:5173', reuseExistingServer: true },
  ],
})
