/*
 * Quote_Verifier for the Gabriel landing page.
 *
 * Ported from server/analysis.mjs (`normalized` and `containsQuote`). Keep the
 * two in sync by hand: the page demonstrates the same rule the real server
 * applies. Only whitespace is collapsed. Digits, punctuation, case, negation
 * and language are never altered. A match that merely extends a word or a
 * number at either edge of the quotation is rejected.
 *
 * Classic script: no import/export. Works in a browser and in a node:vm
 * sandbox created with { window: {} }.
 */
(function () {
  'use strict';

  var root = typeof window !== 'undefined' ? window : globalThis;
  root.Gabriel = root.Gabriel || {};

  var WORD = /[\p{L}\p{M}\p{N}_]/u;

  // Same as `normalized` in server/analysis.mjs.
  function normalize(text) {
    return String(text).replace(/\s+/gu, ' ').trim();
  }

  // Same boundary rule as `containsQuote` in server/analysis.mjs, but it
  // returns every accepted start index so occurrences can be counted.
  function positions(text, quote) {
    var found = [];
    if (typeof text !== 'string' || typeof quote !== 'string' || quote.length === 0) return found;
    var from = 0;
    while (from < text.length) {
      var at = text.indexOf(quote, from);
      if (at < 0) break;
      var after = at + quote.length;
      var startsInWord = WORD.test(quote[0]) && WORD.test(text[at - 1] || '');
      var endsInWord = WORD.test(quote[quote.length - 1]) && WORD.test(text[after] || '');
      if (!startsInWord && !endsInWord) found.push(at);
      from = at + 1;
    }
    return found;
  }

  // Both arguments are compared as given (callers normalize first).
  function containsQuote(sourceText, quote) {
    return positions(sourceText, quote).length > 0;
  }

  // Number of accepted occurrences after whitespace collapsing (ambiguity check).
  function countOccurrences(sourceText, quote) {
    if (typeof sourceText !== 'string' || typeof quote !== 'string') return 0;
    return positions(normalize(sourceText), normalize(quote)).length;
  }

  function verify(quote, sourceText) {
    if (typeof quote !== 'string' || normalize(quote) === '') {
      return { result: 'rejected', reason: 'The quotation is empty.' };
    }
    if (typeof sourceText !== 'string') {
      return { result: 'rejected', reason: 'The claimed page or post has no text.' };
    }
    var q = normalize(quote);
    var s = normalize(sourceText);
    if (containsQuote(s, q)) return { result: 'verified' };
    if (s.indexOf(q) >= 0) {
      return { result: 'rejected', reason: 'The quotation only matches part of a word or number.' };
    }
    return { result: 'rejected', reason: 'The quotation does not appear on the claimed page.' };
  }

  root.Gabriel.quoteVerifier = {
    normalize: normalize,
    containsQuote: containsQuote,
    countOccurrences: countOccurrences,
    verify: verify
  };
})();
