// Feature: landing-realistic-lab, task 16.1 (Requirement 1.4, 1.2, NFR Accessibility)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const siteDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(siteDir, '..');
const tokens = fs.readFileSync(path.join(siteDir, 'css/tokens.css'), 'utf8');
const narrative = fs.readFileSync(path.join(siteDir, 'css/narrative.css'), 'utf8');

function token(name) {
  const m = tokens.match(new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})\\b`));
  assert.ok(m, `token ${name} not found as a hex colour`);
  return m[1];
}

function rule(css, selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = css.match(new RegExp(`(?:^|\\n)${escaped}\\s*\\{([^}]*)\\}`));
  assert.ok(m, `rule ${selector} not found`);
  return m[1];
}

function hexToRgb(hex) {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
}

function luminance([r, g, b]) {
  const [lr, lg, lb] = [r, g, b].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
}

function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// Minimal decoder for 8-bit RGBA, non-interlaced PNG.
function decodePng(buf) {
  assert.equal(buf.readUInt32BE(0), 0x89504e47);
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  assert.equal(buf[24], 8, 'bit depth 8');
  assert.equal(buf[25], 6, 'colour type RGBA');
  assert.equal(buf[28], 0, 'non-interlaced');
  const chunks = [];
  for (let p = 8; p < buf.length; ) {
    const len = buf.readUInt32BE(p);
    if (buf.toString('ascii', p + 4, p + 8) === 'IDAT') chunks.push(buf.subarray(p + 8, p + 8 + len));
    p += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(chunks));
  const bpp = 4;
  const stride = width * bpp;
  const out = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const cur = raw[y * (stride + 1) + 1 + x];
      const a = x >= bpp ? out[y * stride + x - bpp] : 0;
      const b = y > 0 ? out[(y - 1) * stride + x] : 0;
      const c = x >= bpp && y > 0 ? out[(y - 1) * stride + x - bpp] : 0;
      let v;
      if (filter === 0) v = cur;
      else if (filter === 1) v = cur + a;
      else if (filter === 2) v = cur + b;
      else if (filter === 3) v = cur + ((a + b) >> 1);
      else {
        const pa = Math.abs(b - c);
        const pb = Math.abs(a - c);
        const pc = Math.abs(a + b - 2 * c);
        v = cur + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c);
      }
      out[y * stride + x] = v & 255;
    }
  }
  return { width, height, data: out };
}

test('contrast helper matches known WCAG values', () => {
  assert.ok(Math.abs(contrast([0, 0, 0], [255, 255, 255]) - 21) < 1e-9);
  assert.ok(Math.abs(contrast([255, 255, 255], [255, 255, 255]) - 1) < 1e-9);
});

test('Brand_Mark name text colour has at least 4.5:1 against its paper backdrop', () => {
  const name = rule(narrative, '.brand-mark-name');
  const bg = name.match(/background:\s*var\(--(gb-[a-z-]+)\)/);
  assert.ok(bg, '.brand-mark-name must set a background token');
  // No explicit colour on .brand-mark-name: it inherits the body ink colour.
  assert.ok(!/(^|[\s;])color:/.test(name), 'text colour is inherited');
  const body = narrative.match(/\n(?:html|body)[^{]*\{[^}]*?color:\s*var\(--(gb-[a-z-]+)\)/);
  assert.ok(body, 'inherited body colour token not found');
  const ratio = contrast(hexToRgb(token(`--${body[1]}`)), hexToRgb(token(`--${bg[1]}`)));
  assert.ok(ratio >= 4.5, `name contrast ${ratio.toFixed(2)}:1`);
});

test('Brand_Mark surface has at least 3:1 against the lightest opaque icon pixel', () => {
  const surface = rule(narrative, '.brand-mark-surface');
  const bg = surface.match(/background:\s*var\(--(gb-[a-z-]+)\)/);
  assert.ok(bg, '.brand-mark-surface must set a background token');
  const surfaceRgb = hexToRgb(token(`--${bg[1]}`));
  const png = decodePng(fs.readFileSync(path.join(root, 'src/icons/gabriel-48.png')));
  let lightest = null;
  for (let i = 0; i < png.data.length; i += 4) {
    if (png.data[i + 3] !== 255) continue;
    const px = [png.data[i], png.data[i + 1], png.data[i + 2]];
    if (!lightest || luminance(px) > luminance(lightest)) lightest = px;
  }
  assert.ok(lightest, 'icon has opaque pixels');
  const ratio = contrast(surfaceRgb, lightest);
  assert.ok(ratio >= 3, `surface vs lightest pixel ${ratio.toFixed(2)}:1`);
});

test('Brand_Mark is fixed-position', () => {
  assert.match(rule(narrative, '.brand-mark'), /position:\s*fixed\b/);
});
