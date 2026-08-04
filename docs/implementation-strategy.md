# Implementation Strategy

## File Layout

- `src/manifest.json`: MV3 manifest and YouTube content script declaration.
- `src/content/youtube-full-size.js`: SPA-aware controller.
- `src/styles/youtube-full-size.css`: YouTube layout overrides.
- `esbuild.mjs`: esbuild content/style build and static-copy setup.
- `.agents/AGENTS.md`: Instructions for future agent sessions.

## Maintenance Workflow

1. Reproduce the issue on a YouTube watch page and a non-watch page.
2. Determine whether the failure is route detection or CSS targeting.
3. If route detection is wrong, adjust `isWatchPageUrl` or the controller state transitions that toggle `ytfs-watch-page`.
4. If layout is wrong, inspect the current YouTube player container hierarchy from `#movie_player` upward and update the narrowest matching selector in `youtube-full-size.css`.
5. If automatic scrolling is wrong, inspect the readiness signals before changing scroll behavior.
6. Run `npm run build`.
7. Test the unpacked extension in Chrome.

## Critical Debug Signals

When diagnosing a broken watch page, collect these values from the live page:

- `location.href`
- `document.documentElement.className`
- `window.scrollY`
- `document.querySelector("ytd-watch-flexy")?.getAttribute("video-id")`
- `document.querySelector("video.video-stream.html5-main-video")?.videoWidth`
- `document.querySelector("video.video-stream.html5-main-video")?.videoHeight`
- Whether any `ytd-watch-flexy #error-screen`, `.ytp-error`, or `yt-player-error-message-renderer` match is visibly rendered.
- Player snap target `getBoundingClientRect().top` and `.height`
- Masthead `getBoundingClientRect().top` and `.height`
- Computed `--ytfs-player-height`

Expected aligned watch-page state:

- `ytfs-watch-page` is present.
- `ytfs-auto-aligning` has been removed after route readiness.
- URL video id matches `ytd-watch-flexy[video-id]`.
- `scrollY` equals the measured masthead height, within normal subpixel tolerance.
- Player snap target top is `0`, within `SNAP_TOLERANCE_PX`.

Expected unavailable/error watch-page state:

- `ytfs-watch-page` is present.
- `ytfs-auto-aligning` is absent after YouTube renders a visible error surface.
- Masthead remains in normal flow.

Expected non-watch state:

- `ytfs-watch-page` is absent.
- `ytfs-auto-aligning` is absent.
- Homepage/search/shorts masthead styles are YouTube defaults.
- No player sizing rules apply, even if stale `ytd-watch-flexy` nodes remain in the DOM.

## Selector Repair Guide

If YouTube changes player markup:

1. Start at `video.video-stream.html5-main-video` and walk upward through parents until reaching `ytd-watch-flexy`.
2. Identify the smallest stable container that represents the visible player region.
3. Update both `getPlayerSnapTarget()` and the matching CSS sizing selector if the snap target changed.
4. Keep all player selectors scoped below `:root.ytfs-watch-page ytd-watch-flexy`.
5. Avoid global activation selectors that depend on watch DOM presence.

If YouTube changes masthead markup:

1. Inspect the visible top-bar container on home and watch pages.
2. Update `getMastheadHeight()` so it measures the same rendered element that occupies document flow.
3. Update only the masthead CSS selectors needed for position/background/opacity.
4. Do not replace measured masthead height with hard-coded fallback values.

If YouTube changes route lifecycle behavior:

1. Confirm `isWatchPageUrl()` is still correct for standard video pages.
2. Check whether `yt-navigate-start`, `yt-navigate-finish`, `yt-page-data-updated`, `popstate`, or relevant DOM mutations still fire.
3. Prefer adding another concrete route/readiness signal over adding delayed timers.
4. Keep automatic alignment completion gated by URL id, `ytd-watch-flexy[video-id]`, video metadata, masthead measurement, and player alignment.
5. Keep error-page fail-open behavior event-driven by YouTube-rendered error nodes, not by elapsed time.

## Testing Checklist

- Watch page: player begins at the top of the viewport.
- Watch page: player height follows the video aspect ratio and does not exceed the viewport height.
- Watch page: masthead remains visible.
- Watch page reload: player aligns after the extension loads on an already-open video URL.
- Watch page: initial navigation automatically scrolls to the player once.
- Watch page: suggested-video navigation aligns after several consecutive SPA route changes.
- Home to watch: clicking a homepage video aligns the player after route readiness.
- Watch to home/search: masthead remains visible and no watch-page CSS applies.
- Watch page: scrolling up from below catches at the player before exposing the masthead.
- Watch page: duplicate wheel events immediately after catching are absorbed briefly, but sustained scrolling after the cooldown can move past the player.
- Watch page: scrolling below the player still reaches comments and related content.
- Home page: no full-size player styles apply.
- Search page: no full-size player styles apply.
- Shorts page: no full-size player styles apply.
- YouTube SPA navigation from home/search to watch page updates without reload.
- YouTube SPA navigation from watch page to home/search removes the styles.

## Build Strategy

The esbuild script bundles content JavaScript and CSS into `dist`, copies `src/manifest.json`, `src/resources`, `README.md`, and `LICENSE`, and rasterizes `src/resources/icons/icon.svg` to PNG manifest icons with `sharp`. `npm run bundle` creates `yt-full-size.zip` from `dist`.

`dist` is generated output. Make source changes under `src`, rebuild, then reload the unpacked extension from `dist` before browser validation.
