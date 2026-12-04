// Chrome serializes this function when injecting it into the active tab.
export function extractPage(quote, expectedTweetId, citedId) {
  const onX = /^(?:(?:www|mobile|m)\.)?(?:x|twitter)\.com$/i.test(location.hostname);
  const statusId = path => /^\/(?:[^/]+|i\/web)\/status\/(\d+)\/?$/.exec(path)?.[1];
  const tweetId = onX && statusId(location.pathname);
  if (expectedTweetId && expectedTweetId !== tweetId) return false;

  // PageContextSignals for the local Context_Detector. Computed in the page, never sent anywhere.
  function pageSignals() {
    const empty = { hostname: location.hostname, pathname: location.pathname, title: document.title || '', schemaTypes: [],
      codeRatio: 0, hasSearchForm: false, hasCartOrPriceSignals: false, isKnownVideoHost: false, hasComposeOrInboxSignals: false, visibleTextLength: 0,
      definitionEntryCount: 0, internalLinkRatio: 0, publicationMetadata: false };
    try {
      const schemaTypes = new Set();
      const collect = node => {
        if (Array.isArray(node)) { node.forEach(collect); return; }
        if (!node || typeof node !== 'object') return;
        for (const type of [node['@type']].flat()) if (typeof type === 'string' && type) schemaTypes.add(type);
        collect(node['@graph']);
      };
      for (const script of document.querySelectorAll('script[type="application/ld+json"]')) {
        try { collect(JSON.parse(script.textContent)); } catch { /* Ignore malformed JSON-LD. */ }
      }
      for (const element of document.querySelectorAll('[itemtype*="schema.org/"]')) {
        for (const type of element.getAttribute('itemtype').split(/\s+/u)) if (type) schemaTypes.add(type);
      }
      const bodyLength = (document.body?.innerText || '').length;
      let codeLength = 0;
      for (const block of document.querySelectorAll('pre, code')) {
        if (!block.parentElement?.closest('pre, code')) codeLength += (block.innerText || block.textContent || '').length;
      }
      let definitionEntryCount = document.querySelectorAll('dt').length;
      for (const heading of document.querySelectorAll('h1, h2, h3, h4, h5, h6')) {
        const next = heading.nextElementSibling;
        if (next && next.tagName === 'P' && (next.innerText || '').trim().length <= 300) definitionEntryCount++;
      }
      let internalLinkLength = 0;
      for (const link of document.querySelectorAll('a[href]')) {
        try {
          if (new URL(link.href, location.href).origin === location.origin) internalLinkLength += (link.innerText || '').length;
        } catch { /* Ignore unparsable links. */ }
      }
      const internalLinkRatio = bodyLength ? Math.min(1, internalLinkLength / bodyLength) : 0;
      const publicationMetadata = !!document.querySelector('meta[property="article:published_time"], time[datetime]') &&
        !!document.querySelector('[rel="author"], meta[name="author"], [itemprop="author"]');
      // Step structure: numbered headings ("Paso 1", "2. ...") or the longest ordered list.
      let stepCount = 0;
      for (const heading of document.querySelectorAll('h2, h3, h4')) {
        if (/^\s*(?:(?:paso|step)\s*\d+|\d{1,2}\s*[.):\-–—])/iu.test(heading.innerText || '')) stepCount++;
      }
      for (const list of document.querySelectorAll('ol')) {
        stepCount = Math.max(stepCount, list.querySelectorAll(':scope > li').length);
      }
      return {
        ...empty,
        stepCount,
        definitionEntryCount,
        internalLinkRatio,
        publicationMetadata,
        schemaTypes: [...schemaTypes],
        codeRatio: bodyLength ? Math.min(1, codeLength / bodyLength) : 0,
        hasSearchForm: !!document.querySelector('form[role="search"], [role="search"], input[type="search"], form[action*="search" i]'),
        hasCartOrPriceSignals: !!document.querySelector('[itemprop="price"], meta[property="product:price:amount"], meta[property="og:price:amount"], form[action*="cart" i], [id*="add-to-cart" i], [class*="add-to-cart" i], [data-testid*="cart" i], [aria-label*="shopping cart" i]'),
        isKnownVideoHost: /(?:^|\.)(?:youtube\.com|youtu\.be|kick\.com)$/i.test(location.hostname),
        hasComposeOrInboxSignals: !!document.querySelector('[gh="cm"], [role="textbox"][aria-label*="compose" i], [contenteditable="true"][aria-label*="message body" i], [role="grid"][aria-label*="inbox" i], [role="main"][aria-label*="inbox" i]'),
        visibleTextLength: bodyLength
      };
    } catch {
      return empty;
    }
  }

  if (document.contentType === 'application/pdf' || document.querySelector('body > embed:only-child[type="application/pdf"]')) {
    return { kind: 'pdf' };
  }
  if (location.hostname === 'docs.google.com' && location.pathname.startsWith('/document/')) {
    return { kind: 'docs', signals: quote ? undefined : pageSignals() };
  }

  const visible = element => element.getClientRects().length && getComputedStyle(element).visibility === 'visible';
  let root;
  const posts = [];
  let citedPost;
  if (onX) {
    if (!tweetId) return { kind: 'tweet-unavailable', message: 'Open the individual post you want to analyze.', signals: quote ? undefined : pageSignals() };
    const selector = 'article[data-testid="tweet"]';
    const scope = 'section[role="region"], [aria-label][role="region"], [data-testid="primaryColumn"], main, [role="main"]';
    function identify(article) {
      if (!visible(article) || article.parentElement.closest('article') || article.querySelector('[data-testid="placementTracking"]') || article.closest('[data-testid="placementTracking"]')) return;
      const own = node => node.closest('article') === article && !node.parentElement.closest('[role="link"]');
      const links = [...article.querySelectorAll('a[href] time')].map(time => time.closest('a'))
        .filter(link => own(link) && link.origin === location.origin && statusId(link.pathname));
      const ids = new Set(links.map(link => statusId(link.pathname)));
      if (ids.size !== 1) return;
      const bodies = [...article.querySelectorAll('[data-testid="tweetText"]')].filter(node => own(node) && visible(node));
      const images = [...article.querySelectorAll('[data-testid="tweetPhoto"] img[alt]')].filter(img => {
        const link = img.closest('a[href]');
        const photoId = link && statusId(link.pathname.replace(/\/photo\/\d+\/?$/, ''));
        return img.closest('article') === article && visible(img) && (photoId ? photoId === statusId(links[0].pathname) : own(img)) &&
          img.alt.trim() && !/^(?:image|photo|picture|imagen|foto|fotografía|gif)$/iu.test(img.alt.trim());
      });
      const handle = links[0].pathname.split('/')[1];
      return { id: ids.values().next().value, images, author: handle === 'i' ? '' : '@' + handle, body: bodies.length === 1 ? bodies[0] : null };
    }
    const mainPosts = [...document.querySelectorAll(selector)].map(article => ({ article, post: identify(article) }))
      .filter(({ post }) => post?.id === tweetId);
    if (mainPosts.length !== 1) return { kind: 'tweet-unavailable', pending: true, message: 'Once the post is visible, click the Gabriel icon again.' };
    const { article, post } = mainPosts[0];
    posts.push(post);
    const region = article.closest(scope);
    const seen = new Set([tweetId]);
    if (region) {
      // Stop at the next timeline section, before recommendations or another conversation.
      const entries = region.querySelectorAll(selector + ', [role="heading"], h1, h2, h3, [data-testid="cellInnerDiv"]');
      for (const entry of entries) {
        if (!(article.compareDocumentPosition(entry) & Node.DOCUMENT_POSITION_FOLLOWING) ||
            entry.closest(scope) !== region || entry.parentElement.closest('article')) continue;
        if (!entry.matches(selector)) {
          if (entry.matches('[role="heading"], h1, h2, h3') ||
              (!entry.querySelector(selector) && /^(discover more|descubre más|descubrir más|recommended|recomendad[oa]s)/iu.test(entry.innerText.trim()))) break;
          continue;
        }
        const reply = identify(entry);
        if (reply && (reply.body || reply.images.length) && !seen.has(reply.id)) {
          posts.push(reply);
          seen.add(reply.id);
        }
      }
    }
    if (quote) {
      citedPost = posts.find(item => item.id === (citedId || tweetId));
      if (!citedPost) return false;
    }
  } else {
    const main = [...document.querySelectorAll('main, [role="main"]')].filter(visible);
    const articles = [...document.querySelectorAll('article')].filter(visible);
    root = main.length === 1 ? main[0] : articles.length === 1 ? articles[0] : document.body;
  }
  if (!onX && !root) return { kind: 'html', text: '', originalLength: 0, signals: quote ? undefined : pageSignals() };

  const ignored = 'script, style, template, noscript, nav, [role="navigation"], [role="toolbar"], input, textarea, select, button, iframe';
  const pieces = [];
  const spans = [];
  let offset = 0;
  function append(value, node) {
    if (quote && node) spans.push({ start: offset, end: offset + value.length, node });
    pieces.push(value);
    offset += value.length;
  }
  function walk(element, marker = '') {
    if (element.matches(ignored)) return;
    const style = getComputedStyle(element);
    if (style.display === 'none' || style.contentVisibility === 'hidden') return;
    if (tweetId && element.tagName === 'IMG' && style.visibility === 'visible') {
      append(element.alt, element);
      return;
    }
    if (element.tagName === 'BR') {
      append('\n');
      return;
    }
    const block = !['inline', 'contents', 'inline-block', 'inline-flex', 'inline-grid', 'table-cell'].includes(style.display);
    if (block) append('\n');
    if (marker) append(marker);
    const ordered = element.tagName === 'OL';
    const step = element.reversed ? -1 : 1;
    let ordinal = ordered && element.reversed && !element.hasAttribute('start')
      ? element.querySelectorAll(':scope > li').length : element.start;
    for (const node of element.childNodes) {
      if (node.nodeType === Node.TEXT_NODE && style.visibility === 'visible') {
        append(quote || style.whiteSpace.startsWith('pre') ? node.textContent : node.textContent.replace(/\s+/gu, ' '), node);
      } else if (node.nodeType === Node.ELEMENT_NODE) {
        if (ordered && node.tagName === 'LI') {
          if (node.hasAttribute('value')) ordinal = node.value;
          const markerType = getComputedStyle(node).listStyleType;
          walk(node, markerType === 'decimal' ? String(ordinal) + '. ' : '');
          ordinal += step;
        } else {
          walk(node);
        }
      }
    }
    if (block) append('\n');
    if (style.display === 'table-cell') append('\t');
  }
  function readPost(post) {
    if (post.body) walk(post.body);
    for (const img of post.images) {
      append('\n[Alt text] ');
      append(img.alt, img);
    }
  }
  if (tweetId && !quote) {
    const sections = [];
    for (const [index, post] of posts.entries()) {
      pieces.length = 0;
      readPost(post);
      const text = pieces.join('').trim();
      if (text) sections.push({ id: post.id, page: index + 1, author: post.author, text });
    }
    if (!sections.length) return { kind: 'tweet-unavailable', message: 'This thread has no visible text or image description to interpret.' };
    return { kind: 'thread', tweetId, sections, title: 'X thread' };
  }
  if (citedPost) readPost(citedPost);
  else walk(root);
  const text = pieces.join('');
  if (!quote) {
    const hasNewsType = node => {
      if (Array.isArray(node)) return node.some(hasNewsType);
      if (!node || typeof node !== 'object') return false;
      const types = [node['@type']].flat();
      return types.some(type => typeof type === 'string' && /(?:^|\/)(?:[A-Za-z]*NewsArticle|LiveBlogPosting)$/i.test(type)) ||
        hasNewsType(node['@graph']);
    };
    const newsArticle = !!document.querySelector('[itemtype~="https://schema.org/NewsArticle"], [itemtype~="http://schema.org/NewsArticle"], meta[property="article:section"]') ||
      Array.from(document.querySelectorAll('script[type="application/ld+json"]')).some(script => {
        try { return hasNewsType(JSON.parse(script.textContent)); } catch { return false; }
      });
    const readable = newsArticle || !!root.querySelector('article') || root.matches('article') ||
      !!document.querySelector('meta[property="og:type"][content="article" i]') ||
      /(?:acuerdo|agreement|contrato|terms of|términos|condiciones de uso)/iu.test(document.title) ||
      Array.from(root.querySelectorAll('p')).some(p => (p.innerText || '').trim().length >= 120) ||
      text.split('\n').some(line => line.trim().length >= 240);
    return { kind: 'html', text, originalLength: document.body.innerText.length, title: document.title, readable, newsArticle, signals: pageSignals() };
  }
  const escaped = quote.trim().split(/\s+/u).map(word => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const pattern = new RegExp(escaped.join('\\s+'), 'gu');
  const match = pattern.exec(text);
  if (!match || pattern.exec(text)) return false;
  const end = match.index + match[0].length;
  const first = spans.find(span => span.start <= match.index && match.index < span.end);
  const last = spans.find(span => span.start < end && end <= span.end);
  if (!first || !last) return false;
  const range = document.createRange();
  if (first.node.nodeType === Node.ELEMENT_NODE) range.setStartBefore(first.node);
  else range.setStart(first.node, match.index - first.start);
  if (last.node.nodeType === Node.ELEMENT_NODE) range.setEndAfter(last.node);
  else range.setEnd(last.node, end - last.start);
  for (let element = first.node.parentElement; element; element = element.parentElement) {
    if (element.tagName === 'DETAILS') element.open = true;
  }
  if (typeof Highlight === 'function') CSS.highlights.set('gabriel-quote', new Highlight(range));
  else {
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
  }
  const rect = range.getBoundingClientRect();
  window.scrollBy(0, rect.top - window.innerHeight / 3);
  return true;
}
