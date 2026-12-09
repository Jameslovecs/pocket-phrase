import { test, expect } from "@playwright/test";
async function nav(page: any, label: string) {
  const mobile = page.viewportSize().width < 761;
  await page
    .getByRole("navigation", {
      name: mobile ? "Mobile navigation" : "Main navigation",
      exact: true,
    })
    .getByRole("button", {
      name: label === "Saved" ? /^Saved/ : label,
      exact: true,
    })
    .click();
}
async function offlineReady(page: any) {
  await expect(
    page.getByRole("heading", { name: "Phrasebook packed." }),
  ).toBeVisible({ timeout: 90000 });
}
test("bundled translation, save, show card, reply, and offline reload", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await offlineReady(page);
  await page.getByLabel("Text to translate").fill("Where is the restroom?");
  await page
    .getByRole("region", { name: "Translator", exact: true })
    .getByRole("button", { name: "Translate", exact: true })
    .click();
  await expect(page.locator(".translated-text")).toHaveText(
    "¿Dónde está el baño?",
  );
  await expect(
    page.getByText("Built-in phrase", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Save translation", exact: true })
    .click();
  await page.getByRole("button", { name: "Show card", exact: true }).click();
  await expect(page.getByRole("dialog")).toContainText("¿Dónde está el baño?");
  await page
    .getByRole("button", { name: "Let them reply", exact: true })
    .click();
  await expect(page.getByLabel("Source language")).toHaveValue("es");
  await expect(page.getByLabel("Target language")).toHaveValue("en");
  await context.setOffline(true);
  await page.reload();
  await nav(page, "Saved");
  await expect(page.locator(".phrase-target")).toHaveText(
    "¿Dónde está el baño?",
  );
  await nav(page, "Translate");
  await page.getByLabel("Text to translate").fill("Gracias por su ayuda.");
  await page
    .getByRole("region", { name: "Translator", exact: true })
    .getByRole("button", { name: "Translate", exact: true })
    .click();
  await expect(page.locator(".translated-text")).toHaveText(
    "Thank you for your help.",
  );
});
test("phrase search and bookmark survive restart; dialogs and scene filters work", async ({
  page,
}) => {
  await page.goto("/");
  await nav(page, "Phrasebook");
  await page.getByLabel("Search phrases").fill("ship");
  expect(await page.locator(".phrase-card").count()).toBeGreaterThan(0);
  await page
    .getByRole("button", {
      name: "Save phrase: What time does the ship leave?",
      exact: true,
    })
    .click();
  await nav(page, "Saved");
  await expect(
    page.getByText("What time does the ship leave?", { exact: true }),
  ).toBeVisible();
  await page.reload();
  await nav(page, "Saved");
  await expect(
    page.getByText("What time does the ship leave?", { exact: true }),
  ).toBeVisible();
  await nav(page, "Phrasebook");
  await page.getByRole("button", { name: "Need help", exact: true }).click();
  await expect(
    page.getByText("Please call an ambulance.", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Show card", exact: true })
    .first()
    .click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});
test("trip data, export/restore, and HTML text remain safe", async ({
  page,
}) => {
  await page.goto("/");
  await nav(page, "My trip");
  await page
    .getByLabel("Your name", { exact: true })
    .fill("Alex <img src=x onerror=alert(1)>");
  await page.getByLabel("Ship or hotel", { exact: true }).fill("Ocean Star");
  await page
    .getByLabel("Return time", { exact: true })
    .fill("4:30 PM · ship time");
  await page.getByRole("button", { name: "Show my details" }).click();
  await expect(page.getByRole("dialog")).toContainText("Ocean Star");
  await expect(page.getByRole("dialog").locator("img")).toHaveCount(0);
  await page.getByRole("button", { name: "Close dialog" }).click();
  const download = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Export backup", exact: true })
    .click();
  expect((await download).suggestedFilename()).toMatch(
    /pocket-phrase-.*\.json/,
  );
  await page.reload();
  await nav(page, "My trip");
  await expect(page.getByLabel("Ship or hotel", { exact: true })).toHaveValue(
    "Ocean Star",
  );
  await page
    .locator("input[type=file]")
    .setInputFiles({
      name: "bad.json",
      mimeType: "application/json",
      buffer: Buffer.from('{"version":999}'),
    });
  await expect(page.getByRole("status")).toContainText("unsupported format");
});
test("custom text does not pretend to translate without packs and layouts fit", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByLabel("Text to translate")
    .fill("Can we meet at the blue bridge after dinner?");
  await page
    .getByRole("region", { name: "Translator", exact: true })
    .getByRole("button", { name: "Translate", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText(
    "Download the language packs",
  );
  await expect(page.locator(".translated-text")).toHaveCount(0);
  await page.getByRole("button", { name: "Get language packs" }).click();
  await expect(page.getByRole("dialog")).toContainText("~120 MB");
  await page.getByRole("button", { name: "Close dialog" }).click();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: `docs/web-${page.viewportSize()!.width}.png`,
    fullPage: true,
  });
});
