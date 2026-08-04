# Agent Instructions

## Project

This repository contains a small Chrome MV3 extension for maximizing YouTube watch-page video player size inside the browser window.

## Working Rules

- Keep the extension dependency-free unless a dependency solves a real maintenance problem.
- Use modern Chrome APIs and modern JavaScript.
- Keep JavaScript object-oriented where it improves organization.
- Add JSDoc comments to every function, method, and class.
- Do not broaden YouTube CSS selectors without confirming the affected route and DOM structure.
- Do not add popup, options, background service worker, or permissions unless the task explicitly needs them.
- Keep the build setup aligned with `C:\Users\zeel\Documents\calculator-extension`: `esbuild.mjs`, `buildUtils.js`, `src/manifest.json`, and `src/resources`.
- Preserve MIT license metadata and copyright: `Copyright 2026 Josh Olsen`.

## Validation

Run these before handing work back:

```powershell
npm run validate
npm run build
```

For browser behavior changes, test in Chrome on:

- `https://www.youtube.com/`
- `https://www.youtube.com/results?search_query=test`
- `https://www.youtube.com/watch?v=...`
- `https://www.youtube.com/shorts/...`

## Root-Cause Preference

When YouTube layout breaks, classify it first:

- Route detection problem: `ytfs-watch-page` is wrong.
- Selector problem: class state is correct but player or masthead layout does not respond.
- YouTube experiment problem: structure differs for the current account/session.

Fix the smallest layer that owns the failure.
