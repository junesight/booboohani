import assert from "node:assert/strict";
import {pathToFileURL} from "node:url";

const {chromium} = await import(process.env.PLAYWRIGHT_PATH ? pathToFileURL(process.env.PLAYWRIGHT_PATH).href : "playwright");
const origin = process.env.HEALTH_URL || "http://127.0.0.1:8777";
const browser = await chromium.launch({headless: true, ...(process.env.CHROME_PATH ? {executablePath: process.env.CHROME_PATH} : {})});
try {
  for (const width of [320, 390, 768, 1440]) {
    const page = await browser.newPage({viewport: {width, height: 1100}, isMobile: width <= 768, hasTouch: width <= 768, reducedMotion: "reduce"});
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route(/fonts.googleapis.com|fonts.gstatic.com/, (route) => route.abort());
    await page.goto(`${origin}/#health`, {waitUntil: "domcontentloaded"});
    await page.addStyleTag({content: "html {scroll-behavior:auto!important} .scroll-reveal {transition:none!important;transform:none!important;opacity:1!important}"});
    assert.equal(await page.locator("#health h2").textContent(), "건강 정보 컨텐츠");
    assert.equal(await page.locator("#health .health-carousel").count(), 2);
    const widths = await page.locator("#health .health-carousel-track").evaluateAll((tracks) => tracks.map((track) => track.firstElementChild.getBoundingClientRect().width));
    assert(Math.abs(widths[0] - widths[1]) < 1, "column and Shorts thumbnail widths match");
    const shortRow = page.locator("#health .health-carousel").nth(1);
    await shortRow.scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    const visibleImages = await shortRow.locator("img").evaluateAll(async (images) => {
      const visible = images.filter((image) => {const r = image.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top < innerHeight && r.bottom > 0;});
      return Promise.all(visible.map(async (image) => {await image.decode(); return image.naturalWidth > 0;}));
    });
    assert(visibleImages.length >= 1 && visibleImages.every(Boolean), "actual public Shorts thumbnails decode");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.locator("#health").screenshot({path: `/tmp/health-content-home-${width}.png`});
    await page.goto(`${origin}/health.html`, {waitUntil: "domcontentloaded"});
    assert.equal(await page.locator("#columns .health-card").count(), 8);
    assert.equal(await page.locator("#shorts .health-card").count(), 8);
    const grid = await page.locator("#shorts .health-grid").evaluate((el) => ({columns: getComputedStyle(el).gridTemplateColumns.split(" ").length, rows: getComputedStyle(el).gridTemplateRows.split(" ").length}));
    assert.equal(grid.columns, width <= 768 ? 2 : 4);
    assert.equal(grid.rows, width <= 768 ? 4 : 2);
    await page.locator('#columns .health-pagination a[aria-label="칼럼 2페이지"]').click();
    const titles = await page.locator("#columns .health-card h3").allTextContents();
    await page.locator('#shorts .health-pagination a[aria-label="숏폼 2페이지"]').click();
    assert.deepEqual(await page.locator("#columns .health-card h3").allTextContents(), titles);
    assert(page.url().includes("2-shorts-2.html"));
    const shortTitles = await page.locator("#shorts .health-card h3").allTextContents();
    await page.locator('#columns .health-pagination a[aria-label="칼럼 1페이지"]').click();
    assert.deepEqual(await page.locator("#shorts .health-card h3").allTextContents(), shortTitles);
    assert(page.url().includes("/health/shorts/2.html"));
    const input = page.getByRole("searchbox", {name: "칼럼 검색"});
    await input.fill("없는검색어-테스트");
    await input.press("Enter");
    await page.getByRole("button", {name: "검색 초기화"}).waitFor();
    assert.equal(await page.locator("#shorts .health-card").count(), 8, "column search leaves Shorts untouched");
    await page.getByRole("button", {name: "검색 초기화"}).click();
    assert.equal(await page.locator("#columns .health-card").count(), 8);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.screenshot({path: `/tmp/health-content-list-${width}.png`, fullPage: true});
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({width, widths, grid, thumbnails: "decoded", independentPagination: "pass", search: "pass"}));
    await page.close();
  }
  const plain = await browser.newPage({javaScriptEnabled: false, viewport: {width: 1440, height: 1100}});
  await plain.route(/fonts.googleapis.com|fonts.gstatic.com/, (route) => route.abort());
  await plain.goto(`${origin}/health/page/2-shorts-2.html`, {waitUntil: "domcontentloaded"});
  const retainedCount = await plain.locator("#columns .health-card").count();
  assert(retainedCount > 0 && retainedCount <= 8);
  assert.equal(await plain.locator("#shorts .health-card").count(), 8);
  await plain.locator('#shorts .health-pagination a[aria-label="숏폼 3페이지"]').click();
  assert(plain.url().includes("2-shorts-3.html"));
  assert.equal(await plain.locator("#columns .health-card").count(), retainedCount);
  console.log(JSON.stringify({javascriptDisabled: "independent pagination pass"}));
  await plain.close();
} finally {await browser.close();}
