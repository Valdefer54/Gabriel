import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compact, detectDocumentType } from './src/context.js';

test('conserva negaciones, cifras, excepciones y cláusulas repetidas', () => {
  const text = ' No se cobra $1.500.\r\n\n  Salvo\u00a0el día 15.  \n No se cobra $1.500. ';
  assert.equal(compact(text), 'No se cobra $1.500.\nSalvo el día 15.\nNo se cobra $1.500.');
  assert.equal(compact(compact(text)), compact(text));
});

test('un documento vacío no hereda texto de la llamada anterior', () => {
  compact('Contrato privado');
  assert.equal(compact(' \n\t '), '');
});

test('reconoce tipos por el contenido tanto en HTML como en PDF', () => {
  for (const page of [null, 1]) {
    const detect = (text, extra) => detectDocumentType({ title: 'Documento', pages: [{ page, text }], ...extra });
    assert.equal(detect('TÉRMINOS Y CONDICIONES\nAl usar este servicio…'), 'terminos');
    assert.equal(detect('Contrato de arrendamiento\nLas partes acuerdan…'), 'contrato');
    assert.equal(detect('La alcaldía anunció el contrato.', { newsArticle: true }), 'noticia');
    assert.equal(detect('Contrato de obras genera polémica en el concejo'), 'auto');
    assert.equal(detect('Una frase sin contexto.'), 'auto');
    assert.equal(detect('Contrato de arrendamiento', { tweetId: '123' }), 'tweet');
  }
});
