import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compact, detectDocumentType, classifyPageContext, PAGE_CONTEXT_KINDS, FRIENDLY_COMMENTS } from './src/context.js';

test('Preserves negation, amounts, exceptions and repeated clauses', () => {
  const text = ' No se cobra $1.500.\r\n\n  Salvo\u00a0el día 15.  \n No se cobra $1.500. ';
  assert.equal(compact(text), 'No se cobra $1.500.\nSalvo el día 15.\nNo se cobra $1.500.');
  assert.equal(compact(compact(text)), compact(text));
});

test('An empty document does not reuse earlier text', () => {
  compact('Contrato privado');
  assert.equal(compact(' \n\t '), '');
});

test('Recognizes document types in HTML and PDF', () => {
  for (const page of [null, 1]) {
    const detect = (text, extra) => detectDocumentType({ title: 'Documento', pages: [{ page, text }], ...extra });
    assert.equal(detect('Employment agreement'), 'contrato');
    assert.equal(detect('Contract dispute divides council'), 'auto');
    assert.equal(detect('Terms of service'), 'terminos');
    assert.equal(detect('TÉRMINOS Y CONDICIONES\nAl usar este servicio…'), 'terminos');
    assert.equal(detect('Contrato de arrendamiento\nLas partes acuerdan…'), 'contrato');
    assert.equal(detect('La alcaldía anunció el contrato.', { newsArticle: true }), 'noticia');
    assert.equal(detect('Contrato de obras genera polémica en el concejo'), 'auto');
    assert.equal(detect('Una frase sin contexto.'), 'auto');
    assert.equal(detect('Contrato de arrendamiento', { tweetId: '123' }), 'tweet');
  }
});

// --- Page context detector (task 4.2) ---

const LONG = 500;
const page = (signals) => classifyPageContext({ visibleTextLength: LONG, pathname: '/', ...signals });

test('PAGE_CONTEXT_KINDS lists the nine kinds and is frozen', () => {
  assert.deepEqual([...PAGE_CONTEXT_KINDS], ['analyzable', 'tutorial', 'reference', 'search', 'shopping', 'video', 'social-feed', 'webmail-or-app', 'blank']);
  assert.ok(Object.isFrozen(PAGE_CONTEXT_KINDS));
});

test('FRIENDLY_COMMENTS has one non-empty comment per non-analyzable kind', () => {
  assert.ok(Object.isFrozen(FRIENDLY_COMMENTS));
  const expected = PAGE_CONTEXT_KINDS.filter(kind => kind !== 'analyzable').sort();
  assert.deepEqual(Object.keys(FRIENDLY_COMMENTS).sort(), expected);
  for (const kind of expected) assert.ok(FRIENDLY_COMMENTS[kind].trim().length > 0);
  assert.equal(FRIENDLY_COMMENTS.analyzable, undefined);
});

test('Tutorial signals', () => {
  assert.equal(page({ hostname: 'docs.example.com', codeRatio: 0.1 }), 'tutorial');
  assert.equal(page({ hostname: 'developer.mozilla.org', codeRatio: 0.2 }), 'tutorial');
  assert.equal(page({ hostname: 'example.com', schemaTypes: ['https://schema.org/HowTo'] }), 'tutorial');
  assert.equal(page({ hostname: 'example.com', codeRatio: 0.5 }), 'tutorial');
  assert.equal(page({ hostname: 'example.com', pathname: '/tutorials/intro', codeRatio: 0.2 }), 'tutorial');
  assert.equal(page({ hostname: 'docs.example.com', codeRatio: 0 }), 'analyzable');
  assert.equal(page({ hostname: 'example.com', codeRatio: 0.39 }), 'analyzable');
});

test('Search signals', () => {
  assert.equal(page({ hostname: 'example.com', pathname: '/search', hasSearchForm: true }), 'search');
  assert.equal(page({ hostname: 'www.google.com', pathname: '/search' }), 'search');
  assert.equal(page({ hostname: 'duckduckgo.com', pathname: '/' }), 'analyzable');
  assert.equal(page({ hostname: 'example.com', pathname: '/search' }), 'analyzable');
});

test('Shopping signals', () => {
  assert.equal(page({ hostname: 'www.amazon.com', pathname: '/dp/B000', hasCartOrPriceSignals: true }), 'shopping');
  assert.equal(page({ hostname: 'example.com', schemaTypes: ['Product'] }), 'shopping');
  assert.equal(page({ hostname: 'example.com', pathname: '/checkout', hasCartOrPriceSignals: true }), 'shopping');
  assert.equal(page({ hostname: 'example.com', pathname: '/', hasCartOrPriceSignals: true }), 'analyzable');
});

test('Video signals, including YouTube and Kick regressions', () => {
  assert.equal(page({ hostname: 'www.youtube.com', pathname: '/watch' }), 'video');
  assert.equal(page({ hostname: 'youtu.be', pathname: '/abc' }), 'video');
  assert.equal(page({ hostname: 'kick.com', pathname: '/streamer' }), 'video');
  assert.equal(page({ hostname: 'example.com', isKnownVideoHost: true }), 'video');
  assert.equal(page({ hostname: 'example.com', schemaTypes: ['VideoObject'] }), 'video');
});

test('Social feed signals', () => {
  assert.equal(page({ hostname: 'www.facebook.com', visibleTextLength: 800 }), 'social-feed');
  assert.equal(page({ hostname: 'x.com', pathname: '/' }), 'social-feed');
  assert.equal(page({ hostname: 'www.reddit.com', visibleTextLength: 5000 }), 'analyzable');
  assert.equal(page({ hostname: 'x.com', pathname: '/user/status/123' }), 'analyzable');
});

test('Webmail and app signals', () => {
  assert.equal(page({ hostname: 'mail.google.com' }), 'webmail-or-app');
  assert.equal(page({ hostname: 'outlook.office.com' }), 'webmail-or-app');
  assert.equal(page({ hostname: 'example.com', hasComposeOrInboxSignals: true }), 'webmail-or-app');
});

test('Blank pages', () => {
  assert.equal(classifyPageContext({ hostname: 'example.com', pathname: '/', visibleTextLength: 0 }), 'blank');
  assert.equal(classifyPageContext({ hostname: 'example.com', pathname: '/', visibleTextLength: 19 }), 'blank');
  assert.equal(classifyPageContext({ hostname: 'example.com', pathname: '/', visibleTextLength: 20 }), 'analyzable');
});

test('Conflicting strong signals resolve to analyzable', () => {
  assert.equal(page({ hostname: 'www.youtube.com', pathname: '/watch', hasComposeOrInboxSignals: true }), 'analyzable');
  assert.equal(page({ hostname: 'docs.example.com', codeRatio: 0.5, schemaTypes: ['Product'] }), 'analyzable');
  assert.equal(page({ hostname: 'www.facebook.com', codeRatio: 0.5 }), 'analyzable');
});

test('Existing analyzable presentations win over other signals', () => {
  assert.equal(page({ hostname: 'www.youtube.com', schemaTypes: ['NewsArticle'] }), 'analyzable');
  assert.equal(page({ hostname: 'docs.example.com', pathname: '/terms', codeRatio: 0.9 }), 'analyzable');
  assert.equal(page({ hostname: 'example.com', schemaTypes: ['https://schema.org/Article'], codeRatio: 0.9 }), 'analyzable');
});

test('Malformed signals never throw and return a known kind', () => {
  for (const signals of [undefined, null, 'x', 42, [], {}, { hostname: 5, pathname: {}, schemaTypes: 'x', codeRatio: NaN, visibleTextLength: 'a' }]) {
    assert.ok(PAGE_CONTEXT_KINDS.includes(classifyPageContext(signals)));
  }
});

// --- Reference page regression (task 1.11) ---

const NN = { hostname: 'www.nngroup.com', pathname: '/articles/ui-elements-glossary/', title: 'Glossary of User Interface Terms (UX Glossary)', visibleTextLength: 12000 };

test('nngroup glossary regression is reference, even with author/date metadata', () => {
  assert.equal(classifyPageContext({ ...NN, publicationMetadata: true }), 'reference');
  assert.equal(classifyPageContext(NN), 'reference');
});

test('nngroup glossary is reference from the path slug alone', () => {
  assert.equal(classifyPageContext({ ...NN, title: '', publicationMetadata: true }), 'reference');
  const noTitle = { ...NN }; delete noTitle.title;
  assert.equal(classifyPageContext(noTitle), 'reference');
});

test('nngroup glossary is reference from the title alone', () => {
  assert.equal(classifyPageContext({ ...NN, pathname: '/articles/ui/', publicationMetadata: true }), 'reference');
  assert.equal(classifyPageContext({ ...NN, pathname: '/' }), 'reference');
});

test('Glossary counter-examples stay analyzable', () => {
  assert.equal(classifyPageContext({ ...NN, schemaTypes: ['NewsArticle'] }), 'analyzable');
  assert.equal(classifyPageContext({ ...NN, pathname: '/terms/' }), 'analyzable');
  assert.equal(classifyPageContext({ ...NN, hostname: 'x.com', pathname: '/someone/status/123' }), 'analyzable');
  assert.equal(classifyPageContext({ ...NN, hostname: 'twitter.com', pathname: '/someone/status/123' }), 'analyzable');
});

test('Publication metadata with only a weak word and structural signals stays analyzable', () => {
  assert.equal(classifyPageContext({
    hostname: 'example.com', pathname: '/articles/style-guide/', title: 'Our style',
    visibleTextLength: 12000, publicationMetadata: true, definitionEntryCount: 30, internalLinkRatio: 0.6,
  }), 'analyzable');
});

test('A weak word alone, without a structural signal, stays analyzable', () => {
  const base = { hostname: 'example.com', visibleTextLength: 12000 };
  assert.equal(classifyPageContext({ ...base, pathname: '/guide/' }), 'analyzable');
  assert.equal(classifyPageContext({ ...base, pathname: '/guide/', definitionEntryCount: 3, internalLinkRatio: 0.9 }), 'analyzable');
  assert.equal(classifyPageContext({ ...base, pathname: '/', title: 'Terms we use' }), 'analyzable');
});

test('A tutorial and reference conflict resolves to tutorial', () => {
  assert.equal(classifyPageContext({ hostname: 'example.com', pathname: '/glossary/', visibleTextLength: 12000, codeRatio: 0.5 }), 'tutorial');
});

test('A news article URL with an ordinary title stays analyzable', () => {
  assert.equal(classifyPageContext({
    hostname: 'www.example-news.com', pathname: '/2024/05/city-council-vote', title: 'Council votes on budget',
    visibleTextLength: 6000, publicationMetadata: true,
  }), 'analyzable');
});

test('Prose step-by-step guides are tutorials even with a generic Article schema', () => {
  const guide = { hostname: 'www.brainspro.com', pathname: '/blog/guia-video-tutorial/', schemaTypes: ['BlogPosting'],
    title: 'Guía para hacer un video tutorial en 7 sencillos pasos - BrainsPro', visibleTextLength: 6000, publicationMetadata: true, stepCount: 7 };
  assert.equal(classifyPageContext(guide), 'tutorial');
  assert.equal(classifyPageContext({ ...guide, title: 'How to record a tutorial video' }), 'tutorial');
  // Needs visible steps, a how-to title and no news schema.
  assert.equal(classifyPageContext({ ...guide, stepCount: 1 }), 'analyzable');
  assert.equal(classifyPageContext({ ...guide, title: 'Opinión: el futuro del vídeo' }), 'analyzable');
  assert.equal(classifyPageContext({ ...guide, schemaTypes: ['NewsArticle'] }), 'analyzable');
  assert.equal(classifyPageContext({ ...guide, pathname: '/terms/' }), 'analyzable');
});
