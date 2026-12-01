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
    if (/^(?:contrato|convenio)(?: de (?:arrendamiento|compraventa|trabajo|servicios|prestacion de servicios|confidencialidad|suministro|alquiler|colaboracion))?\s*(?:$|\.pdf$|[|–—])/.test(text)) return 'contrato';
  }
  return 'auto';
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
