import test from "node:test";
import assert from "node:assert/strict";
import {readFile, mkdtemp, rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";
import {parseDocument, DomUtils} from "htmlparser2";
import {homeContent, listPage, samplePosts} from "./content.mjs";
import {buildSite} from "./build-site.mjs";

const source = await readFile(new URL("../../index.html", import.meta.url), "utf8");
const posts = Array.from({length: 10}, (_, i) => ({...samplePosts()[0], id: `post-${i}`, title: `column-${i}`, sample: false, category: i === 8 ? "diet" : i >= 7 ? "pain" : "accident", publishedAt: new Date(Date.UTC(2026, 10, i+1)).toISOString()}));
const shorts = Array.from({length: 12}, (_, i) => ({id: `video${String(i).padStart(6, "0")}`, title: `short-${i}`, thumbnail: `https://i.ytimg.com/vi/video${String(i).padStart(6, "0")}/oardefault.jpg`}));
const hasClass = (node, name) => node.attribs?.class?.split(" ").includes(name);
function rows(html, section) {
  const document = parseDocument(html);
  const heading = DomUtils.findOne((node) => node.attribs?.id === section, document.children, true);
  const root = heading?.name === "section" ? heading : heading?.parent || document;
  return DomUtils.findAll((node) => node.name === "article" && hasClass(node, "health-card"), root.children).map((node) => ({
    href: DomUtils.findOne((child) => child.name === "a", node.children, true).attribs.href,
    isNew: !!DomUtils.findOne((child) => hasClass(child, "health-new"), node.children, true),
  }));
}
const newLinks = (rows) => rows.filter((row) => row.isNew).map((row) => row.href);
const expectedColumns = [9, 8, 7].map((i) => `/health/post-${i}.html`);
const expectedShorts = shorts.slice(0, 3).map((item) => `https://www.youtube.com/shorts/${item.id}`);

test("home and full listing mark the same global latest three per content type without reordering", () => {
  const original = JSON.stringify({posts, shorts});
  for (const [html, columnsId, shortsId] of [[homeContent(posts, shorts), "home-columns-title", "home-shorts-title"], [listPage(source, posts, new URL("https://booboo.co.kr/health.html"), {shorts}), "columns", "shorts"]]) {
    const columns = rows(html, columnsId);
    const videos = rows(html, shortsId);
    assert.deepEqual(newLinks(columns), expectedColumns);
    assert.deepEqual(newLinks(videos), expectedShorts);
    assert.deepEqual(columns.map((item) => item.href), [...posts].reverse().slice(0, columns.length).map((item) => `/health/${item.id}.html`));
    assert.deepEqual(videos.map((item) => item.href), shorts.slice(0, videos.length).map((item) => `https://www.youtube.com/shorts/${item.id}`));
  }
  assert.equal(JSON.stringify({posts, shorts}), original);
});

test("category, search and pagination do not relabel older content as NEW", () => {
  const render = (query) => listPage(source, posts, new URL(`https://booboo.co.kr/health.html?${query}`), {shorts});
  assert.deepEqual(newLinks(rows(render("category=pain"), "columns")), [expectedColumns[0], expectedColumns[2]]);
  assert.deepEqual(newLinks(rows(render("category=accident"), "columns")), []);
  assert.deepEqual(newLinks(rows(render("q=column-0"), "columns")), []);
  assert.deepEqual(newLinks(rows(render("q=column-9"), "columns")), [expectedColumns[0]]);
  const second = render("page=2&shorts_page=2");
  assert.deepEqual(newLinks(rows(second, "columns")), []);
  assert.deepEqual(newLinks(rows(second, "shorts")), []);
});

test("empty, fewer than three, drafts and the next publication retain correct badge counts", () => {
  assert.equal((homeContent([], []).match(/class="health-new"/g) || []).length, 0);
  assert.equal((homeContent(posts.slice(0, 2), shorts.slice(0, 1)).match(/class="health-new"/g) || []).length, 3);
  const newer = {...posts[0], id: "newest", publishedAt: "2027-01-01T00:00:00Z"};
  const draft = {...newer, id: "draft", status: "draft", publishedAt: "2099-01-01T00:00:00Z"};
  assert.deepEqual(newLinks(rows(homeContent([...posts, newer, draft], shorts), "home-columns-title")), ["/health/newest.html", ...expectedColumns.slice(0, 2)]);
});

test("static search data retains global NEW flags and uses a versioned search script", async () => {
  const output = await mkdtemp(path.join(tmpdir(), "booboo-new-test-"));
  try {
    await buildSite({posts, shorts, output, sourceCommit: "fixture", sourceDate: "2026-12-04T00:00:00Z", copyAssets: false});
    const html = await readFile(path.join(output, "health.html"), "utf8");
    const document = parseDocument(html);
    const data = DomUtils.findOne((node) => node.attribs?.id === "health-search-data", document.children, true);
    const search = JSON.parse(DomUtils.textContent(data));
    assert.deepEqual(search.filter((post) => post.isNew).map((post) => `/health/${post.id}.html`), expectedColumns);
    assert.match(html, /src="\/health-public\.js\?v=[a-f0-9]{12}"/);
    const second = await readFile(path.join(output, "health/page/2-shorts-2.html"), "utf8");
    assert.deepEqual(newLinks(rows(second, "columns")), []);
    assert.deepEqual(newLinks(rows(second, "shorts")), []);
  } finally {await rm(output, {recursive: true, force: true});}
});
