/*
 * Gabriel landing page: Uber_Renderer (classic script, no modules).
 * Styled replica of a Spanish (Colombia) legal "Términos de uso generales"
 * page, drawn only with text, CSS and inline SVG. No logo asset, no network.
 *
 * Fixture keys read:
 *   fixture.meta.headline  optional H1 text (default "Términos de uso generales")
 *   fixture.meta.updated   optional last-updated line
 *   fixture.meta.toc       [{ page, label }] table-of-contents entries
 *   fixture.pages          [{ page, label, text }] (used only when toc is absent)
 *
 * Contract: G.renderers.uber.render(fixture, helpers) returns
 *   { node, texts, pager }
 * texts maps every page number to ONE shared body element (the simulator
 * paints the active page's exact text into it). pager is { prev, next, status }.
 * helpers: { make, plainButton, getUnits, gotoPage, chrome }; gotoPage and chrome are optional.
 *
 * Class names (see css/renderer-uber.css): gbu-page, gbu-header, gbu-wordmark,
 * gbu-nav, gbu-nav-item, gbu-region, gbu-main, gbu-breadcrumb, gbu-title,
 * gbu-updated, gbu-layout, gbu-toc, gbu-toc-title, gbu-toc-list, gbu-toc-item,
 * gbu-article, gbu-body, gbu-pager, gbu-pager-button, gbu-pager-status.
 * Modifier attribute: aria-current="true" on the active gbu-toc-item.
 * innerHTML is never used.
 */
(function () {
  'use strict';
  var G = (window.Gabriel = window.Gabriel || {});
  G.renderers = G.renderers || {};

  var SVG_NS = 'http://www.w3.org/2000/svg';
  var NAV = ['Viaje', 'Conducir', 'Negocios', 'Acerca de'];

  function make(helpers, tag, className, text) {
    if (helpers && typeof helpers.make === 'function') return helpers.make(tag, className, text);
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function button(helpers, className, text, onClick) {
    if (helpers && typeof helpers.plainButton === 'function') return helpers.plainButton(className, text, onClick);
    var b = make(helpers, 'button', className, text);
    b.type = 'button';
    if (onClick) b.addEventListener('click', onClick);
    return b;
  }

  function chevron() {
    var svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 12 12');
    svg.setAttribute('width', '10');
    svg.setAttribute('height', '10');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    var p = document.createElementNS(SVG_NS, 'path');
    p.setAttribute('d', 'M2 4l4 4 4-4');
    p.setAttribute('fill', 'none');
    p.setAttribute('stroke', 'currentColor');
    p.setAttribute('stroke-width', '1.6');
    svg.appendChild(p);
    return svg;
  }

  var FALLBACK_CHROME = {
    inert: function (el) { return el; },
    icon: function (name) {
      var svg = document.createElementNS(SVG_NS, 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('aria-hidden', 'true');
      svg.setAttribute('focusable', 'false');
      return svg;
    }
  };

  function chromeIcon(chrome, name, size) {
    var svg = chrome.icon(name);
    svg.setAttribute('width', String(size || 18));
    svg.setAttribute('height', String(size || 18));
    return svg;
  }

  // Inert chrome control: a real button that does nothing.
  function ctl(helpers, chrome, className, text) {
    var b = chrome.inert(make(helpers, 'button', className, text));
    b.type = 'button';
    return b;
  }

  var FOOTER_COLUMNS = [
    ['Empresa', ['Sobre nosotros', 'Qué hacemos', 'Prensa', 'Empleos']],
    ['Productos', ['Viajes en ciudad', 'Envíos', 'Para empresas', 'Tarjetas de regalo']],
    ['Ciudadanía', ['Seguridad', 'Accesibilidad', 'Sostenibilidad', 'Comunidad']],
    ['Ayuda', ['Centro de ayuda', 'Privacidad', 'Condiciones', 'Mapa del sitio']]
  ];

  function buildTopbar(helpers, chrome) {
    var header = make(helpers, 'header', 'gbu-topbar gbu-header');
    var left = make(helpers, 'div', 'gbu-header-left');
    left.appendChild(make(helpers, 'span', 'gbu-wordmark', 'Uber'));
    var navEl = make(helpers, 'nav', 'gbu-topnav');
    navEl.setAttribute('aria-label', 'Principal');
    var nav = make(helpers, 'ul', 'gbu-nav');
    NAV.forEach(function (label, i) {
      var li = make(helpers, 'li', 'gbu-nav-item');
      var b = ctl(helpers, chrome, 'gbu-nav-link' + (i === 3 ? ' gbu-nav-active' : ''), label);
      li.appendChild(b);
      nav.appendChild(li);
    });
    navEl.appendChild(nav);
    left.appendChild(navEl);
    header.appendChild(left);

    var right = make(helpers, 'div', 'gbu-header-right');
    var locale = ctl(helpers, chrome, 'gbu-locale gbu-region');
    locale.setAttribute('aria-label', 'Idioma y región: español, Colombia');
    locale.appendChild(chromeIcon(chrome, 'globe', 18));
    locale.appendChild(make(helpers, 'span', '', 'ES · Colombia'));
    locale.appendChild(chevron());
    right.appendChild(locale);
    right.appendChild(ctl(helpers, chrome, 'gbu-signin', 'Iniciar sesión'));
    right.appendChild(ctl(helpers, chrome, 'gbu-signup', 'Registrarse'));
    header.appendChild(right);
    return header;
  }

  function buildBreadcrumb(helpers, chrome) {
    var nav = make(helpers, 'nav', 'gbu-breadcrumb');
    nav.setAttribute('aria-label', 'Ruta de navegación');
    var ol = make(helpers, 'ol', 'gbu-crumbs');
    ['Inicio', 'Legal', 'Colombia', 'Términos de uso'].forEach(function (label, i, all) {
      var li = make(helpers, 'li', 'gbu-crumb');
      if (i < all.length - 1) {
        li.appendChild(ctl(helpers, chrome, 'gbu-crumb-link', label));
        var sep = chromeIcon(chrome, 'chevron', 12);
        li.appendChild(sep);
      } else {
        var cur = make(helpers, 'span', 'gbu-crumb-current', label);
        cur.setAttribute('aria-current', 'page');
        li.appendChild(cur);
      }
      ol.appendChild(li);
    });
    nav.appendChild(ol);
    return nav;
  }

  function buildFooter(helpers, chrome) {
    var footer = make(helpers, 'footer', 'gbu-footer');
    footer.appendChild(make(helpers, 'span', 'gbu-footer-wordmark', 'Uber'));
    var cols = make(helpers, 'div', 'gbu-footer-cols');
    FOOTER_COLUMNS.forEach(function (col) {
      var sec = make(helpers, 'section', 'gbu-footer-col');
      sec.appendChild(make(helpers, 'h2', 'gbu-footer-title', col[0]));
      var ul = make(helpers, 'ul', 'gbu-footer-list');
      col[1].forEach(function (label) {
        var li = make(helpers, 'li', 'gbu-footer-item');
        li.appendChild(ctl(helpers, chrome, 'gbu-footer-link', label));
        ul.appendChild(li);
      });
      sec.appendChild(ul);
      cols.appendChild(sec);
    });
    footer.appendChild(cols);
    var base = make(helpers, 'div', 'gbu-footer-base');
    var loc = ctl(helpers, chrome, 'gbu-footer-locale');
    loc.appendChild(chromeIcon(chrome, 'globe', 16));
    loc.appendChild(make(helpers, 'span', '', 'Español (Colombia)'));
    base.appendChild(loc);
    base.appendChild(make(helpers, 'span', 'gbu-footer-note', 'Réplica ficticia con fines de demostración. Texto original.'));
    footer.appendChild(base);
    return footer;
  }

  function buildCookie(helpers, chrome) {
    var bar = make(helpers, 'div', 'gbu-cookie');
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', 'Aviso de cookies');
    bar.appendChild(make(helpers, 'p', 'gbu-cookie-text',
      'Esta página de demostración no guarda nada sobre ti. Un sitio real te preguntaría aquí si puede usar cookies.'));
    var actions = make(helpers, 'div', 'gbu-cookie-actions');
    actions.appendChild(ctl(helpers, chrome, 'gbu-cookie-manage', 'Configurar'));
    actions.appendChild(ctl(helpers, chrome, 'gbu-cookie-accept', 'Aceptar'));
    bar.appendChild(actions);
    return bar;
  }

  function unitIds(fixture, helpers) {
    var units = helpers && typeof helpers.getUnits === 'function' ? helpers.getUnits(fixture) : null;
    var ids = [];
    if (units && units.length) {
      units.forEach(function (u) {
        ids.push(u && typeof u === 'object' ? (u.page != null ? u.page : u.id) : u);
      });
    } else if (fixture && fixture.pages) {
      fixture.pages.forEach(function (p) { ids.push(p.page); });
    }
    return ids;
  }

  function render(fixture, helpers) {
    var meta = (fixture && fixture.meta) || {};
    var chrome = (helpers && helpers.chrome) || FALLBACK_CHROME;
    var page = make(helpers, 'div', 'gbu-page');
    if (fixture && fixture.lang) page.setAttribute('lang', fixture.lang);
    page.appendChild(buildTopbar(helpers, chrome));

    var main = make(helpers, 'div', 'gbu-main');
    main.appendChild(buildBreadcrumb(helpers, chrome));
    main.appendChild(make(helpers, 'h1', 'gbu-title', meta.headline || 'Términos de uso generales'));
    main.appendChild(make(helpers, 'p', 'gbu-updated', meta.updated || 'Última actualización: 15 de marzo de 2026'));

    var layout = make(helpers, 'div', 'gbu-layout');

    var toc = (meta.toc && meta.toc.length) ? meta.toc : (fixture.pages || []).map(function (p) {
      return { page: p.page, label: p.label };
    });
    var tocNav = make(helpers, 'nav', 'gbu-toc');
    tocNav.setAttribute('aria-label', 'Secciones');
    tocNav.appendChild(make(helpers, 'p', 'gbu-toc-title', 'En esta página'));
    var list = make(helpers, 'ul', 'gbu-toc-list');
    var tocButtons = [];
    toc.forEach(function (entry, i) {
      var li = make(helpers, 'li', 'gbu-toc-entry');
      var b = button(helpers, 'gbu-toc-item', entry.label, function () {
        tocButtons.forEach(function (other) { other.removeAttribute('aria-current'); });
        b.setAttribute('aria-current', 'true');
        if (helpers && helpers.gotoPage) helpers.gotoPage(entry.page);
      });
      if (i === 0) b.setAttribute('aria-current', 'true');
      tocButtons.push(b);
      li.appendChild(b);
      list.appendChild(li);
    });
    tocNav.appendChild(list);
    layout.appendChild(tocNav);

    var article = make(helpers, 'article', 'gbu-article');
    var body = make(helpers, 'div', 'gbu-body gbu-legal-body');
    article.appendChild(body);

    var pagerNav = make(helpers, 'div', 'gbu-pager');
    var prev = button(helpers, 'gbu-pager-button', 'Anterior');
    var status = make(helpers, 'span', 'gbu-pager-status');
    status.setAttribute('aria-live', 'polite');
    var next = button(helpers, 'gbu-pager-button', 'Siguiente');
    pagerNav.appendChild(prev);
    pagerNav.appendChild(status);
    pagerNav.appendChild(next);
    article.appendChild(pagerNav);
    layout.appendChild(article);

    main.appendChild(layout);
    page.appendChild(main);
    page.appendChild(buildFooter(helpers, chrome));
    page.appendChild(buildCookie(helpers, chrome));

    var texts = {};
    unitIds(fixture, helpers).forEach(function (id) { texts[id] = body; });

    return { node: page, texts: texts, pager: { prev: prev, next: next, status: status } };
  }

  G.renderers.uber = { render: render };
})();
