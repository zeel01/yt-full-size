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

- The masthead is fixed and remains present as a full-height hover target.
- The masthead background and content are transparent while hidden and fade in together when revealed.
- YouTube's native masthead background layer is forced opaque when revealed, avoiding the native `opacity: 0.6` watch-page background.
- The masthead reveal is delayed briefly so incidental pointer movement across the top edge does not flash the bar.
- The player containers are forced to `height: 100vh`.
- The player is placed at the top of the page, under the hidden masthead layer.
- The primary video element and YouTube player internals inherit full container height.
- The primary video element resets YouTube's inline `top`/`left` offsets so `object-fit: contain` centers the media inside the viewport-height player.

The CSS intentionally uses several selector variants for player containers because YouTube changes structure between normal, theater, watch-flexy, and full-bleed layouts.

The default masthead behavior is delayed fade-in/fade-out without sliding. The background and content share the same duration and easing variables. To experiment with slide-in behavior, change `--ytfs-masthead-hidden-transform` in `youtube-full-size.css`; note that sliding the element offscreen also shrinks the natural hover target.

## Non-Goals

- No popup UI.
- No options page.
- No cross-browser support.
- No attempt to bypass YouTube ads, controls, overlays, or experiments.
- No dependency on internal YouTube JavaScript APIs.

## Risks

YouTube frequently changes markup. Future maintenance should first inspect whether route detection or player container selectors changed before adding new broad rules.
