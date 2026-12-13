import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: 'http://127.0.0.1:15173',
    trace: 'retain-on-failure',
    ...devices['Desktop Chrome'],
  },
  webServer: [
    {
      command: 'npm run preview --workspace @showcase/form-designer -- --port 14174',
      url: 'http://127.0.0.1:14174/remoteEntry.js',
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: 'npm run dev --workspace frontend -- --host 127.0.0.1 --port 15173 --strictPort',
      url: 'http://127.0.0.1:15173/',
      reuseExistingServer: false,
      timeout: 60_000,
      env: { FORM_DESIGNER_REMOTE_URL: 'http://127.0.0.1:14174/remoteEntry.js' },
    },
  ],
})
