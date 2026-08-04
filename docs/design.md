# Design Document

## Goal

Make YouTube watch pages use as much browser-window space as possible without triggering browser fullscreen or YouTube fullscreen.

## Constraints

- Chrome Manifest V3.
- Minimal dependencies; the extension is currently dependency-free.
- Latest Chrome only.
- Styles must not affect YouTube home, search, shorts, channel, or playlist pages.
- The code should be maintainable by a web developer who is comfortable with Chrome extensions.

## Approach

The extension uses a manifest-declared content script and stylesheet on YouTube pages. CSS has the primary fast path: it can target watch pages as soon as YouTube mounts `ytd-watch-flexy[video-id]`. The JavaScript controller watches YouTube SPA navigation and toggles state classes on `document.documentElement` as a secondary route signal.

This split keeps refresh behavior fast while still using JavaScript for the part CSS cannot reliably own by itself: route detection across YouTube's client-side navigation and optional theater-mode hints.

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
- The 100vh player container is a proximity snap target, so near-top scrolling can align the player without trapping normal scrolling into comments.
- The controller automatically scrolls to the player snap target once when entering a video page.
- A wheel event at the masthead snap point is intercepted only for the first downward step so large wheel deltas still land exactly on the player.
- A wheel event scrolling back upward catches at the player if it would otherwise overshoot into the masthead area.
- After either catch, wheel input is briefly absorbed so duplicate wheel events from the same physical movement do not push past the player.
- The player containers are forced to `height: 100vh`.
- The player is placed at the top of the page, under the hidden masthead layer.
- The primary video element and YouTube player internals inherit full container height.
- The primary video element resets YouTube's inline `top`/`left` offsets so `object-fit: contain` centers the media inside the viewport-height player.

The CSS intentionally uses several selector variants for player containers because YouTube changes structure between normal, theater, watch-flexy, and full-bleed layouts.

This branch experiments with browser-controlled scroll snapping instead of hiding/revealing the masthead.

## Non-Goals

- No popup UI.
- No options page.
- No cross-browser support.
- No attempt to bypass YouTube ads, controls, overlays, or experiments.
- No dependency on internal YouTube JavaScript APIs.

## Risks

YouTube frequently changes markup. Future maintenance should first inspect whether route detection or player container selectors changed before adding new broad rules.
