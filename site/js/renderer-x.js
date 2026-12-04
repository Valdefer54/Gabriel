/*
 * Gabriel landing page: X_Renderer.
 * Styled replica of a post detail page (light theme). Decorative only: no
 * logo path is copied, no image is loaded, nothing in the replica is
 * interactive.
 *
 * Reads from the fixture:
 *   fixture.meta.displayName, handle, timestamp (all optional)
 *   fixture.meta.counts = { replies, reposts, likes, views } (numbers or
 *     strings, all optional; a missing count is omitted)
 *   fixture.posts[] = { index, author: 'Name (@handle)', text }
 * Post index 1 is the main post; later posts render as replies.
 *
 * Contract: G.renderers.x.render(fixture, helpers) returns
 *   { node, texts, pager }
 * texts[post.index] is an element holding only that post's exact text
 * (white-space: pre-wrap) so the simulator can paint highlights in it.
 * pager is undefined (a thread has no pagination).
 * helpers = { make, plainButton, getUnits, gotoPage, chrome }. make and chrome (inert, icon) are used.
 * No innerHTML anywhere.
 */
(function () {
  'use strict';
  var G = (window.Gabriel = window.Gabriel || {});
  G.renderers = G.renderers || {};

  var SVG_NS = 'http://www.w3.org/2000/svg';

  var ICONS = {
    back: ['M20 11H7.4l5.3-5.3-1.4-1.4L3.6 12l7.7 7.7 1.4-1.4L7.4 13H20z'],
    reply: ['M4 5h16v11H11l-5 4v-4H4z'],
    repost: ['M4 8h12V5l5 4-5 4v-3H6v4H4z', 'M20 16H8v3l-5-4 5-4v3h10v-4h2z'],
    like: ['M12 20S4 14.6 4 9.2A4.2 4.2 0 0 1 12 7.4 4.2 4.2 0 0 1 20 9.2C20 14.6 12 20 12 20z'],
    share: ['M12 3v11', 'M7 8l5-5 5 5', 'M5 13v6h14v-6']
  };
  // Outline icons use strokes; the back arrow is filled.
  var FILLED = { back: true };

  function svgIcon(name, size) {
    var svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', String(size || 18));
    svg.setAttribute('height', String(size || 18));
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    svg.setAttribute('class', 'gbx-icon gbx-icon-' + name);
    ICONS[name].forEach(function (d) {
      var p = document.createElementNS(SVG_NS, 'path');
      p.setAttribute('d', d);
      if (FILLED[name]) {
        p.setAttribute('fill', 'currentColor');
      } else {
        p.setAttribute('fill', 'none');
        p.setAttribute('stroke', 'currentColor');
        p.setAttribute('stroke-width', '1.8');
        p.setAttribute('stroke-linecap', 'round');
        p.setAttribute('stroke-linejoin', 'round');
      }
      svg.appendChild(p);
    });
    return svg;
  }

  // A simple stylized X, two crossing strokes. Not the real logo geometry.
  function wordmark() {
    var svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '22');
    svg.setAttribute('height', '22');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    svg.setAttribute('class', 'gbx-wordmark-glyph');
    ['M5 5l14 14', 'M19 5L5 19'].forEach(function (d) {
      var p = document.createElementNS(SVG_NS, 'path');
      p.setAttribute('d', d);
      p.setAttribute('fill', 'none');
      p.setAttribute('stroke', 'currentColor');
      p.setAttribute('stroke-width', '2.6');
      p.setAttribute('stroke-linecap', 'round');
      svg.appendChild(p);
    });
    return svg;
  }

  function initials(name) {
    var words = String(name || '').replace(/[^\w\s]/g, ' ').split(/\s+/).filter(Boolean);
    if (!words.length) return '?';
    var first = words[0].charAt(0);
    var last = words.length > 1 ? words[words.length - 1].charAt(0) : '';
    return (first + last).toUpperCase();
  }

  // 'Name (@handle)' -> { name, handle }
  function parseAuthor(author) {
    var s = String(author || '');
    var m = /^(.*?)\s*\((@[^)]+)\)\s*$/.exec(s);
    if (m) return { name: m[1] || m[2], handle: m[2] };
    return { name: s, handle: '' };
  }

  function formatCount(v) {
    if (v === undefined || v === null || v === '') return '';
    if (typeof v !== 'number') return String(v);
    if (v >= 1000000) return (Math.round(v / 100000) / 10) + 'M';
    if (v >= 10000) return Math.round(v / 1000) + 'K';
    if (v >= 1000) return (Math.round(v / 100) / 10) + 'K';
    return String(v);
  }

  function append(parent, children) {
    children.forEach(function (c) { if (c) parent.appendChild(c); });
    return parent;
  }

  function avatar(make, name, className) {
    return make('span', 'gbx-avatar ' + (className || ''), initials(name));
  }

  function iconSpan(make, name, count) {
    var s = make('span', 'gbx-action');
    s.setAttribute('aria-hidden', 'true');
    s.appendChild(svgIcon(name, 18));
    if (count) s.appendChild(make('span', 'gbx-action-count', count));
    return s;
  }

  // Without helpers.chrome (unit tests), controls stay plain and icons come
  // from the local path table or an empty svg.
  function emptySvg() {
    var svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    return svg;
  }
  var FALLBACK_CHROME = {
    inert: function (el) { return el; },
    icon: function (name) { return ICONS[name] ? svgIcon(name, 24) : emptySvg(); }
  };
  var RAIL_ITEMS = [
    ['home', 'Home', true],
    ['search', 'Search', false],
    ['bell', 'Notifications', false],
    ['mail', 'Messages', false],
    ['user', 'Profile', false]
  ];
  var TRENDS = [
    ['Transit \u00B7 Trending', 'Paper map versus app', '12.4K posts'],
    ['Local news \u00B7 Live', 'Council budget hearing', '3,208 posts'],
    ['Technology \u00B7 Trending', 'Slow software, big invoices', '8,915 posts'],
    ['Commuting \u00B7 Trending', 'Rush hour reroutes', '1,742 posts']
  ];
  var FOOTER_LINKS = ['Terms of Service', 'Privacy Policy', 'Cookie Policy', 'Accessibility', 'Ads info', 'More'];
  function render(fixture, helpers) {
    var make = helpers.make;
    var chrome = helpers.chrome || FALLBACK_CHROME;
    var meta = fixture.meta || {};
    var counts = meta.counts || {};
    var posts = fixture.posts || [];
    var texts = {};
    function ctl(tag, cls, label) {
      var el = chrome.inert(make(tag, cls));
      if (label) el.setAttribute('aria-label', label);
      return el;
    }
    function chromeIcon(name) {
      var svg = chrome.icon(name);
      svg.setAttribute('width', '24');
      svg.setAttribute('height', '24');
      return svg;
    }
    var page = make('div', 'gbx-page');
    var shell = make('div', 'gbx-shell');
    page.appendChild(shell);
    // Left rail
    var rail = make('header', 'gbx-rail');
    var wm = make('span', 'gbx-wordmark');
    wm.setAttribute('aria-hidden', 'true');
    wm.appendChild(wordmark());
    rail.appendChild(wm);
    var nav = make('nav', 'gbx-rail-nav');
    nav.setAttribute('aria-label', 'Primary');
    RAIL_ITEMS.forEach(function (item) {
      var b = ctl('button', 'gbx-rail-item' + (item[2] ? ' gbx-rail-active' : ''), item[1]);
      b.appendChild(chromeIcon(item[0]));
      b.appendChild(make('span', 'gbx-rail-label', item[1]));
      nav.appendChild(b);
    });
    rail.appendChild(nav);
    var postBtn = ctl('button', 'gbx-rail-post', 'Post');
    postBtn.appendChild(make('span', 'gbx-rail-post-label', 'Post'));
    var postPlus = chromeIcon('plus');
    postPlus.setAttribute('class', 'gbx-rail-post-icon');
    postBtn.appendChild(postPlus);
    rail.appendChild(postBtn);
    var account = ctl('button', 'gbx-account', 'Account menu');
    account.appendChild(avatar(make, 'You', 'gbx-avatar-sm'));
    var accWho = make('span', 'gbx-account-who');
    accWho.appendChild(make('span', 'gbx-name', 'Your Name'));
    accWho.appendChild(make('span', 'gbx-handle', '@your_handle'));
    account.appendChild(accWho);
    rail.appendChild(account);
    shell.appendChild(rail);
    var column = make('main', 'gbx-column gbx-timeline');
    shell.appendChild(column);
    // Top bar
    var bar = make('div', 'gbx-topbar');
    var back = make('span', 'gbx-back');
    back.setAttribute('aria-hidden', 'true');
    back.appendChild(svgIcon('back', 20));
    append(bar, [back, make('span', 'gbx-topbar-title', 'Post')]);
    column.appendChild(bar);
    // Main post
    var main = posts[0];
    var mainAuthor = parseAuthor(main && main.author);
    var displayName = meta.displayName || mainAuthor.name;
    var handle = meta.handle || mainAuthor.handle;

    var card = make('article', 'gbx-post');
    var head = make('div', 'gbx-post-head');
    var who = make('div', 'gbx-who');
    append(who, [
      make('span', 'gbx-name', displayName),
      make('span', 'gbx-handle', handle)
    ]);
    append(head, [avatar(make, displayName, 'gbx-avatar-lg'), who]);
    card.appendChild(head);

    var mainText = make('div', 'gbx-text gbx-text-main', main ? main.text : '');
    card.appendChild(mainText);
    if (main) texts[main.index] = mainText;

    var metaLine = make('p', 'gbx-metaline');
    if (meta.timestamp) metaLine.appendChild(make('span', 'gbx-timestamp', meta.timestamp));
    var views = formatCount(counts.views);
    if (views) {
      if (meta.timestamp) metaLine.appendChild(make('span', 'gbx-dot', '\u00B7'));
      metaLine.appendChild(make('span', 'gbx-views-num', views));
      metaLine.appendChild(make('span', 'gbx-views-label', ' Views'));
    }
    if (metaLine.childNodes.length) card.appendChild(metaLine);

    var stats = make('div', 'gbx-counts');
    [['replies', ' Replies'], ['reposts', ' Reposts'], ['likes', ' Likes']].forEach(function (pair) {
      var v = formatCount(counts[pair[0]]);
      if (!v) return;
      var item = make('span', 'gbx-count');
      append(item, [make('span', 'gbx-count-num', v), make('span', 'gbx-count-label', pair[1])]);
      stats.appendChild(item);
    });
    if (stats.childNodes.length) card.appendChild(stats);

    var actions = make('div', 'gbx-actions');
    [
      ['reply', 'Reply', counts.replies],
      ['repost', 'Repost', counts.reposts],
      ['heart', 'Like', counts.likes],
      ['chart', 'Views', counts.views],
      ['share', 'Share', '']
    ].forEach(function (a) {
      var b = ctl('button', 'gbx-action gbx-action-' + a[0], a[1]);
      b.appendChild(chromeIcon(a[0]));
      var n = formatCount(a[2]);
      if (n) b.appendChild(make('span', 'gbx-action-count', n));
      actions.appendChild(b);
    });
    card.appendChild(actions);
    column.appendChild(card);

    // Static reply composer row
    var compose = make('div', 'gbx-compose');
    compose.setAttribute('aria-hidden', 'true');
    append(compose, [
      avatar(make, 'You', 'gbx-avatar-sm'),
      make('span', 'gbx-compose-hint', 'Post your reply'),
      make('span', 'gbx-compose-button', 'Reply')
    ]);
    column.appendChild(compose);

    // Replies
    var list = make('div', 'gbx-replies');
    posts.slice(1).forEach(function (post) {
      var a = parseAuthor(post.author);
      var reply = make('article', 'gbx-reply');
      var side = make('div', 'gbx-reply-side');
      side.appendChild(avatar(make, a.name, 'gbx-avatar-md'));
      var body = make('div', 'gbx-reply-body');
      var line = make('div', 'gbx-reply-head');
      append(line, [make('span', 'gbx-name', a.name), make('span', 'gbx-handle', a.handle)]);
      var text = make('div', 'gbx-text gbx-text-reply', post.text);
      texts[post.index] = text;
      var icons = make('div', 'gbx-actions gbx-actions-small');
      icons.setAttribute('aria-hidden', 'true');
      ['reply', 'repost', 'like', 'share'].forEach(function (n) {
        icons.appendChild(iconSpan(make, n, ''));
      });
      append(body, [line, text, icons]);
      append(reply, [side, body]);
      list.appendChild(reply);
    });
    column.appendChild(list);
    // Right column
    var aside = make('aside', 'gbx-aside');
    aside.setAttribute('aria-label', 'Search and trends');
    var field = ctl('button', 'gbx-search', 'Search');
    field.appendChild(chromeIcon('search'));
    field.appendChild(make('span', 'gbx-search-text', 'Search'));
    aside.appendChild(field);
    var happening = make('section', 'gbx-happening');
    happening.appendChild(make('h2', 'gbx-happening-title', 'What\u2019s happening'));
    TRENDS.forEach(function (t) {
      var item = ctl('button', 'gbx-trend');
      append(item, [
        make('span', 'gbx-trend-kicker', t[0]),
        make('span', 'gbx-trend-topic', t[1]),
        make('span', 'gbx-trend-count', t[2])
      ]);
      happening.appendChild(item);
    });
    aside.appendChild(happening);
    shell.appendChild(aside);
    // Footer links row and sticky sign-up bar
    var foot = make('nav', 'gbx-footer-links');
    foot.setAttribute('aria-label', 'Footer');
    FOOTER_LINKS.forEach(function (label) { foot.appendChild(ctl('button', 'gbx-footer-link', label)); });
    foot.appendChild(make('span', 'gbx-footer-note', '\u00A9 2026 Invented replica for a demo'));
    page.appendChild(foot);
    var signup = make('div', 'gbx-signup');
    var signupCopy = make('div', 'gbx-signup-copy');
    append(signupCopy, [
      make('span', 'gbx-signup-title', 'Join the conversation'),
      make('span', 'gbx-signup-sub', 'Create an account to reply, follow people and see what is happening.')
    ]);
    var login = ctl('button', 'gbx-signup-login');
    login.appendChild(make('span', 'gbx-signup-btn-text', 'Log in'));
    var join = ctl('button', 'gbx-signup-join');
    join.appendChild(make('span', 'gbx-signup-btn-text', 'Sign up'));
    var signupBtns = make('div', 'gbx-signup-buttons');
    append(signupBtns, [login, join]);
    append(signup, [signupCopy, signupBtns]);
    page.appendChild(signup);
    return { node: page, texts: texts, pager: undefined };
  }

  G.renderers.x = { render: render };
})();
