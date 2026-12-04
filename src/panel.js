import { extractPage } from './extract.js';
import { compact, detectDocumentType, extractPdf, classifyPageContext, FRIENDLY_COMMENTS } from './context.js';
import { cacheKey, originPath, fingerprint, restoreDecision, makeEntry, withEvictedOldest, buildQuestionPayload } from './cache.js';
import { SECTIONS, SECTION_DISPLAY, partitionFindings, carouselReducer, collapsedText, conversationRegionState } from './sections.js';

const $ = id => document.getElementById(id);
let source;
let findings = [];
let turns = [];
let request;
let revision = 0;
let activeId;
let windowId;

const freshViewState = () => ({ selectedSection: 'Biases', positions: { Biases: 1, Fallacies: 1, 'Other points': 1 }, draftQuestion: '' });
let viewState = freshViewState();

const phrases = ['Checking the wording', 'Looking for evidence', 'Reading in context'];
let phraseTimer;
function loading(phase) {
  clearInterval(phraseTimer);
  const dialog = $('loading');
  if (!phase) { dialog.close(); return; }
  $('phase').textContent = phase;
  let index = 0;
  $('phrase').textContent = phrases[index];
  if (!dialog.open) dialog.showModal();
  phraseTimer = setInterval(() => {
    index = (index + 1) % phrases.length;
    $('phrase').textContent = phrases[index];
  }, 3000);
}
$('loading').addEventListener('cancel', event => event.preventDefault());

function buttons() {
  if (!request) for (const id of ['send', 'analyze']) $(id).removeAttribute('aria-busy');
  $('analyze').disabled = !source || !!request;
  $('send').disabled = !source || !!request || !$('question').value.trim();
}

function forgetAnalysis() {
  request?.abort();
  request = undefined;
  findings = [];
  turns = [];
  viewState = freshViewState();
  clearSlides();
  $('turns').replaceChildren();
  updateTurnsRegion();
  $('results').hidden = true;
  $('chat').hidden = true;
  hideFriendly();
  $('question').value = $('status').textContent = '';
  buttons();
}

// Friendly_Comment. The text comes only from the fixed FRIENDLY_COMMENTS table.
function hideFriendly() {
  $('friendly').hidden = true;
  $('friendly-text').textContent = '';
  $('analyze-anyway').hidden = false;
}

// Returns true when a comment was shown. 'analyzable' and unknown kinds show nothing.
function showFriendly(kind, canAnalyze) {
  const text = Object.hasOwn(FRIENDLY_COMMENTS, kind) ? FRIENDLY_COMMENTS[kind] : undefined;
  if (!text) return false;
  $('friendly-text').textContent = text;
  $('analyze-anyway').hidden = !canAnalyze;
  $('friendly').hidden = false;
  return true;
}

$('analyze-anyway').addEventListener('click', () => {
  if (!source) return;
  $('friendly').hidden = true;
  $('analysis').hidden = false;
  buttons();
});

// Display_Order, keys and labels come from SECTION_DISPLAY. Internal names stay Biases, Fallacies, Other points.
const keyOf = name => SECTION_DISPLAY.find(item => item.name === name).key;
const displayOf = name => SECTION_DISPLAY.find(item => item.name === name);

let expandedName;  // Section name of the one expanded carousel, or undefined. Never cached.

// Returns every carousel to the collapsed state and clears the inert state on all of them.
function collapseAllCarousels() {
  expandedName = undefined;
  for (const { key } of SECTION_DISPLAY) {
    const carousel = $('carousel-' + key);
    carousel.classList.toggle('is-expanded', false);
    carousel.inert = false;
    carousel.removeAttribute('aria-hidden');
    $('more-' + key).setAttribute('aria-expanded', 'false');
    $('more-' + key).textContent = 'Show more';
  }
}

function clearSlides() {
  collapseAllCarousels();
  for (const { key } of SECTION_DISPLAY) {
    $('slide-' + key).replaceChildren();
    $('count-' + key).textContent = '0';
    $('position-' + key).textContent = '';
    $('position-text-' + key).textContent = '';
    $('more-' + key).hidden = true;
    $('prev-' + key).disabled = $('next-' + key).disabled = true;
    setSlideScroll($('slide-' + key), false);
  }
  $('empty-findings').hidden = true;
}

// Conversation_Region: scrolls only once there is at least one turn.
function updateTurnsRegion() {
  $('turns-region').classList.toggle('scrolls', conversationRegionState(turns.length).conversationScrolls);
}

// Slide_Body scrolling. The slide container gets a keyboard-reachable scroll region only while needed.
function setSlideScroll(slide, on, label) {
  slide.classList.toggle('expanded-scroll', on);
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

function refreshSlideScroll(slide) {
  if (!slide || !slide.classList.contains('slide')) return;
  const display = SECTION_DISPLAY.find(item => 'slide-' + item.key === slide.id);
  const expanded = !!display && $('carousel-' + display.key).classList.contains('is-expanded');
  const label = display?.label || 'Findings';
  setSlideScroll(slide, expanded && slide.scrollHeight > slide.clientHeight + 1, `${label} finding details`);
}

// Expands one carousel or collapses it. At most one is expanded; the others are inert and aria-hidden meanwhile.
function setExpanded(name, on) {
  if (on && expandedName && expandedName !== name) setExpanded(expandedName, false);
  const { key } = displayOf(name);
  expandedName = on ? name : (expandedName === name ? undefined : expandedName);
  const carousel = $('carousel-' + key);
  carousel.classList.toggle('is-expanded', on);
  $('more-' + key).setAttribute('aria-expanded', String(on));
  $('more-' + key).textContent = on ? 'Show less' : 'Show more';
  for (const other of SECTION_DISPLAY) {
    if (other.name === name) continue;
    const node = $('carousel-' + other.key);
    const hide = on;
    node.inert = hide;
    if (hide) node.setAttribute('aria-hidden', 'true');
    else node.removeAttribute('aria-hidden');
  }
  carousel.inert = false;
  carousel.removeAttribute('aria-hidden');
  refreshSlideScroll($('slide-' + key));
}

// Show more. The text is never changed. Overflow is decided by measuring the clamped paragraph,
// which only works while it is visible, so hidden Slides are measured when they become current.
let detailCount = 0;
const clampObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(entries => {
  for (const { target } of entries) measureClamp(target);
}) : undefined;

function measureClamp(paragraph) {
  const button = paragraph.nextElementSibling;
  if (!button?.classList.contains('show-more') || button.getAttribute('aria-expanded') === 'true') return;
  if (!paragraph.clientHeight) return;
  button.hidden = !(paragraph.scrollHeight > paragraph.clientHeight + 1);
}

function addShowMore(card, paragraph) {
  paragraph.id = 'detail-' + (++detailCount);
  paragraph.classList.add('clamp');
  const button = element('button', 'Show more');
  button.type = 'button';
  button.className = 'show-more';
  button.setAttribute('aria-expanded', 'false');
  button.setAttribute('aria-controls', paragraph.id);
  button.hidden = !collapsedText(paragraph.textContent, false).isTruncated;
  button.addEventListener('click', () => {
    const expand = button.getAttribute('aria-expanded') !== 'true';
    paragraph.classList.toggle('clamp', !expand);
    button.setAttribute('aria-expanded', String(expand));
    button.textContent = expand ? 'Show less' : 'Show more';
    refreshSlideScroll(card.parentElement);
    if (!expand) requestAnimationFrame(() => measureClamp(paragraph));
  });
  paragraph.after(button);
  clampObserver?.observe(paragraph);
  requestAnimationFrame(() => measureClamp(paragraph));
}

function collapseCard(card) {
  for (const paragraph of card.querySelectorAll('.clamp, .show-more')) {
    if (!paragraph.classList.contains('show-more')) continue;
    paragraph.setAttribute('aria-expanded', 'false');
    paragraph.textContent = 'Show more';
    paragraph.previousElementSibling.classList.add('clamp');
  }
  for (const details of card.querySelectorAll('details[open]')) details.open = false;
}

// Cache helpers. Task 8.2 reuses them for writing.
const cacheStore = () => chrome.storage.session;
const currentKey = () => cacheKey(windowId, activeId);

async function readCacheEntry(key) {
  try {
    return (await cacheStore().get(key))[key];
  } catch {
    return undefined;
  }
}

async function writeCacheEntry(key, entry) {
  await cacheStore().set({ [key]: entry });
}

async function discardCacheEntry(key) {
  try {
    await cacheStore().remove(key);
  } catch { /* A failed cleanup leaves an entry that the next check discards. */ }
}

// Only pages read from a tab are cached. Uploaded files never are.
const cacheable = doc => !!doc && !!doc.originPath && doc.kind !== 'file' && !doc.fileName;

// Writes one entry. On a quota failure, evicts this window's oldest entry and retries once.
// A second failure keeps the on-screen results and stays silent.
async function storeEntry(key, entry, ownWindowId) {
  try {
    await writeCacheEntry(key, entry);
    return;
  } catch { /* Try to free space below. */ }
  try {
    const all = await cacheStore().get(null);
    const own = Object.fromEntries(Object.entries(all).filter(([name]) => /^w\d+:t\d+$/.test(name)));
    const kept = withEvictedOldest(own, ownWindowId);
    const evicted = Object.keys(own).filter(name => !(name in kept));
    if (evicted.length) await cacheStore().remove(evicted);
    await writeCacheEntry(key, entry);
  } catch { /* Keep the results on screen without a stored copy. */ }
}

// Updates the stored view state, only when an entry already exists for this tab.
async function saveViewState() {
  const doc = source;
  if (!cacheable(doc)) return;
  const key = currentKey();
  try {
    const entry = await readCacheEntry(key);
    if (!entry || source !== doc) return;
    await writeCacheEntry(key, { ...entry, viewState: JSON.parse(JSON.stringify(viewState)) });
  } catch { /* The view state is optional. */ }
}

function setPosition(name, position) {
  if (!SECTIONS.includes(name) || !Number.isInteger(position) || position < 1) return;
  viewState.positions[name] = position;
  return saveViewState();
}

const docText = doc => doc.pages.map(page => page.text).join('\n');
const docFingerprint = doc => fingerprint(compact(docText(doc)), originPathOf(doc));
const originPathOf = doc => doc.originPath || '';

// Clears the view for a new tab read. Never touches stored Cache_Entries.
function startRead() {
  revision++;
  loading('Reading the document…');
  source = undefined;
  forgetAnalysis();
  $('analysis').hidden = true;
  $('info').textContent = '';
  $('source').textContent = 'Nothing to analyze here';
  return revision;
}

function reset() {
  revision++;
  loading('Reading the document…');
  source = undefined;
  forgetAnalysis();
  $('analysis').hidden = true;
  $('info').textContent = '';
  $('source').textContent = 'Nothing to analyze here';
  return revision;
}

function present(doc) {
  source = doc;
  $('source').textContent = 'Need a hand?';
  $('analysis').hidden = false;
  $('info').textContent = [doc.fileName, doc.kind === 'pdf' && doc.partial && doc.info].filter(Boolean).join(' · ');
  doc.detected = detectDocumentType(doc);
  buttons();
}

async function readPdf(data, title, version, fileName) {
  const { pages, emptyPages } = await extractPdf(data);
  if (revision !== version) return;
  if (!pages.length) throw new Error('This PDF has no readable text. Try a copy with selectable text.');
  const info = `Readable pages: ${pages.length}.` + (emptyPages.length ? ` Partial reading. Pages without readable text: ${emptyPages.join(', ')}.` : '');
  present({ kind: 'pdf', title, fileName, pages, info, partial: emptyPages.length > 0 });
}

async function readDocx(file) {
  const { unzipSync, strFromU8 } = await import('./zip/browser.js');
  const path = 'word/document.xml';
  const files = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter: entry => entry.name === path && entry.originalSize <= 32 * 1024 * 1024
  });
  if (!files[path]) throw new Error('This DOCX file could not be read.');
  const xml = new DOMParser().parseFromString(strFromU8(files[path]), 'application/xml');
  if (xml.querySelector('parsererror')) throw new Error('This DOCX file is damaged.');
  return Array.from(xml.getElementsByTagNameNS('*', 'p'), paragraph =>
    Array.from(paragraph.getElementsByTagNameNS('*', 't'), node => node.textContent).join('')
  ).join('\n');
}

$('file').addEventListener('change', async () => {
  const file = $('file').files[0];
  if (!file) return;
  $('file').value = '';
  if (!/\.(pdf|docx|md|markdown|txt)$/i.test(file.name)) {
    $('info').textContent = 'Choose a PDF, DOCX, Markdown or TXT file.';
    return;
  }
  const version = reset();
  try {
    if (/\.pdf$/i.test(file.name)) {
      await readPdf(await file.arrayBuffer(), file.name, version, file.name);
    } else {
      const text = compact(/\.docx$/i.test(file.name) ? await readDocx(file) : await file.text());
      if (!text) throw new Error('This file contains no readable text.');
      if (version === revision) present({ kind: 'file', title: file.name, fileName: file.name, pages: [{ page: null, text }] });
    }
  } catch (error) {
    if (revision === version) $('info').textContent = error.message || 'This file could not be read.';
  } finally {
    if (revision === version) loading();
  }
});

async function restoreCached(doc, key, version) {
  const entry = await readCacheEntry(key);
  if (entry === undefined || version !== revision) return;
  const decision = restoreDecision({ entry, freshFingerprint: await docFingerprint(doc) });
  if (version !== revision) return;
  if (decision === 'restore') {
    doc.detected = entry.detected;
    findings = entry.findings;
    turns = entry.turns;
    $('turns').replaceChildren();
    for (const turn of turns) $('turns').append(turnCard(turn));
    updateTurnsRegion();
    viewState = {
      selectedSection: entry.viewState.selectedSection,
      positions: { ...entry.viewState.positions },
      draftQuestion: entry.viewState.draftQuestion
    };
    renderFindings();
    $('question').value = entry.viewState.draftQuestion;
    $('analysis').hidden = true;
    $('source').textContent = doc.title;
    $('status').textContent = 'Analysis by Gabriel · AI';
    buttons();
    return true;
  }
  await discardCacheEntry(key);
  if (decision === 'discard-changed') $('status').textContent = 'This page has changed. Start a new analysis to read the updated text.';
}

async function prepare() {
  const version = startRead();
  try {
    const [tab] = await chrome.tabs.query({ active: true, windowId });
    if (version !== revision) return;
    activeId = tab.id;
    const key = cacheKey(tab.windowId ?? windowId, tab.id);
    const target = { tabId: activeId };
    const url = tab.url && new URL(tab.url);
    if (url && /(^|\.)(youtube\.com|youtu\.be|kick\.com)$/i.test(url.hostname)) {
      // These pages never produce a cache entry.
      showFriendly(classifyPageContext({ hostname: url.hostname, pathname: url.pathname, isKnownVideoHost: true }), false);
      return;
    }
    let frame;
    try {
      [frame] = await chrome.scripting.executeScript({ target, func: extractPage });
      // X renders the post after the tab reports complete; wait briefly for it.
      for (let attempt = 0; attempt < 6 && frame?.result?.pending && version === revision; attempt++) {
        await new Promise(resolve => setTimeout(resolve, 700));
        if (version !== revision) return;
        [frame] = await chrome.scripting.executeScript({ target, func: extractPage });
      }
    } catch (error) {
      if (version === revision && /permission|cannot access contents/i.test(error.message) &&
          (!url || ['http:', 'https:'].includes(url.protocol))) {
        $('source').textContent = 'Gabriel needs access to this tab';
        $('info').textContent = 'Click the Gabriel icon to allow access.';
      } else if (version === revision) {
        $('info').textContent = 'Gabriel could not read this page: ' + error.message;
      }
    }
    if (version !== revision) return;
    const page = frame?.result;
    if (frame && !page && !$('info').textContent) {
      // The injected reader threw inside the page; its error is in that tab's DevTools console.
      $('info').textContent = 'Gabriel could not read this page. Check the tab console for the error.';
    }
    let ready = false;
    if (page?.kind === 'pdf' || (url && /\.pdf$/i.test(url.pathname) && !page?.text?.trim())) {
      if (url && ['http:', 'https:'].includes(url.protocol)) {
        try {
          const response = await fetch(url.href, { credentials: 'omit', redirect: 'error' });
          if (response.ok) {
            await readPdf(await response.arrayBuffer(), tab.title || 'PDF', version);
            ready = true;
          }
        } catch { /* Allow the reader to choose the same file. */ }
      }
      if (!ready && version === revision) $('info').textContent = 'Upload a copy of this PDF to analyze it.';
    } else if (page?.kind === 'tweet-unavailable') {
      $('source').textContent = 'X post';
      $('info').textContent = page.message;
    } else if (page?.kind === 'thread') {
      const pages = page.sections.map(({ page, text, author }) => ({
        page, text: compact(text), label: [(page === 1 ? 'Original post' : 'Reply ' + (page - 1)), author].filter(Boolean).join(' · ')
      }));
      const replies = pages.filter(section => section.page > 1).length;
      ready = true;
      present({ kind: 'thread', tweetId: page.tweetId, title: page.title, pages, sections: page.sections,
        documentId: frame.documentId, partial: true,
        info: `${replies === 1 ? '1 reply with text.' : replies + ' replies with text.'} ${pages[0].page === 1 ? '' : 'The original post has no readable text. '}` });
    } else if (page?.kind === 'html' && page.text.trim()) {
      const text = compact(page.text);
      if (!page.readable && detectDocumentType({ title: page.title, newsArticle: page.newsArticle, pages: [{ text }] }) === 'auto') {
        showFriendly(classifyPageContext(page.signals), false);
        return;
      }
      ready = true;
      present({ kind: 'html', newsArticle: page.newsArticle, title: page.title || tab.title || 'Current page', pages: [{ page: null, text }],
        info: `${text.length.toLocaleString('en')} characters ready.`, documentId: frame.documentId });
    }
    if (ready && source && version === revision) {
      source.originPath = originPath(tab.url || '');
      const restored = await restoreCached(source, key, version);
      // A restored analysis never shows a comment.
      if (!restored && version === revision && source && source.kind === 'html' &&
          showFriendly(classifyPageContext(page.signals), true)) {
        $('analysis').hidden = true;
      }
    } else if (!ready && version === revision && page?.kind === 'html') {
      showFriendly(classifyPageContext(page.signals), false);
    }
  } catch (error) {
    // Inaccessible tabs keep the empty state; keep the reason visible.
    if (version === revision) $('info').textContent = 'Gabriel could not read this page: ' + (error?.message || error);
  } finally {
    if (revision === version) loading();
  }
}

function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

async function locate(quote, doc, citedId) {
  if (source !== doc) return;
  const target = { tabId: activeId, documentIds: [doc.documentId] };
  try {
    await chrome.scripting.insertCSS({ target, css: '::highlight(gabriel-quote){background:#cfdeef;color:#142337;text-decoration:underline}' });
    const [frame] = await chrome.scripting.executeScript({ target, func: extractPage, args: [quote, doc.tweetId || null, citedId || null] });
    if (frame.result === true) return;
  } catch { /* Keep the citation visible when its location changes. */ }
  if (source === doc) $('status').textContent = 'The quote is shown here. Gabriel could not find a unique match on this page.';
}

function appendEvidence(container, evidence) {
  const doc = source;
  if (!evidence.length) return;
  const details = element('details', '');
  details.className = 'evidence';
  details.addEventListener('toggle', () => refreshSlideScroll(details.closest('.slide')));
  details.append(element('summary', evidence.length === 1 ? 'View quote' : 'View quotes'));
  container.append(details);
  container = details;
  for (const { quote, page } of evidence) {
    container.append(element('blockquote', quote));
    const section = doc.sections?.find(section => section.page === page);
    if (page !== null && !section) {
      container.append(element('small', 'Page ' + page));
    } else if (doc.documentId) {
      if (section) container.append(element('small', doc.pages.find(source => source.page === page).label));
      const link = element('button', 'Show passage on page');
      link.className = 'quote-link';
      link.addEventListener('click', () => locate(quote, doc, section?.id));
      container.append(link);
    }
  }
}

function findingCard(finding) {
  const card = document.createElement('article');
  const origin = source.sections && source.pages.find(page => page.page === finding.evidence[0]?.page)?.label;
  if (origin) card.append(element('small', origin));
  const head = document.createElement('div');
  head.className = 'card-head';
  const heading = document.createElement('h3');
  if (finding.category) {
    const category = element('span', finding.category);
    category.className = 'cat';
    heading.append(category, ' · ');
  }
  const title = element('span', finding.title);
  title.className = 'title';
  heading.append(title);
  head.append(heading);
  card.append(head);
  const detail = element('p', finding.detail);
  detail.className = 'detail';
  card.append(detail);
  appendEvidence(card, finding.evidence);
  const suggested = element('button', finding.question);
  suggested.className = 'suggestion';
  suggested.title = 'Use this question in the conversation';
  suggested.addEventListener('click', () => {
    $('question').value = finding.question;
    $('question').focus();
    buttons();
  });
  card.append(suggested);
  return card;
}

function turnCard({ question, answer, evidence = [] }) {
  const card = document.createElement('article');
  const body = element('p', answer);
  card.append(element('h3', question), body);
  addShowMore(card, body);
  appendEvidence(card, evidence);
  return card;
}

// Renders the three Carousels. Each shows one Slide at a time. Every Finding card is rendered
// in received order. Cards that are not current are hidden, aria-hidden and inert.
const positionOf = name => {
  const length = partitionFindings(findings)[name].length;
  const stored = viewState.positions[name];
  return length ? Math.min(Math.max(Number.isInteger(stored) ? stored : 1, 1), length) : 1;
};

// A Slide that becomes current is shown collapsed.
function onSlideShown(card) {
  collapseCard(card);
  setSlideScroll(card.parentElement, false);
  return card;
}

function announce(text) { $('carousel-live').textContent = text; }

function showSlides(name, announceChange) {
  const { key, label } = displayOf(name);
  const cards = Array.from($('slide-' + key).children).filter(node => node.dataset.finding);
  const total = cards.length;
  const position = total ? positionOf(name) : 1;
  cards.forEach((card, index) => {
    const current = index + 1 === position;
    card.hidden = !current;
    if (current) { card.removeAttribute('aria-hidden'); card.inert = false; onSlideShown(card); }
    else { card.setAttribute('aria-hidden', 'true'); card.inert = true; }
  });
  $('position-' + key).textContent = total ? `${position} / ${total}` : '';
  $('position-text-' + key).textContent = total ? `Finding ${position} of ${total}` : '';
  $('prev-' + key).disabled = $('next-' + key).disabled = total < 2;
  if (announceChange && total) announce(`${label}: Finding ${position} of ${total}`);
}

function moveFinding(name, action) {
  const length = partitionFindings(findings)[name].length;
  if (length < 2) return;
  setExpanded(name, false);
  const next = carouselReducer(positionOf(name), length, action);
  setPosition(name, next);
  viewState.positions[name] = next;
  showSlides(name, true);
}

function renderFindings() {
  $('results').hidden = $('chat').hidden = false;
  clearSlides();
  if (findings.length === 0) {
    // Nothing to flag: show only the message and the Conversation form.
    $('empty-findings').hidden = false;
    $('carousels').hidden = true;
    $('carousel-live').hidden = true;
    $('carousel-live').textContent = '';
    return;
  }
  $('carousels').hidden = false;
  $('carousel-live').hidden = false;
  const partition = partitionFindings(findings);
  for (const { name, key, emptyNote } of SECTION_DISPLAY) {
    $('count-' + key).textContent = String(partition[name].length);
    if (!partition[name].length) {
      const note = element('p', emptyNote);
      note.className = 'empty-note';
      $('slide-' + key).append(note);
      showSlides(name, false);
      continue;
    }
    for (const finding of partition[name]) {
      const card = findingCard(finding);
      card.dataset.finding = '1';
      $('slide-' + key).append(card);
    }
    // Shown for every non-empty carousel. task 3.2 wires the click and the Show less state.
    $('more-' + key).hidden = false;
    showSlides(name, false);
  }
}

for (const { name, key } of SECTION_DISPLAY) {
  $('more-' + key).addEventListener('click', () => setExpanded(name, expandedName !== name));
  $('carousel-' + key).addEventListener('keydown', event => {
    if (event.key !== 'Escape' || expandedName !== name) return;
    event.preventDefault();
    setExpanded(name, false);
    $('more-' + key).focus();
  });
  for (const [id, action] of [['prev-', 'previous'], ['next-', 'next']]) {
    $(id + key).addEventListener('click', () => moveFinding(name, action));
    $(id + key).addEventListener('keydown', event => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      moveFinding(name, event.key === 'ArrowRight' ? 'next' : 'previous');
    });
  }
}

async function submit(question) {
  if (!source || request) return;
  const doc = source;
  // Captured now. The tab or window may change while the request runs.
  const entryWindowId = windowId;
  const entryTabId = activeId;
  const entryKey = currentKey();
  const controller = new AbortController();
  request = controller;
  loading(question ? 'Preparing your answer…' : 'Analyzing the document…');
  $(question ? 'send' : 'analyze').setAttribute('aria-busy', 'true');
  buttons();
  $('status').textContent = question ? 'Answering…' : 'Analyzing…';
  try {
    const active = await chrome.tabs.query({ active: true, windowId });
    if (active[0]?.id !== activeId) { await prepare(); return; }
    if (doc.documentId) {
      const [frame] = await chrome.scripting.executeScript({ target: { tabId: activeId }, func: extractPage });
      const changed = doc.kind === 'thread'
        ? frame.result?.tweetId !== doc.tweetId || JSON.stringify(frame.result?.sections) !== JSON.stringify(doc.sections)
        : compact(frame.result?.text || '') !== doc.pages[0].text;
      if (frame.documentId !== doc.documentId || changed) {
        await prepare();
        $('status').textContent = 'This page has changed. Start a new analysis to read the updated text.';
        return;
      }
    }
    if (controller.signal.aborted) return;
    const payload = { mode: doc.detected, pages: doc.pages, partial: !!doc.partial };
    if (doc.kind === 'thread') payload.thread = true;
    if (question) {
      // buildQuestionPayload supplies the sliced context and question. It cannot express
      // page numbers or threads, so the document pages and thread flag stay as built above.
      const built = buildQuestionPayload({ entry: { findings, turns, detected: doc.detected },
        freshText: docText(doc), question, partial: !!doc.partial });
      payload.question = built.question;
      payload.context = built.context;
    }
    let response;
    try {
      response = await fetch('http://127.0.0.1:4317/api/lectura', { method: 'POST',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), signal: controller.signal });
    } catch { throw new Error('Gabriel could not reach the local server. Run npm start in the extension folder.'); }
    const result = await response.json();
    if (request !== controller) return;
    if (!response.ok) throw new Error(result.error || 'The analysis could not be completed.');
    if (question) {
      const card = turnCard({ question, answer: result.answer, evidence: result.evidence });
      $('turns').append(card);
      turns.push({ question, answer: result.answer, evidence: result.evidence });
      $('question').value = '';
      viewState.draftQuestion = '';
      updateTurnsRegion();
      $('turns-region').scrollTop = $('turns-region').scrollHeight;
    } else {
      if (result.detected) doc.detected = result.detected;
      findings = result.findings;
      if (!doc.tweetId) {
        turns = [];
        $('turns').replaceChildren();
        updateTurnsRegion();
      }
      viewState = freshViewState();
      renderFindings();
      $('analysis').hidden = true;
      $('source').textContent = doc.title;
    }
    if (cacheable(doc) && source === doc) {
      const print = await docFingerprint(doc);
      if (request === controller && source === doc) {
        await storeEntry(entryKey, makeEntry({ windowId: entryWindowId, tabId: entryTabId, findings, turns,
          detected: doc.detected, fingerprint: print, url: doc.originPath, viewState }), entryWindowId);
      }
    }
    $('status').textContent = 'Analysis by Gabriel · AI';
  } catch (error) {
    if (request === controller) $('status').textContent = error.message;
  } finally {
    if (request === controller) { request = undefined; loading(); buttons(); }
  }
}

$('analysis').addEventListener('submit', event => { event.preventDefault(); submit(); });
$('question').addEventListener('input', () => { viewState.draftQuestion = $('question').value; buttons(); });
$('question').addEventListener('change', () => { viewState.draftQuestion = $('question').value; saveViewState(); });
$('ask').addEventListener('submit', event => {
  event.preventDefault();
  const q = $('question').value.trim();
  if (q) submit(q);
});

windowId = (await chrome.windows.getCurrent()).id;
chrome.tabs.onActivated.addListener(info => {
  if (info.windowId === windowId) prepare();
});
chrome.tabs.onUpdated.addListener((tabId, change, tab) => {
  if (tabId !== activeId || !tab.active || tab.windowId !== windowId) return;
  if (change.status === 'loading') reset();
  else if (change.status === 'complete' || change.url) prepare();
});
chrome.runtime.onMessage.addListener(message => {
  if (message.type === 'read-tab' && message.tabId === activeId && (!source || source.kind === 'thread')) prepare();
});
prepare();
