# YT Full Size

A small Chrome extension that makes YouTube watch-page video players fill the browser viewport without using fullscreen.

## Behavior

- Applies only on YouTube video watch pages.
- Hides YouTube's masthead until hover or focus.
- Moves the watch-page player to the top of the viewport.
- Sets the player height to `100vh`.
- Leaves YouTube home, search, shorts, channel, and playlist pages alone.

## Development

```powershell
npm run validate
npm run build
```

Load the unpacked extension from the repository root during development, or from `dist` after running `npm run build`.

## Packaging

```powershell
npm run bundle
```

The bundle command writes `yt-full-size.zip` with the extension files at the archive root.
