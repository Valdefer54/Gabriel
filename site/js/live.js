/*
 * Live client for the Gabriel landing page (Demo_Endpoint, same origin).
 *
 * Sends only the Lab_Fixture's own text to /api/analyze, maps the response onto
 * the shapes the Simulator already renders ({ findings, log } and
 * { answer, quotes }), and re-verifies every returned quotation with
 * quote-verifier.js before anything is shown. A Finding is kept only when all
 * of its quotations verify. Any failure becomes a fallback decision so the
 * caller can show the Prepared_Examples instead.
 *
 * The response fields follow what src/panel.js reads from the server:
 * findings[].{ category, title, detail, question, evidence[].{ quote, page } }
 * and { answer, evidence[] } for a question.
 *
 * No storage, cookie, console output or third-party request. Classic script:
 * no import/export. Works in a browser and in a node:vm sandbox.
 */
(function () {
  'use strict';

  var root = typeof window !== 'undefined' ? window : globalThis;
  var G = (root.Gabriel = root.Gabriel || {});

  var ENDPOINT = '/api/analyze';
  var TIMEOUT_MS = 90000;
  var MAX_CONTEXT = 6000;
  // Site fixture id -> Demo_Endpoint fixtureId.
  var ENDPOINT_IDS = { atlantic: 'atlantic', 'x-post': 'x', 'uber-terms': 'uber' };

  var MESSAGES = {
    unavailable: 'Live analysis is unavailable right now.',
    unconfigured: 'The live demo is not configured.',
    limit: 'The demo limit has been reached. Try again later.',
    file: 'Live analysis needs the deployed or locally served page. This page was opened as a file.',
    unverified: 'The live analysis could not be verified against the page.'
  };

  function verifier() {
    var v = G.quoteVerifier;
    if (!v || typeof v.verify !== 'function') throw new Error('Quote_Verifier is not loaded.');
    return v;
  }

  function isFileProtocol() {
    var loc = root.location;
    if (!loc || typeof loc.protocol !== 'string') return false;
    return loc.protocol !== 'http:' && loc.protocol !== 'https:';
  }

  function endpointId(fixture) {
    return fixture && Object.prototype.hasOwnProperty.call(ENDPOINT_IDS, fixture.id) ? ENDPOINT_IDS[fixture.id] : null;
  }

  // Pages (article, document) or posts (thread) as one list of units, the same
  // order and ids the Simulator uses.
  function units(fixture) {
    if (!fixture) return [];
    if (Array.isArray(fixture.posts)) {
      return fixture.posts.map(function (p) {
        return { id: p.index, label: 'Post ' + p.index, text: p.text };
      });
    }
    return (fixture.pages || []).map(function (p) {
      return { id: p.page, label: p.label || 'Page ' + p.page, text: p.text };
    });
  }

  // The exact text the Fixture_Text_Registry holds: unit texts joined with '\n'.
  function registryText(fixture) {
    return units(fixture).map(function (u) { return u.text; }).join('\n');
  }

  // A claimed page maps to a unit by id. A null page is valid only for a
  // single-unit document, as in src/panel.js validation.
  function unitFor(fixture, page) {
    var list = units(fixture);
    if (page === null || page === undefined) return list.length === 1 ? list[0] : null;
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === page) return list[i];
    }
    return null;
  }

  function originLabel(fixture, page) {
    var unit = unitFor(fixture, page);
    if (unit) return unit.label;
    return (fixture && Array.isArray(fixture.posts) ? 'Post ' : 'Page ') + page;
  }

  // Verifies one evidence list. Appends one log entry per quotation.
  // Returns { ok, quotes } where quotes use the Simulator's quote shape.
  function checkEvidence(fixture, evidence, log) {
    var v = verifier();
    var ok = Array.isArray(evidence) && evidence.length > 0;
    var quotes = [];
    (Array.isArray(evidence) ? evidence : []).forEach(function (e) {
      var quote = e && typeof e.quote === 'string' ? e.quote : '';
      var page = e && e.page !== undefined ? e.page : null;
      var unit = unitFor(fixture, page);
      var verdict = unit
        ? v.verify(quote, unit.text)
        : { result: 'rejected', reason: 'The claimed page or post does not exist.' };
      var entry = {
        quote: quote,
        claimedPage: page,
        label: originLabel(fixture, unit ? unit.id : page),
        result: verdict.result === 'verified' ? 'verified' : 'rejected',
        source: 'live'
      };
      if (entry.result === 'rejected') {
        entry.reason = verdict.reason || 'The quotation could not be verified.';
        ok = false;
      } else {
        quotes.push({
          quote: quote,
          page: unit.id,
          label: unit.label,
          match: v.countOccurrences(unit.text, quote) === 1 ? 'unique' : 'ambiguous'
        });
      }
      log.push(entry);
    });
    return { ok: ok, quotes: quotes };
  }

  // Re-verifies every quotation of every returned Finding. Returns
  // { findings, log } in the shape of runAnalysis; log entries carry source 'live'.
  function reverify(fixture, liveFindings) {
    var findings = [];
    var log = [];
    (Array.isArray(liveFindings) ? liveFindings : []).forEach(function (f, index) {
      if (!f || typeof f !== 'object') return;
      var checked = checkEvidence(fixture, f.evidence, log);
      if (!checked.ok) return;
      findings.push({
        id: 'live-' + (index + 1),
        category: typeof f.category === 'string' ? f.category : '',
        title: String(f.title == null ? '' : f.title),
        explanation: String(f.detail == null ? (f.explanation == null ? '' : f.explanation) : f.detail),
        question: typeof f.question === 'string' && f.question ? f.question : null,
        origin: checked.quotes[0].label,
        quotes: checked.quotes
      });
    });
    return { findings: findings, log: log };
  }

  // Same check for a question's answer. An answer with no evidence is the
  // server's "the text does not answer" reply and carries no quotation.
  function reverifyAnswer(fixture, data) {
    var log = [];
    var evidence = Array.isArray(data.evidence) ? data.evidence : [];
    if (evidence.length === 0) return { ok: true, quotes: [], log: log };
    var checked = checkEvidence(fixture, evidence, log);
    return { ok: checked.ok, quotes: checked.quotes, log: log };
  }

  // Resolves with { response, data }. Rejects with { kind: 'timeout' | 'network' }.
  function fetchLive(fixture, question, conversationContext) {
    var id = endpointId(fixture);
    if (!id || typeof root.fetch !== 'function') return Promise.reject({ kind: 'network' });
    var body = { fixtureId: id, text: registryText(fixture) };
    if (question) {
      body.question = String(question);
      body.context = String(conversationContext || '').slice(-MAX_CONTEXT);
    }
    var controller = typeof AbortController === 'function' ? new AbortController() : null;
    var timedOut = false;
    var timer = setTimeout(function () {
      timedOut = true;
      if (controller) controller.abort();
    }, TIMEOUT_MS);
    var options = {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    };
    if (controller) options.signal = controller.signal;
    function failure(error) {
      clearTimeout(timer);
      var aborted = timedOut || (error && error.name === 'AbortError');
      return { kind: aborted ? 'timeout' : 'network' };
    }
    var request;
    try {
      request = Promise.resolve(root.fetch(ENDPOINT, options));
    } catch (error) {
      return Promise.reject(failure(error));
    }
    return request.then(function (response) {
      return Promise.resolve(response.json()).then(function (data) {
        clearTimeout(timer);
        return { response: response, data: data };
      }, function () {
        if (timedOut) throw failure();
        clearTimeout(timer);
        return { response: response, data: null };
      });
    }, function (error) {
      throw failure(error);
    });
  }

  function fallback(reason, message) {
    return { kind: 'fallback', reason: reason, message: message };
  }

  // Turns a settled fetchLive() outcome, or its rejection, into
  // { kind: 'live', findings, log } (or { kind: 'live', answer, quotes, log } for
  // a question) or { kind: 'fallback', reason, message }. `fixture` is needed to
  // re-verify a 200 body; `question` says whether an answer is expected.
  function classify(outcome, fixture, question) {
    if (!outcome || typeof outcome !== 'object') return fallback('error', MESSAGES.unavailable);
    if (outcome.kind === 'timeout') return fallback('timeout', MESSAGES.unavailable);
    if (outcome.kind === 'network') return fallback('network', MESSAGES.unavailable);
    if (outcome.kind === 'file') return fallback('file', MESSAGES.file);
    var status = outcome.response && outcome.response.status;
    var data = outcome.data;
    if (typeof status !== 'number') return fallback('error', MESSAGES.unavailable);
    if (status === 429) {
      var said = data && typeof data.error === 'string' && data.error.trim() ? data.error : MESSAGES.limit;
      return fallback('limit', said);
    }
    if (status === 503) return fallback('unconfigured', MESSAGES.unconfigured);
    if (status >= 500) return fallback('server', MESSAGES.unavailable);
    if (status < 200 || status > 299) return fallback('error', MESSAGES.unavailable);
    if (!data || typeof data !== 'object' || Array.isArray(data)) return fallback('malformed', MESSAGES.unavailable);
    if (!fixture) return fallback('error', MESSAGES.unavailable);
    if (question) {
      if (typeof data.answer !== 'string' || !data.answer.trim()) return fallback('malformed', MESSAGES.unavailable);
      var checked = reverifyAnswer(fixture, data);
      if (!checked.ok) return fallback('unverified', MESSAGES.unverified);
      return { kind: 'live', answer: data.answer.trim(), quotes: checked.quotes, log: checked.log };
    }
    if (!Array.isArray(data.findings)) return fallback('malformed', MESSAGES.unavailable);
    var result = reverify(fixture, data.findings);
    return { kind: 'live', findings: result.findings, log: result.log };
  }

  // Decision for the caller before any request: on a non-http(s) page (file://)
  // no fetch happens and the Prepared_Examples are used.
  function preflight() {
    return isFileProtocol() ? { kind: 'fallback', reason: 'file', message: MESSAGES.file } : null;
  }

  G.live = {
    isFileProtocol: isFileProtocol,
    registryText: registryText,
    reverify: reverify,
    fetchLive: fetchLive,
    classify: classify,
    preflight: preflight,
    messages: MESSAGES
  };
})();
