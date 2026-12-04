import assert from "node:assert/strict";
import {pathToFileURL} from "node:url";
const {chromium} = await import(process.env.PLAYWRIGHT_PATH ? pathToFileURL(process.env.PLAYWRIGHT_PATH).href : "playwright");
const origin = process.env.HEALTH_URL || "http://127.0.0.1:8777";
const browser = await chromium.launch({headless: true, ...(process.env.CHROME_PATH ? {executablePath: process.env.CHROME_PATH} : {})});
try {
  for (const [width, height] of [[320, 800], [390, 844], [844, 390], [1440, 1000]]) {
    for (const route of ["/#health", "/health.html#shorts"]) {
      const page = await browser.newPage({viewport: {width, height}, reducedMotion: "reduce", isMobile: width < 900, hasTouch: width < 900});
      await page.route(/fonts.googleapis.com|fonts.gstatic.com/, (request) => request.abort());
      // Verify host UI deterministically without playing remote audio in CI.
      await page.route("https://www.youtube-nocookie.com/embed/**", (request) => request.fulfill({contentType: "text/html", body: '<html style="background:#111"><body></body></html>'}));
      await page.goto(origin+route, {waitUntil: "domcontentloaded"});
      const dialog = page.locator("#health-shorts-player");
      assert.equal(await dialog.locator("iframe").count(), 0, "player is not requested before click");
      const link = page.locator('.health-short-card:not([data-carousel-copy]) a').first();
      await link.scrollIntoViewIfNeeded();
      const target = await link.getAttribute("href");
      await link.click();
      await page.waitForFunction(() => document.getElementById("health-shorts-player").open);
      const frame = dialog.locator("iframe");
      const embed = new URL(await frame.getAttribute("src"));
      assert.equal(embed.hostname, "www.youtube-nocookie.com");
      assert.equal(embed.searchParams.get("autoplay"), "1");
      assert.equal(embed.searchParams.get("playsinline"), "1");
      assert(embed.pathname.endsWith(target.split("/").at(-1)));
      assert((await frame.getAttribute("allow")).includes("autoplay"));
      const rect = await dialog.boundingBox();
      assert(rect.x >= 0 && rect.y >= 0 && rect.x+rect.width <= width+1 && rect.y+rect.height <= height+1);
      const playerRect = await frame.boundingBox();
      assert(playerRect.width >= 200 && playerRect.height >= 200);
      assert.equal(await dialog.locator(".health-shorts-external").getAttribute("href"), target);
      await page.screenshot({path: `/tmp/shorts-player-${width}-${route.includes("health.html") ? "list" : "home"}.png`});
      await dialog.getByRole("button", {name: "영상 닫기"}).click();
      await page.waitForFunction(() => !document.getElementById("health-shorts-player").open);
      assert.equal(await dialog.locator("iframe").count(), 0, "closing removes playback");
      assert(await link.evaluate((el) => el === document.activeElement), "focus returns to clicked card");
      await link.press("Enter");
      await page.waitForFunction(() => document.getElementById("health-shorts-player").open);
      await page.keyboard.press("Escape");
      await page.waitForFunction(() => !document.getElementById("health-shorts-player").open);
      await page.waitForTimeout(50);
      assert.equal(await dialog.locator("iframe").count(), 0);
      assert.equal(await page.evaluate(() => document.body.style.position), "");
      console.log(JSON.stringify({width, height, route, playerLifecycle: "pass"}));
      await page.close();
    }
  }
} finally {await browser.close();}
