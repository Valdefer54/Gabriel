import { cp, mkdir } from 'node:fs/promises';

await mkdir('dist', { recursive: true });
await cp('src', 'dist', { recursive: true });
const pdf = 'node_modules/pdfjs-dist';
await mkdir('dist/pdf', { recursive: true });
for (const name of ['pdf.min.mjs', 'pdf.worker.min.mjs']) {
  await cp(`${pdf}/build/${name}`, `dist/pdf/${name}`);
}
for (const name of ['LICENSE', 'cmaps', 'standard_fonts']) {
  await cp(`${pdf}/${name}`, `dist/pdf/${name}`, { recursive: true });
}

await mkdir('dist/zip', { recursive: true });
for (const name of ['esm/browser.js', 'LICENSE']) {
  await cp('node_modules/fflate/' + name, 'dist/zip/' + name.split('/').pop());
}
