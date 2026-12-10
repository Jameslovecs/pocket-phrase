// Real, opt-in browser inference test. Downloads ~480 MB of public model weights.
// No mocked inference, network responses, or installed-state markers.
import { chromium, webkit, expect } from "@playwright/test";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
const base = process.argv[2] || "http://127.0.0.1:4177";
const safari = process.env.POCKET_BROWSER === "webkit";
const profile =
  process.env.POCKET_TEST_PROFILE ||
  (safari
    ? "/tmp/pocket-phrase-real-webkit"
    : "/tmp/pocket-phrase-real-model-browser");
console.log('Launching', safari ? 'WebKit' : 'Chrome');
const context = await (safari ? webkit : chromium).launchPersistentContext(
  profile,
  {
    ...(safari ? {} : { channel: "chrome" }),
    headless: true,
    timeout: 45000,
    viewport: { width: 1440, height: 1050 },
  },
);
const page = context.pages()[0];
console.log('Browser ready');
page.setDefaultTimeout(30000);
page.on("pageerror", (e) => console.log("PAGE ERROR:", e.message));
page.on("console", (m) => {
  if (m.type() === "error") console.log("BROWSER:", m.text().slice(0, 400));
});
const report = [];
try {
  await context.setOffline(false);
  const release = JSON.parse(await readFile('package.json', 'utf8')).version;
  const entry = new URL(base); entry.searchParams.set('update', release);
  // Exercise the app's own update path. Waiting for a separate update() promise
  // races WebKit's automatic registration/update and can stall the test harness.
  await page.goto(entry.href, { waitUntil: "domcontentloaded" });
  console.log('App opened');
  await expect(page.getByText(`Version ${release}`, { exact: true })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Offline kit", exact: true }),
  ).toHaveAttribute("data-offline-ready", "true", { timeout: 120000 });
  await expect(page.locator('.voice-caption')).not.toContainText('Checking offline voice');
  console.log('Offline app ready; checking language downloads');
  await page.getByRole("button", { name: "Offline kit", exact: true }).click();
  await page.getByText("Manage individual downloads", { exact: true }).click();
  for (const label of [
    "English to Spanish",
    "Spanish to English",
    "English to Chinese",
    "Chinese to English",
  ]) {
    const download = page.getByRole("button", {
      name: `Download ${label}`,
      exact: true,
    });
    if (await download.count()) {
      console.log("Downloading", label);
      await download.click();
      const ticker = setInterval(async () => {
        try {
          console.log(
            (
              await page
                .locator(".download-progress")
                .innerText({ timeout: 1000 })
            ).replaceAll("\n", " "),
          );
        } catch {}
      }, 20000);
      try {
        await expect(
          page.getByRole("button", { name: `Remove ${label}`, exact: true }),
        ).toBeVisible({ timeout: 600000 });
      } finally {
        clearInterval(ticker);
      }
    }
  }
  await page.getByRole("button", { name: "Close dialog" }).click();
  await page.evaluate(() => {
    const data = JSON.parse(localStorage.getItem('pocket-phrase-v1'));
    data.history = []; data.cards = []; localStorage.setItem('pocket-phrase-v1', JSON.stringify(data));
  });
  // Disable the network and start a fresh page to discard the inference worker and page memory.
  await context.setOffline(true);
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(
    page.getByLabel("Text to translate"),
  ).toBeVisible();
  const cases = [
    [
      "en",
      "es",
      "Could you bring me a cup of coffee without sugar?",
      /caf[eé]/i,
    ],
    ["es", "en", "Necesito dos billetes para el autobús de mañana.", /ticket/i],
    ["en", "zh", "I would like to buy a bottle of water.", /水/],
    ["zh", "en", "我想买一张去机场的车票。", /airport/i],
    ["zh", "es", "我想喝一杯咖啡。", /caf[eé]/i],
    ["es", "zh", "Quiero beber un vaso de agua.", /水/],
  ];
  for (const [from, to, text, meaning] of cases) {
    await page.getByLabel("Source language").selectOption(from);
    await page.getByLabel("Target language").selectOption(to);
    await page.getByLabel("Text to translate").fill(text);
    const begin = Date.now();
    await expect(page.locator(".translated-text")).toBeVisible({
      timeout: 120000,
    });
    const translation = await page.locator(".translated-text").innerText();
    const seconds = (Date.now() - begin) / 1000;
    console.log(
      JSON.stringify({ from, to, text, translation, seconds, offline: true }),
    );
    report.push({ from, to, text, translation, seconds, offline: true });
    expect(translation).toMatch(meaning);
    expect(translation).not.toMatch(/(.{3,})\s*\1\s*\1/);
    await expect(
      page.getByText("On-device translation", { exact: true }),
    ).toHaveText("On-device translation");
  }
  await mkdir("docs", { recursive: true });
  await writeFile(
    safari
      ? "docs/model-verification-webkit.json"
      : "docs/model-verification.json",
    JSON.stringify(
      {
        date: new Date().toISOString(),
        url: base,
        browser: safari
          ? "WebKit desktop / WebAssembly CPU"
          : "Chrome desktop / WebAssembly CPU",
        network: "disabled before fresh reload and all inference",
        cases: report,
      },
      null,
      2,
    ),
  );
  console.log(
    "PASS: all six real translation directions after an offline reload.",
  );
} catch (error) {
  console.log('FAILED STATE:', await page.locator('body').innerText().catch(() => 'Page unavailable'));
  throw error;
} finally {
  await context.close();
}
