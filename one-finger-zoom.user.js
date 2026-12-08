// ==UserScript==
// @name         One-Finger Zoom
// @namespace    one-finger-zoom
// @version      1.3.1
// @description  Double-tap, hold, then drag down/up to zoom in/out with one finger, like Firefox on Android.
// @match        *://*/*
// @run-at       document-start
// @noframes
// @homepageURL  https://github.com/adamkkv2/One-Finger-Zoom
// @updateURL    https://raw.githubusercontent.com/adamkkv2/One-Finger-Zoom/release/one-finger-zoom.user.js
// @downloadURL  https://raw.githubusercontent.com/adamkkv2/One-Finger-Zoom/release/one-finger-zoom.user.js
// @grant        none
// @icon         data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%232f80ed' stroke-width='2.4' stroke-linecap='round'%3E%3Ccircle cx='10.5' cy='10.5' r='6.5'/%3E%3Cpath d='M15.5 15.5 21 21M10.5 7.5v6M7.5 10.5h6'/%3E%3C/svg%3E
// ==/UserScript==

(() => {
  'use strict';

  // ===================== Settings (safe to change) =====================
  const ZOOM_SPEED = 1;            // 1 = same speed as Firefox. 1.2 = 20% faster, 0.8 = 20% slower.
  const DRAG_DOWN_ZOOMS_IN = true; // true = drag down to zoom in (like Firefox/Chrome). false = drag up to zoom in.
  const MAX_ZOOM = 10;             // Highest zoom. 10 is the most the browser allows.
  // =====================================================================

  const DOUBLE_TAP_MS = 300;   // max gap between the first tap and the second touch
  const DOUBLE_TAP_DIST = 50;  // max distance between the two taps (screen points)
  const TAP_MAX_MS = 350;      // first touch must be a quick tap, not a long press
  const TAP_SLOP = 12;         // first tap may wobble this much and still count as a tap
  const START_DRAG = 6;        // movement needed on the second touch before zooming starts
  const SCROLL_QUIET_MS = 150; // a tap that stops a moving scroll doesn't count as the first tap
  const FIREFOX_SPEED = 0.005; // Firefox: zoom = start zoom x (1 + 0.005 x drag distance in physical pixels)

  let down = null;     // current touch, used to decide if it was a tap
  let lastTap = null;  // the last quick tap
  let st = null;       // active double-tap-hold gesture
  let raf = 0;
  let hideTouches = false; // after a zoom starts, the page doesn't see the rest of that touch
  let pointer = null;      // the page's pointer for the current finger: { id, target, x, y }
  let hidePointerId = null;
  let lastScroll = 0;

  const vv = () => window.visualViewport;

  // Finger position in screen points, measured from the top-left of the visible area.
  // This stays correct while the zoom level changes.
  function screenPos(t) {
    const v = vv();
    return { x: (t.clientX - v.offsetLeft) * v.scale, y: (t.clientY - v.offsetTop) * v.scale };
  }

  function findTouch(list, id) {
    for (let i = 0; i < list.length; i++) if (list[i].identifier === id) return list[i];
    return null;
  }

  // Don't take over on things that handle their own gestures (maps, games, drawing apps).
  // Text boxes and search fields zoom like the rest of the page, like Firefox.
  function blockedTarget(el) {
    for (let n = el; n && n.nodeType === 1; n = n.parentElement || (n.getRootNode && n.getRootNode().host)) {
      const ta = getComputedStyle(n).touchAction;
      if (ta && ta !== 'auto' && ta !== 'manipulation' && !ta.includes('pinch-zoom')) return true;
    }
    return false;
  }

  // ---------- Page zoom control (through the page's viewport tag) ----------

  function parseViewport(content) {
    const map = new Map();
    for (const part of (content || '').split(/[,;]/)) {
      const i = part.indexOf('=');
      const key = (i < 0 ? part : part.slice(0, i)).trim().toLowerCase();
      if (key) map.set(key, i < 0 ? '' : part.slice(i + 1).trim());
    }
    return map;
  }

  // Returns the viewport tag and its settings without the zoom-related parts,
  // or null when this page should be left to the browser.
  function prepare() {
    const metas = document.querySelectorAll('meta[name="viewport" i]');
    const meta = metas[metas.length - 1];
    if (!meta) return null; // desktop-style page: the browser's own one-finger zoom works there

    const map = parseViewport(meta.content);
    const v = vv();
    const layoutWidth = document.documentElement.clientWidth;
    const screenWidth = v.width * v.scale;
    const us = (map.get('user-scalable') || '').toLowerCase();
    const minS = parseFloat(map.get('minimum-scale'));
    const maxS = parseFloat(map.get('maximum-scale'));
    const zoomBlocked = us === 'no' || us === '0' || (maxS > 0 && minS > 0 && maxS <= minS);
    const isImage = /^image\//i.test(document.contentType || ''); // a direct image link opened in a tab
    if (layoutWidth > screenWidth * 1.05 && !zoomBlocked && !isImage && !meta.hasAttribute('data-ofz')) return null;
    // Keep the page's own lowest zoom (image tabs use 0.1) so two-finger pinch can still zoom all the way out.
    const keepMin = minS > 0 && minS <= 1 ? minS : 0;

    // Keep the page layout exactly as it is: if the tag has no width, pin the current one.
    if (!map.has('width')) {
      const init = parseFloat(map.get('initial-scale'));
      map.set('width', Math.abs(init - 1) < 0.01 ? 'device-width' : String(layoutWidth));
    }
    ['initial-scale', 'minimum-scale', 'maximum-scale', 'user-scalable'].forEach(k => map.delete(k));
    if (keepMin) map.set('minimum-scale', String(keepMin));
    const base = [...map].map(([k, val]) => (val === '' ? k : `${k}=${val}`)).join(', ');
    // Lowest zoom: on normal pages, "page fits the screen width" (going lower would re-layout the page wider).
    // On image tabs, "whole image fits the screen width", like the tab opens.
    let fit = screenWidth / layoutWidth;
    if (isImage) {
      const contentWidth = Math.max(layoutWidth, document.documentElement.scrollWidth);
      fit = Math.max(screenWidth / contentWidth, keepMin || 0.1);
    }
    const minScale = Math.abs(fit - 1) < 0.002 ? 1 : Math.ceil(fit * 10000 + 1) / 10000;
    return { meta, base, minScale };
  }

  function applyScale(s) {
    const c = `${st.base}${st.base ? ', ' : ''}initial-scale=${s.toFixed(4)}, maximum-scale=${MAX_ZOOM}, user-scalable=yes`;
    if (st.meta.content !== c) {
      st.meta.setAttribute('data-ofz', '');
      st.meta.content = c;
    }
    void document.documentElement.offsetWidth; // make the browser apply it now
    return vv().scale;                           // the zoom the browser actually allowed
  }

  // After the zoom ends, take the zoom number back out of the page's viewport tag. The browser keeps
  // the current zoom, and the page goes back to its normal phone layout. Leaving a zoom-out number in
  // the tag kept image tabs laid out wider than the screen, which made the browser treat them like
  // desktop pages and switch on its own double-tap handling. That broke the next one-finger zoom.
  function settle() {
    const before = vv().scale;
    st.meta.content = `${st.base}${st.base ? ', ' : ''}maximum-scale=${MAX_ZOOM}, user-scalable=yes`;
    void document.documentElement.offsetWidth;
    if (Math.abs(vv().scale / before - 1) > 0.01) applyScale(Math.max(st.minScale, before)); // fallback
    return vv().scale;
  }

  // Move the visible area so its top-left corner sits at (left, top) on the page.
  function placeView(left, top) {
    const mk = st.marker;
    mk.style.setProperty('left', left + 'px', 'important');
    mk.style.setProperty('top', top + 'px', 'important');
    const r = mk.getBoundingClientRect();
    const ax = r.left + window.scrollX, ay = r.top + window.scrollY;
    if (Math.abs(ax - left) > 0.5 || Math.abs(ay - top) > 0.5) {
      mk.style.setProperty('left', (2 * left - ax) + 'px', 'important');
      mk.style.setProperty('top', (2 * top - ay) + 'px', 'important');
    }
    const de = document.documentElement;
    let prev = null;
    if (st.fixPadding) {
      prev = [de.style.getPropertyValue('scroll-padding'), de.style.getPropertyPriority('scroll-padding')];
      de.style.setProperty('scroll-padding', '0px', 'important');
    }
    mk.scrollIntoView({ block: 'start', inline: 'start', behavior: 'instant' });
    if (prev) {
      if (prev[0]) de.style.setProperty('scroll-padding', prev[0], prev[1]);
      else de.style.removeProperty('scroll-padding');
    }
  }

  // ---------- Gesture ----------

  function beginZoom() {
    const prep = prepare();
    if (!prep) return false;
    const v = vv();
    st.meta = prep.meta;
    st.base = prep.base;
    st.minScale = prep.minScale;
    st.scale = v.scale;
    st.zoom = v.scale;      // smooth zoom value that follows your finger
    st.floor = Math.min(st.minScale, v.scale); // if the page starts zoomed out further, don't jump in
    st.wrote = false;
    st.prevFactor = 1;
    // Zoom around the spot where the second tap landed.
    st.focusPage = { x: v.pageLeft + st.start.x / v.scale, y: v.pageTop + st.start.y / v.scale };
    st.originY = st.curY; // like Firefox, measure the drag from where the zoom starts

    const cs = getComputedStyle(document.documentElement);
    st.fixPadding = [cs.scrollPaddingTop, cs.scrollPaddingLeft].some(p => p && p !== 'auto' && p !== '0px');

    const mk = document.createElement('one-finger-zoom-marker');
    mk.style.cssText = 'display:block!important;position:absolute!important;margin:0!important;' +
      'padding:0!important;border:0!important;width:1px!important;height:1px!important;' +
      'transform:none!important;visibility:hidden!important;pointer-events:none!important;' +
      'scroll-margin:0!important;left:0!important;top:0!important';
    document.documentElement.appendChild(mk);
    st.marker = mk;
    st.zooming = true;
    return true;
  }

  // Firefox's formula: drag distance in physical pixels sets the zoom relative to where the zoom started.
  function dragFactor(dy) {
    let px = dy * (window.devicePixelRatio || 1);
    if (!DRAG_DOWN_ZOOMS_IN) px = -px;
    const f = 1 + Math.abs(px) * FIREFOX_SPEED * ZOOM_SPEED;
    return px < 0 ? 1 / f : f;
  }

  function frame() {
    raf = 0;
    if (!st || !st.zooming || st.curY === st.lastY) return;
    st.lastY = st.curY;
    const factor = dragFactor(st.curY - st.originY);
    st.zoom = Math.min(MAX_ZOOM, Math.max(st.floor, st.zoom * factor / st.prevFactor));
    st.prevFactor = factor;
    let want = st.zoom;
    if (want < st.minScale) {
      if (!st.wrote) return; // still below the lowest zoom this script can set: leave the page as it is
      want = st.minScale;
    }
    st.wrote = true;
    st.scale = applyScale(want);
    if (Math.abs(st.scale / want - 1) > 0.02) st.zoom = st.scale; // the browser set a tighter limit
    placeView(st.focusPage.x - st.start.x / st.scale, st.focusPage.y - st.start.y / st.scale);
  }

  function endGesture() {
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    if (st && st.zooming) {
      frame();
      if (st.wrote) {
        st.scale = settle();
        placeView(st.focusPage.x - st.start.x / st.scale, st.focusPage.y - st.start.y / st.scale);
      }
      if (st.marker) st.marker.remove();
    }
    st = null;
  }

  // Like Firefox: once the zoom takes over, tell the page the touch was cancelled, then hide the
  // rest of it. Otherwise the page still sees a swipe, and things like X's photo viewer
  // (swipe to close), galleries and pull-to-refresh react to the zoom drag.
  function cancelForPage(t) {
    hideTouches = true;
    try {
      const target = st.target && st.target.isConnected ? st.target : document.documentElement;
      target.dispatchEvent(new TouchEvent('touchcancel', {
        bubbles: true, cancelable: false, composed: true,
        touches: [], targetTouches: [], changedTouches: [t],
      }));
    } catch (err) { /* old browser without TouchEvent constructor */ }
    if (pointer) {
      hidePointerId = pointer.id;
      try {
        const target = pointer.target && pointer.target.isConnected ? pointer.target : document.documentElement;
        target.dispatchEvent(new PointerEvent('pointercancel', {
          bubbles: true, cancelable: false, composed: true, pointerId: pointer.id,
          pointerType: 'touch', isPrimary: true, clientX: pointer.x, clientY: pointer.y,
        }));
      } catch (err) { /* ignore */ }
    }
  }

  function onPointer(e) {
    if (!e.isTrusted || e.pointerType !== 'touch') return;
    if (hidePointerId !== null && e.pointerId === hidePointerId) {
      e.stopImmediatePropagation();
      if (e.type === 'pointerup' || e.type === 'pointercancel') hidePointerId = null;
      return;
    }
    if (e.type === 'pointerdown' && e.isPrimary) hidePointerId = null; // a new first finger
    if (e.type === 'pointerdown' || e.type === 'pointermove') {
      pointer = { id: e.pointerId, target: e.composedPath()[0] || e.target, x: e.clientX, y: e.clientY };
    } else if (pointer && pointer.id === e.pointerId) {
      pointer = null;
    }
  }

  function onStart(e) {
    if (!e.isTrusted) return;
    if (hideTouches) {
      if (e.touches.length > 1) { e.stopImmediatePropagation(); return; } // extra finger during a zoom
      hideTouches = false; // a new first finger: the last touch ended even if we missed its end
    }
    if (e.touches.length !== 1) {
      if (st) endGesture();
      down = null; lastTap = null;
      return;
    }
    const t = e.touches[0];
    const p = screenPos(t);
    const now = e.timeStamp;

    if (lastTap && now - lastTap.time < DOUBLE_TAP_MS &&
        Math.hypot(p.x - lastTap.x, p.y - lastTap.y) < DOUBLE_TAP_DIST &&
        !blockedTarget(e.composedPath()[0] || e.target)) {
      st = { id: t.identifier, start: p, curY: p.y, zooming: false, target: e.composedPath()[0] || e.target };
    }
    lastTap = null;
    down = (now - lastScroll > SCROLL_QUIET_MS) ? { time: now, x: p.x, y: p.y, moved: false } : null;
  }

  // If the page itself cancelled the touch, it's handling its own gestures. Back off.
  function onStartLate(e) {
    if (!e.isTrusted) return;
    if (st && !st.zooming && e.defaultPrevented) st = null;
  }

  function onMove(e) {
    if (!e.isTrusted) return;
    if (hideTouches) e.stopImmediatePropagation();
    if (!st) {
      if (down && !down.moved && e.touches.length === 1) {
        const p = screenPos(e.touches[0]);
        if (Math.hypot(p.x - down.x, p.y - down.y) > TAP_SLOP) down.moved = true;
      }
      return;
    }
    if (e.touches.length !== 1) { endGesture(); return; } // second finger: hand over to normal pinch
    const t = findTouch(e.touches, st.id);
    if (!t) { endGesture(); return; }
    if (e.cancelable) e.preventDefault(); // stop the page from scrolling while zooming
    st.curY = screenPos(t).y;
    if (!st.zooming) {
      if (Math.abs(st.curY - st.start.y) < START_DRAG) return;
      if (!beginZoom()) { st = null; return; }
      cancelForPage(t);
      e.stopImmediatePropagation();
    }
    if (!raf) raf = requestAnimationFrame(frame);
  }

  function onEnd(e) {
    if (!e.isTrusted) return;
    if (hideTouches) {
      e.stopImmediatePropagation();
      if (e.touches.length === 0) hideTouches = false;
    }
    if (st) {
      const wasZooming = st.zooming;
      endGesture();
      if (wasZooming && e.cancelable) e.preventDefault();
      down = null; lastTap = null;
      return;
    }
    if (down && !down.moved && e.touches.length === 0 && e.type === 'touchend' &&
        e.timeStamp - down.time < TAP_MAX_MS) {
      lastTap = { time: e.timeStamp, x: down.x, y: down.y };
    }
    down = null;
  }

  function onContextMenu(e) {
    if (!st) return;
    if (st.zooming) e.preventDefault(); // no long-press menu in the middle of a zoom
    else st = null;                     // held still too long: let the long-press happen
  }

  const opts = { capture: true, passive: false };
  window.addEventListener('touchstart', onStart, opts);
  window.addEventListener('touchstart', onStartLate, { capture: false, passive: true });
  window.addEventListener('touchmove', onMove, opts);
  window.addEventListener('touchend', onEnd, opts);
  window.addEventListener('touchcancel', onEnd, opts);
  window.addEventListener('contextmenu', onContextMenu, true);
  ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'].forEach(type =>
    window.addEventListener(type, onPointer, { capture: true, passive: true }));
  // Reset to normal zoom when you navigate: opening something new inside a site (like X opening a
  // photo or the reply box), and going Back or Forward. On a Back to a fully loaded page, Vivaldi
  // brings back the old zoom by itself, so the script undoes that too.
  // Ignored: address changes that don't add a history step (galleries, feeds updating the page
  // number) and changes after the "#" in the address.
  let resetUntil = 0;
  function resetZoom() {
    if (st || hideTouches) return;
    const prep = prepare();
    if (!prep) return;
    const target = prep.minScale; // same zoom the page opens at: page width (or whole image) fits the screen
    if (Math.abs(vv().scale / target - 1) < 0.01) return;
    st = { meta: prep.meta, base: prep.base, minScale: prep.minScale };
    applyScale(target);
    settle();
    st = null;
  }
  // Keep resetting for a short while, because the browser can bring the old zoom back a bit later.
  // Stops as soon as you touch the screen.
  function resetFor(ms) {
    const running = performance.now() < resetUntil;
    resetUntil = Math.max(resetUntil, performance.now() + ms);
    if (running) return;
    const tick = () => {
      if (performance.now() > resetUntil) return;
      resetZoom();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  window.addEventListener('touchstart', e => { if (e.isTrusted) resetUntil = 0; }, { capture: true, passive: true });

  if (window.navigation && window.navigation.addEventListener) {
    window.navigation.addEventListener('navigate', e => {
      if (!e.destination || !e.destination.sameDocument || e.hashChange) return;
      if (e.navigationType === 'push' || e.navigationType === 'traverse') resetFor(400);
    });
  } else {
    window.addEventListener('popstate', () => resetFor(400));
  }

  // Back/Forward to a fully loaded page.
  const navEntry = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
  if (navEntry && navEntry.type === 'back_forward') {
    resetFor(1500);
    window.addEventListener('load', () => resetFor(1000), { once: true });
  }
  window.addEventListener('pageshow', e => { if (e.persisted) resetFor(1000); }); // instant Back from the page cache

  const markScroll = () => { lastScroll = performance.now(); };
  document.addEventListener('scroll', markScroll, { capture: true, passive: true });
  if (window.visualViewport) window.visualViewport.addEventListener('scroll', markScroll, { passive: true });
})();
