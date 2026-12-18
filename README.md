# Iris — In-Page Video Player

A Firefox extension (desktop and Android) that turns any web video into a full-screen, touch-first player right inside the page. The video keeps playing from the site itself: Iris never hands the link to another app or player.

## Features

- Swipe anywhere to seek, double-tap the sides to skip (1–30 s), tap or drag the progress bar to jump to that point
- Remaining time on tap, lock button that hides every control
- Subtitles: your own fonts (the last 10 are kept), size 50–400 %, bottom margin, real italic/bold/colour from SRT, VTT and ASS tags
- Swipe a subtitle line to jump to the previous or next line, drag it up or down to move it
- Load .srt, .vtt, .ass and .ssa files in UTF-8, UTF-16 or Windows-1251
- Preferred subtitle and audio languages in your own order; full subtitles win over forced, signs and songs tracks
- Quality, audio and dub switching through the site's own player (hls.js, dash.js, Shaka, Plyr-based players and more)
- The site's own "Skip intro" button is relayed into the player
- No data collection and no network requests of its own

## Install for testing

1. Open `about:debugging#/runtime/this-firefox` in Firefox.
2. Click "Load Temporary Add-on…" and pick `manifest.json` from this folder.

## Build

Zip the contents of this folder (not the folder itself), leaving out `.git`, `README.md` and `.gitignore`, and rename the archive to `.xpi`.

## Credits and licence

Based on [Video2Player](https://github.com/kiraitachi/Firefox-Video2player) by kiraitachi. Licensed under the Mozilla Public License 2.0, see [LICENSE](LICENSE).
