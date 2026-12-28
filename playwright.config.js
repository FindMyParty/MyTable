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
    { name: 'web', testMatch: 'web*.spec.js', use: { baseURL: 'http://localhost:5174' } },
  ],
  webServer: [
    { command: 'npm run dev:portable:browser', url: 'http://localhost:5173', reuseExistingServer: true },
    // The production build with its real security headers. Needs `npm run setup`.
    { command: 'npm run build:web && npm run preview -w @mytable/web', url: 'http://localhost:5174', reuseExistingServer: false },
  ].filter((s) => !process.env.E2E_ONLY || s.command.includes(process.env.E2E_ONLY)),
})
