/**
 * Captures the TRACEWELL site for the submission deck.
 *
 * Signs in through the real API so the authenticated screens are genuine, then
 * screenshots each page at a fixed viewport. Output goes to submission/shots/.
 *
 * Two things need care:
 * - The landing page reveals sections on scroll, so a plain full-page screenshot
 *   catches them mid-animation and renders blank. The page is scrolled to the
 *   bottom first, then back to the top, and given time to settle.
 * - A sample ID containing a space does not round-trip through the route, so the
 *   twin is opened from a link whose href has no encoded space.
 *
 * The hosted demo instance has been decommissioned, so this now points at a
 * local server. Start the app first (`npm run dev` in web-app/), then run:
 *   node scripts/capture-site-shots.mjs
 */
import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";
import path from "node:path";

const BASE = process.env.CAPTURE_BASE_URL ?? "http://localhost:3000";
const OUT = path.resolve("submission/shots");
const VIEWPORT = { width: 1440, height: 900 };
const SCALE = 2;

const DEMO = {
  email: "collector@hospital-a.demo",
  password: "TracewellDemo#2026",
};

/** Scroll the whole page so every reveal-on-scroll section has fired. */
async function settle(page) {
  await page.evaluate(async () => {
    const step = window.innerHeight * 0.8;
    for (let y = 0; y < document.body.scrollHeight; y += step) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 220));
    }
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(1200);
}

async function main() {
  await mkdir(OUT, { recursive: true });

  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: VIEWPORT,
    deviceScaleFactor: SCALE,
    colorScheme: "light",
  });
  const page = await context.newPage();

  const shot = async (name, opts = {}) => {
    await page.waitForTimeout(700);
    await page.screenshot({ path: path.join(OUT, `${name}.png`), ...opts });
    console.log("captured", name);
  };

  // 1. Home page, full height, with every section revealed.
  await page.goto(BASE, { waitUntil: "networkidle" });
  await settle(page);
  await shot("01-home", { fullPage: true });

  // 2. Public verification page, before a lookup.
  await page.goto(`${BASE}/verify`, { waitUntil: "networkidle" });
  await shot("02-verify");

  // 3. Sign in through the real form.
  await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
  await shot("03-login");

  await page.fill("#login-email", DEMO.email);
  await page.fill("#login-password", DEMO.password);
  await page.click('button[type="submit"]');
  await page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30000 });
  await page.waitForLoadState("networkidle");
  await shot("04-dashboard");

  // 4. Samples list.
  await page.goto(`${BASE}/samples`, { waitUntil: "networkidle" });
  await shot("05-samples");

  // 5. A sample twin, from a link whose href has no encoded space.
  const hrefs = await page.locator('a[href^="/samples/"]').evaluateAll((els) =>
    els.map((e) => e.getAttribute("href"))
  );
  const clean = hrefs.find((h) => h && !h.includes("%20"));
  if (clean) {
    await page.goto(`${BASE}${clean}`, { waitUntil: "networkidle" });
    await settle(page);
    await shot("06-sample-twin", { fullPage: true });
  } else {
    console.log("no clean sample link found; skipping twin");
  }

  // 6. Transfers, incidents, evidence, credentials.
  for (const [route, name] of [
    ["/transfers", "07-transfers"],
    ["/incidents", "08-incidents"],
    ["/evidence", "09-evidence"],
    ["/credentials", "11-credentials"],
  ]) {
    await page.goto(`${BASE}${route}`, { waitUntil: "networkidle" });
    await shot(name);
  }

  // 7. Dark theme home.
  await page.goto(BASE, { waitUntil: "networkidle" });
  await page.evaluate(() => {
    localStorage.setItem("tracewell-theme", "night");
    document.documentElement.dataset.theme = "night";
  });
  await page.reload({ waitUntil: "networkidle" });
  await settle(page);
  await shot("10-home-dark");

  await browser.close();
  console.log("done ->", OUT);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
