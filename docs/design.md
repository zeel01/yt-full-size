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

## Page Detection

A page is considered active when all of these are true:

- `location.pathname` is `/watch`.
- `location.search` has a non-empty `v` parameter.
- The current page is not a Shorts route.

The controller listens for YouTube navigation events and also patches `history.pushState` / `history.replaceState` as a fallback.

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
- The primary video element resets YouTube's inline `top`/`left` offsets so `object-fit: contain` centers the media inside the viewport-height player.

The CSS intentionally uses several selector variants for player containers because YouTube changes structure between normal, theater, watch-flexy, and full-bleed layouts.

The implementation uses browser-controlled scroll snapping for manual scrolling, with JavaScript only handling route-entry alignment and wheel overshoot correction.

## Non-Goals

- No popup UI.
- No options page.
- No cross-browser support.
- No attempt to bypass YouTube ads, controls, overlays, or experiments.
- No dependency on internal YouTube JavaScript APIs.

## Risks

YouTube frequently changes markup. Future maintenance should first inspect whether route detection or player container selectors changed before adding new broad rules.
