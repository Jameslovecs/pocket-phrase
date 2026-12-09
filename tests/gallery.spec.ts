import { test, expect } from "@playwright/test";
test("a useful first conversation has a readable result", async ({
  page,
}, testInfo) => {
  await page.goto("/");
  await page
    .getByLabel("Text to translate")
    .fill("Could I have a glass of water, please?");
  await expect(page.locator(".translated-text")).toHaveText(
    "¿Me puede dar un vaso de agua, por favor?",
  );
  await expect(
    page.getByRole("button", { name: "Offline kit", exact: true }),
  ).toHaveAttribute("data-offline-ready", "true", { timeout: 90000 });
  if (testInfo.project.name === "desktop")
    await page.screenshot({ path: "docs/desktop-product.png", fullPage: true });
  if (testInfo.project.name === "mobile")
    await page.screenshot({ path: "docs/mobile-product.png", fullPage: true });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
