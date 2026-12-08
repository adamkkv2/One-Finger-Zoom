# One-Finger Zoom

A Tampermonkey userscript for Vivaldi on Android that adds Firefox's one-finger zoom gesture to every web page.

**How to use it:** double-tap, keep your finger down on the second tap, then drag. Drag down to zoom in and up to zoom out. Two-finger pinch keeps working as normal.

## Install

Open this link in Vivaldi with Tampermonkey installed:

https://raw.githubusercontent.com/adamkkv2/One-Finger-Zoom/release/one-finger-zoom.user.js

Tampermonkey checks that same address for updates, so a copy installed from it updates by itself.

## Versions

- The `release` branch holds the latest published version. That's what installs and updates come from.
- The `main` branch is where new versions are worked on. They only reach the `release` branch, and your phone, once they're published.
- Every published version is a [release](https://github.com/adamkkv2/One-Finger-Zoom/releases) with its script file attached. What changed in each one is in the [changelog](CHANGELOG.md).
- Releases are created automatically: when the `release` branch changes, a GitHub workflow makes a release for each new version.

## What it does

- Zooms around the spot you double-tapped, up to 10x, at the same speed as Firefox.
- Works on sites that block zoom.
- Works on direct image links opened in a tab, including zooming back out until the whole image fits.
- Zooms over text boxes and search fields too, like Firefox.
- Leaves maps, games and drawing areas alone, so they keep their own touch controls.
- Once a zoom starts, the page is told the touch was cancelled, like Firefox does. So swipe gestures, such as X's swipe-to-close photo viewer, galleries and pull-to-refresh, don't react to the zoom drag.
- Resets to normal zoom when you navigate: going Back or Forward (including Back to a fully loaded page), and opening something new inside a site, like X opening a photo or the reply box. Address changes that don't add a history step, and changes after the "#" in the address, don't reset it.

## Settings

At the top of the script:

- `ZOOM_SPEED`: 1 is Firefox's speed. 1.2 is 20% faster, 0.8 is 20% slower.
- `DRAG_DOWN_ZOOMS_IN`: set to `false` to zoom in by dragging up instead.
- `MAX_ZOOM`: the highest zoom, 10 at most.

## Limits

- A gesture that starts inside an embedded frame (an embedded video or map, some comment boxes) doesn't zoom.
- Desktop-layout sites are left to Vivaldi's own zoom handling.
- Zooming is slightly less smooth than built-in zoom, because a script can only place the zoomed view on whole page pixels.
