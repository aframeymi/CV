// Browser tests for what only a real browser can show: scripts running under the Content Security Policy,
// the menu, the report form's city and neighborhood lists, and the charts.
// They only read pages, so they never change the database the app uses.
import { defineConfig, devices } from '@playwright/test';

const PORT = 5099;

export default defineConfig({
  testDir: './tests/E2E',
  // A test that only passes on a second try hides a real problem, so there are no retries
  retries: 0,
  use: {
    baseURL: `http://localhost:${PORT}`,
    headless: true,
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  // Starts the app on its own port, so it never collides with a development server already running
  webServer: {
    command: 'node src/server.js',
    url: `http://localhost:${PORT}`,
    env: { PORT: String(PORT) },
    reuseExistingServer: false,
  },
});
