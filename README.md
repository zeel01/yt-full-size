### Generative AI Notice

This is a project created for personal use. This repository contains code that was generated completely or largely by an AI model. The code may not have been tested or reviewed by a human, and may contain errors or security vulnerabilities. Use at your own risk.

# YT Full Size

A small Chrome extension that makes YouTube watch-page video players fill the browser viewport without using fullscreen.

## Behavior

- Applies only on YouTube video watch pages.
- Keeps YouTube's masthead in normal page flow.
- Automatically scrolls watch pages down to align the player with the top of the viewport.
- Sizes the player from the video's intrinsic aspect ratio, capped at the viewport height.
- Keeps a `100vh` player-height fallback until video metadata is available.
- Leaves YouTube home, search, shorts, channel, and playlist pages alone.

## Development

```powershell
npm run build
```

Load the unpacked extension from `dist` after running `npm run build`.

The source icon at `src/resources/icons/icon.svg` is rasterized to PNG during the build because Chrome does not support SVG manifest icons.

## Packaging

```powershell
npm run bundle
```

The bundle command writes `yt-full-size.zip` with the extension files at the archive root.
