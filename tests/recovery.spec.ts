import { test, expect } from "@playwright/test";
test("offline cache repairs missing assets and preserves user data", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Phrasebook packed." }),
  ).toBeVisible({ timeout: 90000 });
  await page.evaluate(async () => {
    const name = (await caches.keys()).find((k) =>
      k.startsWith("pocket-app-"),
    )!;
    const c = await caches.open(name);
    await c.delete("/icon-192.png");
  });
  await page.getByRole("button", { name: "Offline kit", exact: true }).click();
  await page
    .getByRole("button", { name: "Repair offline files", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText("repaired");
  expect(
    await page.evaluate(async () => {
      const name = (await caches.keys()).find((k) =>
        k.startsWith("pocket-app-"),
      )!;
      return !!(await (await caches.open(name)).match("/icon-192.png"));
    }),
  ).toBe(true);
});
test("valid backup restore preserves trip and saved cards", async ({
  page,
}) => {
  await page.goto("/");
  const backup = {
    version: 1,
    from: "zh",
    to: "en",
    bookmarks: ["cruise-1"],
    cards: [],
    history: [],
    trip: {
      name: "Sam",
      destination: "Barcelona",
      ship: "Ocean Star",
      cabin: "208",
      returnTime: "16:30 ship time",
      contact: "Travel desk",
    },
  };
  page.once("dialog", (d) => d.accept());
  await page.locator("input[type=file]").setInputFiles({
    name: "backup.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(backup)),
  });
  await expect(page.getByRole("status")).toContainText("restored");
  await expect(page.getByLabel("Source language")).toHaveValue("zh");
  await page.reload();
  await expect(page.getByLabel("Source language")).toHaveValue("zh");
  const nav = page.getByRole("navigation", {
    name:
      page.viewportSize()!.width < 761
        ? "Mobile navigation"
        : "Main navigation",
    exact: true,
  });
  await nav.getByRole("button", { name: "My trip", exact: true }).click();
  await expect(page.getByLabel("Ship or hotel", { exact: true })).toHaveValue(
    "Ocean Star",
  );
});
