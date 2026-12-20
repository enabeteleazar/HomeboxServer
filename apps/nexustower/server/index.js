// Serveur HTTP de la tour Devstream Solutions : expose /api/tower et, en production, sert le front compilé.
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { agentDetails, buildTower } from './tower.js';
import { getActivity, loadAgentRegistry, runProjectAction, setProjectStatus } from './homebox.js';
import { launchAgent, resumeAgent, stopAgent, stopAll } from './launcher.js';

// PORT imposé (service systemd) : on s'y tient. Sinon, si 8791 est déjà pris (le service tourne),
// on prend le port libre suivant plutôt que de planter.
const PORT_FIXED = process.env.PORT !== undefined;
const PORT = Number(process.env.PORT ?? 8791);
// Par défaut on n'écoute qu'en local : l'API expose le contenu de tes prompts.
const HOST = process.env.HOST ?? '127.0.0.1';
const DIST = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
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
    const headers = { 'content-type': MIME[path.extname(file)] ?? 'application/octet-stream' };
    // Le service worker et la page doivent toujours être revalidés ; les assets versionnés, gardés longtemps.
    if (file.endsWith('sw.js') || file.endsWith('index.html')) headers['cache-control'] = 'no-cache';
    else if (file.includes(`${path.sep}assets${path.sep}`)) headers['cache-control'] = 'public, max-age=31536000, immutable';
    res.writeHead(200, headers).end(body);
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('Front non compilé : lance `pnpm build`.');
  }
}

function sendJson(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(body));
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > limit) { reject(new Error('Corps trop volumineux')); req.destroy(); }
    });
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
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

  // Vue de lecture du registre central : les secrets restent côté serveur.
  if (req.url === '/api/registry' || req.url?.startsWith('/api/registry?')) {
    const force = new URL(req.url, 'http://localhost').searchParams.get('refresh') === '1';
    const registry = await loadAgentRegistry({ force });
    sendJson(res, registry.connected ? 200 : 503, registry);
    return;
  }

  if (req.url === '/api/health') { res.writeHead(200).end('ok'); return; }

  // Actions sur un projet : relayées vers HomeboxServer (le jeton ne quitte pas le serveur).
  const actionMatch = req.url?.match(/^\/api\/projects\/([^/?]+)\/actions$/);
  if (actionMatch && req.method === 'POST') {
    // Anti-CSRF : un site tiers ne peut ni poser cet en-tête ni envoyer du JSON sans pré-vérification CORS.
    if (req.headers['x-tower-action'] !== '1' || !String(req.headers['content-type']).startsWith('application/json')) {
      sendJson(res, 403, { error: 'Requête refusée' });
      return;
    }
    try {
      const body = JSON.parse((await readBody(req, 2048)) || '{}');
      const out = await runProjectAction(decodeURIComponent(actionMatch[1]), String(body.action ?? ''));
      sendJson(res, out.status, out.body);
    } catch (err) {
      sendJson(res, 502, { error: String(err.message ?? err) });
    }
    return;
  }
  // Interrupteur « actif / en pause » d'un étage : statut du projet dans le registre HomeboxServer.
  const statusMatch = req.url?.match(/^\/api\/projects\/([^/?]+)\/status$/);
  if (statusMatch && req.method === 'POST') {
    if (req.headers['x-tower-action'] !== '1' || !String(req.headers['content-type']).startsWith('application/json')) {
      sendJson(res, 403, { error: 'Requête refusée' });
      return;
    }
    try {
      const body = JSON.parse((await readBody(req, 2048)) || '{}');
      const out = await setProjectStatus(decodeURIComponent(statusMatch[1]), String(body.status ?? ''));
      sendJson(res, out.status, out.body);
    } catch (err) {
      sendJson(res, 502, { error: String(err.message ?? err) });
    }
    return;
  }
  // Lancer / arrêter un agent Claude Code sur un projet (mêmes protections que les actions) :
  // POST …/agents (lancer), …/agents/<session>/stop (arrêter cet agent), …/agents/stop (arrêter tous ceux de l'étage).
  const agentMatch = req.url?.match(/^\/api\/projects\/([^/?]+)\/agents(?:\/([0-9a-f-]{36}))?(\/stop)?$/i);
  if (agentMatch && req.method === 'POST') {
    if (req.headers['x-tower-action'] !== '1' || !String(req.headers['content-type']).startsWith('application/json')) {
      sendJson(res, 403, { error: 'Requête refusée' });
      return;
    }
    try {
      const name = decodeURIComponent(agentMatch[1]);
      const body = JSON.parse((await readBody(req, 16_384)) || '{}');
      let out;
      if (agentMatch[3]) out = stopAgent(name, agentMatch[2]);
      else if (agentMatch[2]) out = { status: 404, body: { error: 'Route inconnue' } };
      else {
        const registry = await loadAgentRegistry({ force: true });
        if (!registry.connected) out = { status: 503, body: { error: 'Registre HomeboxServer indisponible : lancement refusé.' } };
        else if (!registry.agents.some((agent) => agent.slug === body.agent_slug)) out = { status: 422, body: { error: 'Choisis un agent permanent valide.' } };
        else out = await launchAgent(name, body.prompt, body.agent_slug);
      }
      sendJson(res, out.status, out.body);
    } catch (err) {
      sendJson(res, 400, { error: String(err.message ?? err) });
    }
    return;
  }
  // Demande et réponse complètes d'un agent (fiche) : GET /api/agents/<session>
  const detailMatch = req.url?.match(/^\/api\/agents\/([0-9a-f-]{36})$/i);
  if (detailMatch && req.method === 'GET') {
    const d = agentDetails.get(detailMatch[1]);
    sendJson(res, d ? 200 : 404, d ?? { error: 'Agent inconnu' });
    return;
  }
  // Remettre au travail un agent en pause (reprise de sa session) : POST /api/agents/<session>/resume { prompt }.
  const resumeMatch = req.url?.match(/^\/api\/agents\/([0-9a-f-]{36})\/resume$/i);
  if (resumeMatch && req.method === 'POST') {
    if (req.headers['x-tower-action'] !== '1' || !String(req.headers['content-type']).startsWith('application/json')) {
      sendJson(res, 403, { error: 'Requête refusée' });
      return;
    }
    try {
      const body = JSON.parse((await readBody(req, 16_384)) || '{}');
      const registry = await loadAgentRegistry({ force: true });
      const linked = registry.sessions.find((item) =>
        item.runtime === 'claude-code' && item.runtime_session_id === resumeMatch[1]
      );
      if (!linked) {
        sendJson(res, 409, { error: 'Affecte d’abord cette session à un agent permanent depuis HomeboxServer > Sessions.' });
        return;
      }
      const out = await resumeAgent(resumeMatch[1], body.prompt, linked.agent_slug);
      sendJson(res, out.status, out.body);
    } catch (err) {
      sendJson(res, 400, { error: String(err.message ?? err) });
    }
    return;
  }
  const activityMatch = req.url?.match(/^\/api\/activity\/(\d+)$/);
  if (activityMatch && req.method === 'GET') {
    try {
      const out = await getActivity(Number(activityMatch[1]));
      sendJson(res, out.status, out.body);
    } catch (err) {
      sendJson(res, 502, { error: String(err.message ?? err) });
    }
    return;
  }
  if (req.url?.startsWith('/api/')) { sendJson(res, 404, { error: 'Introuvable' }); return; }
  await serveStatic(req, res);
});

for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => { stopAll(); process.exit(0); });

function listen(port, triesLeft) {
  server.once('error', (err) => {
    if (err.code === 'EADDRINUSE' && !PORT_FIXED && triesLeft > 0) {
      console.warn(`Port ${port} déjà utilisé (service nexus-tower ?), essai sur ${port + 1}…`);
      listen(port + 1, triesLeft - 1);
      return;
    }
    if (err.code === 'EADDRINUSE') {
      console.error(`Port ${port} déjà utilisé. Arrête l'autre instance (systemctl --user stop nexus-tower) ou choisis un autre PORT.`);
      process.exit(1);
    }
    throw err;
  });
  server.listen(port, HOST);
}
server.on('listening', () => {
  console.log(`Tour Devstream Solutions : API sur http://${HOST}:${server.address().port}`);
});
listen(PORT, 10);
