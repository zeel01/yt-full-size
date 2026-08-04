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
5. Run `npm run build`.
6. Test the unpacked extension in Chrome.

## Testing Checklist

- Watch page: player begins at the top of the viewport.
- Watch page: player height follows the video aspect ratio and does not exceed the viewport height.
- Watch page: masthead remains visible.
- Watch page: initial navigation automatically scrolls to the player once.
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
