// Local stand-in for `vercel dev`: serves the repository root with the same
// rewrites as vercel.json and routes POST /api/analyze to api/analyze.mjs.
// Dependency-free. Binds to 127.0.0.1 only. Run: npm run demo
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import analyzeHandler from '../api/analyze.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8', '.md': 'text/markdown; charset=utf-8',
  '.ico': 'image/x-icon', '.zip': 'application/zip'
};
const BLOCKED = new Set(['.git', 'node_modules']);

// Same rewrites as vercel.json.
function rewrite(p) {
  if (p === '/') return '/site/index.html';
  if (p.startsWith('/css/') || p.startsWith('/js/')) return '/site' + p;
  return p;
}

function notFound(res) {
  res.statusCode = 404;
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.end('Not found');
}

export function createDemoServer({ root = ROOT, handler = analyzeHandler } = {}) {
  const base = path.resolve(root);
  return http.createServer(async (req, res) => {
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
    } catch { return notFound(res); }
    if (pathname === '/api/analyze') {
      try { return await handler(req, res); } catch {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        return res.end(JSON.stringify({ error: 'The analysis could not be completed.' }));
      }
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.statusCode = 405;
      res.setHeader('Allow', 'GET, HEAD');
      return res.end('Method not allowed');
    }
    if (pathname.includes('\0') || pathname.includes('\\')) return notFound(res);
    const target = path.resolve(base, '.' + rewrite(pathname));
    const rel = path.relative(base, target);
    if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return notFound(res);
    const parts = rel.split(path.sep);
    if (parts.some(s => BLOCKED.has(s) || s.startsWith('.env'))) return notFound(res);
    let stat;
    try {
      // realpath keeps a symlink from leading outside the root.
      const real = fs.realpathSync(target);
      const realRel = path.relative(fs.realpathSync(base), real);
      if (realRel.startsWith('..') || path.isAbsolute(realRel)) return notFound(res);
      if (realRel.split(path.sep).some(s => BLOCKED.has(s) || s.startsWith('.env'))) return notFound(res);
      stat = fs.statSync(real);
    } catch { return notFound(res); }
    if (!stat.isFile()) return notFound(res);
    res.statusCode = 200;
    res.setHeader('Content-Type', TYPES[path.extname(target).toLowerCase()] || 'application/octet-stream');
    res.setHeader('Content-Length', stat.size);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(target).pipe(res);
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT) || 3000;
  createDemoServer().listen(port, '127.0.0.1', () => {
    console.log('Gabriel demo: http://127.0.0.1:' + port + '/');
    if (!process.env.DEEPSEEK_API_KEY) console.log('No DEEPSEEK_API_KEY: live analysis will answer 503 and the page uses prepared examples.');
  });
}
