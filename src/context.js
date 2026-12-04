// Keep every clause and repeated passage in source order. Only compact layout whitespace.
export function compact(text) {
  return text.split(/\r\n|[\r\n]/u)
    .map(line => line.replace(/[^\S\r\n]+/gu, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

// Only trust explicit headings and publisher metadata here. Classify prose during analysis.
export function detectDocumentType({ title, pages, newsArticle, tweetId }) {
  if (tweetId) return 'tweet';
  if (newsArticle) return 'noticia';
  const headings = [pages[0]?.text.split('\n', 1)[0], title].filter(Boolean);
  for (const heading of headings) {
    const text = heading.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[_-]+/g, ' ').trim();
    if (/^(?:terminos y condiciones|(?:terminos|condiciones)(?: generales)? de (?:uso|servicio|venta)|terms (?:and conditions|of (?:service|use)))\s*(?:$|[.|:–—]|del? |para )/.test(text)) return 'terminos';
    if (/^(?:(?:lease|rental|employment|service|purchase|confidentiality) )?(?:agreement|contract)\s*(?:$|\.pdf$|[|–—])/i.test(text)) return 'contrato';
    if (/^(?:contrato|convenio)(?: de (?:arrendamiento|compraventa|trabajo|servicios|prestacion de servicios|confidencialidad|suministro|alquiler|colaboracion))?\s*(?:$|\.pdf$|[|–—])/.test(text)) return 'contrato';
  }
  return 'auto';
}

export const PAGE_CONTEXT_KINDS = Object.freeze(['analyzable', 'tutorial', 'reference', 'search', 'shopping', 'video', 'social-feed', 'webmail-or-app', 'blank']);

export const FRIENDLY_COMMENTS = Object.freeze({
  tutorial: 'I hope you learn a lot here.',
  reference: 'This looks like a glossary or reference page. Open a specific article and I will be here.',
  search: 'Looks like you are searching. Open a result and I will be here.',
  shopping: 'Happy shopping. I have nothing to read in a store page.',
  video: 'Enjoy the video. I only read text on the page.',
  'social-feed': 'Just scrolling? Open a single post or thread and I can read it.',
  'webmail-or-app': 'This looks like an app or inbox, so I will stay out of the way.',
  blank: 'This page is empty for now. Nothing to read yet.'
});

const ANALYZABLE_SCHEMA = /^(?:news|report|analysis|opinion|review|blog)?(?:article|posting)$|^(?:newsarticle|reportagenewsarticle|analysisnewsarticle|opinionnewsarticle|liveblogposting)$/i;
const ANALYZABLE_PATH = /(?:^|\/)(?:terms|tos|terminos|condiciones|legal|privacy|contract|agreement|contrato)(?:[\/\-_.]|$)/i;
const NEWS_SCHEMA = /news|report|analysis|opinion|review|liveblog/i;
const HOW_TO_TITLE = /\b(?:guia (?:para|de)|como (?:hacer|crear|instalar|configurar|usar|empezar)|paso a paso|\d+ (?:(?:sencillos|simples|faciles|basicos) )?pasos|tutorial|how to|step[- ]by[- ]step|\d+ (?:easy |simple )?steps)\b/;
const X_HOST = /(?:^|\.)(?:x|twitter)\.com$/i;
const VIDEO_HOST = /(?:^|\.)(?:youtube\.com|youtu\.be|kick\.com)$/i;
const SOCIAL_HOST = /(?:^|\.)(?:facebook\.com|instagram\.com|tiktok\.com|threads\.net|linkedin\.com|reddit\.com|x\.com|twitter\.com|bsky\.app|mastodon\.social)$/i;
const MAIL_HOST = /^(?:mail|outlook|webmail|calendar)\.|(?:^|\.)(?:mail\.google\.com|outlook\.live\.com|outlook\.office\.com|mail\.yahoo\.com|proton\.me|web\.whatsapp\.com|slack\.com|app\.slack\.com|discord\.com|notion\.so|figma\.com|docs\.google\.com|trello\.com)$/i;
const SHOP_HOST = /(?:^|\.)(?:amazon\.[a-z.]+|ebay\.[a-z.]+|aliexpress\.com|etsy\.com|mercadolibre\.[a-z.]+|walmart\.com|temu\.com|shein\.com)$/i;
const TUTORIAL_HOST = /^(?:docs|learn|developer|developers|tutorials?|courses?|wiki)\.|(?:^|\.)(?:w3schools\.com|developer\.mozilla\.org|readthedocs\.io|stackoverflow\.com|freecodecamp\.org|udemy\.com|coursera\.org|khanacademy\.org)$/i;
const TUTORIAL_PATH = /(?:^|\/)(?:tutorials?|how-?to|docs?|documentation|guide|guides|course|courses|lessons?|learn|reference|api)(?:[\/\-_.]|$)/i;
const SEARCH_PATH = /(?:^|\/)(?:search|results|s)(?:[\/\-_.]|$)/i;
const SHOP_PATH = /(?:^|\/)(?:cart|checkout|basket|shop|store|product|products|dp|buy)(?:[\/\-_.]|$)/i;
const TUTORIAL_SCHEMA = /^(?:howto|course|learningresource|techarticle|apireference)$/i;
const SHOP_SCHEMA = /^(?:product|offer|aggregateoffer|itemlist|store|onlinestore)$/i;
const VIDEO_SCHEMA = /^(?:videoobject|videogame)$/i;
// Path words match anywhere in a segment when delimited by '/', '-', '_' or '.' (e.g. 'ui-elements-glossary').
const STRONG_REFERENCE_PATH = /(?:^|[\/\-_.])(?:glossary|dictionary|encyclopedia|wiki|cheatsheet|definitions)(?:[\/\-_.]|$)/i;
const WEAK_REFERENCE_PATH = /(?:^|[\/\-_.])(?:reference|guide|guides|faq)(?:[\/\-_.]|$)/i;
const STRONG_REFERENCE_TITLE = /\bglossary\b|\ba[\s-]?(?:to[\s-])?z\b|\bdictionary\b/i;
const WEAK_REFERENCE_TITLE = /\bterms\b/i;
const MIN_TEXT = 20;
const LONG_FORM = 3000;

// Pure and conservative. A kind wins only when it is the single kind with a strong signal.
// Conflicting or weak signals resolve to 'analyzable', so a page is never hidden by a guess.
export function classifyPageContext(signals) {
  const s = signals && typeof signals === 'object' ? signals : {};
  const host = typeof s.hostname === 'string' ? s.hostname.toLowerCase() : '';
  const path = typeof s.pathname === 'string' ? s.pathname.toLowerCase() : '/';
  const schema = Array.isArray(s.schemaTypes) ? s.schemaTypes.filter(t => typeof t === 'string').map(t => t.replace(/^.*[\/#]/, '')) : [];
  const codeRatio = Number.isFinite(s.codeRatio) ? s.codeRatio : 0;
  const length = Number.isFinite(s.visibleTextLength) ? s.visibleTextLength : 0;
  const title = typeof s.title === 'string' ? s.title : '';
  const definitionEntries = Number.isFinite(s.definitionEntryCount) ? s.definitionEntryCount : 0;
  const linkRatio = Number.isFinite(s.internalLinkRatio) ? s.internalLinkRatio : 0;
  const structuralReference = definitionEntries >= 15 || (linkRatio >= 0.4 && definitionEntries >= 8);
  const strongReferenceWord = STRONG_REFERENCE_PATH.test(path) || STRONG_REFERENCE_TITLE.test(title);

  // A step-by-step guide has a how-to title and visible steps. A generic Article/BlogPosting schema
  // does not make it analyzable, but news-type schemas, legal paths and X posts still do.
  const stepCount = Number.isFinite(s.stepCount) ? s.stepCount : 0;
  const normalizedTitle = title.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  if (HOW_TO_TITLE.test(normalizedTitle) && stepCount >= 3 && !schema.some(t => NEWS_SCHEMA.test(t)) &&
      !ANALYZABLE_PATH.test(path) && !(X_HOST.test(host) && /\/status\/\d+/.test(path))) return 'tutorial';

  // Existing analyzable presentations always win.
  if (schema.some(t => ANALYZABLE_SCHEMA.test(t))) return 'analyzable';
  if (ANALYZABLE_PATH.test(path)) return 'analyzable';
  if (X_HOST.test(host) && /\/status\/\d+/.test(path)) return 'analyzable';
  if (s.publicationMetadata === true && !strongReferenceWord) return 'analyzable';

  const strong = [];
  if (s.isKnownVideoHost === true || VIDEO_HOST.test(host) || schema.some(t => VIDEO_SCHEMA.test(t))) strong.push('video');
  if (s.hasComposeOrInboxSignals === true || MAIL_HOST.test(host)) strong.push('webmail-or-app');
  if (s.hasSearchForm === true && SEARCH_PATH.test(path)) strong.push('search');
  else if (/^(?:www\.)?(?:google|bing|duckduckgo|ecosia|brave|yahoo)\.[a-z.]+$/.test(host) && SEARCH_PATH.test(path)) strong.push('search');
  if (schema.some(t => SHOP_SCHEMA.test(t)) || (s.hasCartOrPriceSignals === true && (SHOP_PATH.test(path) || SHOP_HOST.test(host)))) strong.push('shopping');
  if (SOCIAL_HOST.test(host) && length < LONG_FORM) strong.push('social-feed');
  if (schema.some(t => TUTORIAL_SCHEMA.test(t)) || codeRatio >= 0.4 || (TUTORIAL_HOST.test(host) && codeRatio >= 0.1) || (TUTORIAL_PATH.test(path) && codeRatio >= 0.1)) strong.push('tutorial');
  // Weak words (WEAK_REFERENCE_PATH / WEAK_REFERENCE_TITLE) only count together with a structural signal,
  // which already qualifies on its own, so they add nothing beyond structuralReference.
  if (strongReferenceWord || structuralReference || ((WEAK_REFERENCE_PATH.test(path) || WEAK_REFERENCE_TITLE.test(title)) && structuralReference)) strong.push('reference');
  if (length < MIN_TEXT && !strong.length && host === '' ) strong.push('blank');
  else if (length < MIN_TEXT && !strong.length && s.hasSearchForm !== true && s.hasCartOrPriceSignals !== true) strong.push('blank');

  if (strong.length === 2 && strong.includes('tutorial') && strong.includes('reference')) return 'tutorial';
  return strong.length === 1 ? strong[0] : 'analyzable';
}

export async function extractPdf(data) {
  const { getDocument, GlobalWorkerOptions } = await import('./pdf/pdf.min.mjs');
  GlobalWorkerOptions.workerSrc = new URL('./pdf/pdf.worker.min.mjs', import.meta.url).href;
  const task = getDocument({
    data,
    cMapUrl: new URL('./pdf/cmaps/', import.meta.url).href,
    cMapPacked: true,
    standardFontDataUrl: new URL('./pdf/standard_fonts/', import.meta.url).href,
    useSystemFonts: true
  });
  try {
    const pdf = await task.promise;
    const pages = [];
    const emptyPages = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n);
      const { items } = await page.getTextContent();
      const text = compact(items.filter(item => 'str' in item)
        .map(item => item.str + (item.hasEOL ? '\n' : ' ')).join(''));
      if (text) pages.push({ page: n, text });
      else emptyPages.push(n);
      page.cleanup();
    }
    return { pages, emptyPages };
  } finally {
    await task.destroy();
  }
}
