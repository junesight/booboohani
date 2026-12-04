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
      await page.goto(origin+"/care-joint.html", {waitUntil: "domcontentloaded"});
      await page.goto(origin+route, {waitUntil: "domcontentloaded"});
      const pageUrl = page.url();
      await page.evaluate(() => history.replaceState({shortsTestPage: true}, ""));
      const waitClosed = async () => {
        await page.waitForFunction(() => !document.getElementById("health-shorts-player").open && !history.state?.clinicShortsPlayer);
        await page.waitForTimeout(60);
      };
      const dialog = page.locator("#health-shorts-player");
      assert.equal(await dialog.locator("iframe").count(), 0, "player is not requested before click");
      const link = page.locator('.health-short-card:not([data-carousel-copy]) a').first();
      await link.scrollIntoViewIfNeeded();
      const initialScroll = await page.evaluate(() => scrollY);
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
      await waitClosed();
      assert.equal(await dialog.locator("iframe").count(), 0, "closing removes playback");
      assert(await link.evaluate((el) => el === document.activeElement), "focus returns to clicked card");
      await link.press("Enter");
      await page.waitForFunction(() => document.getElementById("health-shorts-player").open);
      await page.keyboard.press("Escape");
      await waitClosed();
      await page.waitForTimeout(50);
      assert.equal(await dialog.locator("iframe").count(), 0);
      assert.equal(await page.evaluate(() => document.body.style.position), "");
      await link.click();
      await page.waitForFunction(() => document.getElementById("health-shorts-player").open);
      assert(await page.evaluate(() => Boolean(history.state.clinicShortsPlayer)));
      await page.goBack();
      await waitClosed();
      assert.equal(page.url(), pageUrl, "Back closes only the player, not the page");
      assert.deepEqual(await page.evaluate(() => history.state), {shortsTestPage: true}, "existing page state preserved");
      assert.equal(await dialog.locator("iframe").count(), 0, "Back stops playback");
      await page.waitForTimeout(80);
      assert(Math.abs(await page.evaluate(() => scrollY) - initialScroll) < 4, "Back restores original scroll");
      assert(await link.evaluate((el) => el === document.activeElement), "Back restores focus");
      await page.goForward();
      await page.waitForFunction(() => document.getElementById("health-shorts-player").open);
      assert.equal(await dialog.locator("iframe").count(), 1, "Forward restores a single player");
      await dialog.getByRole("button", {name: "영상 닫기"}).click();
      await waitClosed();
      await link.click();
      await page.waitForFunction(() => document.getElementById("health-shorts-player").open);
      await page.mouse.click(1, 1);
      await waitClosed();
      await page.goBack();
      assert.equal(page.url(), origin+"/care-joint.html", "manual closes leave no phantom Back steps");
      console.log(JSON.stringify({width, height, route, playerLifecycle: "pass", backClosesOnlyPlayer: "pass", forwardAndNormalBack: "pass"}));
      await page.close();
    }
  }
} finally {await browser.close();}
