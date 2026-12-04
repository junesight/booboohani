import {Parser} from "htmlparser2";
import {parse} from "acorn";

export const shortsChannel = "https://www.youtube.com/@booboohani/shorts";
const channelId = "UCm9Lx3QQ2UVl79H2mFFm2Cw";

export function normalizeShorts(items) {
  const seen = new Set();
  return items.filter((item) => {
    if (!item || !/^[\w-]{11}$/.test(item.id || "") || typeof item.title !== "string" || !item.title.trim() || seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  }).map(({id, title, thumbnail}) => {
    let image = `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
    try {
      const url = new URL(thumbnail);
      if (url.origin === "https://i.ytimg.com" && url.pathname.startsWith(`/vi/${id}/`) && !url.username && !url.password) image = url.href;
    } catch {}
    return {id, title: title.trim(), thumbnail: image};
  });
}

export function parseShortsPage(html) {
  const scripts = [];
  let script = null;
  const parser = new Parser({
    onopentag(name) { if (name === "script") script = ""; },
    ontext(text) { if (script !== null) script += text; },
    onclosetag(name) { if (name === "script" && script !== null) { scripts.push(script); script = null; } },
  });
  parser.end(html);
  let data;
  for (const text of scripts.filter((text) => text.includes("var ytInitialData ="))) {
    const ast = parse(text, {ecmaVersion: "latest"});
    const declaration = ast.body.filter((node) => node.type === "VariableDeclaration").flatMap((node) => node.declarations).find((node) => node.id.name === "ytInitialData");
    if (declaration) data = JSON.parse(text.slice(declaration.init.start, declaration.init.end));
  }
  if (data?.metadata?.channelMetadataRenderer?.externalId !== channelId) throw new Error("Unexpected YouTube channel response.");
  const tabs = data.contents?.twoColumnBrowseResultsRenderer?.tabs || [];
  const tab = tabs.find((item) => item.tabRenderer?.selected)?.tabRenderer;
  if (!tab?.endpoint?.commandMetadata?.webCommandMetadata?.url?.endsWith("/shorts")) throw new Error("YouTube Shorts tab was not selected.");
  const items = [];
  function visit(value) {
    if (!value || typeof value !== "object") return;
    const item = value.shortsLockupViewModel;
    if (item) items.push({id: item.onTap?.innertubeCommand?.reelWatchEndpoint?.videoId, title: item.overlayMetadata?.primaryText?.content, thumbnail: item.thumbnailViewModel?.thumbnailViewModel?.image?.sources?.[0]?.url});
    const legacy = value.reelItemRenderer;
    if (legacy) items.push({id: legacy.videoId, title: legacy.headline?.simpleText || legacy.headline?.runs?.map((run) => run.text).join(""), thumbnail: legacy.thumbnail?.thumbnails?.at(-1)?.url});
    for (const child of Object.values(value)) visit(child);
  }
  visit(tab.content);
  const shorts = normalizeShorts(items);
  if (!shorts.length) throw new Error("No public Shorts found; refusing to replace the live list with empty data.");
  return shorts;
}

export async function fetchShorts({fetchImpl = fetch} = {}) {
  const response = await fetchImpl(shortsChannel, {headers: {"Accept-Language": "ko-KR,ko;q=0.9", "User-Agent": "Mozilla/5.0"}, signal: AbortSignal.timeout(20000)});
  if (!response.ok) throw new Error(`YouTube Shorts fetch failed (${response.status}).`);
  return parseShortsPage(await response.text());
}
