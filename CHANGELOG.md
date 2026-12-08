# Changelog

Every version, newest first. Each one is also a [release](https://github.com/adamkkv2/One-Finger-Zoom/releases) with its script file attached.

## 1.3.1: Updates now come from the release branch

Built December 8, 2026.

- No change to how the script works.
- Tampermonkey now checks the `release` branch for updates, so only published versions reach your phone. Day-to-day work happens on `main`.

## 1.3.0: Reset zoom on navigation

Built December 8, 2026.

- Zoom now resets to normal when you navigate, instead of being kept (reverses 1.1.4):
  - Going Back or Forward, including Back to a fully loaded page, where Vivaldi brings back the old zoom by itself. There, you may see the old zoom for a split second first.
  - Opening something new inside a site, like a photo or the reply box on X.
- Not reset: address changes that don't add a Back step (galleries, feeds updating the page number) and changes after the "#" in the address.
- Zooming right after a Back isn't undone: the reset stops as soon as you touch the screen.

## 1.2.2: Swipes no longer react to the zoom drag

Built December 8, 2026.

- Fix: on X, zooming on a photo in the photo viewer closed the viewer.
- Cause: the page still saw the zoom drag, and X's viewer closes on a vertical swipe.
- Now, once a zoom starts, the page is told the touch was cancelled and doesn't see the rest of it, like Firefox. This also stops galleries, carousels and pull-to-refresh from reacting to a zoom.

## 1.2.1: Text boxes zoom too

Built in early October 2026.

- Text boxes, comment boxes and search fields now zoom with the gesture, like Firefox.
- Maps, games and drawing areas are still left alone, so they keep their own touch controls.
- First version in this repo: adds update addresses so Tampermonkey can update it from GitHub.

## 1.2.0: Removed both exceptions

Built in early October 2026.

- Text boxes, search fields, maps, games and drawing areas all zoom with the gesture now.

Replaced right away by 1.2.1, which brings back the exception for maps, games and drawing areas.

## 1.1.4: Keep zoom on in-site Back/Forward

Built in early October 2026.

- When going Back or Forward inside a site that doesn't load new pages (like X going from a post to the reply box and back), the zoom you have now is kept. Vivaldi otherwise brings back the zoom that page had before.

Reversed in 1.3.0, which resets zoom on navigation instead.

## 1.1.3: Image tabs: gesture stopped working after zooming out

Built in early October 2026.

- Fix: on image tabs, after zooming in and then all the way out, one-finger zoom stopped working until a reload, and Vivaldi's own double-tap zoom appeared instead.
- Cause: zooming out left the page laid out wider than the screen, which made Vivaldi treat it as a desktop page and switch on its own double-tap handling.
- Now, after every zoom, the page goes back to its normal phone layout and keeps the zoom level you chose.

## 1.1.2: Direct image links

Built in early October 2026.

Fixes for images opened directly in a tab (like an i.imgur.com or pbs.twimg.com link), which open zoomed out so the whole image fits:

- The first drag no longer jumps straight to 100% zoom. It zooms smoothly from where you are.
- One-finger zoom can now go back out until the whole image fits.
- The tab's own zoom-out limit is kept, so two-finger pinch can zoom all the way out again. Before, large images could get stuck zoomed in until a reload.

## 1.1.1: Firefox's speed without the wobble fix

Built in early October 2026.

A comparison build: 1.0.0 with only Firefox's zoom speed added, without 1.1.0's wobble fix.

In use, this one felt smoother than 1.1.0. 1.1.0's nudges remove the up-and-down wobble but make the zoom step in small jerks at higher zoom. All later versions build on this one.

## 1.1.0: Firefox's zoom speed, steadier zooming

Built in early October 2026.

- Zoom speed now uses Firefox's own formula, taken from Firefox's source code. It's much faster than 1.0.0: reaching 2x takes less than half the drag.
- The speed setting is now `ZOOM_SPEED`: 1 is Firefox's speed, 1.2 is 20% faster, 0.8 is 20% slower.
- Less up-and-down wobble while zooming: each frame, the zoom is nudged by a tiny amount so the view lines up on whole pixels.

Later versions don't build on this one: see 1.1.1.

## 1.0.0: First version

Built in early October 2026.

- Double-tap, keep your finger down on the second tap, then drag: down to zoom in, up to zoom out.
- Zooms around the spot you tapped, up to 10x. Two-finger pinch keeps working.
- Works on sites that block zoom.
- A plain double-tap without a drag still acts as two normal taps.
- Leaves text boxes alone, plus maps, games and drawing areas that handle their own touches.
- Desktop-layout sites are left to Vivaldi.
- Settings at the top: zoom speed (`DRAG_PER_DOUBLE`), drag direction, and maximum zoom.
