import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {pathToFileURL} from "node:url";
import {homeColumns, samplePosts} from "./content.mjs";

const {chromium} = await import(process.env.PLAYWRIGHT_PATH ? pathToFileURL(process.env.PLAYWRIGHT_PATH).href : "playwright");
const origin = process.env.HEALTH_URL || "http://127.0.0.1:8775";
const browser = await chromium.launch({headless: true, ...(process.env.CHROME_PATH ? {executablePath: process.env.CHROME_PATH} : {})});
const fixtureSource = await readFile(new URL("../../dist/index.html", import.meta.url), "utf8");
const fixtures = Array.from({length: 25}, (_, index) => ({...samplePosts()[0], id: `fixture-${index}`, title: `검증용 칼럼 ${index}`, publishedAt: new Date(Date.UTC(2026, 10, 1+index)).toISOString()}));
const scroll = (page) => page.locator(".health-carousel-viewport").first().evaluate((el) => el.scrollLeft);
async function open({width = 390, mobile = true, count = null, reducedMotion = "no-preference"} = {}) {
  const page = await browser.newPage({viewport: {width, height: mobile ? 1100 : 2200}, isMobile: mobile, hasTouch: mobile, reducedMotion});
  await page.addInitScript(() => localStorage.setItem("promoHideUntil_2027_newyear", String(Date.now()+86400000)));
  // Isolate animation tests from unrelated external homepage load handlers.
  await page.route("**/*", (route) => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  if (count !== null) {
    await page.route("**/carousel-fixture", (route) => {
      const start = fixtureSource.indexOf("<!-- HEALTH_CARDS_START -->");
      const end = fixtureSource.indexOf("<!-- HEALTH_CARDS_END -->");
      return route.fulfill({contentType: "text/html", body: fixtureSource.slice(0, start)+homeColumns(fixtures.slice(0, count))+fixtureSource.slice(end)});
    });
  }
  await page.goto(`${origin}/${count === null ? "" : "carousel-fixture"}`);
  await page.addStyleTag({content: "html { scroll-behavior: auto !important; } .scroll-reveal { transition: none !important; transform: none !important; opacity: 1 !important; }"});
  await page.locator(".health-carousel").first().scrollIntoViewIfNeeded();
  await page.mouse.move(0, 0);
  await page.waitForTimeout(350);
  return page;
}
try {
  for (const width of [320, 390, 768, 1440]) {
    const page = await open({width, mobile: width <= 768});
    const geometry = await page.evaluate(() => {
      const track = document.querySelector(".health-carousel-track");
      const cards = [...track.children].filter((card) => !card.hidden);
      const rects = cards.slice(0, 4).map((card) => card.getBoundingClientRect());
      return {rows: new Set(rects.map((r) => r.top)).size, columns: Number(getComputedStyle(track).getPropertyValue("--carousel-columns")), overflow: document.documentElement.scrollWidth > innerWidth};
    });
    assert.equal(geometry.rows, 1);
    assert.equal(geometry.columns, width <= 768 ? 2 : 4);
    assert.equal(geometry.overflow, false);
    const start = await scroll(page);
    await page.waitForTimeout(650);
    assert((await scroll(page)) > start+15, "autoplay advances leftward");
    if (width <= 768) {
      // Native touch focus used to suspend the carousel forever after a gesture.
      const gap = await page.locator(".health-carousel-viewport").first().evaluate((el) => {
        const r = el.getBoundingClientRect();
        const first = el.querySelector(".health-card").getBoundingClientRect();
        return {x: r.x+r.width/2, y: first.top+20};
      });
      await page.addStyleTag({content: ".health-carousel-track .health-card { pointer-events: none !important; }"});
      await page.touchscreen.tap(gap.x, gap.y);
      await page.addStyleTag({content: ".health-carousel-track .health-card { pointer-events: auto !important; }"});
      assert(await page.locator(".health-carousel-viewport").first().evaluate((el) => el === document.activeElement));
      await page.waitForTimeout(1450);
      const resumed = await scroll(page);
      await page.waitForTimeout(650);
      assert((await scroll(page)) > resumed+15, "touch focus must not prevent autoplay resuming");
      await page.locator('[data-carousel="pause"]').first().tap();
      const paused = await scroll(page);
      await page.waitForTimeout(1450);
      assert(Math.abs((await scroll(page))-paused) < 2, "explicit pause stays paused");
      await page.locator('[data-carousel="pause"]').first().tap();
      const playing = await scroll(page);
      await page.waitForTimeout(650);
      assert((await scroll(page)) > playing+15, "touch play resumes despite button focus");
    } else {
      const bothScrolls = () => page.locator(".health-carousel-viewport").evaluateAll((elements) => elements.map((el) => el.scrollLeft));
      await page.locator(".health-carousel").first().hover();
      const hovered = await bothScrolls();
      await page.waitForTimeout(650);
      const stopped = await bothScrolls();
      assert(Math.abs(stopped[0]-hovered[0]) < 2 && stopped[1] > hovered[1]+12, `hover over columns pauses only columns: ${JSON.stringify({hovered, stopped})}`);
      await page.locator(".health-carousel").nth(1).hover();
      const shortsHovered = await bothScrolls();
      await page.waitForTimeout(650);
      const shortsStopped = await bothScrolls();
      assert(Math.abs(shortsStopped[1]-shortsHovered[1]) < 2 && shortsStopped[0] > shortsHovered[0]+12, `hover over Shorts pauses only Shorts: ${JSON.stringify({shortsHovered, shortsStopped})}`);
      await page.mouse.move(0, 0);
      const unhovered = await bothScrolls();
      await page.waitForTimeout(650);
      const resumed = await bothScrolls();
      assert(resumed.every((value, i) => value > unhovered[i]+15), "both rows resume together");
      await page.keyboard.press("Tab");
      await page.locator('.health-card:not([data-carousel-copy]) a').first().focus();
      const focused = await scroll(page);
      await page.waitForTimeout(400);
      assert(Math.abs((await scroll(page))-focused) < 2, "keyboard focus still pauses");
    }
    const shorts = page.locator(".health-carousel").nth(1);
    await shorts.scrollIntoViewIfNeeded();
    await page.mouse.move(0, 0);
    await page.evaluate(() => document.activeElement.blur());
    await page.waitForTimeout(350);
    const shortsViewport = shorts.locator(".health-carousel-viewport");
    const shortsStart = await shortsViewport.evaluate((el) => el.scrollLeft);
    await page.waitForTimeout(650);
    assert((await shortsViewport.evaluate((el) => el.scrollLeft)) > shortsStart+15, "Shorts also autoplay leftward");
    await page.screenshot({path: `/tmp/mobile-carousel-${width}.png`});
    console.log(JSON.stringify({width, ...geometry, interaction: "pass"}));
    await page.close();
  }
  for (const count of [1, 4, 5, 7, 25]) {
    const page = await open({count, reducedMotion: "reduce"});
    assert.equal(await page.locator('.health-card:not([data-carousel-copy])').count(), Math.min(count, 20));
    assert.equal(await page.locator(".health-carousel-controls").evaluate((el) => el.hidden), count <= 2);
    const start = await scroll(page);
    await page.waitForTimeout(350);
    assert(Math.abs((await scroll(page))-start) < 2, "reduced motion stays paused");
    if (count > 2) {
      const state = await page.evaluate(() => {
        const track = document.querySelector(".health-carousel-track");
        const cards = [...track.children];
        return {cycle: cards.findIndex((el) => !el.dataset.carouselCopy), copies: cards.filter((el) => el.dataset.carouselCopy).length};
      });
      assert.equal(state.cycle, Math.min(count, 20), "one complete copy before the original cycle");
      assert(state.copies > 0);
    }
    console.log(JSON.stringify({fixture: count, edgeCases: "pass"}));
    await page.close();
  }
} finally {
  await browser.close();
}
