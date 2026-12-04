import assert from "node:assert/strict";
import {pathToFileURL} from "node:url";

const {chromium} = await import(process.env.PLAYWRIGHT_PATH ? pathToFileURL(process.env.PLAYWRIGHT_PATH).href : "playwright");
const origin = process.env.HEALTH_URL || "http://127.0.0.1:8777";
const browser = await chromium.launch({headless: true, ...(process.env.CHROME_PATH ? {executablePath: process.env.CHROME_PATH} : {})});
try {
  for (const width of [320, 390, 768, 1440]) {
    const page = await browser.newPage({viewport: {width, height: 1100}, reducedMotion: "reduce"});
    await page.route(/fonts.googleapis.com|fonts.gstatic.com/, (route) => route.abort());
    await page.goto(`${origin}/#health`, {waitUntil: "domcontentloaded"});
    await page.addStyleTag({content: "html{scroll-behavior:auto!important}.scroll-reveal{transition:none!important;transform:none!important;opacity:1!important}"});
    const homeSets = [];
    for (const carousel of await page.locator(".health-carousel").all()) {
      const originals = carousel.locator('.health-card:not([data-carousel-copy])');
      assert.equal(await originals.locator(".health-new").count(), 3);
      homeSets.push(await originals.evaluateAll((cards) => cards.filter((card) => card.querySelector(".health-new")).map((card) => card.querySelector("a").getAttribute("href"))));
      const badge = originals.locator(".health-new").first();
      await badge.scrollIntoViewIfNeeded();
      assert(await badge.evaluate((el) => {
        const b = el.getBoundingClientRect(), m = el.parentElement.getBoundingClientRect();
        return b.top >= m.top && b.left >= m.left && b.right <= m.right && b.bottom <= m.bottom && el.scrollWidth <= el.clientWidth;
      }), "badge fits thumbnail without affecting card geometry");
    }
    await page.goto(`${origin}/health.html`, {waitUntil: "domcontentloaded"});
    for (const [index, section] of ["#columns", "#shorts"].entries()) {
      const marked = await page.locator(`${section} .health-card`).evaluateAll((cards) => cards.filter((card) => card.querySelector(".health-new")).map((card) => card.querySelector("a").getAttribute("href")));
      assert.deepEqual(marked, homeSets[index]);
    }
    await page.locator("#columns .health-new").first().scrollIntoViewIfNeeded();
    await page.screenshot({path: `/tmp/health-new-${width}.png`});
    const older = await page.locator('#columns .health-card').evaluateAll((cards) => cards.find((card) => !card.querySelector(".health-new"))?.querySelector("h3").textContent);
    assert(older, "live-data check requires at least four columns");
    const input = page.getByRole("searchbox", {name: "칼럼 검색"});
    await input.fill(older.slice(0, 90));
    await input.press("Enter");
    assert.equal(await page.locator("#columns .health-new").count(), 0, "search does not promote an older article");
    await input.fill("");
    await input.press("Enter");
    assert.equal(await page.locator("#columns .health-new").count(), 3);
    await page.goto(`${origin}/health/page/2-shorts-2.html`, {waitUntil: "domcontentloaded"});
    assert.equal(await page.locator(".health-new").count(), 0);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    console.log(JSON.stringify({width, badgeCounts: [3, 3], homeListConsistency: "pass", olderSearchAndPage: "no NEW"}));
    await page.close();
  }
} finally {await browser.close();}
