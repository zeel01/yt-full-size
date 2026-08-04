# Implementation Strategy

## File Layout

- `manifest.json`: MV3 manifest and YouTube content script declaration.
- `src/content/youtube-full-size.js`: SPA-aware controller.
- `src/styles/youtube-full-size.css`: YouTube layout overrides.
- `scripts/build.mjs`: Dependency-free copy and zip build helper.
- `scripts/validate.mjs`: Basic manifest and source sanity checks.
- `.agents/AGENTS.md`: Instructions for future agent sessions.

## Maintenance Workflow

1. Reproduce the issue on a YouTube watch page and a non-watch page.
2. Determine whether the failure is route detection or CSS targeting.
3. If route detection is wrong, adjust `isWatchPageUrl` or the CSS `:has(ytd-watch-flexy[video-id])` fast-path selector.
4. If layout is wrong, inspect the current YouTube player container hierarchy from `#movie_player` upward and update the narrowest matching selector in `youtube-full-size.css`.
5. Run `npm run validate`.
6. Run `npm run build`.
7. Test the unpacked extension in Chrome.

## Testing Checklist

- Watch page: player begins at the top of the viewport.
- Watch page: player height tracks the browser window height.
- Watch page: masthead is mostly hidden and appears on hover/focus.
- Watch page: masthead does not reveal from quick pointer movement across the top edge.
- Watch page: revealed masthead background is fully opaque, not YouTube's native translucent watch-page background.
- Watch page: scrolling below the player still reaches comments and related content.
- Home page: no full-size player styles apply.
- Search page: no full-size player styles apply.
- Shorts page: no full-size player styles apply.
- YouTube SPA navigation from home/search to watch page updates without reload.
- YouTube SPA navigation from watch page to home/search removes the styles.

## Build Strategy

The build script copies source files into `dist` without bundling. This keeps Chrome's loaded files easy to map back to source during debugging. `npm run bundle` also creates `yt-full-size.zip` using PowerShell's built-in archive support when available.
