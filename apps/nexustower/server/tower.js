// Construit l'état de la tour : un étage par projet de PROJECTS_ROOT,
// et un agent par session Claude Code trouvée dans ~/.claude/projects.
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { loadHomebox, loadServerHealth, syncClaudeRuntimeSession } from './homebox.js';
import { loadCosts, monthKey } from './costs.js';
import { launcherConfig, launchesOf } from './launcher.js';

/** Dossier de l'application elle-même : son étage existe, mais pas d'enseigne en ville (c'est la tour). */
const SELF_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/**
 * Dossiers hors de PROJECTS_ROOT rattachés à un étage (sessions, coûts) :
 * { "<étage>": ["/chemin", …] }. Par défaut, HomeboxServer partage l'étage NexusTower.
 */
const FLOOR_EXTRA_DIRS = JSON.parse(process.env.FLOOR_EXTRA_DIRS ?? '{"NexusTower":["/srv/Projects/HomeboxServer","/srv/HomeboxServer"]}');

/**
 * Ailes : un autre projet de PROJECTS_ROOT installé dans un coin de l'étage, derrière une cloison
 * vitrée : { "<étage>": ["<projet>", …] }. Par défaut, DashboardStackMonster dans l'étage StackMonsters.
 */
export const FLOOR_WINGS = JSON.parse(process.env.FLOOR_WINGS ?? '{"StackMonsters":["DashboardStackMonster"]}');
/** Bureaux par aile (2 × 2). */
const WING_DESKS = 4;

/** Étage auquel un dossier hors des projets est rattaché (FLOOR_EXTRA_DIRS), ou null. */
/**
 * Étages laboratoire : un dossier hors de /srv/Projects, avec son propre design (R&D).
 * LAB_FLOORS={"<nom de l'étage>": "/chemin"} ; par défaut, Neron → /srv/Neron.
 */
export const LAB_FLOORS = JSON.parse(process.env.LAB_FLOORS ?? '{"Neron":"/srv/Neron"}');

/** Étage laboratoire qui contient ce dossier de travail, ou null. */
export function labFloorOf(cwd) {
  if (!cwd) return null;
  const hit = Object.entries(LAB_FLOORS).find(([, d]) => cwd === d || cwd.startsWith(`${d}/`));
  return hit?.[0] ?? null;
}

/** Modules d'un laboratoire : ses sous-dossiers, du plus récemment modifié au plus ancien. */
async function readModules(dir) {
  try {
    const entries = (await fs.readdir(dir, { withFileTypes: true })).filter((e) => e.isDirectory() && !e.name.startsWith('.'));
    const out = await Promise.all(entries.map(async (e) => {
      const st = await fs.stat(path.join(dir, e.name));
      return { name: e.name, updatedAt: new Date(st.mtimeMs).toISOString() };
    }));
    return out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch { return []; }
}

export function extraFloorOf(cwd) {
  if (!cwd) return null;
  const hit = Object.entries(FLOOR_EXTRA_DIRS).find(([, dirs]) => dirs.some((d) => cwd === d || cwd.startsWith(`${d}/`)));
  return hit?.[0] ?? null;
}

export const config = {
  projectsRoot: process.env.PROJECTS_ROOT ?? '/srv/Projects',
  claudeDir: process.env.CLAUDE_PROJECTS_DIR ?? path.join(os.homedir(), '.claude', 'projects'),
  // Sessions plus anciennes que ça : on ne les affiche pas.
  maxAgeDays: Number(process.env.MAX_AGE_DAYS ?? 30),
  // Un étage compte 4 bureaux : 4 agents affichés au plus (les plus actifs d'abord).
  maxAgentsPerFloor: Math.min(4, Number(process.env.MAX_AGENTS_PER_FLOOR ?? 4)),
  // Le Hall n'a pas de bureaux : il peut accueillir plus de monde.
  maxAgentsInLobby: Number(process.env.MAX_AGENTS_IN_LOBBY ?? 12),
};

const TAIL_BYTES = 512 * 1024;
const WORKING_MS = 10 * 60 * 1000; // activité récente sans fin de tour = au travail (le modèle réfléchit)
const TOOL_RUNNING_MS = 2 * 60 * 60 * 1000; // outil en cours sans résultat : au travail jusqu'à 2 h
const IDLE_MS = 24 * 60 * 60 * 1000; // au-delà de 24 h sans activité : absent (au vestiaire)

/** Encodage utilisé par Claude Code pour nommer les dossiers de projets. */
export const encodePath = (p) => p.replace(/[^a-zA-Z0-9]/g, '-');

const AGENT_NAMES = [
  'Ada', 'Alan', 'Grace', 'Linus', 'Margaret', 'Dennis', 'Barbara', 'Ken', 'Hedy', 'Edsger',
  'Frances', 'Tim', 'Radia', 'John', 'Katherine', 'Donald', 'Sophie', 'Guido', 'Anita', 'Niklaus',
];
const AGENT_COLORS = [
  '#f97316', '#22d3ee', '#a78bfa', '#f472b6', '#34d399', '#facc15', '#60a5fa', '#fb7185', '#4ade80', '#c084fc',
];

function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Lit la fin d'un fichier JSONL sans charger le fichier entier (les sessions dépassent souvent 30 Mo). */
async function readTailLines(file, size) {
  const fh = await fs.open(file, 'r');
  try {
    const start = Math.max(0, size - TAIL_BYTES);
    const buf = Buffer.alloc(size - start);
    await fh.read(buf, 0, buf.length, start);
    const lines = buf.toString('utf8').split('\n');
    if (start > 0) lines.shift(); // première ligne probablement tronquée
    const out = [];
    for (const line of lines) {
      if (!line) continue;
      try { out.push(JSON.parse(line)); } catch { /* ligne partielle */ }
    }
    return out;
  } finally {
    await fh.close();
  }
}

/** Résumé court d'un appel d'outil, pour la bulle au-dessus de l'agent. */
export function describeTool(name, input = {}) {
  const file = input.file_path ?? input.path ?? input.notebook_path;
  const base = file ? path.basename(String(file)) : null;
  switch (name) {
    case 'Read': return base ? `Lit ${base}` : 'Lit un fichier';
    case 'Edit': case 'MultiEdit': return base ? `Modifie ${base}` : 'Modifie du code';
    case 'Write': return base ? `Écrit ${base}` : 'Écrit un fichier';
    case 'Bash': return input.description ? String(input.description) : 'Lance une commande';
    case 'Grep': case 'Glob': return 'Cherche dans le code';
    case 'WebSearch': case 'WebFetch': return 'Cherche sur le web';
    case 'Agent': case 'Task': return 'Délègue à un sous-agent';
    case 'TodoWrite': return 'Planifie ses tâches';
    case 'AskUserQuestion': return 'Attend ta réponse';
    default: return name?.startsWith('mcp__') ? `Outil ${name.split('__').pop()}` : `Utilise ${name}`;
  }
}

const clip = (s, n) => (s && s.length > n ? `${s.slice(0, n - 1)}…` : s ?? null);

function textOf(content) {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) return content.filter((c) => c.type === 'text').map((c) => c.text).join('\n');
  return '';
}

/** Analyse les dernières lignes d'une session et en déduit l'état de l'agent. */
export function summarizeSession(events, { sessionId, mtimeMs, now = Date.now() }) {
  let title = null, lastPrompt = null, model = null, branch = null, cost = null, lastTs = 0;
  let lastAssistant = null, lastConversational = null, lastTool = null;
  const cwds = []; // dossiers de travail, du plus ancien au plus récent

  for (const e of events) {
    if (e.type === 'custom-title' && e.customTitle) title = e.customTitle;
    if (e.type === 'agent-name' && e.agentName && !title) title = e.agentName;
    if (e.type === 'last-prompt' && e.lastPrompt) lastPrompt = e.lastPrompt;
    if (e.type === 'cost-state' && typeof e.totalCostUSD === 'number') cost = e.totalCostUSD;
    if (e.gitBranch) branch = e.gitBranch;
    if (e.timestamp) lastTs = Math.max(lastTs, Date.parse(e.timestamp) || 0);
    if (e.isSidechain) continue; // activité des sous-agents : on garde l'agent principal
    if (e.cwd && cwds.at(-1) !== e.cwd) cwds.push(e.cwd); // dossier de travail au moment de l'événement
    if (e.type === 'assistant' && e.message) {
      lastAssistant = e;
      lastConversational = e;
      if (e.message.model && !e.message.model.startsWith('<')) model = e.message.model;
      const tools = (e.message.content ?? []).filter((c) => c.type === 'tool_use');
      if (tools.length) lastTool = tools.at(-1);
    }
    if (e.type === 'user' && e.message) {
      lastConversational = e;
      const txt = textOf(e.message.content);
      const isToolResult = Array.isArray(e.message.content) && e.message.content.some((c) => c.type === 'tool_result');
      if (!isToolResult && txt && !txt.startsWith('<') && e.origin?.kind !== 'system') lastPrompt = txt;
    }
  }

  const lastActivity = Math.max(lastTs, mtimeMs);
  const age = now - lastActivity;
  const turnEnded = lastConversational?.type === 'assistant' && lastConversational.message.stop_reason === 'end_turn';
  const waitingOnUser = lastTool?.name === 'AskUserQuestion' && lastConversational === lastAssistant;

  // Un outil lancé sans résultat encore (commande longue : build, tests, installation…) n'écrit
  // rien dans le journal pendant qu'il tourne : on laisse jusqu'à TOOL_RUNNING_MS avant de conclure.
  const toolRunning = !turnEnded && lastConversational === lastAssistant
    && lastAssistant?.message?.stop_reason === 'tool_use' && lastTool && lastTool.name !== 'AskUserQuestion';
  let status;
  if (age > IDLE_MS) status = 'away';
  else if (waitingOnUser) status = 'waiting';
  else if (!turnEnded && age < (toolRunning ? TOOL_RUNNING_MS : WORKING_MS)) status = 'working';
  else status = 'idle';

  let activity;
  if (status === 'working') {
    activity = lastConversational === lastAssistant && lastTool
      ? describeTool(lastTool.name, lastTool.input)
      : 'Réfléchit…';
  } else if (status === 'waiting') activity = 'Attend ta réponse';
  else if (status === 'idle') activity = 'En pause café';
  else activity = 'Au vestiaire';

  const h = hash(sessionId);
  return {
    id: sessionId,
    name: AGENT_NAMES[h % AGENT_NAMES.length],
    color: AGENT_COLORS[(h >>> 8) % AGENT_COLORS.length],
    title: clip(title, 60),
    status,
    activity: clip(activity, 70),
    lastPrompt: clip(lastPrompt?.trim(), 280),
    lastMessage: clip(lastAssistant ? textOf(lastAssistant.message.content).trim() || null : null, 280),
    // Versions complètes, servies à part (fiche de l'agent) : retirées de /api/tower.
    lastPromptFull: clip(lastPrompt?.trim(), 50_000),
    lastMessageFull: clip(lastAssistant ? textOf(lastAssistant.message.content).trim() || null : null, 50_000),
    model,
    branch,
    costUSD: cost,
    lastActivity: new Date(lastActivity).toISOString(),
    /** Dossiers de travail récents, du plus récent au plus ancien : décident de son étage. */
    cwds: cwds.slice(-12).reverse(),
  };
}

/**
 * Un agent qui a rendu la main mais dont un sous-agent lancé en arrière-plan travaille encore
 * (meta.json sans « finished », transcript écrit récemment) est toujours au travail.
 * `subagents` : [{ agentType, description, finished, mtimeMs }].
 */
export function withSubagents(agent, subagents, now = Date.now()) {
  if (agent.status !== 'idle' && agent.status !== 'away') return agent;
  const busy = subagents
    .filter((s) => !s.finished && now - s.mtimeMs < WORKING_MS)
    .sort((a, b) => b.mtimeMs - a.mtimeMs);
  if (!busy.length) return agent;
  const sub = busy[0];
  const who = sub.agentType && sub.agentType !== 'general-purpose' ? sub.agentType : 'un sous-agent';
  const lastActivity = Math.max(Date.parse(agent.lastActivity) || 0, sub.mtimeMs);
  return {
    ...agent,
    status: 'working',
    activity: clip(sub.description ? `Délègue à ${who} : ${sub.description}` : `Délègue à ${who}`, 70),
    lastActivity: new Date(lastActivity).toISOString(),
  };
}

/** Sous-agents d'une session (dossier <session>/subagents/ à côté du transcript). */
async function readSubagents(file) {
  const dir = path.join(file.slice(0, -'.jsonl'.length), 'subagents');
  let names;
  try { names = await fs.readdir(dir); } catch { return []; }
  const out = [];
  for (const n of names) {
    if (!n.endsWith('.meta.json')) continue;
    try {
      const meta = JSON.parse(await fs.readFile(path.join(dir, n), 'utf8'));
      const st = await fs.stat(path.join(dir, n.replace(/\.meta\.json$/, '.jsonl')));
      out.push({ agentType: meta.agentType ?? null, description: meta.description ?? null, finished: Boolean(meta.finished), mtimeMs: st.mtimeMs });
    } catch { /* sous-agent en cours d'écriture ou incomplet */ }
  }
  return out;
}

/** Demande et réponse complètes de chaque agent (fiche) : sessionId -> { lastPrompt, lastMessage }. */
export const agentDetails = new Map();

const sessionCache = new Map(); // fichier -> { key, agent }

async function loadSession(file) {
  const st = await fs.stat(file);
  const key = `${st.size}:${st.mtimeMs}`;
  const cached = sessionCache.get(file);
  // Le statut dépend de l'heure : on recalcule tout de même toutes les 30 s.
  let agent;
  if (cached && cached.key === key && Date.now() - cached.at < 30_000) agent = cached.agent;
  else {
    const events = await readTailLines(file, st.size);
    agent = summarizeSession(events, { sessionId: path.basename(file, '.jsonl'), mtimeMs: st.mtimeMs });
    agentDetails.set(agent.id, { lastPrompt: agent.lastPromptFull, lastMessage: agent.lastMessageFull });
    sessionCache.set(file, { key, agent, at: Date.now() });
  }
  // Les sous-agents écrivent dans leur propre fichier : on les regarde à chaque fois.
  return withSubagents(agent, await readSubagents(file));
}

/**
 * Retrouve une session Claude Code par son identifiant, avec le dossier où la reprendre
 * (celui où elle a été lancée : `claude --resume` cherche la session d'après le dossier courant)
 * et son étage. Renvoie null si elle n'existe pas.
 */
export async function findSession(sessionId) {
  if (!/^[0-9a-f-]{36}$/i.test(sessionId)) return null;
  let dirs;
  try { dirs = await fs.readdir(config.claudeDir, { withFileTypes: true }); } catch { return null; }
  for (const d of dirs) {
    if (!d.isDirectory()) continue;
    const file = path.join(config.claudeDir, d.name, `${sessionId}.jsonl`);
    try { await fs.access(file); } catch { continue; }
    const agent = await loadSession(file);
    const root = config.projectsRoot;
    const projects = (await fs.readdir(root, { withFileTypes: true }))
      .filter((e) => e.isDirectory() && !e.name.startsWith('.')).map((e) => e.name);
    // Dossier de lancement : un dossier de travail dont l'encodage donne le nom du dossier de sessions.
    const launchCwd = [...agent.cwds, ...projects.map((p) => path.join(root, p)), root].find((c) => encodePath(c) === d.name) ?? null;
    const launchCwd2 = launchCwd ?? Object.values(LAB_FLOORS).find((dir) => encodePath(dir) === d.name) ?? null;
    const groups = floorGroups(projects, root);
    const floorOfDir = (c) => { const p = projectOf(c, root, projects); return p ? groups.get(p) ?? p : extraFloorOf(c) ?? labFloorOf(c); };
    const project = agent.cwds.map(floorOfDir).find(Boolean) ?? floorOfDir(launchCwd2);
    return { agent, launchCwd: launchCwd2, project };
  }
  return null;
}

async function listSessions(claudeProjectDir) {
  let entries;
  try { entries = await fs.readdir(claudeProjectDir, { withFileTypes: true }); } catch { return []; }
  const cutoff = Date.now() - config.maxAgeDays * 86_400_000;
  const files = [];
  for (const e of entries) {
    if (!e.isFile() || !e.name.endsWith('.jsonl')) continue;
    const file = path.join(claudeProjectDir, e.name);
    const st = await fs.stat(file);
    if (st.mtimeMs >= cutoff) files.push({ file, mtime: st.mtimeMs });
  }
  files.sort((a, b) => b.mtime - a.mtime);
  return files.map((f) => f.file);
}

async function readBranch(dir) {
  try {
    const head = (await fs.readFile(path.join(dir, '.git', 'HEAD'), 'utf8')).trim();
    return head.startsWith('ref: refs/heads/') ? head.slice(16) : head.slice(0, 7);
  } catch { return null; }
}

async function readDescription(dir) {
  try {
    const pkg = JSON.parse(await fs.readFile(path.join(dir, 'package.json'), 'utf8'));
    return pkg.description || null;
  } catch { return null; }
}

/** Coût du mois en cours et historique des 12 derniers mois (du plus récent au plus ancien, mois vides inclus). */
export function summarizeCost(byMonth, thisMonth) {
  const [y, m] = thisMonth.split('-').map(Number);
  const history = [];
  for (let k = 0; k < 12; k++) {
    const d = new Date(y, m - 1 - k, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    history.push({ month: key, usd: Math.round((byMonth?.get(key) ?? 0) * 100) / 100 });
  }
  return { currentMonth: thisMonth, month: history[0].usd, history };
}

const STATUS_ORDER = { working: 0, waiting: 1, idle: 2, away: 3 };

/**
 * Dossiers « <Projet>-<suffixe> » rangés à l'étage de <Projet> (copies de travail des agents,
 * recette… : StackMonsters-donald, StackMonsters-recette → StackMonsters).
 * Renvoie Map(dossier -> étage) ; on rattache au plus long nom de projet correspondant.
 */
export function groupFolders(names) {
  const out = new Map();
  for (const n of names) {
    const base = names
      .filter((b) => b !== n && n.toLowerCase().startsWith(`${b.toLowerCase()}-`))
      .sort((a, b) => b.length - a.length)[0];
    if (base) out.set(n, base);
  }
  // Une chaîne A-x-y → A-x → A : on remonte jusqu'au projet de base.
  for (const [n, b] of out) { let r = b; while (out.has(r)) r = out.get(r); out.set(n, r); }
  return out;
}

/**
 * Regroupements d'étages pour les dossiers de `root` : « <Projet>-<suffixe> » (groupFolders)
 * et dossiers rattachés à un autre étage par FLOOR_EXTRA_DIRS (ex. HomeboxServer → NexusTower).
 */
export function floorGroups(names, root, extraDirs = FLOOR_EXTRA_DIRS, wings = FLOOR_WINGS) {
  const out = groupFolders(names);
  // Ailes : le projet (et ses dossiers « <projet>-<suffixe> ») rejoint l'étage hôte.
  for (const [floor, list] of Object.entries(wings)) {
    if (!names.includes(floor)) continue;
    for (const w of list) {
      if (!names.includes(w) || w === floor) continue;
      out.set(w, floor);
      for (const [n, b] of out) if (b === w) out.set(n, floor);
    }
  }
  for (const [floor, dirs] of Object.entries(extraDirs)) {
    if (!names.includes(floor)) continue;
    for (const d of dirs) {
      const n = path.basename(d);
      if (path.resolve(path.dirname(d)) === path.resolve(root) && names.includes(n) && n !== floor) out.set(n, out.get(floor) ?? floor);
    }
  }
  return out;
}

/** Projet (nom de dossier) qui contient `cwd`, ou null s'il est à la racine ou ailleurs. */
export function projectOf(cwd, root, projects) {
  if (!cwd) return null;
  const rel = path.relative(root, cwd);
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return null;
  const top = rel.split(path.sep)[0];
  return projects.includes(top) ? top : null;
}

async function buildFloor({ id, name, dir, agents, isLobby = false, isLab = false, homebox = null, cost = null, variants = [], wings = [] }) {
  /** Autres dossiers qui partagent cet étage (ex. HomeboxServer avec NexusTower). */
  const sharedWith = [...new Set((FLOOR_EXTRA_DIRS[name] ?? []).map((d) => path.basename(d)))];
  agents.sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || b.lastActivity.localeCompare(a.lastActivity));
  // Les ailes ont leurs propres bureaux : 4 pour l'étage, WING_DESKS par aile.
  const wingNames = new Set(wings.map((w) => w.name));
  const main = agents.filter((a) => !wingNames.has(a.wing));
  const shown = [
    ...main.slice(0, isLobby ? config.maxAgentsInLobby : config.maxAgentsPerFloor),
    ...wings.flatMap((w) => agents.filter((a) => a.wing === w.name).slice(0, WING_DESKS)),
  ];
  return {
    id,
    name,
    path: dir,
    isLobby,
    isLab,
    /** Laboratoire : ses modules (sous-dossiers), les plus récemment modifiés d'abord. */
    modules: isLab ? await readModules(dir) : undefined,
    isSelf: !isLobby && path.resolve(dir) === SELF_DIR,
    branch: isLobby ? null : await readBranch(dir),
    // La description du registre HomeboxServer prime sur celle du package.json.
    description: isLobby ? 'Le hall : les sessions qui ne travaillent sur aucun projet en particulier.' : homebox?.description ?? await readDescription(dir),
    homebox,
    /** Agents lancés depuis la tour à cet étage (en cours et derniers terminés), et combien peuvent travailler en même temps. */
    launches: isLobby ? [] : launchesOf(name),
    sharedWith: isLobby ? [] : sharedWith,
    /** Dossiers « <étage>-<suffixe> » rangés à cet étage (ex. StackMonsters-donald). */
    variants,
    /** Coût estimé (tarif API) : mois en cours et historique. */
    cost,
    launchLimit: launcherConfig.maxPerFloor,
    /** Ailes : autre projet installé dans un coin de l'étage (ex. DashboardStackMonster chez StackMonsters). */
    wings: wings.map((w) => ({ ...w, totalAgents: agents.filter((a) => a.wing === w.name).length })),
    agents: shown.map(({ cwds: _cwds, lastPromptFull: _p, lastMessageFull: _m, ...a }) => a),
    totalAgents: agents.length,
  };
}

export async function buildTower() {
  const root = config.projectsRoot;
  const dirents = await fs.readdir(root, { withFileTypes: true });
  const allDirs = dirents
    .filter((d) => d.isDirectory() && !d.name.startsWith('.') && d.name !== 'node_modules')
    .map((d) => d.name)
    .sort((a, b) => a.localeCompare(b, 'fr', { sensitivity: 'base' }));
  // Les dossiers « <Projet>-<suffixe> » n'ont pas d'étage à eux : ils sont rangés à celui du projet.
  const groups = floorGroups(allDirs, root);
  const canon = (p) => (p ? groups.get(p) ?? p : p);
  const projects = allDirs.filter((p) => !groups.has(p));
  const sharedNames = new Set(Object.values(FLOOR_EXTRA_DIRS).flat().map((d) => path.basename(d)));
  // Aile d'un dossier : le projet-aile lui-même ou l'un de ses dossiers « <aile>-<suffixe> ».
  const wingOfDir = new Map();
  for (const [floor, list] of Object.entries(FLOOR_WINGS)) {
    if (!projects.includes(floor)) continue;
    for (const w of list) {
      if (!allDirs.includes(w)) continue;
      for (const n of allDirs) if (n === w || n.toLowerCase().startsWith(`${w.toLowerCase()}-`)) wingOfDir.set(n, w);
    }
  }
  const wingsOf = (p) => (FLOOR_WINGS[p] ?? []).filter((w) => allDirs.includes(w)).map((w) => ({ name: w, path: path.join(root, w) }));
  const variantsOf = (p) => [...groups].filter(([n, b]) => b === p && !sharedNames.has(n) && !wingOfDir.has(n)).map(([n]) => n);

  let claudeDirs = [];
  try {
    claudeDirs = (await fs.readdir(config.claudeDir, { withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => d.name);
  } catch { /* pas de sessions Claude Code sur cette machine */ }

  // Un dossier de sessions appartient à un projet si son nom encodé commence par celui du projet
  // (ça couvre aussi les worktrees). On prend la correspondance la plus longue.
  const extras = Object.entries(FLOOR_EXTRA_DIRS).filter(([floor]) => projects.includes(floor));
  const encoded = [
    ...allDirs.map((p) => ({ name: canon(p), raw: p, enc: encodePath(path.join(root, p)) })),
    ...extras.flatMap(([floor, dirs]) => dirs.map((d) => ({ name: floor, enc: encodePath(d) }))),
  ];
  /** Étage d'un dossier de travail : le projet qui le contient, ou l'étage auquel il est rattaché. */
  const floorOfCwd = (cwd) => {
    const p = canon(projectOf(cwd, root, allDirs));
    if (p || !cwd) return p;
    const hit = extras.find(([, dirs]) => dirs.some((d) => cwd === d || cwd.startsWith(`${d}/`)));
    return hit?.[0] ?? null;
  };
  // Étages laboratoire (dossiers hors des projets, ex. /srv/Neron)
  const labs = [];
  for (const [name, dir] of Object.entries(LAB_FLOORS)) {
    try { if ((await fs.stat(dir)).isDirectory() && !projects.includes(name)) labs.push({ name, dir }); } catch { /* absent */ }
  }
  for (const l of labs) encoded.push({ name: l.name, enc: encodePath(l.dir) });
  const floorOf = (cwd) => floorOfCwd(cwd) ?? (labs.find((l) => cwd && (cwd === l.dir || cwd.startsWith(`${l.dir}/`)))?.name ?? null);
  // Dossiers de sessions sans étage (ex. lancées depuis /srv) : leurs agents ne sont placés
  // que s'ils travaillent dans un projet ou un dossier rattaché.
  const strayDirs = [];
  const byProject = new Map([...projects, ...labs.map((l) => l.name)].map((p) => [p, []]));
  const rootEnc = encodePath(root);
  const lobbyDirs = [];
  for (const cd of claudeDirs) {
    if (cd === rootEnc) { lobbyDirs.push(path.join(config.claudeDir, cd)); continue; }
    const match = encoded
      .filter((p) => cd === p.enc || cd.startsWith(`${p.enc}-`))
      .sort((a, b) => b.enc.length - a.enc.length)[0];
    if (match) byProject.get(match.name).push(path.join(config.claudeDir, cd));
    else strayDirs.push(path.join(config.claudeDir, cd));
  }
  /** Étage « maison » d'un dossier de sessions Claude Code (celui où elles ont été lancées). */
  const homeOfClaudeDir = (cd) => {
    if (cd === rootEnc) return '__lobby__';
    const match = encoded.filter((p) => cd === p.enc || cd.startsWith(`${p.enc}-`)).sort((a, b) => b.enc.length - a.enc.length)[0];
    return match?.name ?? null;
  };

  // Chaque session va à l'étage du dernier projet où elle a travaillé (parmi ses événements récents :
  // le dossier courant alterne souvent entre la racine et le projet). À défaut, à l'étage du dossier
  // où elle a été lancée ; sinon au Hall.
  const LOBBY = '__lobby__';
  const floorNames = [...projects, ...labs.map((l) => l.name)];
  const sources = [[LOBBY, lobbyDirs], ...floorNames.map((p) => [p, byProject.get(p)]), [null, strayDirs]];
  const placed = new Map([[LOBBY, []], ...floorNames.map((p) => [p, []])]);
  /** Dossier de projet d'origine (non regroupé) d'un dossier de sessions, pour savoir s'il est d'une aile. */
  const rawOfClaudeDir = (cd) => encoded.filter((p) => p.raw && (cd === p.enc || cd.startsWith(`${p.enc}-`))).sort((a, b) => b.enc.length - a.enc.length)[0]?.raw ?? null;
  await Promise.all(sources.map(async ([home, dirs]) => {
    await Promise.all(dirs.map(async (d) => {
      const files = await listSessions(d);
      const rawHome = rawOfClaudeDir(path.basename(d));
      const agents = (await Promise.all(files.map((f) => loadSession(f).catch(() => null)))).filter(Boolean);
      for (const a of agents) {
        const cwd = a.cwds.find((c) => floorOf(c));
        const project = cwd ? floorOf(cwd) : null;
        if (!(project ?? home)) continue;
        const raw = cwd ? projectOf(cwd, root, allDirs) : rawHome;
        placed.get(project ?? home).push({ ...a, wing: wingOfDir.get(raw) ?? null });
      }
    }));
  }));

  // Synchronise les sessions découvertes (y compris celles lancées hors de NexusTower).
  // Les laboratoires comme /srv/Neron ne sont pas des projets Homebox : project_name reste null.
  const syncJobs = [];
  const hbForSync = await loadHomebox();
  for (const [floor, agents] of placed) {
    // L'API centrale n'accepte que les projets réellement présents dans son registre.
    const projectPath = projects.includes(floor) ? path.join(root, floor) : null;
    const projectName = projectPath && hbForSync.connected && hbForSync.byPath.has(projectPath) ? floor : null;
    for (const agent of agents) syncJobs.push(syncClaudeRuntimeSession(agent, projectName));
  }
  const syncResults = await Promise.all(syncJobs);
  const syncErrors = syncResults.filter((r) => !r.ok && r.error);
  if (syncErrors.length) console.warn(`Synchronisation Claude Code : ${syncErrors.length} session(s) non synchronisée(s).`);

  // Coûts : chaque réponse du modèle est rattachée au projet de son dossier de travail,
  // sinon à l'étage où la session a été lancée. Le mois en cours repart de zéro chaque mois.
  // Un agent dont le processus lancé depuis la tour tourne encore est au travail, quoi que dise son
  // journal (une commande longue n'y écrit rien) : même source que la notification « travail en cours ».
  const runningIds = new Set(floorNames.flatMap((p) => launchesOf(p)).filter((l) => l.status === 'running').map((l) => l.sessionId));
  for (const list of placed.values()) {
    for (const a of list) {
      if (runningIds.has(a.id) && a.status !== 'working' && a.status !== 'waiting') {
        a.status = 'working';
        a.activity = 'Au travail…';
      }
    }
  }

  const [hb, health, costRows] = await Promise.all([loadHomebox(), loadServerHealth(), loadCosts(config.claudeDir)]);
  const thisMonth = monthKey(new Date());
  const costBy = new Map(); // étage -> Map(mois -> dollars)
  for (const r of costRows) {
    const floor = floorOf(r.cwd) ?? homeOfClaudeDir(r.claudeDirName) ?? LOBBY;
    const m = costBy.get(floor) ?? new Map();
    m.set(r.month, (m.get(r.month) ?? 0) + r.usd);
    costBy.set(floor, m);
  }
  const costOf = (floor) => summarizeCost(costBy.get(floor), thisMonth);
  const floors = await Promise.all([
    buildFloor({ id: LOBBY, name: 'Hall', dir: root, agents: placed.get(LOBBY), isLobby: true, cost: costOf(LOBBY) }),
    ...projects.map((p) => {
      const dir = path.join(root, p);
      return buildFloor({ id: p, name: p, dir, agents: placed.get(p), homebox: hb.byPath.get(dir) ?? null, cost: costOf(p), variants: variantsOf(p), wings: wingsOf(p) });
    }),
    // Laboratoires : au-dessus des projets, sous la Direction
    ...labs.map((l) => buildFloor({ id: `__lab__${l.name}`, name: l.name, dir: l.dir, agents: placed.get(l.name), isLab: true, cost: costOf(l.name) })),
  ]);
  const allMonths = new Map();
  for (const m of costBy.values()) for (const [k, v] of m) allMonths.set(k, (allMonths.get(k) ?? 0) + v);

  const all = floors.flatMap((f) => f.agents);
  return {
    name: process.env.TOWER_NAME ?? 'Devstream Solutions',
    generatedAt: new Date().toISOString(),
    stats: {
      floors: floors.length - 1,
      agents: all.length,
      working: all.filter((a) => a.status === 'working' || a.status === 'waiting').length,
    },
    health,
    /** Coût total de tous les étages : mois en cours, historique et détail du mois par projet. */
    cost: {
      ...summarizeCost(allMonths, thisMonth),
      byFloor: floors.map((f) => ({ name: f.name, usd: f.cost.month })).filter((x) => x.usd > 0).sort((a, b) => b.usd - a.usd),
    },
    homebox: { connected: hb.connected, error: hb.error, dashboardUrl: process.env.HOMEBOX_DASHBOARD_URL ?? null },
    floors,
  };
}
