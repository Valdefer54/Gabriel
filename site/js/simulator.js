/*
 * Gabriel landing page: Simulator (classic script, no modules).
 *
 * Section 1 is a pure core. It touches no document, no timers and no network,
 * so it loads in a node:vm sandbox created with { window: {} }.
 * Section 2 (task 7.2) holds the DOM wiring.
 *
 * Rules kept here:
 *  - Verification_Results are computed at runtime with quoteVerifier.verify.
 *    The authored `valid` and `reason` fields of a Fixture are never read.
 *  - A Finding is shown only when every one of its quotes is verified.
 *    Every proposed quote, verified or not, goes to the verification log.
 *  - Fixtures are never mutated. Each run derives its output from the Fixture,
 *    so a second run on the same page gives identical Findings.
 *  - The pure core answers questions from a local lookup (Prepared_Examples).
 *    The DOM wiring tries js/live.js first and falls back to that lookup,
 *    labelled "Prepared example, not a live analysis".
 *  - This file makes no network call itself (live.js owns it), and uses no
 *    cookies, no web storage and no console output.
 *
 * Canonical quote behavior: server/analysis.mjs (see js/quote-verifier.js).
 */
(function () {
  'use strict';

  var root = typeof window !== 'undefined' ? window : globalThis;
  var G = (root.Gabriel = root.Gabriel || {});

  // ------------------------------------------------------------------
  // --- Pure core ---
  // ------------------------------------------------------------------

  var ABSTENTION = 'The available text does not answer that question.';
  var MAX_QUESTION_LENGTH = 1200;

  // Three phases, about 4.5 seconds in total (Requirement 6.5 allows up to 6).
  var PHASES = [
    { id: 'extraction', label: 'Extraction', ms: 1400 },
    { id: 'analysis', label: 'Analysis', ms: 1700 },
    { id: 'verification', label: 'Verification', ms: 1400 }
  ];
  var MAX_TOTAL_MS = 6000;
  var TOTAL_MS = PHASES.reduce(function (sum, p) { return sum + p.ms; }, 0);

  function verifier() {
    var v = G.quoteVerifier;
    if (!v || typeof v.verify !== 'function' || typeof v.countOccurrences !== 'function') {
      throw new Error('Quote_Verifier is not loaded.');
    }
    return v;
  }

  // Pages (article, document) or posts (thread) as one list of units.
  // unit: { id, label, text, kind: 'page' | 'post' }
  function getUnits(fixture) {
    if (!fixture) return [];
    if (Array.isArray(fixture.posts)) {
      return fixture.posts.map(function (p) {
        return { id: p.index, label: 'Post ' + p.index, text: p.text, kind: 'post', author: p.author };
      });
    }
    return (fixture.pages || []).map(function (p) {
      return { id: p.page, label: p.label || 'Page ' + p.page, text: p.text, kind: 'page' };
    });
  }

  // Page/post lookup. Returns the unit, or null when the id does not exist.
  function findUnit(fixture, id) {
    var units = getUnits(fixture);
    for (var i = 0; i < units.length; i++) {
      if (units[i].id === id) return units[i];
    }
    return null;
  }

  function originLabel(fixture, id) {
    var unit = findUnit(fixture, id);
    if (unit) return unit.label;
    var posts = fixture && Array.isArray(fixture.posts);
    return (posts ? 'Post ' : 'Page ') + id;
  }

  // ---- State machine ------------------------------------------------
  // { fixtureId, status: 'idle'|'loading'|'ready', phase: null|'extraction'|'analysis'|'verification',
  //   phaseIndex: -1..2, result: null|{ findings, log }, turns: [], highlight: null, log: [] }

  function initialState() {
    return {
      fixtureId: null,
      status: 'idle',
      phase: null,
      phaseIndex: -1,
      result: null,
      turns: [],
      highlight: null,
      log: [],
      resultSource: null
    };
  }

  // Selecting a page resets panel, Conversation, highlight and log (4.4, 9.6).
  function selectFixture(state, fixture) {
    var next = initialState();
    next.fixtureId = fixture ? fixture.id : null;
    return next;
  }

  function reset(state) {
    var next = initialState();
    next.fixtureId = state ? state.fixtureId : null;
    return next;
  }

  // idle -> loading(extraction). From any other status the state is unchanged.
  function startLoading(state) {
    if (!state || state.status !== 'idle' || state.fixtureId === null) return state;
    var next = initialState();
    next.fixtureId = state.fixtureId;
    next.status = 'loading';
    next.phase = PHASES[0].id;
    next.phaseIndex = 0;
    return next;
  }

  // loading(extraction) -> loading(analysis) -> loading(verification) -> ready.
  // `fixture` is needed only for the final step, where the result is computed.
  function advance(state, fixture) {
    if (!state || state.status !== 'loading') return state;
    var next = {
      fixtureId: state.fixtureId,
      status: 'loading',
      phase: state.phase,
      phaseIndex: state.phaseIndex,
      result: null,
      turns: state.turns.slice(),
      highlight: null,
      log: [],
      resultSource: null
    };
    if (state.phaseIndex < PHASES.length - 1) {
      next.phaseIndex = state.phaseIndex + 1;
      next.phase = PHASES[next.phaseIndex].id;
      return next;
    }
    return advanceWithResult(state, runAnalysis(fixture), 'prepared');
  }

  // loading(any phase) -> ready, with a result computed elsewhere. `source` is
  // 'live' (re-verified Live_Result) or 'prepared' (authored Prepared_Example).
  // Any other source is treated as 'prepared'. From any other status the state
  // is unchanged.
  function advanceWithResult(state, result, source) {
    if (!state || state.status !== 'loading' || !result) return state;
    return {
      fixtureId: state.fixtureId,
      status: 'ready',
      phase: null,
      phaseIndex: PHASES.length,
      result: result,
      turns: state.turns.slice(),
      highlight: null,
      log: (result.log || []).slice(),
      resultSource: source === 'live' ? 'live' : 'prepared'
    };
  }

  // Start time of each phase, for a timer-driven sequence in the wiring layer.
  function schedule() {
    var at = 0;
    return PHASES.map(function (p) {
      var entry = { id: p.id, label: p.label, startMs: at, ms: p.ms };
      at += p.ms;
      return entry;
    });
  }

  // ---- Analysis -----------------------------------------------------

  function quoteInfo(fixture, quote, id) {
    var unit = findUnit(fixture, id);
    var count = unit ? verifier().countOccurrences(unit.text, quote) : 0;
    return {
      quote: quote,
      page: id,
      label: originLabel(fixture, id),
      match: count === 1 ? 'unique' : 'ambiguous'
    };
  }

  // Runs the Quote_Verifier on every proposed quote. Never reads `valid`.
  // Returns { findings, log } in Fixture order.
  function runAnalysis(fixture) {
    var v = verifier();
    var findings = [];
    var log = [];
    var list = (fixture && fixture.findings) || [];
    list.forEach(function (f) {
      var quotes = [];
      var allVerified = true;
      var evidence = f.evidence || [];
      evidence.forEach(function (e) {
        var unit = findUnit(fixture, e.page);
        var verdict = unit
          ? v.verify(e.quote, unit.text)
          : { result: 'rejected', reason: 'The claimed page or post does not exist.' };
        var entry = {
          quote: e.quote,
          claimedPage: e.page,
          label: originLabel(fixture, e.page),
          result: verdict.result === 'verified' ? 'verified' : 'rejected'
        };
        if (entry.result === 'rejected') {
          entry.reason = verdict.reason || 'The quotation could not be verified.';
          allVerified = false;
        } else {
          quotes.push(quoteInfo(fixture, e.quote, e.page));
        }
        log.push(entry);
      });
      if (allVerified && evidence.length > 0) {
        findings.push({
          id: f.id,
          category: f.category,
          title: f.title,
          explanation: f.explanation,
          question: f.question || null,
          origin: quotes.length ? quotes[0].label : '',
          quotes: quotes
        });
      }
    });
    return { findings: findings, log: log };
  }

  // ---- Questions ----------------------------------------------------

  function collapse(text) {
    return String(text == null ? '' : text).replace(/\s+/gu, ' ').trim();
  }

  // Applies the 1,200-character cap (Requirement 9.4).
  function capQuestion(text) {
    var s = String(text == null ? '' : text);
    return s.length > MAX_QUESTION_LENGTH ? s.slice(0, MAX_QUESTION_LENGTH) : s;
  }

  function foldCase(text) {
    return collapse(text).toLocaleLowerCase('en');
  }

  // Local lookup against the Fixture's prepared answers. Whitespace is
  // collapsed and case is ignored. A match is the same question, or text that
  // contains the prepared question. Returns
  // { matched: true, question, answer, quotes } or
  // { matched: false, answer: ABSTENTION, quotes: [] }.
  // An answer is returned only when every one of its quotes verifies.
  function matchQuestion(fixture, text) {
    var abstain = { matched: false, question: collapse(capQuestion(text)), answer: ABSTENTION, quotes: [] };
    var asked = foldCase(capQuestion(text));
    if (!asked) return abstain;
    var v = verifier();
    var answers = (fixture && fixture.answers) || [];
    for (var i = 0; i < answers.length; i++) {
      var a = answers[i];
      var known = foldCase(a.question);
      if (!known || (asked !== known && asked.indexOf(known) < 0)) continue;
      var quotes = [];
      var ok = (a.evidence || []).length > 0;
      (a.evidence || []).forEach(function (e) {
        var unit = findUnit(fixture, e.page);
        if (!unit || v.verify(e.quote, unit.text).result !== 'verified') {
          ok = false;
        } else {
          quotes.push(quoteInfo(fixture, e.quote, e.page));
        }
      });
      if (!ok) return abstain;
      return { matched: true, question: collapse(capQuestion(text)), answer: a.answer, quotes: quotes };
    }
    return abstain;
  }

  // Appends a turn to the Conversation without changing the old state.
  // `reply` is { answer, quotes }; `source` is 'live' or 'prepared'.
  function addTurn(state, text, reply, source) {
    if (!state || state.status !== 'ready') return state;
    var asked = collapse(capQuestion(text));
    if (!asked) return state;
    return {
      fixtureId: state.fixtureId,
      status: state.status,
      phase: state.phase,
      phaseIndex: state.phaseIndex,
      result: state.result,
      turns: state.turns.concat([{
        question: asked,
        answer: reply.answer,
        quotes: reply.quotes || [],
        source: source === 'live' ? 'live' : 'prepared'
      }]),
      highlight: state.highlight,
      log: state.log,
      resultSource: state.resultSource
    };
  }

  // Prepared path: answers come from the Fixture's local lookup.
  function ask(state, fixture, text) {
    if (!state || state.status !== 'ready') return state;
    if (!collapse(capQuestion(text))) return state;
    return addTurn(state, text, matchQuestion(fixture, text), 'prepared');
  }

  // Plain-text Conversation so far, sent to the live endpoint as context.
  function conversationContext(turns) {
    return (turns || []).map(function (t) {
      return 'Q: ' + t.question + '\nA: ' + t.answer;
    }).join('\n');
  }

  // ------------------------------------------------------------------
  // --- DOM wiring (task 7.2) ---
  // ------------------------------------------------------------------
  // Nothing in the pure core above depends on this section. Everything here
  // runs only inside init(), so loading the script never needs a document.
  // Text goes in through textContent or text nodes, never innerHTML.

  var FALLBACK_MESSAGE = 'This example could not be loaded.';
  var PREPARED_LABEL = 'Prepared example, not a live analysis';
  var LIVE_LABEL = 'Live analysis';
  var LIVE_UNAVAILABLE = 'Live analysis is unavailable right now.';
  var WORD = /[\p{L}\p{M}\p{N}_]/u;
  var WS = /\s/u;

  function make(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function plainButton(className, text, onClick) {
    var b = make('button', className, text);
    b.type = 'button';
    b.addEventListener('click', onClick);
    return b;
  }

  function prefersReducedMotion() {
    try {
      return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (e) {
      return false;
    }
  }

  var SELECTOR_LABELS = {
    atlantic: 'The Atlantic \u00b7 podcast',
    'x-post': 'X \u00b7 post and replies',
    'uber-terms': 'Uber \u00b7 t\u00e9rminos de uso'
  };

  function selectorLabel(fixture) {
    if (SELECTOR_LABELS[fixture.id]) return SELECTOR_LABELS[fixture.id];
    var kinds = { article: 'News article', thread: 'Thread', document: 'Document' };
    return kinds[fixture.kind] || 'Page';
  }

  // Normalized text plus, for each normalized character, the range it covers
  // in the original text. Same rule as quoteVerifier.normalize: whitespace
  // runs become one space, and the ends are trimmed.
  function normalizeWithMap(text) {
    var chars = [];
    var starts = [];
    var ends = [];
    var i = 0;
    var n = text.length;
    while (i < n) {
      if (WS.test(text[i])) {
        var j = i;
        while (j < n && WS.test(text[j])) j++;
        if (chars.length > 0 && j < n) {
          chars.push(' ');
          starts.push(i);
          ends.push(j);
        }
        i = j;
      } else {
        chars.push(text[i]);
        starts.push(i);
        ends.push(i + 1);
        i++;
      }
    }
    return { text: chars.join(''), starts: starts, ends: ends };
  }

  // Finds the single accepted occurrence of the quote (same boundary rule as
  // the verifier) and maps it back to the original text. Returns
  // { start, end } in original indices, or null when absent or ambiguous.
  function locateQuote(text, quote) {
    var q = verifier().normalize(quote);
    if (typeof text !== 'string' || !q) return null;
    var map = normalizeWithMap(text);
    var s = map.text;
    var hits = [];
    var from = 0;
    while (from < s.length) {
      var at = s.indexOf(q, from);
      if (at < 0) break;
      var after = at + q.length;
      var inWordStart = WORD.test(q[0]) && WORD.test(s[at - 1] || '');
      var inWordEnd = WORD.test(q[q.length - 1]) && WORD.test(s[after] || '');
      if (!inWordStart && !inWordEnd) hits.push(at);
      from = at + 1;
    }
    if (hits.length !== 1) return null;
    return { start: map.starts[hits[0]], end: map.ends[hits[0] + q.length - 1] };
  }

  // Sets the exact text of a node, splitting it around the located passage.
  function setText(node, text, range) {
    node.textContent = '';
    if (!range) {
      node.textContent = text;
      return null;
    }
    var mark = make('mark', 'gb-highlight', text.slice(range.start, range.end));
    mark.setAttribute('tabindex', '-1');
    node.append(document.createTextNode(text.slice(0, range.start)), mark, document.createTextNode(text.slice(range.end)));
    return mark;
  }

  // ---- Shared Site_Chrome helpers (passed to renderers as helpers.chrome) ----
  // Icons are inline SVG on a 24x24 grid, drawn with strokes in currentColor.
  // Each entry is a list of path `d` strings. No image, no href, no network.
  var SVG_NS = 'http://www.w3.org/2000/svg';
  var ICON_PATHS = {
    search: ['M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13z', 'M15.5 15.5 21 21'],
    home: ['M3 11 12 3l9 8', 'M5 10v10h5v-6h4v6h5V10'],
    bell: ['M6 17V11a6 6 0 0 1 12 0v6l1.5 2h-15z', 'M10 21h4'],
    mail: ['M3 5h18v14H3z', 'M3 6l9 7 9-7'],
    user: ['M12 3.5a4 4 0 1 0 0 8 4 4 0 0 0 0-8z', 'M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7'],
    play: ['M7 4.5v15l13-7.5z'],
    pause: ['M7 4h3.5v16H7z', 'M13.5 4H17v16h-3.5z'],
    share: ['M12 15V3', 'M7.5 7.5 12 3l4.5 4.5', 'M5 12v9h14v-9'],
    heart: ['M12 20.5S3.5 15 3.5 8.8A4.6 4.6 0 0 1 12 6.4a4.6 4.6 0 0 1 8.5 2.4C20.5 15 12 20.5 12 20.5z'],
    repost: ['M4 11V9a3 3 0 0 1 3-3h12', 'M16 3l3 3-3 3', 'M20 13v2a3 3 0 0 1-3 3H5', 'M8 21l-3-3 3-3'],
    reply: ['M20.5 12a8 7 0 0 1-8 7c-1.3 0-2.5-.2-3.600-.6L4 20l1.400-4A7 7 0 0 1 4.500 12a8 7 0 0 1 16 0z'],
    chart: ['M4 20V10', 'M10 20V4', 'M16 20v-7', 'M22 20H2'],
    globe: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', 'M3 12h18', 'M12 3c2.5 2.600 3.800 5.600 3.800 9S14.500 18.400 12 21c-2.500-2.600-3.800-5.600-3.800-9S9.500 5.600 12 3z'],
    menu: ['M4 6h16', 'M4 12h16', 'M4 18h16'],
    bookmark: ['M6 3h12v18l-6-4.500L6 21z'],
    more: ['M5 12h.01', 'M12 12h.01', 'M19 12h.01'],
    chevron: ['M9 5l7 7-7 7'],
    close: ['M5 5l14 14', 'M19 5 5 19'],
    plus: ['M12 4v16', 'M4 12h16'],
    check: ['M4.5 12.500 10 18 19.500 7']
  };

  var chrome = {
    // Makes a chrome control do nothing: no navigation, no request.
    inert: function (el) {
      if (!el) return el;
      if (el.tagName === 'BUTTON') {
        el.type = 'button';
      } else {
        if (!el.hasAttribute('role')) el.setAttribute('role', 'button');
        if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '0');
        el.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' || e.key === ' ') e.preventDefault();
        });
      }
      el.addEventListener('click', function (e) { e.preventDefault(); });
      return el;
    },
    // Returns an inline decorative <svg>. Unknown names yield an empty svg.
    icon: function (name) {
      var svg = document.createElementNS(SVG_NS, 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('width', '24');
      svg.setAttribute('height', '24');
      svg.setAttribute('fill', 'none');
      svg.setAttribute('stroke', 'currentColor');
      svg.setAttribute('stroke-width', '2');
      svg.setAttribute('stroke-linecap', 'round');
      svg.setAttribute('stroke-linejoin', 'round');
      svg.setAttribute('aria-hidden', 'true');
      svg.setAttribute('focusable', 'false');
      svg.setAttribute('class', 'gb-icon gb-icon-' + name);
      var paths = Object.prototype.hasOwnProperty.call(ICON_PATHS, name) ? ICON_PATHS[name] : [];
      paths.forEach(function (d) {
        var p = document.createElementNS(SVG_NS, 'path');
        p.setAttribute('d', d);
        svg.appendChild(p);
      });
      return svg;
    }
  };

  function init(rootElement) {
    if (!rootElement || typeof document === 'undefined') return null;
    var fixtures = G.fixtures;
    var P = G.panel;
    if (!Array.isArray(fixtures) || !fixtures.length || !P) {
      rootElement.textContent = '';
      rootElement.append(make('p', 'gb-empty', FALLBACK_MESSAGE));
      return null;
    }

    var statusEl = document.getElementById('simulator-status');
    var fixture = null;
    var state = initialState();
    var timers = [];
    var currentPage = 1;
    var highlight = null; // { id, range }
    var parts = {};       // DOM references of the current workspace
    var epoch = 0;        // bumped when a run starts or the fixture changes; stale responses are ignored
    var asking = false;   // a live question is in flight
    var notice = null;    // fallback message shown with Prepared_Examples

    var sim = make('div', 'gb-sim');
    if (!statusEl) {
      statusEl = make('div', 'gb-sim-status');
      statusEl.setAttribute('role', 'status');
      statusEl.setAttribute('aria-live', 'polite');
      sim.append(statusEl);
    } else {
      statusEl.className = (statusEl.className ? statusEl.className + ' ' : '') + 'gb-sim-status';
    }
    var selector = make('div', 'gb-selector');
    selector.setAttribute('role', 'group');
    selector.setAttribute('aria-labelledby', 'gb-selector-label');
    var selectorText = make('span', 'gb-selector-label', 'Choose a fictional page');
    selectorText.id = 'gb-selector-label';
    selector.append(selectorText);
    // Full_Viewport_Stage: Fixture_Bar on top, then browser and panel dock.
    var stage = make('div', 'gb-stage');
    var stageBar = make('div', 'gb-stage-bar');
    stageBar.append(selector);
    var workspace = make('div', 'gb-stage-body');
    stage.append(stageBar, workspace);
    sim.append(stage);
    rootElement.textContent = '';
    rootElement.append(sim);

    function say(text) {
      statusEl.textContent = '';
      statusEl.textContent = text;
    }

    function clearTimers() {
      timers.forEach(function (t) { clearTimeout(t); });
      timers = [];
    }

    // ---- Mock_Browser and Simulated_Page ----


    function paintUnit(unit) {
      var node = parts.texts[unit.id];
      if (!node) return null;
      var range = highlight && highlight.id === unit.id ? highlight.range : null;
      return setText(node, unit.text, range);
    }

    // Index by id: findUnit returns fresh objects, so indexOf on them gives -1.
    function unitIndex(units, id) {
      for (var i = 0; i < units.length; i++) {
        if (units[i].id === id) return i;
      }
      return -1;
    }

    function paintPage() {
      var units = getUnits(fixture);
      var unit = findUnit(fixture, currentPage) || units[0];
      if (!unit) return;
      currentPage = unit.id;
      paintUnit(unit);
      if (parts.pagerStatus) {
        var at = unitIndex(units, unit.id);
        parts.pagerStatus.textContent = (fixture.kind === 'document' ? unit.label + ' \u00b7 ' : '') +
          'Page ' + (at + 1) + ' of ' + units.length;
        parts.prev.disabled = at === 0;
        parts.next.disabled = at === units.length - 1;
      }
    }

    function syncToc() {
      if (!parts.viewport) return;
      var items = parts.viewport.querySelectorAll('.gbu-toc-item');
      var units = getUnits(fixture);
      var unit = findUnit(fixture, currentPage);
      var meta = (fixture.meta && fixture.meta.toc) || units.map(function (u) { return { page: u.id }; });
      Array.prototype.forEach.call(items, function (item, i) {
        if (meta[i] && unit && meta[i].page === unit.id) item.setAttribute('aria-current', 'true');
        else item.removeAttribute('aria-current');
      });
    }

    function gotoPage(id, announce) {
      var units = getUnits(fixture);
      var unit = findUnit(fixture, id);
      if (!unit || parts.thread) return;
      var active = document.activeElement;
      currentPage = id;
      paintPage();
      syncToc();
      if (active && active.disabled) {
        (active === parts.prev ? parts.next : parts.prev).focus();
      }
      if (announce) say('Showing ' + unit.label + ' of ' + units.length + '.');
    }

    function stepPage(delta) {
      var units = getUnits(fixture);
      var at = unitIndex(units, currentPage) + delta;
      if (at < 0 || at >= units.length) return;
      gotoPage(units[at].id, true);
    }

    function buildBrowser() {
      var browser = make('div', 'gb-browser');
      var bar = make('div', 'gb-browser-bar');
      var tab = make('div', 'gb-tab');
      tab.append(make('span', 'gb-tab-title', fixture.title));
      bar.append(tab, make('span', 'gb-address', fixture.url), make('span', 'gb-fictional', 'Simulation'));
      var viewport = make('div', 'gb-viewport');
      viewport.setAttribute('tabindex', '0');
      viewport.setAttribute('role', 'region');
      viewport.setAttribute('aria-label', 'Fictional page: ' + fixture.title);
      if (fixture.lang) viewport.setAttribute('lang', fixture.lang);
      var units = getUnits(fixture);
      if (!units.length) throw new Error('Fixture has no text.');
      var renderer = G.renderers && G.renderers[fixture.renderer];
      if (!renderer || typeof renderer.render !== 'function') throw new Error('Unknown renderer.');
      var out = renderer.render(fixture, {
        make: make,
        plainButton: plainButton,
        getUnits: getUnits,
        chrome: chrome,
        gotoPage: function (id) { gotoPage(id, true); }
      });
      if (!out || !out.node || !out.texts) throw new Error('Renderer returned no page.');
      units.forEach(function (u) { if (!out.texts[u.id]) throw new Error('Renderer is missing text for ' + u.label + '.'); });
      parts.texts = out.texts;
      parts.thread = null;
      parts.pagerStatus = null;
      parts.prev = null;
      parts.next = null;
      viewport.append(out.node);
      if (out.pager) {
        parts.prev = out.pager.prev;
        parts.next = out.pager.next;
        parts.pagerStatus = out.pager.status;
        parts.prev.addEventListener('click', function () { stepPage(-1); });
        parts.next.addEventListener('click', function () { stepPage(1); });
      } else if (Array.isArray(fixture.posts)) {
        parts.thread = out.node;
      } else {
        throw new Error('Renderer returned no pager.');
      }
      browser.append(bar, viewport);
      parts.viewport = viewport;
      return browser;
    }

    // ---- Mock_Panel ----

    function decorate(quotes) {
      return (quotes || []).map(function (q) {
        return {
          quote: q.quote,
          label: q.label,
          page: q.page,
          match: q.match,
          onShow: function () { showPassage(q.page, q.quote); }
        };
      });
    }

    function buildPanel() {
      // Same order as src/panel.html: header (.intro), then the main area that
      // holds #loading, #results and #chat in turn, then the upload footer.
      var panel = make('div', 'gb-panel');
      var header = P.renderHeader({ title: 'Need a hand?', onStart: startAnalysis });
      panel.append(header);
      // Ids first; the class names are only a fallback for panel stand-ins.
      parts.start = header.querySelector('#analyze') || header.querySelector('.gb-start');
      parts.title = header.querySelector('#source') || header.querySelector('.gb-panel-title');
      parts.body = make('main');
      panel.append(parts.body);
      var upload = P.renderUpload({ kind: fixture.kind });
      if (upload) panel.append(upload);
      parts.panel = panel;
      return panel;
    }

    function setSheet(expanded) {
      if (!parts.dock || !parts.toggle) return;
      var value = expanded ? 'true' : 'false';
      parts.dock.setAttribute('data-expanded', value);
      parts.toggle.setAttribute('aria-expanded', value);
    }

    // Dock holds the Narrow_Layout sheet toggle first, then the panel.
    // A native button fires click on Enter and Space, so no key handler is needed.
    function buildDock(panel) {
      var dock = make('div', 'gb-panel-dock');
      panel.id = 'gb-panel';
      var toggle = plainButton('gb-sheet-toggle', 'Reading panel', function () {
        setSheet(toggle.getAttribute('aria-expanded') !== 'true');
      });
      toggle.setAttribute('aria-expanded', 'false');
      toggle.setAttribute('aria-controls', 'gb-panel');
      dock.setAttribute('data-expanded', 'false');
      dock.append(toggle, panel);
      parts.dock = dock;
      parts.toggle = toggle;
      return dock;
    }

    function renderLoadingPhase(index) {
      var old = parts.loading;
      var hadFocus = old && document.activeElement === old;
      var box = P.renderLoading({ stage: index, phraseIndex: index });
      // The single live region announces progress; avoid a second one.
      box.removeAttribute('role');
      box.setAttribute('tabindex', '-1');
      box.setAttribute('aria-label', 'Analysis progress');
      parts.body.textContent = '';
      parts.body.append(box);
      parts.loading = box;
      if (!old || hadFocus) box.focus({ preventScroll: true });
    }

    function renderLog(wasOpen) {
      var entries = state.log.map(function (e) {
        return { quote: e.quote, label: e.label, page: e.claimedPage !== undefined ? e.claimedPage : e.page, result: e.result, reason: e.reason };
      });
      var log = P.renderVerificationLog({ entries: entries, open: wasOpen });
      if (parts.log && parts.log.parentNode) parts.log.replaceWith(log);
      else parts.body.append(log);
      parts.log = log;
    }

    function renderConversation(focusInput) {
      var turns = state.turns.map(function (t) {
        return { question: t.question, answer: t.answer, quotes: decorate(t.quotes) };
      });
      var conv = P.renderConversation({ turns: turns, onAsk: askQuestion });
      // Each answer says where it came from.
      state.turns.forEach(function (t, i) {
        conv.append(make('p', 'gb-turn-source', 'Answer ' + (i + 1) + ': ' + (t.source === 'live' ? LIVE_LABEL : PREPARED_LABEL)));
      });
      if (parts.conv && parts.conv.parentNode) parts.conv.replaceWith(conv);
      else parts.body.append(conv);
      parts.conv = conv;
      if (focusInput) {
        var input = conv.querySelector('#question') || conv.querySelector('.gb-ask-input');
        if (input) input.focus({ preventScroll: true });
      }
    }

    // Header text follows the run: 'Need a hand?' before any run, a working title
    // while loading, 'Reading notes' once ready.
    function setHeaderState(done) {
      // Mirrors src/panel.js: while working the title reads "Reading this tab…";
      // once findings show, the title is the page title and the Start button hides.
      if (parts.title) parts.title.textContent = done ? fixture.title : 'Reading this tab\u2026';
      if (parts.start) {
        parts.start.textContent = 'Start analysis';
        var form = parts.start.parentNode;
        if (form && form.id === 'analysis') form.hidden = !!done;
      }
    }

    function renderReady() {
      setHeaderState(true);
      var findings = state.result.findings.map(function (f) {
        return {
          category: f.category,
          title: f.title,
          explanation: f.explanation,
          question: f.question,
          origin: f.origin,
          quotes: decorate(f.quotes),
          onSuggest: f.question ? function () { askQuestion(f.question); } : undefined
        };
      });
      var notes = P.renderCarousels({ findings: findings });
      notes.setAttribute('tabindex', '-1');
      notes.setAttribute('aria-label', 'Reading notes');
      parts.body.textContent = '';
      parts.loading = null;
      parts.log = null;
      parts.conv = null;
      var source = P.renderSourceLabel(state.resultSource === 'live' ? 'live' : 'prepared', notice);
      // Site-only source line sits where the real panel shows #status
      // ("Analysis by Gabriel · AI"); the log stays last.
      parts.body.append(source, notes);
      renderConversation(false);
      renderLog(false);
      setSheet(true);
      notes.focus({ preventScroll: true });
      var verified = state.log.filter(function (e) { return e.result === 'verified'; }).length;
      var rejected = state.log.length - verified;
      say('Reading notes ready: ' + state.result.findings.length + ' findings. Verification log updated: ' +
        verified + ' verified, ' + rejected + ' rejected.');
    }

    // ---- Actions ----

    // Live is tried unless the page is opened from file:// (preflight) or
    // live.js is not loaded. Returns a fallback decision, or null to go live.
    function skipLive() {
      var L = G.live;
      if (!L || typeof L.fetchLive !== 'function' || typeof L.classify !== 'function') {
        return { kind: 'fallback', reason: 'unavailable', message: LIVE_UNAVAILABLE };
      }
      return typeof L.preflight === 'function' ? L.preflight() : null;
    }

    // Turns a fetchLive outcome (or rejection) into a decision. Never throws.
    function decide(outcome, question) {
      try {
        return G.live.classify(outcome, fixture, question);
      } catch (e) {
        return { kind: 'fallback', reason: 'error', message: LIVE_UNAVAILABLE };
      }
    }

    function request(question, context) {
      var pending;
      try {
        pending = G.live.fetchLive(fixture, question, context);
      } catch (e) {
        pending = Promise.reject({ kind: 'network' });
      }
      return Promise.resolve(pending).then(
        function (outcome) { return decide(outcome, question); },
        function (error) { return decide(error, question); }
      );
    }

    function finishPrepared(message) {
      notice = message || LIVE_UNAVAILABLE;
      state = advanceWithResult(state, runAnalysis(fixture), 'prepared');
      if (parts.start) parts.start.disabled = false;
      renderReady();
    }

    function finishLive(decision) {
      notice = null;
      state = advanceWithResult(state, { findings: decision.findings, log: decision.log }, 'live');
      if (parts.start) parts.start.disabled = false;
      renderReady();
    }

    // Phases advance on timers, but only up to the last one. The result
    // appears only when the response arrives.
    function startAnalysis() {
      clearTimers();
      epoch++;
      asking = false;
      var mine = epoch;
      highlight = null;
      paintPage();
      if (Array.isArray(fixture.posts)) getUnits(fixture).forEach(paintUnit);
      state = startLoading(reset(state));
      if (state.status !== 'loading') return;
      setHeaderState(false);
      var skip = skipLive();
      if (skip) {
        finishPrepared(skip.message);
        return;
      }
      parts.start.disabled = true;
      var reduced = prefersReducedMotion();
      renderLoadingPhase(0);
      if (reduced) {
        // No phase animation: one static loading state until the response.
        say('Analyzing the page. This can take up to a minute.');
      } else {
        say('Phase 1 of ' + PHASES.length + ': ' + PHASES[0].label + '.');
        schedule().slice(0, PHASES.length - 1).forEach(function (step) {
          timers.push(setTimeout(function () {
            if (mine !== epoch || state.status !== 'loading') return;
            state = advance(state, fixture);
            renderLoadingPhase(state.phaseIndex);
            say('Phase ' + (state.phaseIndex + 1) + ' of ' + PHASES.length + ': ' + PHASES[state.phaseIndex].label + '.');
          }, step.startMs + step.ms));
        });
      }
      request(null, '').then(function (decision) {
        // A newer run or another fixture took over: drop this response.
        if (mine !== epoch || state.status !== 'loading') return;
        clearTimers();
        if (decision.kind === 'live') finishLive(decision);
        else finishPrepared(decision.message);
      });
    }

    function commitTurn(next, text) {
      var added = next.turns[next.turns.length - 1];
      state = next;
      (added.quotes || []).forEach(function (q) {
        var entry = { quote: q.quote, claimedPage: q.page, label: q.label, result: 'verified' };
        if (added.source === 'live') entry.source = 'live';
        state.log = state.log.concat([entry]);
      });
      var wasOpen = !!(parts.log && parts.log.open);
      renderConversation(true);
      renderLog(wasOpen);
      var where = added.source === 'live' ? '' : ' ' + PREPARED_LABEL + '.';
      say((added.quotes && added.quotes.length
        ? 'Answer added to the conversation. Verification log updated.'
        : 'Answer added to the conversation: the available text does not answer that question.') + where);
    }

    function askQuestion(text) {
      if (!state || state.status !== 'ready' || asking) return;
      var asked = collapse(capQuestion(text));
      if (!asked) return;
      var mine = epoch;
      if (skipLive()) {
        commitTurn(ask(state, fixture, text), text);
        return;
      }
      asking = true;
      say('Asking about this page. This can take up to a minute.');
      request(asked, conversationContext(state.turns)).then(function (decision) {
        if (mine !== epoch || state.status !== 'ready') return;
        asking = false;
        if (decision.kind === 'live') {
          commitTurn(addTurn(state, text, { answer: decision.answer, quotes: decision.quotes }, 'live'), text);
        } else {
          commitTurn(ask(state, fixture, text), text);
        }
      });
    }

    function showPassage(id, quote) {
      var unit = findUnit(fixture, id);
      if (!unit) return;
      var range = locateQuote(unit.text, quote);
      if (!range) {
        say('The passage could not be located on ' + unit.label + '.');
        return;
      }
      var previous = highlight && highlight.id;
      highlight = { id: id, range: range };
      var mark;
      if (parts.thread) {
        if (previous !== undefined && previous !== null && previous !== id) {
          var prevUnit = findUnit(fixture, previous);
          if (prevUnit) paintUnit(prevUnit);
        }
        mark = paintUnit(unit);
      } else {
        currentPage = id;
        paintPage();
        mark = parts.texts[id].querySelector('.gb-highlight');
      }
      if (!mark) return;
      mark.scrollIntoView({ block: 'center', inline: 'nearest', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
      mark.focus({ preventScroll: true });
      say('Passage highlighted on ' + unit.label + '.');
    }

    // ---- Fixture selection ----

    function select(id, announce) {
      var chosen = null;
      fixtures.forEach(function (f) { if (f.id === id) chosen = f; });
      if (!chosen) return;
      clearTimers();
      epoch++;
      asking = false;
      notice = null;
      fixture = chosen;
      state = selectFixture(initialState(), chosen);
      highlight = null;
      parts = {};
      var buttons = selector.querySelectorAll('.gb-selector-option');
      Array.prototype.forEach.call(buttons, function (b) {
        b.setAttribute('aria-pressed', b.getAttribute('data-fixture') === id ? 'true' : 'false');
      });
      workspace.textContent = '';
      try {
        var units = getUnits(chosen);
        currentPage = units.length ? units[0].id : 1;
        var browser = buildBrowser();
        var dock = buildDock(buildPanel());
        workspace.append(browser, dock);
        // A new fixture always starts at the top-left of the replica.
        parts.viewport.scrollTop = 0;
        parts.viewport.scrollLeft = 0;
        paintPage();
        if (parts.thread) units.forEach(paintUnit);
        if (announce) say('Showing ' + chosen.title + '. Panel reset.');
      } catch (e) {
        workspace.textContent = '';
        workspace.append(make('p', 'gb-empty', FALLBACK_MESSAGE));
        say(FALLBACK_MESSAGE);
      }
    }

    fixtures.forEach(function (f) {
      var b = plainButton('gb-selector-option', selectorLabel(f), function () { select(f.id, true); });
      b.setAttribute('aria-pressed', 'false');
      b.setAttribute('data-fixture', f.id);
      selector.append(b);
    });
    select(fixtures[0].id, false);

    return {
      select: function (id) { select(id, true); },
      destroy: function () { clearTimers(); epoch++; asking = false; }
    };
  }

  G.simulator = {
    ABSTENTION: ABSTENTION,
    MAX_QUESTION_LENGTH: MAX_QUESTION_LENGTH,
    MAX_TOTAL_MS: MAX_TOTAL_MS,
    TOTAL_MS: TOTAL_MS,
    PHASES: PHASES.map(function (p) { return { id: p.id, label: p.label, ms: p.ms }; }),
    getUnits: getUnits,
    findUnit: findUnit,
    initialState: initialState,
    selectFixture: selectFixture,
    reset: reset,
    startLoading: startLoading,
    advance: advance,
    advanceWithResult: advanceWithResult,
    conversationContext: conversationContext,
    PREPARED_LABEL: PREPARED_LABEL,
    LIVE_LABEL: LIVE_LABEL,
    schedule: schedule,
    runAnalysis: runAnalysis,
    capQuestion: capQuestion,
    matchQuestion: matchQuestion,
    ask: ask,
    chrome: chrome,
    init: init
  };
})();
