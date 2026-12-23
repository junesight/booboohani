# Booboo Clinic Website

Production: https://booboo.co.kr/

The `main` branch is the source of truth. Read `AGENTS.md` before making changes.

## Health articles

The clinic uses Sanity for authenticated authoring and image uploads. Public project settings and seven categories are in `health-config.json`; these are not secrets.

- Online authoring: https://booboohani-health.sanity.studio/
- Public list: https://booboo.co.kr/health.html
- Authors/publishers are represented as the clinic organization, not individual physicians.
- Only published `healthPost` documents are fetched. Drafts, release versions, local sample posts and local uploads are not deployed.
- Unpublish a document in Sanity to remove it from the next complete site build. Generated detail files are not retained after unpublishing.

```sh
npm ci --prefix tools/health-preview
node --test tools/health-preview/*.test.mjs
node tools/health-preview/build-site.mjs
```

The production artifact is `dist/`. It includes normal pages/assets, static category/pagination/detail HTML, the article search data, and a generated sitemap. It excludes the local editor, Node server, source configuration, tests, Studio source, dependency folders and local data. Original JPG assets are retained.

The homepage contact actions are the source of truth for phone, Naver reservation and Kakao links/icons. The build and local preview render the same mobile-only contact bar into other public pages with a footer, including care pages, privacy, column lists/categories/pagination and articles. It is static HTML, not client-side injection; the homepage bar is never duplicated. Secondary-page bars stay hidden on desktop, while narrow/touch screens use the bottom bar with footer clearance and safe-area padding. Verification files and the local authoring interface are unchanged. Verify the built artifact rather than opening an unbuilt care/privacy source file directly.

Public mobile headers and the right-side menu are rendered by `tools/health-preview/navigation.mjs` during build/preview. `mobile-navigation.js` controls the native modal dialog (focus, Escape, backdrop, scroll restoration); care links use an expandable submenu and health links open `/health.html`. Desktop homepage navigation remains unchanged. Verify the built preview rather than raw HTML source files.

Article H2/H3 headings generate a static left-side table of contents during build/preview. Links include the article path because public pages use a root base URL. The sidebar uses the homepage background (`--bg`) and sticks below the header; it is hidden below 1320px to preserve the existing centered 800px article and mobile layout. Articles without headings have no table of contents. The heading links are server-rendered without changing Sanity documents.

On articles with headings, `article-toc.js` enhances same-page TOC links using `history.replaceState` rather than adding browser history entries. Back returns to the previous screen after any number of TOC jumps. The URL retains the selected heading, keyboard focus follows it, reduced motion is respected, and modified/new-tab clicks are untouched. Without JavaScript, the original static anchor links still work with the browser's default history behavior.

Article footers render older/newer links across all published articles and up to five latest same-category articles excluding the current article. Related rows use 128px thumbnails (104px on mobile), two-line titles and no dates. The more link opens the current category. Empty/end states never create dead links or include drafts; fewer matching articles show only those available. Both static builds and the local preview pass the complete published collection into the renderer, so these links work without JavaScript and update on the next content build.

The homepage's `건강 정보 컨텐츠` section has separate `칼럼` and `숏폼` rows, each with up to 20 latest items. Both use identical card widths (four visible on desktop, two on mobile) and one horizontal row per format. Shorts preserve their portrait thumbnails. A normal click opens a lazy, privacy-enhanced YouTube embed in a native dialog and requests autoplay with playsinline. Modified clicks and no-JavaScript keep the external YouTube link. Closing or Escape removes the iframe and restores focus/scroll. Autoplay can still be blocked by the browser or YouTube; an external YouTube link remains available. `health-carousel.js` progressively enhances native horizontal scrolling with a 36px/second leftward visual loop, previous/next and pause controls. Fine-pointer hover and keyboard focus suspend only their own row; touch focus does not latch autoplay off. Touch/wheel gestures resume after 1.2 seconds, while explicit pause persists and touch play resumes immediately. Reduced-motion starts paused. Offscreen or hidden pages do not advance. Copies are excluded from keyboard and accessibility navigation. If all unique items fit, looping and controls are disabled. Layout recalculation ignores height-only viewport changes. CSS and carousel script URLs use content hashes to avoid stale-code/layout mismatches.

`/health.html` and category listings show columns first and Shorts second, with eight items per format (two rows of four on desktop). Each pager retains the other section's page. Every combination is statically generated, so pagination also works without JavaScript. Column search and the existing category/detail URLs are retained. Small screens use two columns rather than squeezing four cards across.

The latest three published columns and latest three items in the public Shorts feed receive a small `NEW` thumbnail badge. Eligibility is computed from each complete collection before category/search/page filtering, so an older category result or page never becomes new merely by being first in that view. Home, static lists and client-side column search use the same eligibility. Fewer than three items get only the available badges; drafts are excluded. The next successful content build updates the badges. Existing order, carousel movement and video playback are unchanged; no randomized ordering is applied.

`node tools/health-preview/new-badges-browser-check.mjs` checks badge counts/IDs across home/list views, thumbnail containment at 320/390/768/1440px, and no false NEW on older search results or second pages. Use the same `HEALTH_URL`, `PLAYWRIGHT_PATH`, `CHROME_PATH` overrides as the other browser checks. This live-data check assumes at least nine columns and nine Shorts; unit fixtures cover empty and small collections.

Shorts players add one same-URL history entry on open. Browser Back closes only the dialog, removes the iframe and restores the underlying scroll/focus; Forward can restore the selected video during that page session. Close button, Escape/native cancel and backdrop consume the modal entry rather than leave phantom Back steps. The homepage's existing modal history handler explicitly ignores Shorts-owned traversals, including pending button closes, so it does not clear the page hash/state. The player does not trap ordinary page history after closing. Both `health-shorts.js` and the cooperating `script.js` are content-hashed in built pages to avoid mismatched cached versions. History failures leave the original external YouTube link available. Unit tests cover the history lifecycle and homepage cooperation; the Shorts browser check additionally traverses Back/Forward and returns to a prior page across mobile/desktop home/list views. Browser checks stub the remote iframe for deterministic silent playback lifecycle testing; verify Android/iOS native Back gestures on actual devices before final production sign-off.

`tools/health-preview/youtube-source.mjs` reads the official public `https://www.youtube.com/@booboohani/shorts` page at build time, validates the clinic channel ID and selected Shorts tab, and preserves its default newest-first order. No API key, private account data, video downloads are used. Only the public page's initial batch is read (31 Shorts during initial verification); future channel continuation/older archive pages are not fetched. The initial page is an undocumented YouTube format and may change or be blocked by YouTube. Unexpected/empty/error responses fail the build rather than deploy empty Shorts. The last successful production deployment stays live; inspect Actions if synchronization stops. A maintained API/playlist integration can replace this reader if needed. There is no guaranteed instant YouTube publication trigger: new Shorts enter on the next successful existing scheduled/manual site build, subject to GitHub scheduling delays. In the local Node server, Sanity mode caches this public list for 15 minutes; local fixture mode makes no YouTube requests. Production build tests inject fixture Shorts and never write YouTube/Sanity data.

Run `node tools/health-preview/carousel-browser-check.mjs` against a local static build/server to check 320/390/768/1440px, native touch focus/resume, touch pause/play, desktop hover/keyboard focus, reduced-motion and 1/4/5/7/25-post fixtures. It accepts `HEALTH_URL`, `PLAYWRIGHT_PATH` and `CHROME_PATH`; fixtures stay in browser responses and never write Sanity content.

Run `node tools/health-preview/content-browser-check.mjs` against a current full static build to verify both home rows have equal card widths, real public Shorts thumbnails decode, each list has eight items, pagination preserves the other list, and column search leaves Shorts untouched. It uses the same environment overrides. Production-data checks assume at least nine columns and nine Shorts; use the deterministic unit fixtures for smaller datasets. Neither check publishes content.

Run `node tools/health-preview/shorts-player-browser-check.mjs` with the same environment overrides to check home/list dialog opening, autoplay URL/permission, minimum player size, narrow/landscape/desktop containment, closing/Escape cleanup and focus restoration. This test substitutes only the remote iframe response, so it checks host UI rather than proving YouTube playback. Separately verify a real video in a normal browser; autoplay, embedding restrictions, ads, account or network policies remain under YouTube/browser control. The player does not contact YouTube's embed host until a card is clicked. No provider controls or ads are hidden.

Articles also have a matching desktop-only right clinic panel. `clinic-panel.mjs` parses the homepage reservation hours, contact links and six public staff entries as the source of truth. At build/preview time Acorn selects only the allowlisted existing public schedule functions/constants from `script.js` for `article-schedule-engine.js`; no admin/gallery code is included and homepage behavior is untouched. `article-clinic.js` opens an accessible schedule dialog using the same overview renderer/styles and read-only public schedule query, fetched only on opening/retry. Empty/error states never imply a fully closed week. Doctor photos/names link to the homepage medical team. No new credentials, database changes or write requests are introduced. Preserve the selected function names or update the allowlist/tests together; a missing symbol fails the build.

For local Studio: `npm ci --prefix studio`, then `npm run dev --prefix studio`. For Studio verification: `npm run build --prefix studio`. To deploy a Studio change, an authorized project member must sign in through `npm exec --prefix studio -- sanity login`, then deploy from the `studio` directory. Never commit an authentication token.

## Visitor Analytics

Issue #93 prepares manual Cloudflare Web Analytics instead of the unshipped GA4 experiment. No Google tag, consent banner, contact click handler, Turnstile, DNS/proxy change or hosting migration is included. Built public pages retain their existing appearance. `privacy.html` includes the proposed provider/data disclosure; clinic review of applicable disclosure/consent, overseas processing and retention requirements is required before activation. Cookie-free analytics is not an automatic exemption from privacy rules.

In Cloudflare dashboard > Web Analytics > Add a site, register `booboo.co.kr`, then Manage site > copy the public JavaScript installation snippet. Extract only the `token` in `data-cf-beacon` into `web-analytics-config.json` (`beaconToken`, 32 lowercase hex characters). This is a public site beacon identifier, not a Cloudflare API credential; never put account credentials/API keys here. The empty default disables collection. No environment variable or infrastructure change is needed. Keep manual installation selected if Cloudflare proxy is ever added; automatic injection would bypass our host guard and risk double-counting.

`analytics.mjs` injects one versioned local loader into built public pages with a footer, including care, privacy, lists and article routes; verification files and Studio/editor are unchanged. `clinic-analytics.js` loads the official Cloudflare beacon only on HTTPS `booboo.co.kr`/`www.booboo.co.kr`, never local or PR preview hosts. It uses `spa:false` because the site uses full HTML navigations; TOC/search history changes are not new visits. The loader itself does not use cookies/storage, inspect forms or register contact-click listeners. Cloudflare also reports standard page/device/country/performance metrics; we are not claiming a custom referral-only payload. No custom interception, fingerprinting or persistent visitor identifiers are added.

Use Cloudflare Web Analytics > site > Referer/Path/date filters to inspect aggregate referrals and page views. Referrer host data is available in the dashboard; apps/privacy settings may omit it, and this is not a search-keyword report or reliable unique-person counter. Do not put patient information in URLs. Before activation, use the browser network inspector to verify actual beacon payloads and review the privacy notice. The external provider's script can change independently of this repo.

`node tools/health-preview/analytics-browser-check.mjs` checks synthetic production-host mapping, host restrictions, duplicate loading and zero visible additions on desktop/mobile; provider requests are intercepted, never reported to the clinic account. It uses the same Playwright/Chrome overrides as other checks. Optionally set `CLOUDFLARE_BEACON_PATH` to a locally downloaded official beacon to verify real module initialization and intercepted payloads. The supplied site snippet was connected on 2026-12-04, preserving its `type="module"`. The current official code produced intercepted reports with URL/referrer query strings and hashes removed and no cookies in Chrome; this does not guarantee future provider behavior or prove dashboard receipt. After authorized deployment verify production source/manifest and the Cloudflare dashboard. To disable, set the public beacon token back to empty and rebuild/deploy; rollback through a new revert PR requires no DNS/hosting changes.

## Automatic publication

`.github/workflows/health-pages.yml` builds/deploys on `main` changes and checks published Sanity content at minutes 7, 22, 37 and 52 of each hour. If the production content digest is unchanged, deployment is skipped. You can run it manually through GitHub Actions -> Clinic Website and Health Columns -> Run workflow.

The schedule is periodic synchronization, not a timing guarantee. GitHub may delay/drop scheduled runs under load. In a public repository GitHub disables schedules after 60 days without repository activity; Sanity edits alone must not be assumed to count as GitHub activity. Re-enable the workflow when necessary. The [published-content webhook](studio/WEBHOOK.md) provides the primary event-driven path after the owner activates it with a dedicated repository-scoped Actions-write token in Sanity. The webhook requests a run on publication rather than waiting for cron, but runner/deployment queues can still delay completion. No token is stored in the repository or browser code; do not reuse broad CLI credentials.

The workflow uses the job's short-lived `GITHUB_TOKEN`/OIDC with `contents: read`, and the deploy job alone gets `pages: write` and `id-token: write`. Scheduled/manual builds do not require a personal access token. The separate Sanity webhook requires the dedicated token described above, stored only in Sanity. No paid service is introduced. Public standard GitHub Actions runners and Sanity quotas are subject to their respective service terms and limits.

CI tests PRs and uploads a `clinic-website-preview` artifact. The Studio validation job builds but never publishes articles or uploads sample content. The production deployment job runs only from `main`, not from PRs.

## Deployment And Recovery

The prior site used legacy GitHub Pages from `main:/`, with the custom domain `booboo.co.kr`. The last pre-columns stable commit is `1d225d522685956bd12020da309848a25a140a66`.

Before activating this workflow, verify the PR artifact and set Settings -> Pages -> Build and deployment -> Source to GitHub Actions. Keep the existing custom domain and HTTPS settings unchanged. Merge the verified PR; confirm the production manifest's `sourceCommit` equals the merged `main` commit and inspect the actual pages, images, map and reservation links.

If a build/data fetch fails, the current successful Pages deployment remains live. Do not replace a failed query with empty data. A valid empty published dataset is different and produces an empty article section.

Rollback:
1. Disable this scheduled workflow to prevent further automated publication.
2. Revert the feature merge with a new PR (`git revert -m 1 MERGE_SHA`), and merge the reviewed rollback.
3. Restore GitHub Pages to legacy source `main:/`. Keep the custom domain and HTTPS settings.
4. Trigger a legacy Pages build and verify the previous site. Do not reset/force-push `main`.

Article publication changes are independent of a code rollback. Do not delete Sanity documents/projects to roll back website code.

## Local Prototype

`tools/health-preview/README.md` documents the earlier local-only editor and optional local server. It must not be exposed as a production server. Sanity Studio is the production writing interface. `studio/README.md` records schema, sign-in and dependency caveats.
