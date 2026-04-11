import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 3 * 60 * 1000,
  expect: {
    timeout: 30 * 1000,
  },
  reporter: "list",
  outputDir: "test-results/playwright-artifacts",
  use: {
    baseURL: "http://127.0.0.1:3000",
    browserName: "chromium",
    channel: "chrome",
    headless: true,
    viewport: {
      width: 1600,
      height: 1000,
    },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
});
