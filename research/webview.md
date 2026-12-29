# Does the page work inside Capacitor's WebView, and what has to change?

Research for [#616](https://github.com/hoaj/hvaskerder/issues/616), on the map [#614](https://github.com/hoaj/hvaskerder/issues/614). Written 2026-12-29 against `main` at 0e137d46, Capacitor 9 (docs at capacitorjs.com show v9; newest release 9.2.1, 2026-12-22), maplibre-gl 5.24.1 and pmtiles 4.5.0 as the page uses them.

It gathers facts for two decisions: [#618](https://github.com/hoaj/hvaskerder/issues/618) (does the app carry its page, or load it from the website?) and [#620](https://github.com/hoaj/hvaskerder/issues/620) (where the Capacitor project lives). It does not make them.

## Short answer

- **MapLibre and PMTiles run in WKWebView and Android WebView.** Nothing in the page needs a native map. Two known risks apply to an app more than to a browser tab, and both are fixed only in MapLibre 6 (the page uses 5.24.1): iOS kills a backgrounded page's Web Workers and the map never loads tiles again (fixed in 6.16), and since Safari 26.6 the map stops loading tiles after WebKit's networking process restarts (worked around in 6.15). MapLibre 6 requires WebGL2.
- **The Cloudflare challenge is what decides between the two ways.** Loaded from the website (`server.url`), the page keeps its own origin, `https://kbh.hvaskerder.dk`: Turnstile, the `cf_clearance` cookie, relative fetches and the CSP work as today. Carried inside the app, the page's origin is `capacitor://localhost` (iOS) or `https://localhost` (Android). Then `clearance.ts` cannot work: Turnstile sets `cf_clearance` with a fetch to `/cdn-cgi/` on the page's own origin, which would be the app itself, and iOS blocks the third-party cookie anyway. The app's requests would need a Cloudflare exception that any script can imitate.
- **CORS:** none is needed when the page is loaded from the website. Carried inside the app, `/api/days`, the GeoJSON, the glyphs and the tiles need `Access-Control-Allow-Origin` for both app origins. The server sends no CORS headers today and answers `OPTIONS` with 405.
- **Stores:** neither way is forbidden. Apple lets an app download interpreted code (JavaScript) as long as it does not change the app's purpose (DPLA 3.3.1(B)). Google Play exempts JavaScript in a WebView from its ban on downloaded code. Both stores reject apps that are only a website: Apple 4.2 ("beyond a repackaged website"), Google's webview spam rule. Capacitor's own docs call `server.url` "not intended for use in production". That is a support statement, not a store rule.
- **Updates and offline start:** loaded from the website, the app gets every release at once and shows nothing without network unless `server.errorPath` points to a local page. Carried inside, the page starts offline (its events and tiles still come from the network) and changes only with a store release or a live-update service. Of those, Capgo's plugin is open source (MPL-2.0) and can be self-hosted. Ionic Appflow takes no new customers since February 2025 and ends on 31 December 2027.

## 1. MapLibre GL and PMTiles in the WebViews

### What the page does

- `web/maplibre.ts` registers the `pmtiles://` protocol (`maplibregl.addProtocol("pmtiles", new Protocol().tile)`). The tiles are one `.pmtiles` file per city under `/map/<tag>/`, read with HTTP `Range` requests. The server answers them with `Bun.file`, which handles `Range` itself (`src/site.ts`, `sendMap`).
- Glyphs come from `${location.origin}/map/<tag>/fonts/{fontstack}/{range}.pbf`, and the drawn GeoJSON from `location.origin + path` (`web/map.ts`, `sources()`).
- The map worker is a blob (`worker-src blob:` in the CSP).
- "Vis hvor jeg er" uses MapLibre's `GeolocateControl`, which uses `navigator.geolocation` (`web/map.ts`).

### WebGL and the WebViews

- MapLibre 6.0 dropped WebGL1: "WebGL2 is now required" ([CHANGELOG 6.0.0](https://github.com/maplibre/maplibre-gl-js/blob/main/CHANGELOG.md)). Capacitor 9's floor is iOS 16 and Android `minSdkVersion` 26 ([Capacitor 9 update guide](https://capacitorjs.com/docs/updating/9-0)). WKWebView on iOS 16 has WebGL2. Android WebView is the updatable Chromium WebView. The oldest Chromium versions break newer MapLibre: [#8157](https://github.com/maplibre/maplibre-gl-js/issues/8157) (Chromium 88 fails from 5.23 on; the maintainers do not support old browsers). That affects only devices whose WebView never updates.
- **iOS kills backgrounded workers:** [#8461](https://github.com/maplibre/maplibre-gl-js/issues/8461). In "iOS Safari and iOS WebView", after the page has been in the background, the map shows "blank areas forever". Fixed in **6.16.0** by [#8491](https://github.com/maplibre/maplibre-gl-js/pull/8491) ("recover maps after the browser terminates the workers").
- **Safari 26.6+ regression:** after WebKit's networking process restarts, the map stops loading tiles for good. Worked around in **6.15.0** by [#8780](https://github.com/maplibre/maplibre-gl-js/pull/8780). The [WebKit bug 327470](https://bugs.webkit.org/show_bug.cgi?id=327470) is upstream.
- Neither fix is in the 5.x line: the 5.24.2 release (2026-12-14) contains one hardening fix only ([release notes](https://github.com/maplibre/maplibre-gl-js/releases/tag/v5.24.2)). An app is sent to the background far more often than a browser tab, so **upgrading to MapLibre 6 (≥ 6.16) is a change the app needs**. It helps the website on iPhones too.
- **Memory:** [#7667](https://github.com/maplibre/maplibre-gl-js/issues/7667) (open) reports that the WebView process on iOS is eventually killed after many reloads of a heavy 3D example. A maintainer suggested it is WebKit's memory handling. The page draws no 3D. *Uncertain* whether this touches it.
- There are no open MapLibre or PMTiles issues about Capacitor itself. A Capacitor iOS crash report ([#3626](https://github.com/maplibre/maplibre-gl-js/issues/3626)) turned out to be the reporter's use of Mapbox, and a maintainer said they run MapLibre in a Capacitor app.

### CapacitorHttp

- It is **off by default**: "By default, the patching of `window.fetch` and `XMLHttpRequest` to use native libraries is disabled" ([HTTP docs](https://capacitorjs.com/docs/apis/http); config `plugins.CapacitorHttp.enabled`, default `false`, [config](https://capacitorjs.com/docs/config)). Version 9.1 adds `disabled: true`, which keeps the plugin from loading at all.
- When on, it patches the main thread's `fetch`/XHR only. [#5249](https://github.com/maplibre/maplibre-gl-js/issues/5249) reports that MapLibre's requests do not go through it, probably because MapLibre fetches in its workers (*the cause is the reporter's reading, not confirmed*).
- The docs warn that the bridge "can have trouble with large data", and they say nothing about `Range` or binary responses.
- **Keep it off.** Then the WebView's own network stack does the fetches, `Range` included, as in a browser.

### PMTiles requests

`FetchSource.getBytes` (pmtiles `js/src/index.ts`) sends only `range: bytes=<a>-<b>`, never `If-Match`, so that no preflight is needed. It reads `ETag` only to detect a changed file (weak ETags are ignored), and it requires `206` or a `Content-Length` no larger than asked. On Chromium/Windows only, it sets `cache: "no-store"`. None of this differs in a WebView when the page is loaded from the website.

## 2. Cloudflare's challenge and Turnstile

### What the website does now

([README "Scraping"](https://github.com/hoaj/hvaskerder/blob/main/server/README.md#scraping), `web/clearance.ts`)

`/api/days/*` answers a client that is not a verified bot with `403` and `cf-mitigated: challenge`. `clearance.ts` then renders Turnstile (pre-clearance, level managed, `appearance: "interaction-only"`). That gives the browser the `cf_clearance` cookie, and the request is made again. There is also a rate limit on `/api/` and `/begivenhed/`.

### Facts from Cloudflare

- **Turnstile in a WebView is supported**, by loading "a webpage that contains the Turnstile widget" in it ([mobile implementation](https://developers.cloudflare.com/turnstile/get-started/mobile-implementation/)). Requirements: JavaScript, DOM storage, access to `challenges.cloudflare.com`, `about:blank` and `about:srcdoc`, cookies and storage that persist, and a user agent that stays the same through the session ("Changing the User Agent during a session causes Turnstile challenges to fail"). The examples load the page from an `https://` site. Capacitor and other hybrid apps are not mentioned.
- **Hostnames of a widget** are plain domain names. Schemes, ports and paths are rejected, and a hostname covers its subdomains. The Free plan allows 10 per widget ([hostname management](https://developers.cloudflare.com/turnstile/concepts/domain-management/)). Error 110200 is "Domain not authorized" ([error codes](https://developers.cloudflare.com/turnstile/troubleshooting/client-side-errors/error-codes/)). Cloudflare "recommends that sitekeys used in production do not allow local domains", but users "can choose to add" them ([testing](https://developers.cloudflare.com/turnstile/troubleshooting/testing/)).
- **Pre-clearance** requires "the hostname of the Turnstile widget matches the zone with the WAF rules" ([pre-clearance](https://developers.cloudflare.com/turnstile/get-started/pre-clearance/)). **Turnstile "sets the `cf_clearance` cookie by doing a fetch request to a special endpoint in `/cdn-cgi/`" of your domain, so `connect-src` must include `'self'`** ([CSP reference](https://developers.cloudflare.com/turnstile/reference/content-security-policy/)). The cookie is "tied to the specific visitor and device".
- **iOS blocks third-party cookies:** "As of iOS 14, you cannot use 3rd party cookies by default" ([Capacitor Cookies](https://capacitorjs.com/docs/apis/cookies); `WKAppBoundDomains`, up to 10 domains, gives "better support for cookies").
- **Capacitor on iOS sends no `Referer`:** [capacitor#8041](https://github.com/ionic-team/capacitor/issues/8041) (2025). Supabase's Turnstile check from a Capacitor iOS app, with `localhost` in the widget's hostnames, stopped working because the referer was null. A Capacitor maintainer answered that the "Referer has always been null" ([#3210](https://github.com/ionic-team/capacitor/issues/3210)). So Turnstile on `capacitor://localhost` is fragile at best.

### What follows

- **Page loaded from the website (`server.url = https://kbh.hvaskerder.dk`):** the page is on the zone, and the cookie is first-party. `clearance.ts` should work unchanged, as in Cloudflare's own WebView examples.
  - The Turnstile iframe is not a top-level navigation, so Capacitor allows it without an `allowNavigation` entry. Capacitor's iOS `decidePolicyFor` sends only top-level navigations outside the app's URLs to Safari (`ios/Sources/Capacitor/WebViewDelegationHandler.swift`).
  - Keep the user agent stable: `appendUserAgent` is set once at build, which should be fine.
  - *Uncertain until tried on a device:* whether the interactive challenge looks and behaves right in the WebView.
- **Page carried inside the app:** two things break.
  1. Turnstile's fetch to `/cdn-cgi/` goes to the page's own origin, which is the app's local scheme handler, not Cloudflare. So no `cf_clearance` would be set (*inferred from the CSP reference; not tried*).
  2. Even if it were set, a fetch from `capacitor://localhost` to `kbh.hvaskerder.dk` is cross-site, and iOS does not send third-party cookies by default.

  The widget would also need `localhost` as a hostname and depends on the referer that iOS does not send. The app's requests would need to skip the challenge through a WAF exception, for example on a header or on the `Origin` of the two app origins. **Any script can send the same header or `Origin`**, so this exception weakens the anti-scraping rule the owner asked for (README, 2026-12-29). The rate limit would still apply.

  Stronger ways exist: Apple App Attest or Play Integrity, checked by a Worker that sets a cookie or token. They are a project of their own and are not researched here (*uncertain* whether worth it).

## 3. CORS

Where the page is loaded from decides everything here:

- **Loaded from the website:** every request is same-origin, as today. No CORS headers are needed.
- **Carried inside the app:** the page's origin is `capacitor://localhost` (iOS: `server.iosScheme` default `capacitor`, `server.hostname` default `localhost`) or `https://localhost` (Android: `server.androidScheme` default `https`) ([config](https://capacitorjs.com/docs/config)). Then:
  - `/api/days/<day>`, the GeoJSON files under `/assets/`, the glyphs and the tiles are cross-origin. They need `Access-Control-Allow-Origin` for both origins, with `Vary: Origin` if the server echoes the origin. `<img>` pictures need nothing.
  - **Tiles:** the Fetch standard safelists `Range` when it is a single range with a start, as PMTiles sends it ([Fetch, CORS-safelisted request-header](https://fetch.spec.whatwg.org/#cors-safelisted-request-header)). So no preflight should be needed. *Uncertain* whether WebKit and Chromium implement that safelisting today. Protomaps' guide allows `range` and answers preflight anyway, and exposes `ETag` ([cloud storage CORS](https://docs.protomaps.com/pmtiles/cloud-storage)). Today the server answers every method but GET and HEAD with `405` (`src/app.ts`), so a preflight would fail. Adding `OPTIONS` with `Access-Control-Allow-Headers: range` is the safe course.
  - The `cf_clearance` cookie would need `credentials: "include"` plus `Access-Control-Allow-Credentials` and a cookie with `SameSite=None`. On iOS it is still blocked as a third-party cookie (section 2).
  - Cloudflare adds `x-hoaj-key` to every request it passes on (README "Scraping"), preflights included, so the site-key check does not get in the way.

## 4. Carried inside the app, or loaded from the website

| | Loaded from the website (`server.url`) | Carried inside the app (`webDir`) |
|---|---|---|
| Updates | Every website release reaches the app at once. Only native changes need a store release. | Each page change needs a store release or a live update. |
| Offline start | No page without network. `server.errorPath` shows "a local html page ... in case of errors" ([config](https://capacitorjs.com/docs/config)). | The page starts. Events, tiles (about 18 MB for Copenhagen in an old local copy) and pictures still come from the network, unless they are bundled or cached. |
| Challenge, CORS | As today (sections 2, 3). | A weaker WAF exception, CORS headers, and `OPTIONS` for the tiles. |
| City data | The server writes `#city` for the host, as today. Switching city is a navigation to another subdomain, which needs `allowNavigation: ["*.hvaskerder.dk"]`. Without it, Capacitor opens the city in the system browser (Android `Bridge.launchIntent`, iOS `decidePolicyFor`). Capacitor's `HostMask` supports `*` labels. | `#city` must come from somewhere: bundled for every city (a new city then needs an app update, against the map's note on `add-city`), or fetched at start from a new endpoint. |
| Capacitor's stance | "This is not intended for use in production" (`server.url`, [config](https://capacitorjs.com/docs/config)). | The normal way. |
| Visitor counting | The Cloudflare Web Analytics beacon is not in `index.html`, so it is presumably added by Cloudflare at the edge (*inferred*). It would keep working. | No beacon unless one is added to the bundle. |

### Store rules

- **Apple:**
  - Guideline 2.5.2: apps may not "download, install, or execute code which introduces or changes features or functionality of the app" ([App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)).
  - The license agreement, section 3.3.1(B): "Interpreted code may be downloaded to an Application but only so long as such code: (a) does not change the primary purpose of the Application by providing features or functionality that are inconsistent with the intended and advertised purpose of the Application (b) does not bypass signing, sandbox, or other security features of the OS; and (c) ... does not create a store or storefront for other Applications" ([DPLA](https://developer.apple.com/support/terms/apple-developer-program-license-agreement/)).
  - Live-update services and remote-loaded pages both rely on 3.3.1(B).
  - Guideline 4.2: "Your app should include features, content, and UI that elevate it beyond a repackaged website". 4.2.2 adds no "web clippings, content aggregators, or a collection of links". Where the HTML comes from does not decide 4.2. Being "app-like" does. *Uncertain* how App Review would judge a remote-loaded page: reviewers can see that it is the website, which may raise the 4.2 risk. No source states this.
- **Google Play:**
  - Device and Network Abuse: an app "may not modify, replace, or update itself using any method other than Google Play's update mechanism" nor download dex, JAR or .so. This "does not apply to code that runs in a virtual machine or an interpreter where either provides indirect access to Android APIs (such as JavaScript in a webview or browser)" ([policy](https://support.google.com/googleplay/android-developer/answer/16273414)).
  - Spam: no apps whose primary purpose is to "provide a webview of a website without permission from the website owner or administrator" ([Spam policy](https://support.google.com/googleplay/android-developer/answer/9899034)). The owner owns the site.
  - Google's [policy tips (2020)](https://android-developers.googleblog.com/2020/10/developer-tips-and-guides-common-policy.html) call apps that are only webviews of a website, there to drive traffic, "webview spam".

### Live-update services

For a page carried inside the app:

- **Capgo:** `@capgo/capacitor-updater`, [Cap-go/capacitor-updater](https://github.com/Cap-go/capacitor-updater), MPL-2.0, plugin version 9.x for Capacitor 9. It pushes "JavaScript/HTML/CSS" bundles, has channels and rollback, and works with "Capgo Cloud or your own server". Native code still needs a store release.
- **Ionic Appflow:** Ionic stopped selling its commercial products on 2025-02-11. "Appflow users: You'll continue to have access through December 31, 2027" ([Ionic blog](https://ionic.io/blog/?p=6282)). Not an option for a new app.
- Capawesome Cloud is another such service (seen only in vendor posts, not checked).

## 5. Other things the WebView changes

- **Location:** iOS needs `NSLocationWhenInUseUsageDescription` in Info.plist. Android needs `ACCESS_COARSE_LOCATION` and `ACCESS_FINE_LOCATION` in the manifest ([Geolocation plugin](https://capacitorjs.com/docs/apis/geolocation)). *Uncertain* whether `navigator.geolocation` in the WebView is enough on both platforms or the `@capacitor/geolocation` plugin is needed. Test on a device.
- **Links:** `target="_blank"` links open in the system browser (iOS `createWebViewWith` calls `UIApplication.shared.open`). So do top-level navigations outside the app's URLs and `allowNavigation`: the event's own link, the report links, and the links to maps.
- **Sharing:** `navigator.share` falls back to `navigator.clipboard.writeText` in `app.ts`. *Uncertain* whether Android WebView has the Web Share API (believed not). `@capacitor/share` would give the native sheet. The shared URL is `location.origin + ...`, which is right only when the page is loaded from the website.
- **The page's self-update check** (`goLive` fetches `/` and reloads when the script name changed) works when the page is loaded from the website. Carried inside the app, it would compare against the website and reload into the local copy: it needs rethinking.
- **WebMCP's origin-trial token** in `index.html` is for `hvaskerder.dk` in Chrome and does nothing in either WebView.

## Code changes the page would need

**Either way:**

1. Upgrade `maplibre-gl` from 5.24.1 to 6.x (≥ 6.16) for the iOS background-worker and Safari 26.6 fixes. This also fixes them on the website.
2. Location: usage strings (Info.plist, AndroidManifest). Possibly `@capacitor/geolocation` behind `GeolocateControl`.
3. Sharing: `@capacitor/share` where `navigator.share` is missing (optional).
4. Keep CapacitorHttp off. Keep the user agent stable (only `appendUserAgent`, set once).

**Loaded from the website, also:**

5. `server.url` set to a city's address, and `allowNavigation: ["*.hvaskerder.dk"]` so that switching city stays in the app.
6. A small local `webDir` page for `server.errorPath` (no network).
7. Which city the app opens on next time. The choice in `localStorage` is per origin, so `kbh` cannot read what `aarhus` stored. Small, but a choice for later.

**Carried inside the app, also:**

8. An API origin in place of every `location.origin` and relative path: `/api/days`, `map.ts` `sources()`, `maplibre.ts` glyphs and tiles, the pictures, the `fetch("/")` check, and the share link.
9. `#city` without the server's templating: a new endpoint (for example `/api/city`) or all cities in the bundle. A static build of `web/` (today `buildSite` bundles it in the server at start).
10. CORS on the server for `capacitor://localhost` and `https://localhost`: `Access-Control-Allow-Origin`, `Vary: Origin`, and `OPTIONS` answered for `/map/*` with `Access-Control-Allow-Headers: range` (and `Expose-Headers: etag`).
11. A replacement for `clearance.ts` in the app: a Cloudflare WAF exception that scripts can imitate, or App Attest and Play Integrity.
12. A visitor counter in the bundle, and a live-update plugin (Capgo) if the app should get page changes between store releases.
