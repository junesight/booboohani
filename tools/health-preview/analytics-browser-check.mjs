import assert from "node:assert/strict";
import {readFile, readdir} from "node:fs/promises";
import path from "node:path";
import {pathToFileURL} from "node:url";
import {withAnalytics} from "./analytics.mjs";

const {chromium} = await import(process.env.PLAYWRIGHT_PATH ? pathToFileURL(process.env.PLAYWRIGHT_PATH).href : "playwright");
const directory = path.resolve("dist");
const token = "0123456789abcdef0123456789abcdef";
const loader = await readFile("clinic-analytics.js", "utf8");
const article = (await readdir(path.join(directory, "health"))).find((name) => name.endsWith(".html"));
assert(article, "Build a local site containing at least one published article first.");
const browser = await chromium.launch({headless: true, ...(process.env.CHROME_PATH ? {executablePath: process.env.CHROME_PATH} : {})});
const types = {".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".webp": "image/webp", ".jpg": "image/jpeg", ".svg": "image/svg+xml"};

async function setup(width, origin, configured = true) {
  const context = await browser.newContext({viewport: {width, height: 900}, reducedMotion: "reduce", serviceWorkers: "block"});
  const beaconRequests = [];
  await context.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin === origin) {
      const file = path.join(directory, url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname));
      if (!file.startsWith(directory + path.sep)) return route.abort();
      try {
        let body = await readFile(file);
        if (path.extname(file) === ".html") {
          // Test wiring with a synthetic public site ID; never send to a real account.
          let html = body.toString().replace(/<script[^>]+data-cloudflare-token=[^>]*><\/script>/g, "");
          body = Buffer.from(configured ? withAnalytics(html, token) : html);
        }
        return route.fulfill({body, contentType: types[path.extname(file)] || "application/octet-stream"});
      } catch { return route.abort(); }
    }
    if (url.hostname === "static.cloudflareinsights.com") {
      beaconRequests.push(url.href);
      return route.fulfill({contentType: "text/javascript", body: "/* provider stub: no metrics transmitted */"});
    }
    return route.abort();
  });
  return {context, page: await context.newPage(), beaconRequests};
}

try {
  for (const width of [320, 390, 768, 1440]) {
    const origin = "https://booboo.co.kr";
    const {context, page, beaconRequests} = await setup(width, origin);
    for (const route of ["/#health", "/health.html", "/care-spine.html", `/health/${article}`, "/privacy.html"]) {
      const before = beaconRequests.length;
      await page.goto(origin + route, {waitUntil: "load"});
      assert.equal(beaconRequests.length - before, 1, route);
      assert.equal(await page.locator("script[data-cf-beacon]").count(), 1);
      const config = await page.locator("script[data-cf-beacon]").getAttribute("data-cf-beacon");
      assert.deepEqual(JSON.parse(config), {token, spa: false});
      assert.equal(await page.locator("#clinic-analytics-consent,[data-analytics-settings],iframe[src*=challenges]").count(), 0);
      assert.equal(await page.locator('script[src*="googletagmanager"]').count(), 0);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, route);
      await page.addScriptTag({content: `(() => { const s = document.createElement('script'); s.dataset.cloudflareToken = '${token}'; s.textContent = ${JSON.stringify(loader)}; document.head.append(s); })();`});
      assert.equal(await page.locator("script[data-cf-beacon]").count(), 1, "repeated loader never duplicates provider");
      if (route === "/#health") await page.screenshot({path: `/tmp/cloudflare-analytics-${width}.png`});
    }
    await context.close();
    console.log(JSON.stringify({width, publicPages: 5, noBannerOrChallenge: true, oneBeacon: true}));
  }
  for (const [origin, configured, expected] of [["http://127.0.0.1:8777", true, 0], ["https://preview.example", true, 0], ["https://www.booboo.co.kr", true, 1], ["https://booboo.co.kr", false, 0]]) {
    const {context, page, beaconRequests} = await setup(390, origin, configured);
    await page.goto(origin + "/health.html", {waitUntil: "load"});
    assert.equal(beaconRequests.length, expected, origin);
    await context.close();
  }
  console.log("Cloudflare synthetic host/loader/browser checks passed; no metrics sent.");
} finally { await browser.close(); }
