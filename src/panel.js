import { extractPage } from './extract.js';
import { compact, detectDocumentType, extractPdf } from './context.js';

const $ = id => document.getElementById(id);
function showDetection(type) {
  const select = $('mode');
  const label = type === 'otro' ? 'Otro documento' : Array.from(select.options).find(option => option.value === type)?.text;
  select.options[0].text = type === 'auto' ? 'Detectar automáticamente' : 'Detectado · ' + label;
}
let source;
let findings = [];
let turns = [];
let request;
let revision = 0;
let activeId;
let windowId;

const phrases = ['Viendo con ojos objetivos', 'Luchando contra sesgos', 'Leyendo entre líneas'];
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
  $('findings').replaceChildren();
  $('turns').replaceChildren();
  $('results').hidden = true;
  $('chat').hidden = !source?.tweetId;
  $('question').value = $('status').textContent = '';
  buttons();
}

function reset() {
  revision++;
  loading('Leyendo el documento…');
  source = undefined;
  $('mode').value = 'auto';
  showDetection('auto');
  forgetAnalysis();
  $('preview').textContent = $('info').textContent = '';
  $('extracted').open = false;
  $('pick').hidden = $('extracted').hidden = true;
  $('source').textContent = 'Leyendo la pestaña…';
  return revision;
}

function present(doc) {
  source = doc;
  $('source').textContent = doc.title;
  $('preview').textContent = doc.pages.map(({ page, text, label }) => page ? `[${label || 'Pág. ' + page}]\n${text}` : text).join('\n');
  $('extracted').hidden = false;
  $('info').textContent = doc.info;
  doc.detected = detectDocumentType(doc);
  showDetection(doc.detected);
  $('chat').hidden = !doc.tweetId;
  buttons();
}

async function readPdf(data, title, version) {
  const { pages, emptyPages } = await extractPdf(data);
  if (revision !== version) return;
  if (!pages.length) throw new Error('El PDF no contiene texto extraíble. Prueba con una copia que permita seleccionar texto.');
  const info = `${pages.length} pág. con texto.` + (emptyPages.length ? ` Lectura parcial. Páginas sin texto extraíble: ${emptyPages.join(', ')}.` : '');
  present({ kind: 'pdf', title, pages, info, partial: emptyPages.length > 0 });
}

function choosePdf(message) {
  $('source').textContent = 'Documento pendiente';
  $('info').textContent = message;
  $('pick').hidden = false;
}

$('file').addEventListener('change', async () => {
  const file = $('file').files[0];
  if (!file) return;
  const version = reset();
  $('source').textContent = file.name;
  $('info').textContent = 'Leyendo el PDF…';
  try {
    await readPdf(await file.arrayBuffer(), file.name, version);
  } catch (error) {
    if (revision === version) choosePdf(error.message || 'No se pudo leer el PDF.');
  } finally {
    if (revision === version) { $('pick').hidden = false; loading(); }
    $('file').value = '';
  }
});

async function prepare() {
  const version = reset();
  try {
    const [tab] = await chrome.tabs.query({ active: true, windowId });
    if (version !== revision) return;
    activeId = tab.id;
    const target = { tabId: activeId };
    const url = tab.url && new URL(tab.url);
    let frame;
    try {
      [frame] = await chrome.scripting.executeScript({ target, func: extractPage });
    } catch { /* Privileged viewers can still offer a PDF copy. */ }
    if (version !== revision) return;
    const page = frame?.result;
    if (page?.kind === 'pdf' || (url && /\.pdf$/i.test(url.pathname) && !page?.text?.trim())) {
      if (url && ['http:', 'https:'].includes(url.protocol)) {
        try {
          const response = await fetch(url.href, { credentials: 'omit', redirect: 'error' });
          if (response.ok) {
            await readPdf(await response.arrayBuffer(), tab.title || 'PDF', version);
            return;
          }
        } catch { /* Allow the reader to choose the same file. */ }
      }
      if (version === revision) choosePdf('Elige una copia del PDF abierto.');
    } else if (page?.kind === 'tweet-unavailable') {
      $('source').textContent = 'Tweet de X';
      $('info').textContent = page.message;
    } else if (page?.kind === 'thread') {
      const pages = page.sections.map(({ page, text, author }) => ({
        page, text: compact(text), label: [(page === 1 ? 'Tweet principal' : 'Respuesta ' + (page - 1)), author].filter(Boolean).join(' · ')
      }));
      const replies = pages.filter(section => section.page > 1).length;
      present({ kind: 'thread', tweetId: page.tweetId, title: page.title, pages, sections: page.sections,
        documentId: frame.documentId, partial: true,
        info: `${replies === 1 ? '1 respuesta con texto.' : replies + ' respuestas con texto.'} ${pages[0].page === 1 ? '' : 'El tweet principal carece de texto legible. '}` });
    } else if (page?.kind === 'html' && page.text.trim()) {
      const text = compact(page.text);
      present({ kind: 'html', newsArticle: page.newsArticle, title: page.title || tab.title || 'Página abierta', pages: [{ page: null, text }],
        info: `${text.length.toLocaleString('es')} caracteres preparados.`, documentId: frame.documentId });
    } else {
      choosePdf(page?.kind === 'docs' ? 'En Google Docs, descarga el documento como PDF y elige la copia.' :
        'Pulsa el icono de la extensión en la pestaña que quieras leer o elige un PDF.');
    }
  } catch {
    if (version === revision) choosePdf('No se pudo leer esta pestaña. Puedes elegir un PDF.');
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
    await chrome.scripting.insertCSS({ target, css: '::highlight(consejero-cita){background:#cfdeef;color:#142337;text-decoration:underline}' });
    const [frame] = await chrome.scripting.executeScript({ target, func: extractPage, args: [quote, doc.tweetId || null, citedId || null] });
    if (frame.result === true) return;
  } catch { /* Keep the citation visible when its location changes. */ }
  if (source === doc) $('status').textContent = 'La cita aparece en el panel. No se pudo ubicar un único pasaje en la página actual.';
}

function appendEvidence(container, evidence) {
  const doc = source;
  if (!evidence.length) return;
  const details = element('details', '');
  details.append(element('summary', evidence.length === 1 ? 'Ver cita' : 'Ver citas'));
  container.append(details);
  container = details;
  for (const { quote, page } of evidence) {
    container.append(element('blockquote', quote));
    const section = doc.sections?.find(section => section.page === page);
    if (page !== null && !section) {
      container.append(element('small', 'Página ' + page));
    } else {
      if (section) container.append(element('small', doc.pages.find(source => source.page === page).label));
      const link = element('button', 'Ver pasaje en la página');
      link.className = 'quote-link';
      link.addEventListener('click', () => locate(quote, doc, section?.id));
      container.append(link);
    }
  }
}

function renderFindings() {
  $('results').hidden = $('chat').hidden = false;
  $('findings').replaceChildren();
  if (!findings.length) $('findings').append(element('p', 'El análisis no identificó puntos que remarcar en el texto disponible.'));
  for (const finding of findings) {
    const card = document.createElement('article');
    const origin = source.sections && source.pages.find(page => page.page === finding.evidence[0]?.page)?.label;
    if (finding.category) card.append(element('small', [finding.category, origin].filter(Boolean).join(' · ')));
    card.append(element('h3', finding.title), element('p', finding.detail));
    appendEvidence(card, finding.evidence);
    const suggested = element('button', finding.question);
    suggested.className = 'suggestion';
    suggested.title = 'Usar esta pregunta en la conversación';
    suggested.addEventListener('click', () => {
      $('question').value = finding.question;
      $('question').focus();
      buttons();
    });
    card.querySelector('details').append(suggested);
    $('findings').append(card);
  }
}

async function submit(question) {
  if (!source || request) return;
  const doc = source;
  const controller = new AbortController();
  request = controller;
  loading(question ? 'Preparando la respuesta…' : 'Analizando el documento…');
  $(question ? 'send' : 'analyze').setAttribute('aria-busy', 'true');
  buttons();
  $('status').textContent = question ? 'Respondiendo…' : 'Analizando…';
  try {
    const active = await chrome.tabs.query({ active: true, windowId });
    if (active[0]?.id !== activeId) { await prepare(); return; }
    if (doc.kind !== 'pdf') {
      const [frame] = await chrome.scripting.executeScript({ target: { tabId: activeId }, func: extractPage });
      const changed = doc.kind === 'thread'
        ? frame.result?.tweetId !== doc.tweetId || JSON.stringify(frame.result?.sections) !== JSON.stringify(doc.sections)
        : compact(frame.result?.text || '') !== doc.pages[0].text;
      if (frame.documentId !== doc.documentId || changed) {
        await prepare();
        $('status').textContent = 'La página cambió. Revisa el nuevo texto antes de analizarlo.';
        return;
      }
    }
    if (controller.signal.aborted) return;
    const payload = { mode: $('mode').value === 'auto' ? doc.detected : $('mode').value, pages: doc.pages, partial: !!doc.partial };
    if (doc.kind === 'thread') payload.thread = true;
    if (question) {
      payload.question = question;
      payload.context = JSON.stringify({
        hallazgos: findings.map(f => ({ categoria: f.category, fuentes: f.evidence.map(e => e.page), titulo: f.title.slice(0, 200), detalle: f.detail.slice(0, 1000), pregunta: f.question.slice(0, 500) })),
        conversacion: turns.slice(-3).map(t => ({ pregunta: t.question, respuesta: t.answer.slice(0, 2000) }))
      });
    }
    let response;
    try {
      response = await fetch('http://127.0.0.1:4317/api/lectura', { method: 'POST',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), signal: controller.signal });
    } catch { throw new Error('No se pudo conectar al servidor local. Inicia npm start en la carpeta extension.'); }
    const result = await response.json();
    if (request !== controller) return;
    if (!response.ok) throw new Error(result.error || 'No se pudo completar el análisis.');
    if (question) {
      const card = document.createElement('article');
      card.append(element('h3', question), element('p', result.answer));
      appendEvidence(card, result.evidence);
      $('turns').append(card);
      turns.push({ question, answer: result.answer });
      $('question').value = '';
      card.scrollIntoView({ block: 'nearest' });
    } else {
      if (result.detected) {
        doc.detected = result.detected;
        showDetection(doc.detected);
      }
      findings = result.findings;
      if (!doc.tweetId) {
        turns = [];
        $('turns').replaceChildren();
      }
      renderFindings();
    }
    $('status').textContent = 'Lectura de Gabriel · IA';
  } catch (error) {
    if (request === controller) $('status').textContent = error.message;
  } finally {
    if (request === controller) { request = undefined; loading(); buttons(); }
  }
}

$('analysis').addEventListener('submit', event => { event.preventDefault(); submit(); });
$('analysis').addEventListener('change', forgetAnalysis);
$('question').addEventListener('input', buttons);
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
