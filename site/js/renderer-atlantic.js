/*
 * Gabriel landing page: Atlantic Site_Renderer.
 * A styled replica of a podcast article page. Fictional content, not affiliated
 * with The Atlantic. Classic script; registers window.Gabriel.renderers.atlantic.
 *
 * fixture.meta keys read (all optional, with fallbacks):
 *   section      section label above the headline        (default 'Podcasts')
 *   headline     display headline                        (default fixture.title)
 *   dek          one-sentence summary under the headline (omitted if missing)
 *   byline       author line                             (omitted if missing)
 *   dateLine     publication date                        (omitted if missing)
 *   listenLabel  text beside the play button             (default 'Listen')
 *
 * Returns { node, texts, pager }. Every page of a paginated fixture shares the
 * same single body element: texts[1] === texts[2]. The simulator paints text
 * into that element, so it holds nothing else.
 * Uses textContent and createElementNS only; never innerHTML.
 */
(function () {
  'use strict';
  var G = (window.Gabriel = window.Gabriel || {});
  G.renderers = G.renderers || {};

  var SVG_NS = 'http://www.w3.org/2000/svg';
  var NAV = ['Politics', 'Ideas', 'Culture', 'Podcasts', 'Technology', 'Health', 'Science'];

  function svg(tag, attrs) {
    var n = document.createElementNS(SVG_NS, tag);
    for (var k in attrs) {
      if (Object.prototype.hasOwnProperty.call(attrs, k)) n.setAttribute(k, attrs[k]);
    }
    return n;
  }

  function str(v, fallback) {
    return typeof v === 'string' && v.trim() ? v : fallback;
  }

  function heroGraphic() {
    var s = svg('svg', {
      viewBox: '0 0 640 260',
      preserveAspectRatio: 'xMidYMid slice',
      class: 'gba-hero-svg',
      'aria-hidden': 'true',
      focusable: 'false'
    });
    s.append(svg('rect', { width: '640', height: '260', fill: '#1d2b3a' }));
    s.append(svg('circle', { cx: '470', cy: '70', r: '120', fill: '#c9a46a', opacity: '0.85' }));
    s.append(svg('path', { d: 'M0 190 C120 140 220 220 340 180 S560 130 640 170 V260 H0 Z', fill: '#2f4256' }));
    s.append(svg('path', { d: 'M0 225 C140 190 260 250 400 215 S580 190 640 215 V260 H0 Z', fill: '#101a25' }));
    s.append(svg('rect', { x: '96', y: '60', width: '14', height: '110', fill: '#e7dcc6', opacity: '0.7' }));
    s.append(svg('rect', { x: '122', y: '86', width: '14', height: '84', fill: '#e7dcc6', opacity: '0.5' }));
    s.append(svg('rect', { x: '148', y: '48', width: '14', height: '122', fill: '#e7dcc6', opacity: '0.6' }));
    return s;
  }

  function playIcon() {
    var s = svg('svg', {
      viewBox: '0 0 44 44',
      class: 'gba-play-svg',
      'aria-hidden': 'true',
      focusable: 'false'
    });
    s.append(svg('circle', { cx: '22', cy: '22', r: '21', fill: '#111', stroke: '#111', 'stroke-width': '1' }));
    s.append(svg('path', { d: 'M17 12 L33 22 L17 32 Z', fill: '#fff' }));
    return s;
  }

  var SIDEBAR = [
    ['Ideas', 'Why quiet rooms are getting harder to find'],
    ['Technology', 'The small decisions hiding inside a long agreement'],
    ['Culture', 'What a podcast host owes the people she interviews'],
    ['Health', 'A gentler way to read the fine print on your care'],
    ['Science', 'How researchers decide which numbers to trust']
  ];
  var FOOTER = [
    ['Sections', ['Politics', 'Ideas', 'Culture', 'Technology', 'Health', 'Science']],
    ['Listen', ['All podcasts', 'New episodes', 'Audio archive', 'Transcripts']],
    ['Company', ['About this replica', 'Careers', 'Press room', 'Contact']],
    ['Support', ['Help center', 'Accessibility', 'Gift a membership', 'Newsletters']]
  ];

  // Fallbacks keep the renderer usable when helpers.chrome is not supplied.
  var FALLBACK_CHROME = {
    inert: function (el) { return el; },
    icon: function () { return svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false' }); }
  };

  function render(fixture, helpers) {
    var make = helpers.make;
    var chrome = helpers.chrome || FALLBACK_CHROME;
    var meta = (fixture && fixture.meta) || {};
    var title = str(fixture && fixture.title, '');

    function ctl(cls, text) {
      return chrome.inert(make('button', cls, text));
    }
    function iconCtl(cls, icon, label, text) {
      var b = ctl(cls);
      b.setAttribute('aria-label', label);
      b.append(chrome.icon(icon));
      if (text) b.append(make('span', 'gba-ctl-text', text));
      return b;
    }

    var page = make('div', 'gba-page');

    // Utility bar: search, sign in, subscribe
    var utility = make('div', 'gba-utility');
    var utilLeft = make('div', 'gba-utility-left');
    utilLeft.append(iconCtl('gba-util-btn gba-util-menu', 'menu', 'Open the menu', 'Menu'));
    utilLeft.append(iconCtl('gba-util-btn gba-util-search', 'search', 'Search the site', 'Search'));
    var utilRight = make('div', 'gba-utility-right');
    utilRight.append(ctl('gba-util-btn gba-util-signin', 'Sign in'));
    utilRight.append(ctl('gba-subscribe', 'Subscribe'));
    utility.append(utilLeft, make('span', 'gba-utility-note', 'Fictional replica for a demo'), utilRight);
    page.append(utility);

    // Masthead
    var masthead = make('header', 'gba-masthead');
    masthead.append(make('div', 'gba-wordmark', 'The Atlantic'));
    var nav = make('nav', 'gba-nav');
    nav.setAttribute('aria-label', 'Sections');
    var section = str(meta.section, 'Podcasts');
    NAV.forEach(function (label) {
      var current = label === 'Podcasts';
      var item = ctl('gba-nav-item' + (current ? ' gba-nav-current' : ''), label);
      if (current) item.setAttribute('aria-current', 'page');
      nav.append(item);
    });
    masthead.append(nav);
    page.append(masthead);

    // Two-column layout: article column + related reading
    var layout = make('div', 'gba-layout');
    var article = make('article', 'gba-article');
    var head = make('div', 'gba-head');
    head.append(make('div', 'gba-section', section));
    head.append(make('h3', 'gba-headline', str(meta.headline, title)));
    if (str(meta.dek, '')) head.append(make('p', 'gba-dek', meta.dek));
    var byline = str(meta.byline, '');
    var dateLine = str(meta.dateLine, '');
    if (byline || dateLine) {
      var by = make('div', 'gba-byline');
      if (byline) by.append(make('span', 'gba-author', byline));
      if (dateLine) by.append(make('span', 'gba-date', dateLine));
      by.append(iconCtl('gba-share', 'share', 'Share this episode', 'Share'));
      by.append(iconCtl('gba-save', 'bookmark', 'Save for later', 'Save'));
      head.append(by);
    }
    article.append(head);

    var hero = make('div', 'gba-hero');
    hero.append(heroGraphic());
    article.append(hero);

    var listen = make('div', 'gba-listen');
    var play = make('span', 'gba-play');
    play.append(playIcon());
    listen.append(play);
    var info = make('div', 'gba-listen-info');
    info.append(make('span', 'gba-listen-label', str(meta.listenLabel, 'Listen')));
    var bar = make('span', 'gba-progress');
    bar.append(make('span', 'gba-progress-fill'));
    info.append(bar);
    listen.append(info);
    article.append(listen);

    // Body, shared by every page (the only registered text container)
    var body = make('div', 'gba-body');
    var texts = {};
    var units = helpers.getUnits ? helpers.getUnits(fixture) : [];
    if (!units || !units.length) {
      units = (fixture && fixture.pages ? fixture.pages : []).map(function (p) {
        return { id: p.page };
      });
    }
    units.forEach(function (u) {
      texts[u.id] = body;
    });
    article.append(body);

    var pagerWrap = make('div', 'gba-pager');
    var prev = make('button', 'gba-pager-btn gba-pager-prev', 'Previous');
    var next = make('button', 'gba-pager-btn gba-pager-next', 'Continue reading');
    prev.type = 'button';
    next.type = 'button';
    var status = make('span', 'gba-pager-status');
    pagerWrap.append(prev, status, next);
    article.append(pagerWrap);
    layout.append(article);

    var sidebar = make('aside', 'gba-sidebar');
    sidebar.setAttribute('aria-label', 'Related reading');
    sidebar.append(make('h4', 'gba-sidebar-title', 'Related reading'));
    var list = make('ul', 'gba-sidebar-list');
    SIDEBAR.forEach(function (row) {
      var li = make('li', 'gba-sidebar-item');
      li.append(make('span', 'gba-sidebar-kicker', row[0]));
      li.append(ctl('gba-sidebar-link', row[1]));
      list.append(li);
    });
    sidebar.append(list);
    var promo = make('div', 'gba-sidebar-promo');
    promo.append(make('div', 'gba-sidebar-promo-title', 'Get the weekly audio digest'));
    promo.append(make('p', 'gba-sidebar-promo-text', 'One short email with the episodes worth your commute.'));
    promo.append(ctl('gba-sidebar-promo-btn', 'Sign me up'));
    sidebar.append(promo);
    layout.append(sidebar);
    page.append(layout);

    // Consent banner (sticks above the player) and sticky player bar
    var consent = make('div', 'gba-consent');
    consent.append(make('p', 'gba-consent-text', 'This demo page remembers nothing about you. A real site would ask here whether it may use cookies.'));
    var consentBtns = make('div', 'gba-consent-actions');
    consentBtns.append(ctl('gba-consent-btn', 'Manage choices'));
    consentBtns.append(ctl('gba-consent-btn gba-consent-accept', 'Accept'));
    consent.append(consentBtns);
    page.append(consent);

    var player = make('div', 'gba-player');
    var pBtn = ctl('gba-player-play');
    pBtn.setAttribute('aria-label', 'Play');
    pBtn.append(chrome.icon('play'));
    player.append(pBtn);
    var pInfo = make('div', 'gba-player-info');
    pInfo.append(make('span', 'gba-player-title', str(meta.headline, title)));
    var scrub = make('span', 'gba-player-scrub');
    scrub.append(make('span', 'gba-player-scrub-fill'));
    pInfo.append(scrub);
    player.append(pInfo);
    player.append(make('span', 'gba-player-time', '0:00 / 38:12'));
    player.append(iconCtl('gba-player-share', 'share', 'Share'));
    page.append(player);

    // Footer link columns
    var footer = make('footer', 'gba-footer');
    var cols = make('div', 'gba-footer-cols');
    FOOTER.forEach(function (col) {
      var c = make('div', 'gba-footer-col');
      c.append(make('div', 'gba-footer-head', col[0]));
      col[1].forEach(function (label) { c.append(ctl('gba-footer-link', label)); });
      cols.append(c);
    });
    footer.append(make('div', 'gba-footer-brand', 'The Atlantic'));
    footer.append(cols);
    footer.append(make('div', 'gba-footer-legal', 'A fictional replica built for a product demo. Not affiliated with any publisher.'));
    page.append(footer);

    return { node: page, texts: texts, pager: { prev: prev, next: next, status: status } };
  }

  G.renderers.atlantic = { render: render };
})();
