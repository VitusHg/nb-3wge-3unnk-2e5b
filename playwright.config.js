// Automatische Tests der App (Playwright). Start: npm test
// Die App wird dafür aus docs/ über einen einfachen Webserver ausgeliefert.
const { defineConfig, devices } = require('@playwright/test');

module.exports = defineConfig({
  testDir: 'tests',
  timeout: 45_000,
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://127.0.0.1:8822/',
    serviceWorkers: 'block', // Tests immer gegen die aktuellen Dateien, nicht gegen einen Offline-Stand
    trace: 'off',
  },
  projects: [
    { name: 'iphone', use: { ...devices['iPhone 13'], browserName: 'chromium' } },
    { name: 'desktop', use: { viewport: { width: 1300, height: 900 } } },
  ],
  webServer: {
    command: 'python3 -m http.server 8822 --bind 127.0.0.1 --directory docs',
    url: 'http://127.0.0.1:8822/',
    reuseExistingServer: !process.env.CI,
    stdout: 'ignore',
    stderr: 'ignore',
  },
});
