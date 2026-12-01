import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateInput, verifyOutput, makeMessages } from './analysis.mjs';
import { createLocalServer, extensionOrigin } from './http.mjs';

const pages = [{ page: 1, text: 'Habrá previo aviso.' }, { page: 2, text: 'El aviso será de 30 días.' }];
const input = { mode: 'contrato', pages, question: '¿Cuánto plazo?' };
const result = { answer: 'El anexo fija 30 días.', evidence: [{ quote: 'El aviso será de 30 días.', page: 2 }] };

test('valida cita y página, incluso con un salto de línea de maquetación', () => {
  assert.deepEqual(verifyOutput(result, { ...input, pages: [pages[0], { page: 2, text: 'El aviso será de\n30 días.' }] }), result);
  for (const evidence of [[{ quote: '60 días.', page: 2 }], [{ quote: '30 días.', page: 1 }], []]) {
    assert.throws(() => verifyOutput({ ...result, evidence }, input), /verificarse/);
  }
});
test('admite abstención y cero hallazgos sin inventar una cita', () => {
  assert.deepEqual(verifyOutput({ findings: [] }, { mode: 'noticia', pages }), { findings: [] });
  assert.deepEqual(verifyOutput({ insufficient: true }, input).evidence, []);
});
test('comprueba ambos pasajes de una contradicción', () => {
  const finding = { title: 'Aviso', detail: 'Revisa ambos plazos.', question: '¿Cuál aplica?', evidence: [...result.evidence, { quote: '15 días', page: 1 }] };
  assert.throws(() => verifyOutput({ findings: [finding] }, { mode: 'contrato', pages }), /verificarse/);
});
test('rechaza lecturas truncadas o vacías y separa instrucciones de evidencia', () => {
  assert.throws(() => validateInput({ ...input, pages: [{ page: null, text: 'A'.repeat(160001) }] }), /160.000/);
  assert.throws(() => validateInput({ ...input, pages: [] }));
  const [system, user] = makeMessages(input);
  assert.ok(!system.content.includes(pages[0].text));
  assert.deepEqual(JSON.parse(user.content).documento, pages);
});
test('el servidor restringe el origen y verifica la salida del proveedor', async t => {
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
test('la cita de 30 días no coincide con una cláusula que dice 130 días', () => {
  assert.throws(() => verifyOutput({ answer: '30 días.', evidence: [{ quote: '30 días.', page: 2 }] },
    { ...input, pages: [{ page: 2, text: 'El plazo es de 130 días.' }] }), /verificarse/);
});

test('la integración DeepSeek envía solo mensajes y devuelve el JSON del proveedor', async t => {
  const { askDeepSeek } = await import('./analysis.mjs');
  const previous = process.env.DEEPSEEK_API_KEY;
  process.env.DEEPSEEK_API_KEY = 'clave-de-prueba';
  t.after(() => {
    if (previous === undefined) delete process.env.DEEPSEEK_API_KEY;
    else process.env.DEEPSEEK_API_KEY = previous;
  });
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://api.deepseek.com/chat/completions');
    const body = JSON.parse(options.body);
    assert.equal(body.response_format.type, 'json_object');
    assert.equal(body.tools, undefined);
    assert.deepEqual(JSON.parse(body.messages[1].content).documento, pages);
    return Response.json({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(result) } }] });
  });
  assert.deepEqual(await askDeepSeek(input, new AbortController().signal), result);
});

test('la detección automática exige una categoría reconocida y conserva la verificación de citas', () => {
  const doc = { mode: 'auto', pages };
  validateInput(doc);
  assert.match(makeMessages(doc)[0].content, /Devuelve \{"detected":[^,]+,"findings":/);
  for (const detected of ['noticia', 'tweet', 'contrato', 'terminos', 'otro']) {
    const output = { detected, findings: [] };
    assert.deepEqual(verifyOutput(output, doc), output);
    validateInput({ ...doc, mode: detected });
  }
  for (const detected of [undefined, 'auto', '__proto__']) {
    assert.throws(() => verifyOutput({ detected, findings: [] }, doc), /verificarse/);
  }
  assert.throws(() => verifyOutput({ detected: 'terminos', answer: '60 días', evidence: [{ quote: '60 días', page: 2 }] },
    { ...doc, question: '¿Qué plazo?' }), /verificarse/);
  assert.match(makeMessages({ ...doc, mode: 'terminos' })[0].content, /renovaciones/);
});

test('un tweet admite categorías simultáneas, cada una con evidencia del texto', () => {
  const phrases = ['El concejo anunció la votación.', 'Denunció un cartel que excluía a familias por su religión.', 'Dos locales lo hicieron, así que todos lo hacen.'];
  const doc = { mode: 'tweet', pages: [{ page: null, text: phrases.join(' ') }] };
  const findings = ['Noticia', 'Posible discurso de odio', 'Posible falacia'].map((category, i) => ({
    category, title: category, detail: phrases[i], question: '¿Qué dice el texto?',
    evidence: [{ quote: phrases[i], page: null }]
  }));
  for (const mode of ['auto', 'tweet']) {
    const output = mode === 'auto' ? { detected: 'tweet', findings } : { findings };
    assert.deepEqual(verifyOutput(output, { ...doc, mode }), output);
  }
  assert.deepEqual(verifyOutput({ findings: [] }, doc), { findings: [] });
  for (const invalid of [{ category: 'Rumor' }, { category: findings[1].category }, { evidence: [{ quote: 'Otra frase.', page: null }] }]) {
    assert.throws(() => verifyOutput({ findings: [{ ...findings[0], ...invalid }, findings[1]] }, doc), /verificarse/);
  }
  const followup = { ...doc, question: '¿En qué ciudad?', context: 'Hablábamos del concejo.' };
  const user = JSON.parse(makeMessages(followup)[1].content);
  assert.equal(user.pregunta, followup.question);
  assert.equal(user.conversacion, followup.context);
  assert.deepEqual(verifyOutput({ insufficient: true }, followup).evidence, []);
});

test('el hilo separa autores y verifica las citas contra la respuesta indicada', () => {
  const doc = { mode: 'tweet', thread: true, pages: [
    { page: 1, label: 'Tweet principal', text: 'Hoy abre la biblioteca.' },
    { page: 2, label: 'Respuesta 1', text: 'Una cerró, así que todas cierran.' }
  ] };
  validateInput(doc);
  const makeFinding = (category, source) => ({ category, title: 'Lectura', detail: 'Detalle', question: '¿Qué ocurrió?',
    evidence: [{ page: source.page, quote: source.text }] });
  const findings = doc.pages.map(source => makeFinding('Posible falacia', source));
  assert.deepEqual(verifyOutput({ findings }, doc), { findings });
  const mixed = { ...findings[0], evidence: findings.flatMap(f => f.evidence) };
  assert.throws(() => verifyOutput({ findings: [mixed] }, doc), /verificarse/);
  const question = { ...doc, question: '¿Qué dice la respuesta?' };
  assert.throws(() => verifyOutput({ answer: 'Todas cierran.', evidence: [{ page: 1, quote: 'todas cierran' }] }, question), /verificarse/);
  assert.deepEqual(verifyOutput({ answer: 'Dos posturas.', evidence: mixed.evidence }, question).evidence, mixed.evidence);
  assert.throws(() => validateInput({ ...doc, pages: [{ page: null, text: 'Sin origen.' }] }), /hilo/);
});

test('admite humor, sarcasmo y posible ragebait con citas de la intervención correspondiente', () => {
  const examples = [
    ['Meme o humor', '[Texto alternativo] Expectativa: chef profesional. Realidad: cereal con agua.'],
    ['Posible sarcasmo', '¡Qué puntualidad! Apenas llevamos dos horas esperando.'],
    ['Posible ragebait', 'Si te enfadaste, ven a pelear en los comentarios.']
  ];
  const pages = examples.map(([, text], i) => ({ page: i + 1, label: 'Publicación ' + (i + 1), text }));
  const doc = { mode: 'tweet', thread: true, pages };
  const findings = examples.map(([category, text], i) => ({ category, title: category, detail: 'Lectura del tono',
    question: '¿Qué palabras lo sugieren?', evidence: [{ page: i + 1, quote: text.replace('[Texto alternativo] ', '') }] }));
  assert.deepEqual(verifyOutput({ findings }, doc), { findings });
  const misattributed = { ...findings[2], evidence: [{ ...findings[2].evidence[0], page: 1 }] };
  assert.throws(() => verifyOutput({ findings: [misattributed] }, doc), /verificarse/);
});
