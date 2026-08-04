# Agent Instructions

## Project

This repository contains a small Chrome MV3 extension for maximizing YouTube watch-page video player size inside the browser window.

## Working Rules

- Keep the extension runtime dependency-free unless a dependency solves a real maintenance problem.
- Use modern Chrome APIs and modern JavaScript.
- Keep JavaScript object-oriented where it improves organization.
- Add JSDoc comments to every function, method, and class.
- Do not broaden YouTube CSS selectors without confirming the affected route and DOM structure.
- Do not use CSS `:has(ytd-watch-flexy[video-id])` or similar DOM-presence selectors as global activation gates. YouTube can leave stale watch DOM mounted on home/search routes.
- Do not add hard-coded YouTube UI dimensions for masthead or player correction. Measure rendered elements and derive tolerances from those measurements.
- Do not add delayed timers for YouTube route settling. Use route events, `MutationObserver`, media events, and `requestAnimationFrame`.
- Do not monkey-patch page `history.pushState` / `history.replaceState` from the isolated content-script world. Use YouTube route events, `popstate`, relevant DOM mutations, and live URL reads.
- Do not add popup, options, background service worker, or permissions unless the task explicitly needs them.
- Keep the build setup aligned with `C:\Users\zeel\Documents\calculator-extension`: `esbuild.mjs`, `buildUtils.js`, `src/manifest.json`, and `src/resources`.
- Preserve MIT license metadata and copyright: `Copyright 2026 Josh Olsen`.

## Current Architecture

- `ytfs-watch-page` on `document.documentElement` is the only global CSS activation switch.
- `ytfs-auto-aligning` is temporary. It moves the masthead out of flow only while the controller aligns a newly entered watch route.
- The controller marks `ytd-watch-flexy` with `data-ytfs-managed-theater` only when it adds the `theater` attribute itself; remove only that managed attribute on cleanup.
- Player height is controlled by `--ytfs-player-height`. CSS initializes it to `100vh`; JavaScript replaces it with an aspect-ratio-based height once video metadata is available.
- Automatic alignment should finish only after URL video id, `ytd-watch-flexy[video-id]`, video metadata, measured masthead height, and player top alignment agree.
- Automatic alignment should fail open on watch-page playback error surfaces so the masthead is not kept out of flow indefinitely.
- The mutation observer is intentionally filtered to route/player/masthead/error nodes. Do not broaden it back to unconditional whole-document update scheduling.

## Validation

Run these before handing work back:

```powershell
npm run build
```

For browser behavior changes, test in Chrome on:

- `https://www.youtube.com/`
- `https://www.youtube.com/results?search_query=test`
- `https://www.youtube.com/watch?v=...`
- `https://www.youtube.com/shorts/...`

For watch-page alignment changes, also test:

- Reloading a watch page directly.
- Navigating from home to a watch page through YouTube's UI.
- Clicking several suggested videos in sequence.
- Returning from a watch page to home/search and confirming the masthead remains visible.
- Scrolling below the player to comments and back upward through the player catch point.

## Root-Cause Preference

When YouTube layout breaks, classify it first:

- Route detection problem: `ytfs-watch-page` is wrong.
- Selector problem: class state is correct but player or masthead layout does not respond.
- Readiness problem: auto-align finishes before URL, `ytd-watch-flexy[video-id]`, media metadata, masthead measurement, and player alignment agree.
- Error-page problem: auto-align does not fail open when YouTube shows an unavailable/private/deleted video surface.
- Scroll restoration problem: YouTube moves the page after alignment; inspect whether the one-frame post-align guard still catches it.
- YouTube experiment problem: structure differs for the current account/session.

Fix the smallest layer that owns the failure.

When selectors break, inspect the live hierarchy from `video.video-stream.html5-main-video` and `#movie_player` upward through `ytd-player`, `#player`, `#player-container`, `#full-bleed-container`, and `ytd-watch-flexy`. Keep selectors scoped under `:root.ytfs-watch-page ytd-watch-flexy` unless the affected element is the global masthead.
