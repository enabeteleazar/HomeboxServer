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
