/*
 * Gabriel landing page: Panel_Mirror renderer (classic script, no modules).
 *
 * This file mirrors, by hand, the structure, ids, classes, texts, order and
 * states of the real extension panel. It reads nothing from the extension at
 * runtime and imports nothing. The mirrored sources are:
 *   src/panel.html      markup, ids and ARIA wiring
 *   src/panel.js        behavior (loading dialog, carousels, conversation)
 *   src/sections.js     SECTION_DISPLAY, sectionFor, partitionFindings, carouselReducer
 *   src/panel.css       class names that the stylesheet relies on
 * If one of those changes, change the matching part here too.
 *
 * Every function takes plain data plus callbacks and returns a DOM node.
 * Text is always set with textContent; innerHTML is never used, so fixture
 * and visitor text cannot become markup. No console, storage or network use.
 *
 * Mirrored ids (one panel per page):
 *   source, analysis, analyze, info, friendly, friendly-text, analyze-anyway,
 *   loading, phase, phrase, status, results, empty-findings, carousels,
 *   carousel-<key>, label-<key>, count-<key>, more-<key>, position-<key>,
 *   position-text-<key>, prev-<key>, next-<key>, slide-<key>, carousel-live,
 *   chat, turns-region, turns, ask, question, send, pick, file
 *   where <key> is fallacies | biases | other, in that order.
 *
 * Mirrored classes: intro, muted, primary, composition, orbit, carousel,
 *   is-expanded, carousel-head, carousel-label, glyph, carousel-count,
 *   carousel-more, carousel-position, carousel-card, carousel-arrow, slide,
 *   expanded-scroll, card-head, cat, title, detail, empty-note, evidence,
 *   quote-link, suggestion, show-more, clamp, scrolls, sr-only.
 *
 * Hooks kept for js/simulator.js (not part of the real panel): the classes
 * gb-start (Start analysis button), gb-panel-title (title) and gb-ask-input
 * (question field).
 *
 * Site-only additions (not part of the mirrored extension panel) carry
 * data-site-addition="true" and are preceded by a comment node:
 *   renderVerificationLog   the verification log
 *   renderSourceLabel       "Prepared example, not a live analysis" / "Live analysis"
 */
(function () {
  'use strict';

  var G = (window.Gabriel = window.Gabriel || {});

  var PHRASES = ['Checking the wording', 'Looking for evidence', 'Reading in context'];
  var STAGES = [
    { id: 'extraction', label: 'Extraction' },
    { id: 'analysis', label: 'Analysis' },
    { id: 'verification', label: 'Verification' }
  ];
  var UPLOAD_MESSAGE = 'The simulator analyzes only the three simulated pages.';
  var SITE_COMMENT = ' site-only addition: not part of the mirrored extension panel ';

  /*
   * Pure carousel helpers. They mirror src/sections.js (SECTION_DISPLAY,
   * sectionFor, partitionFindings, carouselReducer) but are re-implemented
   * here because this is a classic script and cannot import ES modules.
   */
  var SECTION_DISPLAY = [
    { name: 'Fallacies', key: 'fallacies', label: 'Possible fallacies', emptyNote: 'Nothing flagged here' },
    { name: 'Biases', key: 'biases', label: 'Possible biases', emptyNote: 'Nothing flagged here' },
    { name: 'Other points', key: 'other', label: 'Other points', emptyNote: 'Nothing flagged here' }
  ];

  // Total: an absent or unknown category falls through to 'other'.
  function sectionKeyFor(category) {
    if (category === 'Possible bias' || category === 'Opinion' || category === 'Possible ragebait') return 'biases';
    if (category === 'Possible fallacy') return 'fallacies';
    return 'other';
  }

  function partitionFindings(findings) {
    var partition = { fallacies: [], biases: [], other: [] };
    var list = Array.isArray(findings) ? findings : [];
    list.forEach(function (f) {
      partition[sectionKeyFor(f && f.category)].push(f);
    });
    return partition;
  }

  // position is 1-based. Wraps in both directions. Returns 1 when length < 1.
  function carouselReducer(position, length, action) {
    if (!Number.isInteger(length) || length < 1) return 1;
    var current = Number.isInteger(position) && position >= 1 && position <= length ? position : 1;
    if (action === 'next') return current === length ? 1 : current + 1;
    if (action === 'previous') return current === 1 ? length : current - 1;
    return current;
  }

  // Same rule as collapsedText in src/sections.js: a rough line count.
  function isTruncated(text) {
    var lines = String(text).split(/\r\n|[\r\n]/).reduce(function (total, line) {
      return total + Math.max(1, Math.ceil(line.length / 40));
    }, 0);
    return lines > 3;
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function button(className, text, onClick) {
    var b = el('button', className, text);
    b.type = 'button';
    if (typeof onClick === 'function') b.addEventListener('click', onClick);
    return b;
  }

  function hasClass(node, name) {
    return (' ' + node.className + ' ').indexOf(' ' + name + ' ') !== -1;
  }

  function setClass(node, name, on) {
    var has = hasClass(node, name);
    if (on && !has) node.className = (node.className + ' ' + name).trim();
    if (!on && has) node.className = (' ' + node.className + ' ').replace(' ' + name + ' ', ' ').trim();
  }

  function siteComment() {
    return typeof document.createComment === 'function' ? document.createComment(SITE_COMMENT) : null;
  }

  // Marks a node as a site-only addition and puts the explanatory comment inside it first.
  function markSiteOnly(node) {
    node.setAttribute('data-site-addition', 'true');
    var comment = siteComment();
    if (comment) node.append(comment);
    return node;
  }

  // The logo is the extension's Gabriel PNG. The page already loads it for the
  // brand mark, so reuse that element's source instead of naming a path here.
  function logoAttributes(opts) {
    if (opts && opts.logoSrc) return { src: opts.logoSrc };
    try {
      var found = typeof document.querySelector === 'function' ? document.querySelector('.brand-mark-logo') : null;
      if (found && typeof found.getAttribute === 'function') {
        return { src: found.getAttribute('src') || '', srcset: found.getAttribute('srcset') || '' };
      }
    } catch (e) { /* no logo available */ }
    return { src: '' };
  }

  function logoImage(opts) {
    var img = el('img');
    var attrs = logoAttributes(opts);
    if (attrs.src) img.src = attrs.src;
    if (attrs.srcset) img.setAttribute('srcset', attrs.srcset);
    img.width = 84;
    img.height = 84;
    img.alt = 'Gabriel';
    return img;
  }

  var SVG_NS = 'http://www.w3.org/2000/svg';
  var GLYPH_PATHS = {
    fallacies: ['M8 14v-4M8 10L4 7M8 10l4-3M4 4V2M12 4V2'],
    biases: ['M8 14V4M5 14h6M3 7l10-3.5'],
    other: ['M8 7.5v3']
  };

  function svg(size, strokeWidth, paths, circle) {
    var node = document.createElementNS(SVG_NS, 'svg');
    node.setAttribute('width', size);
    node.setAttribute('height', size);
    node.setAttribute('viewBox', '0 0 ' + size + ' ' + size);
    node.setAttribute('fill', 'none');
    node.setAttribute('stroke', 'currentColor');
    node.setAttribute('stroke-width', strokeWidth);
    node.setAttribute('stroke-linecap', 'round');
    node.setAttribute('stroke-linejoin', 'round');
    node.setAttribute('aria-hidden', 'true');
    if (circle) {
      var c = document.createElementNS(SVG_NS, 'circle');
      c.setAttribute('cx', 8);
      c.setAttribute('cy', 8);
      c.setAttribute('r', 6);
      node.append(c);
    }
    paths.forEach(function (d) {
      var p = document.createElementNS(SVG_NS, 'path');
      p.setAttribute('d', d);
      node.append(p);
    });
    return node;
  }

  /* ------------------------------------------------------------------ */
  /* Header: .intro with #source, #analysis/#analyze, #info, #friendly   */
  /* ------------------------------------------------------------------ */

  var infoNode = null; // #info of the last rendered header; the upload area writes to it

  /*
   * opts: { title?, startDisabled?, onStart?, showStart?, info? }
   */
  function renderHeader(opts) {
    opts = opts || {};
    var intro = el('div', 'intro');
    var title = el('h1', 'gb-panel-title', opts.title || 'Need a hand?');
    title.id = 'source';
    title.setAttribute('aria-live', 'polite');
    intro.append(title);

    var form = el('form');
    form.id = 'analysis';
    form.hidden = opts.showStart === false;
    var start = el('button', 'primary gb-start', 'Start analysis');
    start.id = 'analyze';
    start.disabled = !!opts.startDisabled;
    start.addEventListener('click', function (event) {
      if (event && typeof event.preventDefault === 'function') event.preventDefault();
      if (typeof opts.onStart === 'function') opts.onStart();
    });
    form.addEventListener('submit', function (event) {
      if (event && typeof event.preventDefault === 'function') event.preventDefault();
    });
    form.append(start);
    intro.append(form);

    var info = el('p', 'muted', opts.info || '');
    info.id = 'info';
    info.setAttribute('role', 'status');
    infoNode = info;
    intro.append(info);

    // Kept hidden: the simulated pages never trigger a friendly comment.
    var friendly = el('div');
    friendly.id = 'friendly';
    friendly.hidden = true;
    var friendlyText = el('p');
    friendlyText.id = 'friendly-text';
    var anyway = el('button', '', 'Analyze this page anyway');
    anyway.id = 'analyze-anyway';
    anyway.type = 'button';
    friendly.append(friendlyText, anyway);
    intro.append(friendly);
    return intro;
  }

  /* Status line (#status), a role="status" region. */
  function renderStatus(text) {
    var p = el('p', '', text || '');
    p.id = 'status';
    p.setAttribute('role', 'status');
    return p;
  }

  /* ------------------------------------------------------------------ */
  /* Loading dialog: #loading > .composition > .orbit, #phase, #phrase   */
  /* ------------------------------------------------------------------ */

  /*
   * opts: { stage: 0|1|2|3 (index of the current stage; 3 = all done),
   *         phrase?: string, phraseIndex?: number, logoSrc? }
   * The dialog is open (non-modal) so it shows inside the mock panel.
   */
  function renderLoading(opts) {
    opts = opts || {};
    var stage = typeof opts.stage === 'number' ? opts.stage : 0;
    var phrase = opts.phrase || PHRASES[(opts.phraseIndex || 0) % PHRASES.length];
    var dialog = el('dialog');
    dialog.id = 'loading';
    dialog.setAttribute('aria-labelledby', 'phase');
    dialog.setAttribute('aria-describedby', 'phrase');
    dialog.setAttribute('open', '');
    var composition = el('div', 'composition');
    var orbit = el('div', 'orbit');
    orbit.append(logoImage(opts));
    var phase = el('p', '', stage < STAGES.length ? STAGES[stage].label : 'Done');
    phase.id = 'phase';
    phase.setAttribute('role', 'status');
    var phraseNode = el('p', '', phrase);
    phraseNode.id = 'phrase';
    composition.append(orbit, phase, phraseNode);
    dialog.append(composition);
    return dialog;
  }

  /* ------------------------------------------------------------------ */
  /* Evidence                                                            */
  /* ------------------------------------------------------------------ */

  /*
   * quote: { quote, label?, page?, match: 'unique'|'ambiguous', onShow? }
   * Only verified quotations are passed in; rejected ones never reach here.
   * The passage control exists only for a unique match.
   */
  function renderQuote(q) {
    var wrap = el('div', 'quote');
    wrap.append(el('blockquote', '', q.quote));
    var origin = q.label || (q.page !== undefined && q.page !== null ? 'Page ' + q.page : '');
    if (origin) wrap.append(el('small', '', origin));
    if (q.match === 'unique') {
      wrap.append(button('quote-link', 'Show passage on page', q.onShow));
    } else {
      wrap.append(el('small', 'muted ambiguous',
        'Ambiguous passage: this quote appears more than once, so Gabriel does not pick a place.'));
    }
    return wrap;
  }

  function evidenceDetails(quotes) {
    var details = el('details', 'evidence');
    details.append(el('summary', '', quotes.length === 1 ? 'View quote' : 'View quotes'));
    quotes.forEach(function (q) { details.append(renderQuote(q)); });
    return details;
  }

  /* ------------------------------------------------------------------ */
  /* Carousels: #results > #empty-findings, #carousels, #carousel-live   */
  /* ------------------------------------------------------------------ */

  function setShown(node, shown) {
    node.hidden = !shown;
    if (shown) {
      node.removeAttribute('aria-hidden');
      node.inert = false;
    } else {
      node.setAttribute('aria-hidden', 'true');
      node.inert = true;
    }
  }

  // finding: { category?, title, explanation, question?, origin?, quotes, onSuggest? }
  function findingCard(f) {
    var card = el('article');
    if (f.origin) card.append(el('small', 'card-origin', f.origin));
    var head = el('div', 'card-head');
    var h = el('h3');
    if (f.category) h.append(el('span', 'cat', f.category), ' \u00b7 ');
    h.append(el('span', 'title', f.title));
    head.append(h);
    card.append(head);
    card.append(el('p', 'detail', f.explanation));
    var quotes = f.quotes || [];
    if (quotes.length) card.append(evidenceDetails(quotes));
    if (f.question) {
      var s = button('suggestion', f.question, f.onSuggest);
      s.title = 'Use this question in the conversation';
      card.append(s);
    }
    return card;
  }

  // A Slide that becomes current is shown collapsed.
  function collapseCard(card) {
    card.querySelectorAll('.evidence').forEach(function (details) { details.open = false; });
  }

  // The slide gets a keyboard-reachable scroll region only while expanded and overflowing.
  function setSlideScroll(slide, on, label) {
    setClass(slide, 'expanded-scroll', on);
    if (on) {
      slide.tabIndex = 0;
      slide.setAttribute('role', 'region');
      slide.setAttribute('aria-label', label);
    } else {
      slide.removeAttribute('tabindex');
      slide.removeAttribute('role');
      slide.removeAttribute('aria-label');
    }
  }

  function refreshSlideScroll(slide, expanded, label) {
    var overflows = typeof slide.scrollHeight === 'number' && typeof slide.clientHeight === 'number' &&
      slide.scrollHeight > slide.clientHeight + 1;
    setSlideScroll(slide, !!expanded && overflows, label + ' finding details');
  }

  /*
   * opts: { findings: Array<finding>, positions?: {fallacies, biases, other},
   *         onChange?(state) } where state = { positions, expanded }.
   * Returns section#results. With no findings it shows #empty-findings and
   * hides #carousels and #carousel-live, as the extension does.
   */
  function renderCarousels(opts) {
    opts = opts || {};
    var findings = Array.isArray(opts.findings) ? opts.findings : [];
    var partition = partitionFindings(findings);
    var positions = { fallacies: 1, biases: 1, other: 1 };
    var expanded = null; // key of the one expanded carousel, or null
    var parts = {};

    var results = el('section');
    results.id = 'results';
    var empty = el('p', '', 'Gabriel found no concrete points to flag in this text.');
    empty.id = 'empty-findings';
    empty.hidden = findings.length > 0;
    var carousels = el('div');
    carousels.id = 'carousels';
    carousels.hidden = findings.length === 0;
    var live = el('div', 'sr-only');
    live.id = 'carousel-live';
    live.setAttribute('role', 'status');
    live.setAttribute('aria-live', 'polite');
    live.setAttribute('aria-atomic', 'true');
    live.hidden = findings.length === 0;

    function change() {
      if (typeof opts.onChange === 'function') {
        opts.onChange({
          positions: { fallacies: positions.fallacies, biases: positions.biases, other: positions.other },
          expanded: expanded
        });
      }
    }

    function showSlides(display, announce) {
      var key = display.key;
      var p = parts[key];
      var total = partition[key].length;
      p.cards.forEach(function (card, i) {
        var current = i + 1 === positions[key];
        setShown(card, current);
        if (current) {
          collapseCard(card);
          setSlideScroll(p.slide, false, '');
        }
      });
      p.position.textContent = total ? positions[key] + ' / ' + total : '';
      p.positionText.textContent = total ? 'Finding ' + positions[key] + ' of ' + total : '';
      p.prev.disabled = p.next.disabled = total < 2;
      if (announce && total) live.textContent = display.label + ': Finding ' + positions[key] + ' of ' + total;
    }

    // At most one carousel is expanded; the others are inert and aria-hidden meanwhile.
    function syncExpanded() {
      SECTION_DISPLAY.forEach(function (d) {
        var p = parts[d.key];
        var on = expanded === d.key;
        setClass(p.section, 'is-expanded', on);
        p.more.setAttribute('aria-expanded', on ? 'true' : 'false');
        p.more.textContent = on ? 'Show less' : 'Show more';
        if (expanded && !on) {
          p.section.inert = true;
          p.section.setAttribute('aria-hidden', 'true');
        } else {
          p.section.inert = false;
          p.section.removeAttribute('aria-hidden');
        }
        refreshSlideScroll(p.slide, on, d.label);
      });
    }

    function setExpanded(key, on) {
      expanded = on ? key : (expanded === key ? null : expanded);
      syncExpanded();
      change();
    }

    function move(display, action) {
      var key = display.key;
      var total = partition[key].length;
      if (total < 2) return;
      // Moving always returns the carousel to the collapsed state first.
      if (expanded === key) { expanded = null; syncExpanded(); }
      positions[key] = carouselReducer(positions[key], total, action);
      showSlides(display, true);
      change();
    }

    SECTION_DISPLAY.forEach(function (d) {
      var key = d.key;
      var total = partition[key].length;
      var stored = opts.positions && opts.positions[key];
      positions[key] = total ? carouselReducer(Number.isInteger(stored) ? stored : 1, total, 'stay') : 1;

      var section = el('section', 'carousel');
      section.id = 'carousel-' + key;
      section.setAttribute('role', 'group');
      section.setAttribute('aria-roledescription', 'carousel');
      section.setAttribute('aria-labelledby', 'label-' + key);
      section.setAttribute('aria-describedby', 'position-text-' + key);

      var head = el('div', 'carousel-head');
      var heading = el('h2', 'carousel-label');
      heading.id = 'label-' + key;
      var glyph = svg(16, 1.5, GLYPH_PATHS[key], key === 'other');
      glyph.setAttribute('class', 'glyph');
      var count = el('span', 'carousel-count', total);
      count.id = 'count-' + key;
      heading.append(glyph, el('span', '', d.label), count);
      var more = el('button', 'carousel-more', 'Show more');
      more.id = 'more-' + key;
      more.type = 'button';
      more.setAttribute('aria-expanded', 'false');
      more.setAttribute('aria-controls', 'slide-' + key);
      more.hidden = total === 0;
      more.addEventListener('click', function () { setExpanded(key, expanded !== key); });
      var position = el('span', 'carousel-position');
      position.id = 'position-' + key;
      position.setAttribute('aria-hidden', 'true');
      var positionText = el('span', 'sr-only');
      positionText.id = 'position-text-' + key;
      head.append(heading, more, position, positionText);

      function arrow(id, action, text, pathData) {
        var a = el('button', 'carousel-arrow');
        a.id = id + '-' + key;
        a.type = 'button';
        a.setAttribute('aria-label', text + ' finding in ' + d.label);
        a.append(svg(20, 2, [pathData], false));
        a.addEventListener('click', function () { move(d, action); });
        a.addEventListener('keydown', function (event) {
          if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
          event.preventDefault();
          move(d, event.key === 'ArrowRight' ? 'next' : 'previous');
        });
        return a;
      }
      var prev = arrow('prev', 'previous', 'Previous', 'M12.5 4.5L7 10l5.5 5.5');
      var next = arrow('next', 'next', 'Next', 'M7.5 4.5L13 10l-5.5 5.5');
      prev.disabled = next.disabled = true;

      var slide = el('div', 'slide');
      slide.id = 'slide-' + key;
      var cards = [];
      if (total === 0) {
        slide.append(el('p', 'empty-note', d.emptyNote));
      } else {
        partition[key].forEach(function (f) {
          var card = findingCard(f);
          cards.push(card);
          slide.append(card);
        });
      }
      var cardBox = el('div', 'carousel-card');
      cardBox.append(prev, slide, next);
      section.append(head, cardBox);
      section.addEventListener('keydown', function (event) {
        if (event.key !== 'Escape' || expanded !== key) return;
        event.preventDefault();
        setExpanded(key, false);
        more.focus();
      });
      // toggle does not bubble, so listen in the capture phase.
      slide.addEventListener('toggle', function () { refreshSlideScroll(slide, expanded === key, d.label); }, true);
      parts[key] = { section: section, more: more, slide: slide, position: position,
        positionText: positionText, prev: prev, next: next, cards: cards };
      carousels.append(section);
    });

    SECTION_DISPLAY.forEach(function (d) { showSlides(d, false); });
    syncExpanded();
    results.append(empty, carousels, live);
    return results;
  }

  // Collapses every carousel under node (test/helper); returns node.
  function collapseAll(node) {
    if (!node || typeof node.querySelectorAll !== 'function') return node;
    node.querySelectorAll('.carousel-more').forEach(function (b) {
      if (b.getAttribute('aria-expanded') === 'true' && typeof b.click === 'function') b.click();
    });
    return node;
  }

  /* ------------------------------------------------------------------ */
  /* Conversation: #chat > #turns-region > #turns, form#ask              */
  /* ------------------------------------------------------------------ */

  var detailCount = 0;

  // Show more for a long answer. The text is never changed; CSS clamps it.
  function addShowMore(paragraph) {
    paragraph.id = 'detail-' + (++detailCount);
    setClass(paragraph, 'clamp', true);
    var more = el('button', 'show-more', 'Show more');
    more.type = 'button';
    more.setAttribute('aria-expanded', 'false');
    more.setAttribute('aria-controls', paragraph.id);
    more.hidden = !isTruncated(paragraph.textContent);
    more.addEventListener('click', function () {
      var expand = more.getAttribute('aria-expanded') !== 'true';
      setClass(paragraph, 'clamp', !expand);
      more.setAttribute('aria-expanded', expand ? 'true' : 'false');
      more.textContent = expand ? 'Show less' : 'Show more';
    });
    return more;
  }

  // turn: { question, answer, quotes?: Array<quote> }
  function turnCard(t) {
    var card = el('article');
    var body = el('p', '', t.answer);
    card.append(el('h3', '', t.question), body, addShowMore(body));
    if (t.quotes && t.quotes.length) card.append(evidenceDetails(t.quotes));
    return card;
  }

  /*
   * opts: { turns: Array<{ question, answer, quotes?: Array<quote> }>,
   *         value?, disabled?, onAsk(text), onInput?(text) }
   */
  function renderConversation(opts) {
    opts = opts || {};
    var turnList = opts.turns || [];
    var chat = el('section');
    chat.id = 'chat';
    chat.append(el('h2', '', 'Conversation'));

    var region = el('div', turnList.length >= 1 ? 'scrolls' : '');
    region.id = 'turns-region';
    region.setAttribute('role', 'region');
    region.setAttribute('aria-label', 'Conversation');
    region.tabIndex = 0;
    var turns = el('div');
    turns.id = 'turns';
    turnList.forEach(function (t) { turns.append(turnCard(t)); });
    region.append(turns);
    chat.append(region);

    var form = el('form');
    form.id = 'ask';
    var label = el('label', '', 'Your question');
    label.htmlFor = 'question';
    var area = el('textarea', 'gb-ask-input');
    area.id = 'question';
    area.rows = 2;
    area.setAttribute('maxlength', '1200');
    area.maxLength = 1200;
    area.placeholder = 'What would you like to check?';
    area.required = true;
    area.value = opts.value || '';
    var ask = el('button', 'primary', 'Ask');
    ask.id = 'send';
    var sync = function () { ask.disabled = !!opts.disabled || !area.value.trim(); };
    area.addEventListener('input', function () {
      sync();
      if (typeof opts.onInput === 'function') opts.onInput(area.value);
    });
    sync();
    form.addEventListener('submit', function (event) {
      if (event && typeof event.preventDefault === 'function') event.preventDefault();
      var text = area.value.trim();
      if (text && typeof opts.onAsk === 'function') opts.onAsk(text);
    });
    form.append(label, area, ask);
    chat.append(form);
    return chat;
  }

  /* ------------------------------------------------------------------ */
  /* Upload area: footer > label#pick > input#file (non-functional)      */
  /* ------------------------------------------------------------------ */

  /*
   * The control looks like the extension's but never opens a file picker and
   * never reads a file. Activating it explains this in #info.
   */
  function renderUpload() {
    var footer = el('footer');
    var pick = el('label');
    pick.id = 'pick';
    pick.append('Upload a file ', el('span', '', '\u00b7 PDF, DOCX, Markdown or TXT'));
    var input = el('input', 'sr-only');
    input.id = 'file';
    input.type = 'file';
    input.setAttribute('accept', '.pdf,.docx,.md,.markdown,.txt');
    var explain = function () {
      if (infoNode) infoNode.textContent = UPLOAD_MESSAGE;
    };
    input.addEventListener('click', function (event) {
      if (event && typeof event.preventDefault === 'function') event.preventDefault();
      explain();
    });
    input.addEventListener('change', function () {
      input.value = '';
      explain();
    });
    pick.append(input);
    footer.append(pick);
    return footer;
  }

  /* ------------------------------------------------------------------ */
  /* Site-only additions                                                 */
  /* ------------------------------------------------------------------ */

  /*
   * opts: { entries: Array<{ quote, label?, page?, result: 'verified'|'rejected', reason? }>,
   *         open? }
   * Result is shown as text ("Verified" / "Rejected"), not by color alone.
   */
  function renderVerificationLog(opts) {
    opts = opts || {};
    var details = markSiteOnly(el('details', 'gb-log'));
    details.open = !!opts.open;
    details.append(el('summary', '', 'Verification log'));
    var list = el('ol', 'gb-log-list');
    var entries = opts.entries || [];
    if (!entries.length) list.append(el('li', 'gb-empty', 'No quotations have been checked yet.'));
    entries.forEach(function (e) {
      var ok = e.result === 'verified';
      var item = el('li', 'gb-log-entry ' + (ok ? 'gb-log-verified' : 'gb-log-rejected'));
      item.setAttribute('data-gb-state', ok ? 'verified' : 'rejected');
      var origin = e.label || (e.page !== undefined && e.page !== null ? 'Page ' + e.page : '');
      item.append(el('strong', 'gb-log-result', (ok ? 'Verified' : 'Rejected') + (origin ? ' \u00b7 ' + origin : '')));
      item.append(el('blockquote', 'gb-log-quote', e.quote));
      if (!ok && e.reason) item.append(el('small', 'gb-log-reason', 'Reason: ' + e.reason));
      list.append(item);
    });
    details.append(list);
    return details;
  }

  /*
   * Labels where an analysis came from. source: 'live' or 'prepared'.
   * notice (optional) explains why a prepared example is shown.
   */
  function renderSourceLabel(source, notice) {
    var box = markSiteOnly(el('div', 'gb-source'));
    box.setAttribute('data-source', source === 'live' ? 'live' : 'prepared');
    if (source === 'live') {
      box.append(el('p', 'gb-source-label', 'Live analysis'));
    } else {
      if (notice) box.append(el('p', 'gb-notice', notice));
      box.append(el('p', 'gb-source-label', 'Prepared example, not a live analysis'));
    }
    return box;
  }

  G.panel = {
    PHRASES: PHRASES.slice(),
    STAGES: STAGES.map(function (s) { return { id: s.id, label: s.label }; }),
    SECTION_DISPLAY: SECTION_DISPLAY.map(function (s) {
      return { name: s.name, key: s.key, label: s.label, emptyNote: s.emptyNote };
    }),
    UPLOAD_MESSAGE: UPLOAD_MESSAGE,
    sectionKeyFor: sectionKeyFor,
    partitionFindings: partitionFindings,
    carouselReducer: carouselReducer,
    renderHeader: renderHeader,
    renderStatus: renderStatus,
    renderLoading: renderLoading,
    renderQuote: renderQuote,
    renderCarousels: renderCarousels,
    collapseAll: collapseAll,
    renderConversation: renderConversation,
    renderUpload: renderUpload,
    renderVerificationLog: renderVerificationLog,
    renderSourceLabel: renderSourceLabel
  };
})();
