import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp, readFile, rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";
import vm from "node:vm";
import {withAnalytics, validateBeaconToken} from "./analytics.mjs";
import {buildSite} from "./build-site.mjs";
import {samplePosts} from "./content.mjs";

const token = "0123456789abcdef0123456789abcdef";
test("loader never starts on HTTP, local, preview, invalid tokens or an existing beacon", async () => {
  const code = await readFile(new URL("../../clinic-analytics.js", import.meta.url), "utf8");
  for (const [protocol, hostname, id, duplicate, expected] of [
    ["http:", "booboo.co.kr", token, false, 0],
    ["http:", "127.0.0.1", token, false, 0],
    ["https:", "preview.example", token, false, 0],
    ["https:", "booboo.co.kr", "", false, 0],
    ["https:", "booboo.co.kr", token, true, 0],
    ["https:", "booboo.co.kr", token, false, 1],
  ]) {
    const appended = [];
    vm.runInNewContext(code, {location: {protocol, hostname}, document: {
      currentScript: {dataset: {cloudflareToken: id}}, querySelector: () => duplicate,
      createElement: () => ({setAttribute() {}}), head: {append: (node) => appended.push(node)},
    }});
    assert.equal(appended.length, expected, `${protocol}//${hostname}`);
    if (expected) assert.equal(appended[0].type, "module", "matches the supplied Cloudflare installation snippet");
  }
});
test("Cloudflare requires a public beacon ID and never inserts a banner or touches verification/editor documents", () => {
  const page = "<html><head></head><body><main></main><footer></footer></body></html>";
  assert.equal(withAnalytics(page), page);
  assert.equal(validateBeaconToken(token), token);
  for (const value of [undefined, null, "GTM-KDSV696R", "invalid", '<script>alert(1)</script>']) assert.throws(() => validateBeaconToken(value));
  const html = withAnalytics(page, token);
  assert.equal(withAnalytics(html, token), html);
  assert.equal((html.match(/data-cloudflare-token=/g) || []).length, 1);
  assert(!/consent|dialog|googletagmanager/.test(html));
  for (const document of ["google-site-verification: example.html", "<html><head></head><body><main>Editor</main></body></html>"]) assert.equal(withAnalytics(document, token), document);
});

test("build includes one hashed Cloudflare loader on every public route only when configured", async () => {
  const output = await mkdtemp(path.join(tmpdir(), "clinic-analytics-"));
  const options = {posts: [{...samplePosts()[0], id: "analytics-fixture", sample: false}], shorts: [], output, copyAssets: false, sourceCommit: "test", sourceDate: "2026-12-04T00:00:00Z"};
  try {
    await buildSite({...options, analyticsToken: token});
    for (const file of ["index.html", "health.html", "health/category/pain.html", "health/analytics-fixture.html", "privacy.html", "care-spine.html", "care-joint.html", "care-accident.html", "care-sports.html", "care-diet.html", "care-digestion.html", "care-women-children.html", "care-autonomic.html"]) {
      const html = await readFile(path.join(output, file), "utf8");
      assert.match(html, /src="\/clinic-analytics\.js\?v=[a-f0-9]{12}"/, file);
      assert.equal((html.match(/data-cloudflare-token=/g) || []).length, 1, file);
      assert(!html.includes("clinic-analytics-consent"), file);
    }
    assert(!(await readFile(path.join(output, "googlec6e19113d29d97cb.html"), "utf8")).includes("analytics"));
    await buildSite({...options, analyticsToken: ""});
    assert(!(await readFile(path.join(output, "index.html"), "utf8")).includes("clinic-analytics.js"));
  } finally { await rm(output, {recursive: true, force: true}); }
});
