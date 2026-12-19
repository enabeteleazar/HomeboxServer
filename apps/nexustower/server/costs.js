// Coût des sessions Claude Code, par mois et par dossier de travail.
// Chaque réponse du modèle enregistre ses jetons (entrée, sortie, cache) : on les valorise au tarif
// public de l'API Anthropic. C'est une estimation au tarif API (avec un abonnement, ce n'est pas
// la facture), et les jetons d'appels absents du journal (compaction…) ne sont pas comptés.
import fs from 'node:fs/promises';
import path from 'node:path';

/**
 * Tarifs en dollars par million de jetons (tarifs Anthropic, novembre 2026).
 * Écriture de cache : 1,25 × l'entrée pour 5 min, 2 × pour 1 h.
 */
export const PRICES = {
  'claude-fable-5-2': { in: 8, out: 40, cacheRead: 0.2 },
  'claude-fable-5-1': { in: 10, out: 50, cacheRead: 1 },
  'claude-fable-5': { in: 10, out: 50, cacheRead: 1 },
  'claude-opus-5-5': { in: 4, out: 20, cacheRead: 0.2 },
  'claude-opus-5': { in: 5, out: 25, cacheRead: 0.5 },
  'claude-opus-4-8': { in: 5, out: 25, cacheRead: 0.5 },
  'claude-opus-4-7': { in: 5, out: 25, cacheRead: 0.5 },
  'claude-sonnet-5-5': { in: 2, out: 10, cacheRead: 0.1 },
  'claude-sonnet-5': { in: 2, out: 10, cacheRead: 0.2 },
  'claude-sonnet-4-6': { in: 3, out: 15, cacheRead: 0.3 },
  'claude-haiku-5-5': { in: 0.1, out: 0.5, cacheRead: 0.01 },
  'claude-haiku-4-5': { in: 1, out: 5, cacheRead: 0.1 },
};
const DEFAULT_MODEL = 'claude-opus-5-5';

/** Tarif d'un modèle, en tolérant les suffixes (« [1m] », dates…). */
function priceOf(model) {
  if (!model) return PRICES[DEFAULT_MODEL];
  const id = Object.keys(PRICES).sort((a, b) => b.length - a.length).find((k) => model.startsWith(k));
  return PRICES[id ?? DEFAULT_MODEL];
}

/** Coût en dollars d'une réponse du modèle, d'après son bloc `usage`. */
export function costOfUsage(model, u = {}) {
  const p = priceOf(model);
  const w5m = u.cache_creation ? u.cache_creation.ephemeral_5m_input_tokens ?? 0 : u.cache_creation_input_tokens ?? 0;
  const w1h = u.cache_creation ? u.cache_creation.ephemeral_1h_input_tokens ?? 0 : 0;
  const usd = ((u.input_tokens ?? 0) * p.in
    + (u.output_tokens ?? 0) * p.out
    + (u.cache_read_input_tokens ?? 0) * p.cacheRead
    + w5m * p.in * 1.25
    + w1h * p.in * 2) / 1e6;
  return u.speed === 'fast' ? usd * 2 : usd; // mode rapide : tarif doublé
}

/** Clé de mois « AAAA-MM » dans le fuseau du serveur. */
export const monthKey = (d) => {
  const date = d instanceof Date ? d : new Date(d);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
};

/* ------------------------------------------------------------------ */
/* Lecture incrémentale des journaux                                   */
/* ------------------------------------------------------------------ */

// fichier -> { offset, rest, seen:Set, sums: Map<"mois|cwd", dollars> }
const index = new Map();

async function scanFile(file) {
  let st;
  try { st = await fs.stat(file); } catch { index.delete(file); return; }
  let entry = index.get(file);
  if (!entry || st.size < entry.offset) { // nouveau fichier, ou fichier réécrit
    entry = { offset: 0, rest: '', seen: new Set(), sums: new Map(), lastCwd: null };
    index.set(file, entry);
  }
  if (st.size === entry.offset) return;
  const fh = await fs.open(file, 'r');
  try {
    const CHUNK = 8 * 1024 * 1024;
    while (entry.offset < st.size) {
      const len = Math.min(CHUNK, st.size - entry.offset);
      const buf = Buffer.alloc(len);
      await fh.read(buf, 0, len, entry.offset);
      entry.offset += len;
      const lines = (entry.rest + buf.toString('utf8')).split('\n');
      entry.rest = lines.pop() ?? '';
      for (const line of lines) ingest(entry, line);
    }
  } finally {
    await fh.close();
  }
}

function ingest(entry, line) {
  // Filtre rapide : seules les réponses du modèle portent un bloc usage.
  if (!line.includes('"usage"') || !line.includes('"assistant"')) {
    if (line.includes('"cwd"')) {
      try { const e = JSON.parse(line); if (e.cwd) entry.lastCwd = e.cwd; } catch { /* ligne partielle */ }
    }
    return;
  }
  let e;
  try { e = JSON.parse(line); } catch { return; }
  if (e.cwd) entry.lastCwd = e.cwd;
  if (e.type !== 'assistant' || !e.message?.usage) return;
  const id = e.message.id ?? e.uuid;
  if (id) {
    if (entry.seen.has(id)) return; // une même réponse est souvent découpée en plusieurs événements
    entry.seen.add(id);
  }
  const usd = costOfUsage(e.message.model, e.message.usage);
  if (!usd) return;
  const key = `${monthKey(e.timestamp ?? Date.now())}|${e.cwd ?? entry.lastCwd ?? ''}`;
  entry.sums.set(key, (entry.sums.get(key) ?? 0) + usd);
}

async function listFiles(claudeDir) {
  const out = [];
  let dirs;
  try { dirs = await fs.readdir(claudeDir, { withFileTypes: true }); } catch { return out; }
  for (const d of dirs) {
    if (!d.isDirectory()) continue;
    const dir = path.join(claudeDir, d.name);
    let files;
    try { files = await fs.readdir(dir, { withFileTypes: true }); } catch { continue; }
    for (const f of files) if (f.isFile() && f.name.endsWith('.jsonl')) out.push({ file: path.join(dir, f.name), claudeDirName: d.name });
  }
  return out;
}

let scanning = null;
let lastScan = 0;

/**
 * Met l'index à jour (au plus toutes les 20 s) et renvoie toutes les sommes :
 * [{ claudeDirName, month, cwd, usd }].
 */
export async function loadCosts(claudeDir) {
  if (!scanning && Date.now() - lastScan > 20_000) {
    scanning = (async () => {
      const files = await listFiles(claudeDir);
      for (const { file } of files) await scanFile(file);
      for (const f of [...index.keys()]) if (!files.some((x) => x.file === f)) index.delete(f);
      lastScan = Date.now();
      return files;
    })().finally(() => { scanning = null; });
  }
  if (scanning) await scanning;
  const out = [];
  for (const [file, entry] of index) {
    const claudeDirName = path.basename(path.dirname(file));
    for (const [key, usd] of entry.sums) {
      const [month, ...rest] = key.split('|');
      out.push({ claudeDirName, month, cwd: rest.join('|') || null, usd });
    }
  }
  return out;
}
