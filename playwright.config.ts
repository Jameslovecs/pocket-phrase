import { defineConfig } from "@playwright/test";
const chrome = process.env.CI ? {} : { channel: "chrome" };
export default defineConfig({
  testDir: "./tests",
  testMatch: "*.spec.ts",
  timeout: 60000,
  expect: { timeout: 15000 },
  use: {
    baseURL: process.env.BASE_URL || "http://127.0.0.1:4177",
    headless: true,
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "desktop",
      use: { ...chrome, viewport: { width: 1440, height: 1050 } },
    },
    {
      name: "mobile",
      use: {
        ...chrome,
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      },
    },
    {
      name: "webkit-mobile",
      use: {
        browserName: "webkit",
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
  reporter: "list",
});
