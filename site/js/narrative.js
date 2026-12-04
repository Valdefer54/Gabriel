/*
 * Narrative behavior for the Gabriel landing page.
 *
 * Reveals each Scene (adds `.in-view`) and marks the scene dot of the
 * current Scene with class `is-current` and aria-current="true" (a legacy
 * progress nav link is also marked if present). Content is never hidden by this
 * script: with no IntersectionObserver, or under reduced motion, every Scene
 * is simply marked in view at once.
 *
 * Classic script: no import/export, no document access at load time, no
 * console output, no storage.
 */
(function () {
  'use strict';

  var root = typeof window !== 'undefined' ? window : globalThis;
  root.Gabriel = root.Gabriel || {};

  var THRESHOLDS = [0, 0.1, 0.25, 0.4, 0.5, 0.6, 0.75, 0.9, 1];

  function ratioOf(value) {
    if (typeof value === 'number') return value;
    if (value && typeof value === 'object') {
      if (value.isIntersecting === false) return 0;
      var r = value.intersectionRatio !== undefined ? value.intersectionRatio : value.ratio;
      return typeof r === 'number' ? r : 0;
    }
    return 0;
  }

  /*
   * Pure. `ratios` is an object mapping Scene id to an intersection ratio (or
   * to an entry-like { isIntersecting, intersectionRatio }), or an array of
   * { id, ratio | intersectionRatio, isIntersecting }. `order` is the list of
   * Scene ids in page order. Returns the id with the highest visible ratio;
   * ties go to the earlier Scene. Returns null when no Scene is visible.
   */
  function selectCurrentScene(ratios, order) {
    var map = {};
    var list = Array.isArray(order) ? order : [];
    if (Array.isArray(ratios)) {
      ratios.forEach(function (e) {
        if (e && e.id !== undefined) map[e.id] = ratioOf(e);
      });
    } else if (ratios && typeof ratios === 'object') {
      Object.keys(ratios).forEach(function (k) { map[k] = ratioOf(ratios[k]); });
    }
    var best = null;
    var bestRatio = 0;
    for (var i = 0; i < list.length; i++) {
      var r = map[list[i]];
      if (typeof r === 'number' && r > bestRatio) {
        best = list[i];
        bestRatio = r;
      }
    }
    return best;
  }

  function init(doc, win) {
    doc = doc || (typeof document !== 'undefined' ? document : null);
    win = win || root;
    if (!doc || typeof doc.querySelectorAll !== 'function') return;

    var scenes = Array.prototype.slice.call(doc.querySelectorAll('section[data-scene][id^="scene-"]'));
    if (!scenes.length) return;
    var order = scenes.map(function (s) { return s.id; });

    function linkFor(id) {
      return doc.querySelector('.progress-nav a[href="#' + id + '"]');
    }

    function dotFor(id) {
      return doc.querySelector('[data-scene-dot="' + id + '"]');
    }

    function mark(el, on) {
      if (!el) return;
      if (on) {
        el.setAttribute('aria-current', 'true');
        if (el.classList) el.classList.add('is-current');
      } else {
        el.removeAttribute('aria-current');
        if (el.classList) el.classList.remove('is-current');
      }
    }

    // Updates the optional scene dots (and a progress nav if one exists).
    // Missing dots or nav are tolerated.
    function setCurrent(id) {
      // The dots would sit over the docked panel while the Simulator stage fills the viewport.
      var dots = typeof doc.querySelector === 'function' ? doc.querySelector('.scene-dots') : null;
      if (dots && dots.classList) {
        if (id === 'scene-simulator') dots.classList.add('is-hidden');
        else dots.classList.remove('is-hidden');
      }
      order.forEach(function (sceneId) {
        var on = sceneId === id;
        mark(dotFor(sceneId), on);
        var link = linkFor(sceneId);
        if (link) {
          if (on) link.setAttribute('aria-current', 'true');
          else link.removeAttribute('aria-current');
        }
      });
    }

    function revealAll() {
      scenes.forEach(function (s) { s.classList.add('in-view'); });
    }

    var reduced = false;
    try {
      reduced = !!(typeof win.matchMedia === 'function' &&
        win.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (e) {
      reduced = false;
    }

    if (reduced) revealAll();

    if (typeof win.IntersectionObserver !== 'function') {
      revealAll();
      return;
    }

    var ratios = {};
    var observer = new win.IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        var id = entry.target && entry.target.id;
        if (!id) return;
        ratios[id] = ratioOf(entry);
        if (entry.isIntersecting && !reduced) entry.target.classList.add('in-view');
      });
      var current = selectCurrentScene(ratios, order);
      if (current) setCurrent(current);
    }, { threshold: THRESHOLDS });

    scenes.forEach(function (s) { observer.observe(s); });
  }

  root.Gabriel.narrative = { selectCurrentScene: selectCurrentScene, init: init };
})();
