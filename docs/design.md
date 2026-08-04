# Design Document

## Goal

Make YouTube watch pages use as much browser-window space as possible without triggering browser fullscreen or YouTube fullscreen.

## Constraints

- Chrome Manifest V3.
- Minimal runtime dependencies; build dependencies are limited to extension bundling and icon rasterization.
- Latest Chrome only.
- Styles must not affect YouTube home, search, shorts, channel, or playlist pages.
- The code should be maintainable by a web developer who is comfortable with Chrome extensions.

## Approach

The extension uses a manifest-declared content script and stylesheet on YouTube pages. The JavaScript controller owns watch-page detection and toggles state classes on `document.documentElement`; CSS only applies layout overrides behind those classes.

This keeps the route boundary explicit. YouTube often leaves stale watch-page DOM mounted after SPA navigation, so CSS structure selectors such as `:has(ytd-watch-flexy[video-id])` are intentionally avoided for global activation.

There are two document-level classes:

- `ytfs-watch-page`: active only when `location.pathname` is `/watch` and the URL has a non-empty `v` parameter.
- `ytfs-auto-aligning`: active only while a watch route is settling and the controller is aligning the player to the viewport top.

## Page Detection

A page is considered active when all of these are true:

- `location.pathname` is `/watch`.
- `location.search` has a non-empty `v` parameter.
- The current page is not a Shorts route.

The controller listens for YouTube navigation events, `popstate`, and relevant DOM mutations. It does not monkey-patch `history.pushState` / `history.replaceState` because manifest content scripts run in an isolated world by default.

Route readiness is stricter than route detection. Automatic alignment may start as soon as a watch URL is detected, but it should not finish until:

- The current URL video id matches the video id being aligned.
- `ytd-watch-flexy[video-id]` matches the current URL video id.
- The media element has intrinsic metadata through `video.videoWidth` and `video.videoHeight`.
- The masthead has a measurable rendered height.
- The player snap target is aligned with the viewport top.

If YouTube commits the route but renders a visible playback error surface instead of playable media, the controller fails open and removes `ytfs-auto-aligning` once the masthead is measurable.

## Layout Strategy

When active:

- The masthead remains visible in normal document flow when the page is at the top.
- The masthead is one scroll-snap target.
- The player container is a proximity snap target, so near-top scrolling can align the player without trapping normal scrolling into comments.
- The controller automatically scrolls to the player snap target once when entering a video page.
- A wheel event at the masthead snap point is intercepted only for the first downward step so large wheel deltas still land exactly on the player.
- A wheel event scrolling back upward catches at the player if it would otherwise overshoot into the masthead area.
- After either catch, wheel input is briefly absorbed so duplicate wheel events from the same physical movement do not push past the player.
- The player containers are sized from the video's intrinsic aspect ratio and capped at the viewport height.
- The player-height CSS variable falls back to `100vh` until previous or current video metadata is available.
- During automatic alignment only, the masthead is temporarily moved out of document flow so the player can align to the viewport top without being pushed down for a frame.
- The primary video element and YouTube player internals inherit full container height.
- The primary video element resets YouTube's inline `top`/`left` offsets so `object-fit: contain` centers the media inside the sized player.

The CSS intentionally uses several selector variants for player containers because YouTube changes structure between normal, theater, watch-flexy, and full-bleed layouts.

The implementation uses browser-controlled scroll snapping for manual scrolling, with JavaScript only handling route-entry alignment and wheel overshoot correction.

DOM mutation handling is filtered to route, masthead, player, media, and watch-error nodes. YouTube pages mutate continuously, so unrelated document mutations should not schedule layout checks.

## Selector Ownership

- Route activation belongs to JavaScript only.
- Masthead styles target `:root.ytfs-watch-page ytd-masthead` and `:root.ytfs-watch-page ytd-app #masthead-container`.
- Player sizing targets known containers under `:root.ytfs-watch-page ytd-watch-flexy`.
- The primary snap target is resolved in JavaScript by trying `#full-bleed-container`, `#player-full-bleed-container`, then `#player-container`.
- Do not activate styles from stale DOM presence. In particular, avoid global selectors based on `ytd-watch-flexy[video-id]`.

## Sizing Contract

The player should contain the media without vertical letterboxing above or below it:

- If the video aspect ratio fits within the viewport, the player height is `playerWidth / aspectRatio`.
- If that would exceed the viewport height, the player height is capped at `window.innerHeight`.
- If metadata is not available yet, the CSS fallback remains `100vh` or the previous measured value remains in place during SPA navigation.
- Masthead scroll offsets are based on `getBoundingClientRect().height`; no fixed masthead height is assumed.

## Non-Goals

- No popup UI.
- No options page.
- No cross-browser support.
- No attempt to bypass YouTube ads, controls, overlays, or experiments.
- No dependency on internal YouTube JavaScript APIs.

## Risks

YouTube frequently changes markup. Future maintenance should first inspect whether route detection, readiness signals, measured masthead behavior, or player container selectors changed before adding new broad rules.
