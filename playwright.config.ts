import { defineConfig, devices } from '@playwright/test';

/**
 * E2E against the local Supabase stack. WebKit on an iPhone 15 (docs/PLAN.md Appendix A3). Where
 * WebKit is not installed (cloud containers), run with E2E_BROWSER=chromium.
 */
const browserName = process.env['E2E_BROWSER'] === 'chromium' ? 'chromium' : 'webkit';

export default defineConfig({
  testDir: 'tests/e2e',
  workers: 1,
  use: { ...devices['iPhone 15'], browserName, baseURL: 'http://localhost:4173' },
  webServer: {
    command: 'node scripts/e2e-server.mjs',
    url: 'http://localhost:4173',
    timeout: 120_000,
    reuseExistingServer: false,
  },
});
