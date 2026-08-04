### Generative AI Notice

This is a project created for personal use. This repository contains code that was generated completely or largely by an AI model. The code may not have been tested or reviewed by a human, and may contain errors or security vulnerabilities. Use at your own risk.

# YT Full Size

YT Full Size is a small Chrome Manifest V3 extension that makes YouTube watch-page video players use more of the browser window without entering browser fullscreen or YouTube fullscreen.

The extension is intended for windowed YouTube use on large monitors. It keeps normal YouTube navigation available, but automatically moves the page to the video player on watch pages and sizes the player to the actual media aspect ratio.

## Behavior

- Applies only on standard YouTube watch pages with a non-empty `v` URL parameter.
- Leaves YouTube home, search, Shorts, channel, playlist, and other non-watch pages alone.
- Keeps YouTube's masthead in normal page flow instead of using a fade or hover-reveal top bar.
- Automatically scrolls watch pages down so the player aligns with the top of the viewport.
- Uses browser scroll snapping and targeted wheel handling so manual scrolling can catch at the player without trapping access to comments or related content.
- Sizes the player from the video's intrinsic aspect ratio, capped at the viewport height.
- Keeps a `100vh` player-height fallback until video metadata is available.
- Measures rendered YouTube UI, such as the masthead height, rather than relying on fixed masthead dimensions.

## Architecture

The extension has no popup, options page, background worker, or runtime dependencies.

- `src/manifest.json`: MV3 manifest and content script declaration.
- `src/content/youtube-full-size.js`: SPA-aware controller for route detection, video metadata tracking, player height calculation, and scroll alignment.
- `src/styles/youtube-full-size.css`: YouTube layout overrides scoped behind controller-owned classes.
- `esbuild.mjs`: build entrypoint for JavaScript, CSS, static files, and icon rasterization.
- `buildUtils.js`: local esbuild helpers, including the SVG-to-PNG icon plugin.

The controller owns route activation. CSS applies global layout rules only when `document.documentElement` has `ytfs-watch-page`. Do not use `:has(ytd-watch-flexy[video-id])` or other DOM-presence selectors as global activation gates; YouTube can keep stale watch-page DOM mounted after SPA navigation.

## Alignment Model

Watch-page alignment has two phases:

1. When a watch URL is detected, the controller adds `ytfs-auto-aligning`, temporarily moves the masthead out of flow, and scrolls the player snap target to the viewport top.
2. The controller removes `ytfs-auto-aligning` after the URL video id, `ytd-watch-flexy[video-id]`, video metadata, measured masthead height, and player alignment all agree.

If YouTube renders a visible watch-page error surface instead of playable media, the controller fails open by removing `ytfs-auto-aligning` once the route and masthead are measurable. After restoring the masthead to normal flow, a one-frame `requestAnimationFrame` guard catches late YouTube scroll restoration. The extension intentionally avoids delayed route-settling timers.

## Development

Install dependencies:

```powershell
npm install
```

Build the unpacked extension:

```powershell
npm run build
```

Load or reload the unpacked extension from `dist` in Chrome.

Watch during development:

```powershell
npm run watch
```

Package a zip:

```powershell
npm run bundle
```

The bundle command writes `yt-full-size.zip` with the extension files at the archive root.

`npm run bundle` uses a production build, so bundled output is minified and source maps are omitted. `npm run build` remains a development build with source maps for local debugging.

The source icon at `src/resources/icons/icon.svg` is rasterized to PNG during the build because Chrome does not support SVG manifest icons.

## Testing

After behavior changes, build the extension, reload it in Chrome, and test:

- Direct watch-page load.
- Watch-page reload.
- YouTube home page.
- YouTube search results page.
- YouTube Shorts page.
- Home-to-watch navigation through YouTube's UI.
- Several consecutive suggested-video navigations.
- Watch-to-home or watch-to-search navigation.
- Manual scrolling down to comments and back upward through the player snap point.

Expected aligned watch-page state:

- `ytfs-watch-page` is present on `document.documentElement`.
- `ytfs-auto-aligning` has cleared after route readiness.
- URL video id matches `ytd-watch-flexy[video-id]`.
- `window.scrollY` is the measured masthead height.
- The player snap target's `getBoundingClientRect().top` is `0` within `SNAP_TOLERANCE_PX`.

Expected non-watch-page state:

- `ytfs-watch-page` is absent.
- `ytfs-auto-aligning` is absent.
- Masthead behavior is YouTube's default.
- Player sizing rules do not apply, even if stale watch DOM remains mounted.

## Maintenance Notes

YouTube changes markup frequently. Before broadening CSS selectors or adding timing workarounds, inspect the live page and classify the failure:

- Route detection: `ytfs-watch-page` is present or absent incorrectly.
- Selector drift: route class state is correct, but masthead or player styles no longer hit the right elements.
- Readiness drift: auto-align finishes before URL id, `ytd-watch-flexy[video-id]`, media metadata, masthead measurement, and player alignment agree.
- Error-page drift: unavailable/private/deleted watch pages leave `ytfs-auto-aligning` active because YouTube changed the error surface selectors.
- Scroll restoration: YouTube moves the page after alignment and the one-frame guard no longer catches it.

For player selector repairs, inspect from `video.video-stream.html5-main-video` and `#movie_player` upward through `ytd-player`, `#player`, `#player-container`, `#full-bleed-container`, and `ytd-watch-flexy`. Keep player selectors scoped below `:root.ytfs-watch-page ytd-watch-flexy`.

For masthead repairs, update `getMastheadHeight()` to measure the rendered element that occupies document flow, and update only the masthead CSS selectors needed for position, background, or opacity. Do not replace measured masthead height with hard-coded fallback values.

More detailed design and maintenance guidance lives in:

- `docs/design.md`
- `docs/implementation-strategy.md`
- `.agents/AGENTS.md`
