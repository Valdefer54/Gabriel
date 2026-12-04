import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateInput, verifyOutput, makeMessages, NO_SUMMARY } from './analysis.mjs';
import { createLocalServer, extensionOrigin } from './http.mjs';

const pages = [{ page: 1, text: 'Habrá previo aviso.' }, { page: 2, text: 'El aviso será de 30 días.' }];
const input = { mode: 'contrato', pages, question: 'How much notice is required?' };
const result = { answer: 'The appendix specifies 30 days.', evidence: [{ quote: 'El aviso será de 30 días.', page: 2 }] };

test('Verifies the quote and page across layout breaks', () => {
  assert.deepEqual(verifyOutput(result, { ...input, pages: [pages[0], { page: 2, text: 'El aviso será de\n30 días.' }] }), result);
  for (const evidence of [[{ quote: '60 días.', page: 2 }], [{ quote: '30 días.', page: 1 }], []]) {
    assert.throws(() => verifyOutput({ ...result, evidence }, input), /verified/);
  }
});
test('Allows abstention and empty findings', () => {
  assert.deepEqual(verifyOutput({ findings: [] }, { mode: 'noticia', pages }), { findings: [] });
  assert.deepEqual(verifyOutput({ insufficient: true }, input).evidence, []);
});
test('Checks both sides of a contradiction', () => {
  const finding = { title: 'Notice', detail: 'Check both time limits.', question: 'Which applies?', evidence: [...result.evidence, { quote: '15 días', page: 1 }] };
  assert.throws(() => verifyOutput({ findings: [finding] }, { mode: 'contrato', pages }), /verified/);
});
test('Rejects oversized and empty input and isolates source text', () => {
  assert.throws(() => validateInput({ ...input, pages: [{ page: null, text: 'A'.repeat(160001) }] }), /160,000/);
  assert.throws(() => validateInput({ ...input, pages: [] }));
  const [system, user] = makeMessages(input);
  assert.match(system.content, /plain English regardless of the source language/);
  assert.ok(!system.content.includes(pages[0].text));
  assert.deepEqual(JSON.parse(user.content).document, pages);
});
test('Restricts origins and verifies provider output', async t => {
  let calls = 0;
  const server = createLocalServer(async () => { calls++; return result; });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const post = origin => fetch('http://127.0.0.1:' + server.address().port + '/api/lectura', {
    method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: JSON.stringify(input)
  });
  assert.equal((await post('https://example.com')).status, 403);
  assert.equal(calls, 0);
  assert.deepEqual(await (await post(extensionOrigin)).json(), result);
});
test('Rejects a partial match inside a number', () => {
  assert.throws(() => verifyOutput({ answer: '30 días.', evidence: [{ quote: '30 días.', page: 2 }] },
    { ...input, pages: [{ page: 2, text: 'El plazo es de 130 días.' }] }), /verified/);
});

test('Sends the source and returns the provider JSON', async t => {
  const { askDeepSeek } = await import('./analysis.mjs');
  const previous = process.env.DEEPSEEK_API_KEY;
  process.env.DEEPSEEK_API_KEY = 'test-key';
  t.after(() => {
    if (previous === undefined) delete process.env.DEEPSEEK_API_KEY;
    else process.env.DEEPSEEK_API_KEY = previous;
  });
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://api.deepseek.com/chat/completions');
    const body = JSON.parse(options.body);
    assert.equal(body.response_format.type, 'json_object');
    assert.equal(body.tools, undefined);
    assert.deepEqual(JSON.parse(body.messages[1].content).document, pages);
    return Response.json({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(result) } }] });
  });
  assert.deepEqual(await askDeepSeek(input, new AbortController().signal), result);
});

test('Validates automatic classification and evidence', () => {
  const doc = { mode: 'auto', pages };
  validateInput(doc);
  assert.match(makeMessages(doc)[0].content, /Return \{"detected":[^,]+,"findings":/);
  for (const detected of ['noticia', 'tweet', 'contrato', 'terminos', 'otro']) {
    const output = { detected, findings: [] };
    assert.deepEqual(verifyOutput(output, doc), output);
    validateInput({ ...doc, mode: detected });
  }
  for (const detected of [undefined, 'auto', '__proto__']) {
    assert.throws(() => verifyOutput({ detected, findings: [] }, doc), /verified/);
  }
  assert.throws(() => verifyOutput({ detected: 'terminos', answer: '60 días', evidence: [{ quote: '60 días', page: 2 }] },
    { ...doc, question: 'What is the deadline?' }), /verified/);
  assert.match(makeMessages({ ...doc, mode: 'terminos' })[0].content, /renewals/);
});

test('Supports multiple evidence-backed categories per post', () => {
  const phrases = ['El concejo anunció la votación.', 'Denunció un cartel que excluía a familias por su religión.', 'Dos locales lo hicieron, así que todos lo hacen.'];
  const doc = { mode: 'tweet', pages: [{ page: null, text: phrases.join(' ') }] };
  const findings = ['News', 'Possible hate speech', 'Possible fallacy'].map((category, i) => ({
    category, title: category, detail: phrases[i], question: 'What does the text say?',
    evidence: [{ quote: phrases[i], page: null }]
  }));
  for (const mode of ['auto', 'tweet']) {
    const output = mode === 'auto' ? { detected: 'tweet', findings } : { findings };
    assert.deepEqual(verifyOutput(output, { ...doc, mode }), output);
  }
  assert.deepEqual(verifyOutput({ findings: [] }, doc), { findings: [] });
  for (const invalid of [{ category: 'Rumor' }, { category: findings[1].category }, { evidence: [{ quote: 'Otra frase.', page: null }] }]) {
    assert.throws(() => verifyOutput({ findings: [{ ...findings[0], ...invalid }, findings[1]] }, doc), /verified/);
  }
  const followup = { ...doc, question: 'In which city?', context: 'We were discussing the council.' };
  const user = JSON.parse(makeMessages(followup)[1].content);
  assert.equal(user.question, followup.question);
  assert.equal(user.conversation, followup.context);
  assert.deepEqual(verifyOutput({ insufficient: true }, followup).evidence, []);
});

test('Checks evidence against the cited post', () => {
  const doc = { mode: 'tweet', thread: true, pages: [
    { page: 1, label: 'Original post', text: 'Hoy abre la biblioteca.' },
    { page: 2, label: 'Reply 1', text: 'Una cerró, así que todas cierran.' }
  ] };
  validateInput(doc);
  const makeFinding = (category, source) => ({ category, title: 'Reading', detail: 'Detail', question: 'What happened?',
    evidence: [{ page: source.page, quote: source.text }] });
  const findings = doc.pages.map(source => makeFinding('Possible fallacy', source));
  assert.deepEqual(verifyOutput({ findings }, doc), { findings });
  const mixed = { ...findings[0], evidence: findings.flatMap(f => f.evidence) };
  assert.throws(() => verifyOutput({ findings: [mixed] }, doc), /verified/);
  const question = { ...doc, question: 'What does the reply say?' };
  assert.throws(() => verifyOutput({ answer: 'Todas cierran.', evidence: [{ page: 1, quote: 'todas cierran' }] }, question), /verified/);
  assert.deepEqual(verifyOutput({ answer: 'Two positions.', evidence: mixed.evidence }, question).evidence, mixed.evidence);
  assert.throws(() => validateInput({ ...doc, pages: [{ page: null, text: 'Sin origen.' }] }), /thread/);
});

test('Supports humor, sarcasm and ragebait with attribution', () => {
  const examples = [
    ['Meme or humor', '[Alt text] Expectativa: chef profesional. Realidad: cereal con agua.'],
    ['Possible sarcasm', '¡Qué puntualidad! Apenas llevamos dos horas esperando.'],
    ['Possible ragebait', 'Si te enfadaste, ven a pelear en los comentarios.']
  ];
  const pages = examples.map(([, text], i) => ({ page: i + 1, label: 'Post ' + (i + 1), text }));
  const doc = { mode: 'tweet', thread: true, pages };
  const findings = examples.map(([category, text], i) => ({ category, title: category, detail: 'Reading the tone',
    question: 'Which words suggest that?', evidence: [{ page: i + 1, quote: text.replace('[Alt text] ', '') }] }));
  assert.deepEqual(verifyOutput({ findings }, doc), { findings });
  const misattributed = { ...findings[2], evidence: [{ ...findings[2].evidence[0], page: 1 }] };
  assert.throws(() => verifyOutput({ findings: [misattributed] }, doc), /verified/);
});

test('Requires a critical reading category for news in explicit and automatic modes', () => {
  const quote = 'Dos concejales llegaron tarde, por eso ninguno cumple.';
  const finding = {
    category: 'Possible fallacy', title: 'Two cases become a rule',
    detail: 'The source points to two council members. Those two cases tell us little about the attendance of the others.',
    question: 'What do the other attendance records show?', evidence: [{ page: null, quote }]
  };
  for (const mode of ['noticia', 'auto']) {
    const doc = { mode, pages: [{ page: null, text: quote }] };
    const output = { ...(mode === 'auto' ? { detected: 'noticia' } : {}), findings: [finding] };
    assert.deepEqual(verifyOutput(output, doc), output);
    for (const category of [undefined, 'Summary']) {
      assert.throws(() => verifyOutput({ ...output, findings: [{ ...finding, category }] }, doc), /verified/);
    }
  }
});

test('every mode includes the no-summary instruction with and without a question', () => {
  for (const mode of ['tweet', 'terminos', 'otro', 'noticia', 'contrato', 'auto']) {
    for (const question of [undefined, 'What is the deadline?']) {
      const input = question ? { mode, pages, question } : { mode, pages };
      validateInput(input);
      assert.ok(makeMessages(input)[0].content.includes(NO_SUMMARY), `${mode} ${question ? 'with' : 'without'} question`);
    }
  }
});

import { verifyOrSalvage, analyzeVerified } from './analysis.mjs';
import { test as salvageTest } from 'node:test';
import salvageAssert from 'node:assert/strict';

salvageTest('verifyOrSalvage keeps verified findings and drops the unverifiable one', () => {
  const input = { mode: 'terminos', pages: [{ page: 1, text: 'El aviso será de 30 días. El cargo es de COP 6.500.' }] };
  const good = { title: 'Aviso', detail: 'Plazo.', question: '¿Cuándo?', evidence: [{ quote: 'El aviso será de 30 días.', page: 1 }] };
  const bad = { title: 'Cargo', detail: 'Monto.', question: '¿Cuánto?', evidence: [{ quote: 'COP 8.500', page: 1 }] };
  salvageAssert.deepEqual(verifyOrSalvage({ findings: [bad, good] }, input).findings.map(f => f.title), ['Aviso']);
  salvageAssert.throws(() => verifyOrSalvage({ findings: [bad] }, input), /verified/);
  salvageAssert.throws(() => verifyOrSalvage({ answer: 'x', evidence: [{ quote: 'COP 8.500', page: 1 }] }, { ...input, question: '¿Cuánto?' }), /verified/);
});

salvageTest('analyzeVerified retries once when nothing verifies', async () => {
  const input = { mode: 'terminos', pages: [{ page: 1, text: 'El aviso será de 30 días.' }] };
  const good = { title: 'Aviso', detail: 'Plazo.', question: '¿Cuándo?', evidence: [{ quote: 'El aviso será de 30 días.', page: 1 }] };
  const bad = { ...good, evidence: [{ quote: 'de 31 días', page: 1 }] };
  let calls = 0;
  const result = await analyzeVerified(async () => (++calls === 1 ? { findings: [bad] } : { findings: [good] }), input);
  salvageAssert.equal(calls, 2);
  salvageAssert.equal(result.findings.length, 1);
  calls = 0;
  await salvageAssert.rejects(analyzeVerified(async () => { calls++; return { findings: [bad] }; }, input), /verified/);
  salvageAssert.equal(calls, 2);
});
