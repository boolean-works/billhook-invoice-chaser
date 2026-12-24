import { defineConfig, devices } from "@playwright/test"

const live = process.env.BASE_URL
const baseURL = live ?? "http://127.0.0.1:3996"

export default defineConfig({
  testDir: "tests",
  timeout: 60_000,
  fullyParallel: true,
  // Against the live site, fewer parallel browsers: the CDN occasionally times out under nine at once.
  workers: live ? 4 : undefined,
  retries: 0,
  reporter: [["list"]],
  use: { baseURL, trace: "retain-on-failure" },
  webServer: live ? undefined : { command: "pnpm exec next start -p 3996 -H 127.0.0.1", url: baseURL, reuseExistingServer: true, timeout: 60_000 },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
})
