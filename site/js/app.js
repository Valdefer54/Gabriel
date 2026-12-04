/*
 * Entry point for the Gabriel landing page.
 *
 * Initializes the Narrative and the Simulator. The `js` class (which lets
 * css/narrative.css hide Scene content until `.in-view`) is added to <html>
 * only after the Narrative initialized and IntersectionObserver exists. In
 * every other case all Scenes are marked `.in-view` so nothing stays hidden.
 *
 * Classic script: no import/export, no console output, no storage, no network.
 */
(function () {
  'use strict';

  function revealEverything() {
    try {
      var scenes = document.querySelectorAll('.scene');
      for (var i = 0; i < scenes.length; i++) scenes[i].classList.add('in-view');
    } catch (e) {
      /* nothing more can be done; content is visible without the js class */
    }
  }

  function start() {
    var G = window.Gabriel || {};
    var narrativeOk = false;

    try {
      if (!G.narrative || typeof G.narrative.init !== 'function') throw new Error('narrative');
      G.narrative.init();
      narrativeOk = typeof window.IntersectionObserver === 'function';
    } catch (e) {
      narrativeOk = false;
    }

    if (narrativeOk) {
      document.documentElement.classList.add('js');
    } else {
      revealEverything();
    }

    try {
      if (G.simulator && typeof G.simulator.init === 'function') {
        G.simulator.init(document.getElementById('simulator-root'));
      }
    } catch (e) {
      /* the static explanation stays readable if the simulator fails */
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
