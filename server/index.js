// Serveur HTTP de la tour Devstream Solutions : expose /api/tower et, en production, sert le front compilé.
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildTower } from './tower.js';

const PORT = Number(process.env.PORT ?? 8791);
// Par défaut on n'écoute qu'en local : l'API expose le contenu de tes prompts.
const HOST = process.env.HOST ?? '127.0.0.1';
const DIST = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.woff2': 'font/woff2',
};

async function serveStatic(req, res) {
  const url = new URL(req.url, 'http://x');
  let file = path.join(DIST, path.normalize(decodeURIComponent(url.pathname)).replace(/^(\.\.[/\\])+/, ''));
  if (!file.startsWith(DIST)) { res.writeHead(403).end(); return; }
  try {
    if ((await fs.stat(file)).isDirectory()) file = path.join(file, 'index.html');
  } catch { file = path.join(DIST, 'index.html'); }
  try {
    const body = await fs.readFile(file);
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] ?? 'application/octet-stream' }).end(body);
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Front non compilé : lance `pnpm build`.');
  }
}

const server = http.createServer(async (req, res) => {
  if (req.url === '/api/tower' || req.url?.startsWith('/api/tower?')) {
    try {
      const tower = await buildTower();
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(tower));
    } catch (err) {
      console.error(err);
      res.writeHead(500, { 'content-type': 'application/json' }).end(JSON.stringify({ error: String(err.message ?? err) }));
    }
    return;
  }
  if (req.url === '/api/health') { res.writeHead(200).end('ok'); return; }
  await serveStatic(req, res);
});

server.listen(PORT, HOST, () => {
  console.log(`Tour Devstream Solutions : API sur http://${HOST}:${PORT}`);
});
