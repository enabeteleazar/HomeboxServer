// Connexion au dashboard HomeboxServer (http://127.0.0.1:5199/api/v1) : statut, priorité,
// description et service en ligne de chaque projet du registre.
// Le jeton est relu dans /srv/.env à chaque appel et ne quitte jamais le serveur.
import fs from 'node:fs/promises';

export const homeboxConfig = {
  api: process.env.HOMEBOX_API ?? 'http://127.0.0.1:5199/api/v1',
  envFile: process.env.HOMEBOX_ENV_FILE ?? '/srv/.env',
  ttlMs: 15_000,
};

async function readToken() {
  if (process.env.HOMEBOX_API_TOKEN) return process.env.HOMEBOX_API_TOKEN;
  const text = await fs.readFile(homeboxConfig.envFile, 'utf8');
  const line = text.split('\n').find((l) => l.startsWith('DASHBOARD_API_TOKEN='));
  const token = line?.slice('DASHBOARD_API_TOKEN='.length).trim().replace(/^["']|["']$/g, '');
  if (!token) throw new Error('DASHBOARD_API_TOKEN absent de ' + homeboxConfig.envFile);
  return token;
}

/** Ne garde que ce que la tour affiche (rien de sensible : pas de commande, pas de chemin de log). */
export function toHomeboxInfo(p) {
  return {
    name: p.name,
    status: p.status ?? 'active',
    statusLabel: p.status_label ?? null,
    priority: p.priority ?? 'normal',
    priorityLabel: p.priority_label ?? null,
    description: p.description || null,
    up: Boolean(p.up),
    port: p.port ?? null,
    type: p.type ?? null,
    githubUrl: p.github_url ?? null,
    vercelEnabled: Boolean(p.vercel_enabled),
    busy: Boolean(p.running), // « running » côté API : une action est en cours sur ce projet
  };
}

let cache = { at: 0, value: null };

/**
 * Renvoie { connected, error, byPath: Map<chemin, info> }.
 * Ne lève jamais : si le dashboard est injoignable, la tour s'affiche sans ces infos.
 */
export async function loadHomebox() {
  if (Date.now() - cache.at < homeboxConfig.ttlMs && cache.value) return cache.value;
  let value;
  try {
    const token = await readToken();
    const res = await fetch(`${homeboxConfig.api}/projects`, {
      headers: { Authorization: `Bearer ${token}`, 'X-Client': 'nexus-tower' },
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const list = await res.json();
    const byPath = new Map();
    for (const p of Array.isArray(list) ? list : list.projects ?? []) {
      if (p.path) byPath.set(p.path, toHomeboxInfo(p));
    }
    value = { connected: true, error: null, byPath };
  } catch (err) {
    value = { connected: false, error: String(err.message ?? err), byPath: new Map() };
  }
  cache = { at: Date.now(), value };
  return value;
}


/* ------------------------------------------------------------------ */
/* Registre central des agents, missions et sessions                  */
/* ------------------------------------------------------------------ */

let agentRegistryCache = { at: 0, value: null };

/** Lecture centralisée du registre HomeboxServer, sans exposer le jeton au navigateur. */
export async function loadAgentRegistry({ force = false } = {}) {
  if (!force && Date.now() - agentRegistryCache.at < 5000 && agentRegistryCache.value) {
    return agentRegistryCache.value;
  }
  try {
    const token = await readToken();
    const headers = { Authorization: `Bearer ${token}`, 'X-Client': 'nexus-tower' };
    const paths = ['/agents', '/assignments', '/tasks', '/sessions', '/events?limit=100'];
    const responses = await Promise.all(paths.map((endpoint) => fetch(
      `${homeboxConfig.api}${endpoint}`,
      { headers, signal: AbortSignal.timeout(5000) },
    )));
    const failed = responses.find((response) => !response.ok);
    if (failed) throw new Error(`Registre Agents : HTTP ${failed.status}`);
    const [agents, assignments, tasks, sessions, events] = await Promise.all(responses.map((response) => response.json()));
    const value = {
      connected: true, error: null, agents, assignments, tasks, sessions, events,
      generatedAt: new Date().toISOString(),
    };
    agentRegistryCache = { at: Date.now(), value };
    return value;
  } catch (err) {
    const value = {
      connected: false, error: String(err.message ?? err),
      agents: [], assignments: [], tasks: [], sessions: [], events: [],
      generatedAt: new Date().toISOString(),
    };
    agentRegistryCache = { at: Date.now(), value };
    return value;
  }
}

/* Synchronisation runtime : évite de réécrire le même état à chaque rafraîchissement de la Tour. */
const runtimeSyncCache = new Map();
const RUNTIME_SYNC_TTL_MS = 15_000;

/** Publie une session Claude Code dans le registre central. Le jeton reste côté serveur. */
export async function syncClaudeRuntimeSession(agent, projectName = null) {
  const id = agent?.id;
  if (!id) return { ok: false, skipped: true };
  const now = Date.now();
  if (now - (runtimeSyncCache.get(id) ?? 0) < RUNTIME_SYNC_TTL_MS) return { ok: true, cached: true };
  runtimeSyncCache.set(id, now); // limite aussi les tentatives répétées si le dashboard est indisponible
  try {
    const token = await readToken();
    const status = agent.status === 'working' ? 'running'
      : agent.status === 'waiting' ? 'waiting'
        : agent.status === 'idle' ? 'completed' : 'stopped';
    const payload = {
      agent_slug: `claude-${id}`,
      agent_name: agent.title || agent.name || `Claude ${id.slice(0, 8)}`,
      agent_role: 'Agent Claude Code',
      description: 'Session Claude Code découverte automatiquement par NexusTower.',
      capabilities: ['code', 'terminal', 'project-work'],
      runtime: 'claude-code',
      runtime_session_id: id,
      status,
      project_name: projectName,
      cwd: agent.cwds?.[0] ?? null,
      branch: agent.branch ?? null,
      cost_usd: typeof agent.costUSD === 'number' && Number.isFinite(agent.costUSD) ? agent.costUSD : null,
    };
    const res = await fetch(`${homeboxConfig.api}/runtime/sessions/sync`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'X-Client': 'nexus-tower', 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    invalidateAgentRegistry();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: String(err.message ?? err) };
  }
}

/** Force le prochain rafraîchissement du registre central. */
export function invalidateAgentRegistry() {
  agentRegistryCache.at = 0;
}

/** Ne garde des voyants que ce que le Hall affiche. */
export function toHealth(o) {
  return {
    level: o.level ?? 'off',
    problems: o.problems ?? 0,
    issues: Array.isArray(o.status?.issues) ? o.status.issues.slice(0, 8) : [],
    tiles: (o.tiles ?? []).map((t) => ({
      key: t.key, label: t.label, level: t.level, value: t.value, note: t.note ?? null, group: t.group ?? null,
    })),
    generatedAt: o.status?.generated_at ?? null,
  };
}

let healthCache = { at: 0, value: null };

/** Santé du serveur (voyants de la vue d'ensemble HomeboxServer), ou null si injoignable. */
export async function loadServerHealth() {
  if (Date.now() - healthCache.at < 30_000) return healthCache.value;
  let value = null;
  try {
    const token = await readToken();
    const res = await fetch(`${homeboxConfig.api}/overview`, {
      headers: { Authorization: `Bearer ${token}`, 'X-Client': 'nexus-tower' },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    value = toHealth(await res.json());
  } catch {
    value = null;
  }
  healthCache = { at: Date.now(), value };
  return value;
}

/* ------------------------------------------------------------------ */
/* Actions sur les projets (relayées vers l'API HomeboxServer)         */
/* ------------------------------------------------------------------ */

/** Sous-ensemble de la liste blanche du dashboard proposé depuis la tour. */
export const TOWER_ACTIONS = ['start', 'stop', 'restart', 'build', 'test', 'git-push', 'deploy', 'deploy-prod'];

/** Force la relecture du registre (après une action : service démarré, arrêté…). */
export function invalidateHomebox() {
  cache.at = 0;
}

async function homeboxFetch(path, init = {}) {
  const token = await readToken();
  const res = await fetch(`${homeboxConfig.api}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, 'X-Client': 'nexus-tower', 'Content-Type': 'application/json', ...init.headers },
    signal: AbortSignal.timeout(10_000),
  });
  let body = null;
  try { body = await res.json(); } catch { /* corps vide */ }
  return { status: res.status, body };
}

/** Ne renvoie au navigateur que l'essentiel d'une activité, avec la fin de sa sortie. */
export function toActivity(a) {
  const output = typeof a.output === 'string' ? a.output : '';
  return {
    id: a.id,
    project: a.project ?? null,
    action: a.action,
    status: a.status,
    startedAt: a.started_at ?? null,
    finishedAt: a.finished_at ?? null,
    durationMs: a.duration_ms ?? null,
    exitCode: a.exit_code ?? null,
    output: output.length > 6000 ? `…\n${output.slice(-6000)}` : output,
  };
}

const errorOf = (body, status) =>
  (typeof body?.detail === 'string' ? body.detail : Array.isArray(body?.detail) ? body.detail.map((d) => d.msg).join(', ') : null)
  ?? `HomeboxServer a répondu ${status}`;

/** Lance une action en arrière-plan. Renvoie { status, body } prêt à être renvoyé au navigateur. */
export async function runProjectAction(name, action) {
  if (!TOWER_ACTIONS.includes(action)) return { status: 422, body: { error: `Action non autorisée depuis la tour : ${action}` } };
  const hb = await loadHomebox();
  const known = [...hb.byPath.values()].some((p) => p.name === name);
  if (!known) return { status: 404, body: { error: `Projet inconnu du registre : ${name}` } };
  const res = await homeboxFetch(`/projects/${encodeURIComponent(name)}/actions`, {
    method: 'POST',
    body: JSON.stringify({ action, wait: false }),
  });
  if (res.status >= 400) return { status: res.status, body: { error: errorOf(res.body, res.status) } };
  return { status: res.status, body: toActivity(res.body) };
}

/** Statuts que la tour peut poser (interrupteur « actif / en pause » de chaque étage). */
export const TOWER_STATUSES = ['active', 'paused'];

/** Change le statut d'un projet dans le registre HomeboxServer. */
export async function setProjectStatus(name, status) {
  if (!TOWER_STATUSES.includes(status)) return { status: 422, body: { error: `Statut non autorisé depuis la tour : ${status}` } };
  const hb = await loadHomebox();
  const known = [...hb.byPath.values()].some((p) => p.name === name);
  if (!known) return { status: 404, body: { error: `Projet inconnu du registre : ${name}` } };
  const res = await homeboxFetch(`/projects/${encodeURIComponent(name)}`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
  if (res.status >= 400) return { status: res.status, body: { error: errorOf(res.body, res.status) } };
  invalidateHomebox();
  return { status: 200, body: { name, status: res.body?.status ?? status } };
}

/** Suit une activité ; quand elle est terminée, le registre est relu au prochain appel. */
export async function getActivity(id) {
  const res = await homeboxFetch(`/activity/${id}`);
  if (res.status >= 400) return { status: res.status, body: { error: errorOf(res.body, res.status) } };
  const activity = toActivity(res.body);
  if (activity.status !== 'running') invalidateHomebox();
  return { status: 200, body: activity };
}
