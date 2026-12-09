import { test, expect } from "@playwright/test";

// WebKit on Linux can route requests through its service worker outside page.route.
// Disable workers only in controlled network-failure tests so the injected error
// actually reaches fetch. Offline and real-model suites keep workers enabled.
test.use({ serviceWorkers: "block" });

test("failed downloads, incomplete cache cleanup, and normal phrase flow", async ({
  page,
}) => {
  await page.route("https://huggingface.co/**", (route) =>
    route.fulfill({ status: 503, body: "Temporarily unavailable" }),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Offline kit", exact: true }).click();
  await page.getByText("Manage individual downloads", { exact: true }).click();
  await page
    .getByRole("button", { name: "Download English to Spanish", exact: true })
    .click();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(
    page.getByRole("button", {
      name: "Remove English to Spanish",
      exact: true,
    }),
  ).toHaveCount(0);
  page.once("dialog", (d) => d.accept());
  await page
    .getByRole("button", { name: "Remove all language downloads", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("removed");
  await page.getByRole("button", { name: "Close dialog" }).click();
  await page.getByLabel("Text to translate").fill("Where is the restroom?");
  await expect(page.locator(".translated-text")).toContainText("baño");
});
test("an in-flight language download can be paused", async ({ page }) => {
  let releaseRequest: () => void = () => {};
  let markRequested: () => void = () => {};
  const requested = new Promise<void>((resolve) => {
    markRequested = resolve;
  });
  const release = new Promise<void>((resolve) => {
    releaseRequest = resolve;
  });
  await page.route("https://huggingface.co/**", async (route) => {
    markRequested();
    await release;
    await route.abort().catch(() => {});
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Offline kit", exact: true }).click();
  await page.getByText("Manage individual downloads", { exact: true }).click();
  await page
    .getByRole("button", { name: "Download English to Spanish", exact: true })
    .click();
  await requested;
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Download paused");
  releaseRequest();
  await expect(
    page.getByRole("button", {
      name: "Download English to Spanish",
      exact: true,
    }),
  ).toBeEnabled();
  await expect(page.locator(".download-progress")).toHaveCount(0);
});
