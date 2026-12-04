import test from "node:test";
import assert from "node:assert/strict";
import {readFile, mkdtemp, rm} from "node:fs/promises";
import path from "node:path";
import {tmpdir} from "node:os";
import {parseShortsPage, normalizeShorts, fetchShorts} from "./youtube-source.mjs";
import {homeContent, listPage, samplePosts, shortsPlayer} from "./content.mjs";
import {buildSite} from "./build-site.mjs";

const source = await readFile(new URL("../../index.html", import.meta.url), "utf8");
const shorts = Array.from({length: 25}, (_, i) => ({id: `video${String(i).padStart(6, "0")}`, title: `공개 숏폼 ${i}`, thumbnail: `https://i.ytimg.com/vi/video${String(i).padStart(6, "0")}/oardefault.jpg`}));
const posts = Array.from({length: 19}, (_, i) => ({...samplePosts()[0], id: `post-${i}`, sample: false}));
const fixturePage = (items = shorts) => `<script>var ytInitialData = ${JSON.stringify({metadata: {channelMetadataRenderer: {externalId: "UCm9Lx3QQ2UVl79H2mFFm2Cw"}}, contents: {twoColumnBrowseResultsRenderer: {tabs: [{tabRenderer: {selected: true, endpoint: {commandMetadata: {webCommandMetadata: {url: "/@booboohani/shorts"}}}, content: {items: items.map((item) => ({shortsLockupViewModel: {onTap: {innertubeCommand: {reelWatchEndpoint: {videoId: item.id}}}, overlayMetadata: {primaryText: {content: item.title}}, thumbnailViewModel: {thumbnailViewModel: {image: {sources: [{url: item.thumbnail}]}}}}}))}}}]}}})};</script>`;

test("public channel Shorts parser preserves order and rejects wrong channel, consent and empty responses", async () => {
  assert.deepEqual(parseShortsPage(fixturePage()), shorts);
  for (const html of ["<html>Consent</html>", fixturePage([]), fixturePage().replace("UCm9Lx3QQ2UVl79H2mFFm2Cw", "OTHER"), fixturePage().replace("/@booboohani/shorts", "/@booboohani/videos")]) assert.throws(() => parseShortsPage(html));
  await assert.rejects(fetchShorts({fetchImpl: async () => ({ok: false, status: 429})}), /429/);
  await assert.rejects(fetchShorts({fetchImpl: async () => {throw Error("network");}}), /network/);
});

test("Shorts validation escapes titles, deduplicates IDs and rejects foreign thumbnails", () => {
  const [item] = normalizeShorts([{...shorts[0], thumbnail: "https://evil.test/a"}, shorts[0], {id: "../x", title: "bad"}]);
  assert.equal(item.thumbnail, `https://i.ytimg.com/vi/${item.id}/hqdefault.jpg`);
  const html = homeContent([], [{...shorts[0], title: '<script>alert("x")</script>'}]);
  assert(!html.includes('<script>alert'));
  assert(html.includes("&lt;script&gt;"));
  assert(html.includes('target="_blank" rel="noopener noreferrer"'));
});

test("home renders two independent single-row tracks, twenty items each and one script", () => {
  const html = homeContent(posts, shorts);
  assert.equal((html.match(/class="health-carousel-track"/g) || []).length, 2);
  assert.equal((html.match(/class="health-card health-short-card"/g) || []).length, 20);
  assert.equal((html.match(/src="\/health-carousel.js"/g) || []).length, 1);
  assert(html.includes('id="home-columns-title">부부한의원 칼럼'));
  assert(html.includes('id="home-shorts-title">부부한의원 유튜브 쇼츠'));
});

test("Shorts player is lazy, unique on both public surfaces and absent without videos", () => {
  assert.equal(shortsPlayer([]), "");
  for (const html of [homeContent(posts, shorts), listPage(source, posts, new URL("https://booboo.co.kr/health.html"), {shorts})]) {
    assert.equal((html.match(/id="health-shorts-player"/g) || []).length, 1);
    assert(html.includes('aria-label="영상 닫기"'));
    assert(html.includes('src="/health-shorts.js"'));
    assert(!html.includes("<iframe"), "no player request until user click");
    assert(html.includes('href="https://www.youtube.com/shorts/video000000"'));
  }
});

test("server-rendered eight-item lists retain the other section's page with no JavaScript", () => {
  const html = listPage(source, posts, new URL("https://booboo.co.kr/health.html?page=2&shorts_page=2"), {staticMode: true, shorts});
  assert(html.includes('id="columns-title">부부한의원 칼럼'));
  assert(html.includes('id="shorts-title">부부한의원 유튜브 쇼츠'));
  assert.equal((html.match(/class="health-card"/g) || []).length, 8);
  assert.equal((html.match(/class="health-card health-short-card"/g) || []).length, 8);
  assert(html.includes('href="/health/page/3-shorts-2.html#columns"'));
  assert(html.includes('href="/health/page/2-shorts-3.html#shorts"'));
  assert(html.includes('href="https://booboo.co.kr/health/page/2-shorts-2.html"'));
  assert(html.includes("/shorts/video000008"));
  assert(!html.includes("/shorts/video000000"));
});

test("static build includes both pagination combinations, unchanged content has stable digest", async () => {
  const output = await mkdtemp(path.join(tmpdir(), "booboo-shorts-test-"));
  const options = {posts, shorts, output, copyAssets: false, sourceCommit: "fixture", sourceDate: "2026-12-04T00:00:00Z"};
  try {
    const built = await buildSite(options);
    assert.equal(built.manifest.shortsCount, 25);
    const html = await readFile(path.join(output, "health/page/2-shorts-3.html"), "utf8");
    assert(html.includes('/shorts/video000016'));
    assert(html.includes('/health-shorts.js?v='));
    assert((await readFile(path.join(output, "health-shorts.js"), "utf8")).includes("autoplay=1&playsinline=1"));
    assert.equal((await buildSite(options)).manifest.contentDigest, built.manifest.contentDigest);
    assert.notEqual((await buildSite({...options, shorts: shorts.slice(1)})).manifest.contentDigest, built.manifest.contentDigest);
  } finally {await rm(output, {recursive: true, force: true});}
});
