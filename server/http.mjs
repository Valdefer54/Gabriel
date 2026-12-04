import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Problem, askDeepSeek, validateInput, analyzeVerified } from './analysis.mjs';

const manifest = JSON.parse(readFileSync(new URL('../src/manifest.json', import.meta.url)));
const id = createHash('sha256').update(Buffer.from(manifest.key, 'base64')).digest('hex').slice(0, 32)
  .replace(/./g, char => String.fromCharCode(97 + parseInt(char, 16)));
export const extensionOrigin = 'chrome-extension://' + id;

export function createLocalServer(analyze = askDeepSeek) {
  return createServer(async (req, res) => {
    const controller = new AbortController();
    res.once('close', () => controller.abort());
    const send = (code, data) => {
      res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(data));
    };
    try {
      if (req.headers.host !== '127.0.0.1:' + req.socket.localPort || req.headers.origin !== extensionOrigin) {
        throw new Problem(403, 'Origin not allowed.');
      }
      if (req.url !== '/api/lectura') throw new Problem(404, 'Resource not found.');
      res.setHeader('Access-Control-Allow-Origin', extensionOrigin);
      if (req.method === 'OPTIONS') {
        res.writeHead(204, { 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type' });
        return res.end();
      }
      if (req.method !== 'POST' || req.headers['content-type']?.split(';')[0] !== 'application/json') throw new Problem(400, 'Expected a JSON request.');
      let size = 0;
      const chunks = [];
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 1200000) throw new Problem(413, 'The document is too large.');
        chunks.push(chunk);
      }
      let input;
      try { input = JSON.parse(Buffer.concat(chunks)); } catch { throw new Problem(400, 'Could not read the request.'); }
      validateInput(input);
      const result = await analyzeVerified(analyze, input, controller.signal);
      send(200, result);
    } catch (error) {
      if (!res.destroyed) send(error.status || 500, { error: error instanceof Problem ? error.message : 'Could not process the document.' });
    }
  });
}
