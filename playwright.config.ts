import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.PORT ?? 5203);
// On a Mac the real scene is under test; machines without a GPU get the stills, as their visitors would.
const gpu =
  process.platform === 'darwin'
    ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']
    : [];
const chromium = { channel: 'chromium', launchOptions: { args: gpu } };

export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  workers: process.env.CI ? 2 : 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 45_000,
  reporter: [['list']],
  use: { baseURL: `http://127.0.0.1:${port}/`, trace: 'off' },
  webServer: {
    command: `npx vite preview --port ${port} --strictPort --host 127.0.0.1`,
    url: `http://127.0.0.1:${port}/`,
    // Two halves of the suite can share one server that is already up.
    reuseExistingServer: !!process.env.REUSE,
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], ...chromium } },
    { name: 'webkit', use: { ...devices['Desktop Safari'] }, testIgnore: /clay|contrast/ },
    { name: 'phone', use: { ...devices['Pixel 7'], ...chromium }, testIgnore: /clay/ },
  ],
});
