import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdtemp, readFile, stat, rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";
import {XMLParser} from "fast-xml-parser";
import {buildSite} from "./build-site.mjs";
import {samplePosts} from "./content.mjs";

const options = {sourceCommit: "test-source", sourceDate: "2026-11-27T00:00:00Z", copyAssets: false};
const fixture = (index) => ({...samplePosts()[index % 4], id: `fixture-${index}`, title: `검증용 칼럼 ${index}`, sample: false, publishedAt: `2026-11-${String(index+1).padStart(2, "0")}T00:00:00Z`});

test("production build generates indexable static category/detail pages, excludes drafts and local tools", async () => {
  const output = await mkdtemp(path.join(tmpdir(), "booboo-static-test-"));
  try {
    const posts = Array.from({length: 14}, (_, i) => ({...fixture(i), category: "pain"}));
    posts.push({...fixture(20), status: "draft"}, ...samplePosts());
    const result = await buildSite({...options, posts, output});
    assert.equal(result.manifest.postCount, 14);
    const home = await readFile(path.join(output, "index.html"), "utf8");
    assert(home.includes('src="https://t1.kakaocdn.net/kakaomapweb/roughmap/loader/prod/roughmapLoader.js"'));
    assert(!home.includes("https://ssl.daumcdn.net/dmaps/map_js_init/roughmapLoader.js"));
    assert.equal((home.match(/class="daum_roughmap_loader_script"/g) || []).length, 1);
    assert(home.includes('id="daumRoughmapContainer1557364853173"'));
    assert.equal((home.match(/class="health-card"/g) || []).length, 14);
    assert(home.includes('class="health-carousel-track"'));
    assert(!home.includes("sample-pain"));
    assert(!home.includes("예시"));
    const list = await readFile(path.join(output, "health.html"), "utf8");
    assert(list.includes('content="index,follow"'));
    assert(list.includes('href="/health/category/pain.html"'));
    assert(list.includes('href="/health/page/2.html#columns"'));
    assert(list.includes('https://booboohani-health.sanity.studio'));
    assert(list.includes('id="health-search-data"'));
    assert.equal((list.match(/class="health-card"/g) || []).length, 8);
    const next = await readFile(path.join(output, "health/page/2.html"), "utf8");
    assert.equal((next.match(/class="health-card"/g) || []).length, 6);
    const category = await readFile(path.join(output, "health/category/pain-page-2.html"), "utf8");
    assert(category.includes('href="https://booboo.co.kr/health/category/pain-page-2.html"'));
    const article = await readFile(path.join(output, "health/fixture-1.html"), "utf8");
    const cssVersion = async (file) => createHash("sha256").update(await readFile(path.join(output, file))).digest("hex").slice(0, 12);
    const stylesVersion = await cssVersion("styles.css");
    const healthVersion = await cssVersion("health.css");
    const carouselVersion = await cssVersion("health-carousel.js");
    const scriptVersion = await cssVersion("script.js");
    assert(home.includes(`src="script.js?v=${scriptVersion}"`));
    assert(home.includes(`src="/health-carousel.js?v=${carouselVersion}"`));
    for (const html of [home, list, article, await readFile(path.join(output, "care-spine.html"), "utf8")]) {
      assert(html.includes(`styles.css?v=${stylesVersion}`));
      assert(!html.includes("styles.css?v=1.9.11"));
    }
    for (const html of [list, article]) assert(html.includes(`health.css?v=${healthVersion}`));
    assert(article.includes("<h1>검증용 칼럼 1</h1>"));
    assert(article.includes('"@type":"Article"'));
    assert(article.includes('class="health-clinic-panel"'));
    assert(article.includes('id="article-schedule-modal"'));
    assert(article.includes('class="health-adjacent"'));
    assert(article.includes('class="health-related-list"'));
    assert.equal((article.match(/alt="" width="64" height="64" loading="lazy" decoding="async"/g) || []).length, 5);
    assert(article.indexOf('class="health-article-bottom"') < article.indexOf('class="health-article-links"'));
    assert((await readFile(path.join(output, "article-toc.js"), "utf8")).includes("history.replaceState"));
    assert((await readFile(path.join(output, "article-schedule-engine.js"), "utf8")).includes("ClinicArticleSchedule"));
    assert((await readFile(path.join(output, "article-clinic.js"), "utf8")).includes("dialog.showModal()"));
    assert(article.includes('href="/health/category/pain.html"'));
    assert(!article.includes("localhost"));
    for (const route of ["care-spine.html", "care-joint.html", "care-accident.html", "care-sports.html", "care-diet.html", "care-digestion.html", "care-women-children.html", "care-autonomic.html", "privacy.html", "health.html", "health/page/2.html", "health/category/pain-page-2.html", "health/fixture-1.html"]) {
      const page = await readFile(path.join(output, route), "utf8");
      assert.equal((page.match(/class="floating-actions\b/g) || []).length, 1, route);
      const listing = page.includes('class="health-list-page section"');
      assert.equal(page.includes('class="floating-actions mobile-contact-only"'), !listing, route);
      assert(page.includes('src="/assets/floating-phone.png"'), route);
      assert.equal((page.match(/id="mobile-navigation"/g) || []).length, 1, route);
      assert(page.includes('<script src="/mobile-navigation.js" defer></script>'), route);
    }
    assert.equal((home.match(/id="mobile-navigation"/g) || []).length, 1);
    assert((await readFile(path.join(output, "mobile-navigation.js"), "utf8")).includes("drawer.showModal()"));
    assert.equal((home.match(/class="floating-actions\b/g) || []).length, 1);
    const verification = "googlec6e19113d29d97cb.html";
    const privacy = await readFile(path.join(output, "privacy.html"), "utf8");
    assert.equal((privacy.match(/<meta name="description"/g) || []).length, 1);
    assert(privacy.includes('content="부부한의원 개인정보처리방침입니다. 개인정보의 수집·이용 목적, 보유기간, 제3자 제공 및 개인정보보호 책임자 연락처를 안내합니다."'));
    assert.equal(await readFile(path.join(output, verification), "utf8"), await readFile(new URL(`../../${verification}`, import.meta.url), "utf8"));
    const sitemap = new XMLParser().parse(await readFile(path.join(output, "sitemap.xml"), "utf8"));
    const doctors = sitemap.urlset.url.filter(entry => entry.loc.includes("/doctors/"));
    assert.equal(doctors.length, 6);
    for (const {loc} of doctors) {
      const page = await readFile(path.join(output, new URL(loc).pathname), "utf8");
      assert(page.includes('rel="canonical" href="' + loc + '"'));
      assert(page.includes('href="' + new URL(loc).pathname + '" aria-current="page"'));
      assert(page.includes("이번 주 진료 일정"));
      assert(page.includes("다음 주 진료 일정"));
      assert(page.includes("진료 및 예약 안내"));
      assert(page.replace(/<span class="hour-digit">(\d)<\/span>/g, "$1").includes("오후 14:00 - 20:00"));
      assert.equal((page.match(/class="hour-digit"/g) || []).length, 16);
      assert(page.includes('class="visit-actions"'));
      assert(page.includes("doctor-schedule.js?v="));
      assert.equal(page.includes('class="profile-papers"'), loc.endsWith("/kim-jun-hyun.html"));
    }
    const visit = await readFile(path.join(output, "first-visit.html"), "utf8");
    assert.equal((visit.match(/class="floating-actions"/g) || []).length, 1);
    assert(visit.includes("14:00 / 15:00 / 16:00 / 17:00"));
    assert(visit.includes("평일 18:00 이후 야간 진료 시간에는 예약 없이 내원하시는 순서대로 진료합니다."));
    assert(visit.includes('<meta property="og:type" content="website">'));
    const schema = JSON.parse(visit.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
    assert.equal(schema["@type"], "WebPage");
    assert.equal(schema.breadcrumb["@type"], "BreadcrumbList");
    assert.deepEqual(schema.breadcrumb.itemListElement.map(entry => entry.item), [
      "https://booboo.co.kr/", "https://booboo.co.kr/first-visit.html",
    ]);
    assert(sitemap.urlset.url.some(entry => entry.loc === "https://booboo.co.kr/first-visit.html"));
    assert(visit.includes('rel="canonical" href="https://booboo.co.kr/first-visit.html"'));
    for (const html of [home, list, article, visit]) {
      assert.equal(html.split('href="/first-visit.html"').length - 1, html === home ? 3 : 2);
    }
    for (const id of ["booking", "prepare", "steps", "parking"]) {
      assert(home.includes(`href="/first-visit.html#${id}"`));
      assert(visit.includes(`id="${id}"`));
    }
    for (const text of ["12:05", "19:45", "13:45", "40~50분", "신분증", "2시간 무료", "article-schedule-modal", "비보험 수가 안내", "증명서 발급 안내"]) {
      assert(visit.includes(text), text);
    }
    assert(sitemap.urlset.url.some((entry) => entry.loc === "https://booboo.co.kr/care-spine.html"));
    assert(sitemap.urlset.url.some((entry) => entry.loc === "https://booboo.co.kr/health/fixture-1.html"));
    assert(!sitemap.urlset.url.some((entry) => entry.loc.includes("sample") || entry.loc.includes("fixture-20")));
    for (const privateFile of ["studio", "tools", ".git", ".local-health", "health-editor.html", "health-editor.js", "health-config.json"]) await assert.rejects(stat(path.join(output, privateFile)));
    const repeated = await buildSite({...options, posts, output});
    assert.equal(repeated.manifest.contentDigest, result.manifest.contentDigest);
    const unpublished = await buildSite({...options, posts: posts.filter((post) => post.id !== "fixture-1"), output});
    assert.notEqual(unpublished.manifest.contentDigest, result.manifest.contentDigest);
    await assert.rejects(stat(path.join(output, "health/fixture-1.html")));
  } finally { await rm(output, {recursive: true, force: true}); }
});

test("zero published posts produces a real empty listing without example articles", async () => {
  const output = await mkdtemp(path.join(tmpdir(), "booboo-static-empty-"));
  try {
    const result = await buildSite({...options, posts: samplePosts(), output});
    assert.equal(result.manifest.postCount, 0);
    const home = await readFile(path.join(output, "index.html"), "utf8");
    assert(!home.includes('class="health-card"'));
    assert(home.includes("등록된 글이 없습니다."));
    assert((await readFile(path.join(output, "health/category/seasonal.html"), "utf8")).includes("계절건강정보"));
  } finally { await rm(output, {recursive: true, force: true}); }
});
