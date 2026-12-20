// Lancement d'agents Claude Code depuis la tour, avec « tous les droits » (choix de l'utilisateur) :
// fichiers, commandes (tests, git commit / push, installation), web et sous-agents.
// Garde-fous : confirmation côté interface, budget et durée plafonnés, arrêt possible.
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { config, findSession, LAB_FLOORS } from './tower.js';
import { loadAgentRegistry, syncLaunchedSession } from './homebox.js';

export const launcherConfig = {
  claudeBin: process.env.CLAUDE_BIN ?? path.join(os.homedir(), '.local', 'bin', 'claude'),
  maxBudgetUsd: Number(process.env.AGENT_MAX_BUDGET_USD ?? 2),
  maxMinutes: Number(process.env.AGENT_MAX_MINUTES ?? 30),
  maxPromptChars: 4000,
  /** Agents lancés depuis la tour qui peuvent travailler en même temps au même étage (un étage = 4 bureaux). */
  maxPerFloor: Math.min(4, Number(process.env.AGENT_MAX_PER_FLOOR ?? 4)),
  /** Lancements gardés par étage (en cours + derniers terminés). */
  historyPerFloor: 10,
};

/** Outils autorisés : tous, comme une session ouverte à la main (permission « tous les droits »). */
export const ALLOWED_TOOLS = [
  'Read', 'Edit', 'MultiEdit', 'Write', 'Glob', 'Grep', 'NotebookEdit', 'TodoWrite',
  'Bash', 'WebFetch', 'WebSearch', 'Agent', 'Task',
];
/** Aucun outil interdit. */
export const DISALLOWED_TOOLS = [];

/** Environnement des agents : le PATH du service, plus les outils de l'utilisateur (claude, pnpm…). */
export function agentEnv() {
  const home = os.homedir();
  const pnpmHome = process.env.PNPM_HOME ?? path.join(home, '.local', 'share', 'pnpm');
  const extra = [path.join(home, '.local', 'bin'), pnpmHome, path.join(pnpmHome, 'bin')];
  const current = (process.env.PATH ?? '').split(':').filter(Boolean);
  return { ...process.env, PNPM_HOME: pnpmHome, PATH: [...extra.filter((d) => !current.includes(d)), ...current].join(':') };
}

/** Arguments de `claude` : nouvelle session, ou reprise d'une session existante (`resume`). */
export function buildArgs(prompt, sessionId, { resume = false } = {}) {
  return [
    '-p', prompt,
    ...(resume ? ['--resume', sessionId] : ['--session-id', sessionId, '--name', 'Agent lancé depuis la tour']),
    '--permission-mode', 'dontAsk', // aucune question : tout ce qui n'est pas autorisé est refusé
    '--allowedTools', ...ALLOWED_TOOLS,
    ...(DISALLOWED_TOOLS.length ? ['--disallowedTools', ...DISALLOWED_TOOLS] : []),
    '--max-budget-usd', String(launcherConfig.maxBudgetUsd),
    '--output-format', 'json',
  ];
}

/** Lancements par projet, du plus récent au plus ancien (en cours et derniers terminés). */
const launches = new Map(); // projet -> [{ id, sessionId, resumed, prompt, startedAt, status, result, error, child }]

const publicView = (l) => l && {
  /** Identifiant du lancement : une même session peut être relancée plusieurs fois. */
  id: l.id,
  sessionId: l.sessionId,
  resumed: l.resumed,
  prompt: l.prompt,
  startedAt: l.startedAt,
  finishedAt: l.finishedAt ?? null,
  status: l.status, // running | ok | error | stopped
  result: l.result ?? null,
  costUSD: l.costUSD ?? null,
  error: l.error ?? null,
  agentSlug: l.agentSlug ?? null,
};

/** Lancements d'un étage, du plus récent au plus ancien. */
export function launchesOf(project) {
  return (launches.get(project) ?? []).map(publicView);
}

const runningCount = (project) => (launches.get(project) ?? []).filter((l) => l.status === 'running').length;

async function projectDir(name) {
  if (!/^[A-Za-z0-9._-]+$/.test(name) || name.startsWith('.')) return null;
  // Étage laboratoire (dossier hors des projets) ou projet de /srv/Projects
  const dir = Object.hasOwn(LAB_FLOORS, name) ? LAB_FLOORS[name] : path.join(config.projectsRoot, name);
  try {
    return (await fs.stat(dir)).isDirectory() ? dir : null;
  } catch {
    return null;
  }
}

/** Démarre un agent dans le dossier du projet. Renvoie { status, body }. */
export async function launchAgent(name, rawPrompt, agentSlug) {
  const prompt = String(rawPrompt ?? '').trim();
  if (!prompt) return { status: 422, body: { error: 'La consigne est vide.' } };
  if (prompt.length > launcherConfig.maxPromptChars) return { status: 422, body: { error: `Consigne trop longue (${launcherConfig.maxPromptChars} caractères au plus).` } };
  if (!agentSlug) return { status: 422, body: { error: 'Choisis un agent permanent avant le lancement.' } };
  const registry = await loadAgentRegistry({ force: true });
  if (!registry.connected) return { status: 503, body: { error: 'Registre HomeboxServer indisponible : lancement refusé.' } };
  if (!registry.agents.some((agent) => agent.slug === agentSlug)) return { status: 404, body: { error: 'Agent permanent inconnu.' } };
  const dir = await projectDir(name);
  if (!dir) return { status: 404, body: { error: `Projet inconnu : ${name}` } };
  if (runningCount(name) >= launcherConfig.maxPerFloor) {
    const n = launcherConfig.maxPerFloor;
    return { status: 409, body: { error: `Déjà ${n} agent${n > 1 ? 's' : ''} lancé${n > 1 ? 's' : ''} depuis la tour au travail à cet étage (maximum ${n}). Attendez qu'un agent termine ou arrêtez-en un.` } };
  }

  return run(name, dir, prompt, randomUUID(), false, agentSlug);
}

/**
 * Fait reprendre le travail à un agent en pause (session Claude Code existante, lancée depuis la tour ou à la main),
 * sans créer de nouvel agent : `claude -p --resume`, dans le dossier où la session a été lancée.
 */
export async function resumeAgent(sessionId, rawPrompt, agentSlug) {
  const prompt = String(rawPrompt ?? '').trim();
  if (!prompt) return { status: 422, body: { error: 'La consigne est vide.' } };
  if (prompt.length > launcherConfig.maxPromptChars) return { status: 422, body: { error: `Consigne trop longue (${launcherConfig.maxPromptChars} caractères au plus).` } };
  if (!agentSlug) return { status: 422, body: { error: 'Cette session doit être affectée à un agent permanent avant reprise.' } };
  const registry = await loadAgentRegistry({ force: true });
  if (!registry.connected || !registry.agents.some((agent) => agent.slug === agentSlug)) return { status: 503, body: { error: 'Agent permanent indisponible dans le registre HomeboxServer.' } };
  const found = await findSession(sessionId);
  if (!found) return { status: 404, body: { error: 'Session introuvable.' } };
  const { agent, launchCwd, project } = found;
  if (!project) return { status: 422, body: { error: "Cet agent ne travaille sur aucun projet : on ne peut le relancer que depuis un étage." } };
  if (!launchCwd) return { status: 422, body: { error: 'Dossier de lancement de la session introuvable.' } };
  if ((launches.get(project) ?? []).some((l) => l.sessionId === sessionId && l.status === 'running')) {
    return { status: 409, body: { error: 'Cet agent est déjà au travail.' } };
  }
  if (agent.status === 'working' || agent.status === 'waiting') {
    return { status: 409, body: { error: agent.status === 'working' ? 'Cet agent est déjà au travail (dans un terminal ?).' : 'Cet agent attend une réponse dans son terminal.' } };
  }
  if (runningCount(project) >= launcherConfig.maxPerFloor) {
    const n = launcherConfig.maxPerFloor;
    return { status: 409, body: { error: `Déjà ${n} agent${n > 1 ? 's' : ''} lancé${n > 1 ? 's' : ''} depuis la tour au travail à cet étage (maximum ${n}).` } };
  }
  return run(project, launchCwd, prompt, sessionId, true, agentSlug);
}

function run(name, dir, prompt, sessionId, resumed, agentSlug) {
  let child;
  try {
    child = spawn(launcherConfig.claudeBin, buildArgs(prompt, sessionId, { resume: resumed }), {
      cwd: dir,
      env: agentEnv(),
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: true, // groupe de processus à part : « Arrêter » coupe aussi ses enfants
    });
  } catch (err) {
    return { status: 500, body: { error: `Impossible de lancer Claude Code : ${err.message}` } };
  }

  const launch = { id: randomUUID(), sessionId, resumed, prompt, agentSlug, startedAt: new Date().toISOString(), status: 'running', child };
  // Le nouveau lancement en tête ; on ne garde que les plus récents, sans jamais oublier un agent en cours.
  const list = [launch, ...(launches.get(name) ?? [])];
  launches.set(name, list.filter((l, i) => i < launcherConfig.historyPerFloor || l.status === 'running'));
  void syncLaunchedSession({ agentSlug, sessionId, status: 'running', projectName: name, cwd: dir, pid: child.pid });
  let out = '';
  let errOut = '';
  child.stdout.on('data', (d) => { out = (out + d).slice(-200_000); });
  child.stderr.on('data', (d) => { errOut = (errOut + d).slice(-4000); });
  const timer = setTimeout(() => stop(launch, 'Durée maximale atteinte'), launcherConfig.maxMinutes * 60_000);

  child.on('error', (err) => {
    launch.status = 'error';
    launch.error = `Claude Code introuvable ou refusé : ${err.message}`;
    void syncLaunchedSession({ agentSlug, sessionId, status: 'failed', projectName: name, cwd: dir, pid: child.pid });
  });
  child.on('close', (code) => {
    clearTimeout(timer);
    launch.finishedAt = new Date().toISOString();
    delete launch.child;
    if (launch.status === 'stopped') return;
    try {
      const json = JSON.parse(out.trim().split('\n').at(-1));
      launch.result = typeof json.result === 'string' ? json.result.slice(0, 4000) : null;
      launch.costUSD = typeof json.total_cost_usd === 'number' ? json.total_cost_usd : null;
      launch.status = json.is_error || code !== 0 ? 'error' : 'ok';
      if (launch.status === 'error') launch.error = launch.result ?? json.subtype ?? `Code de sortie ${code}`;
    } catch {
      launch.status = code === 0 ? 'ok' : 'error';
      if (code !== 0) launch.error = errOut.trim().slice(-800) || `Code de sortie ${code}`;
    }
    const runtimeStatus = launch.status === 'ok' ? 'completed' : launch.status === 'error' ? 'failed' : 'stopped';
    void syncLaunchedSession({ agentSlug, sessionId, status: runtimeStatus, projectName: name, cwd: dir, pid: child.pid, costUSD: launch.costUSD });
  });

  return { status: 202, body: publicView(launch) };
}

function stop(launch, reason) {
  if (!launch?.child) return false;
  launch.status = 'stopped';
  launch.error = reason;
  try { process.kill(-launch.child.pid, 'SIGTERM'); } catch { /* déjà terminé */ }
  return true;
}

/**
 * Arrête un agent lancé depuis la tour (`sessionId`), ou tous ceux de l'étage si `sessionId` est absent.
 * Renvoie le lancement arrêté (ou la liste de l'étage).
 */
export function stopAgent(name, sessionId) {
  const list = launches.get(name) ?? [];
  if (sessionId) {
    const launch = list.find((l) => l.sessionId === sessionId && l.status === 'running');
    if (!launch) return { status: 404, body: { error: 'Cet agent ne travaille plus.' } };
    stop(launch, 'Arrêté depuis la tour');
    void syncLaunchedSession({ agentSlug: launch.agentSlug, sessionId: launch.sessionId, status: 'stopped', projectName: name, cwd: null });
    return { status: 200, body: publicView(launch) };
  }
  const running = list.filter((l) => l.status === 'running');
  if (!running.length) return { status: 404, body: { error: 'Aucun agent en cours à cet étage.' } };
  for (const l of running) {
    stop(l, 'Arrêté depuis la tour');
    void syncLaunchedSession({ agentSlug: l.agentSlug, sessionId: l.sessionId, status: 'stopped', projectName: name, cwd: null });
  }
  return { status: 200, body: { launches: launchesOf(name) } };
}

/** À l'arrêt du serveur, on n'abandonne pas d'agent orphelin. */
export function stopAll() {
  for (const [name, list] of launches) for (const l of list) {
    stop(l, 'Arrêt du serveur de la tour');
    if (l.agentSlug) void syncLaunchedSession({ agentSlug: l.agentSlug, sessionId: l.sessionId, status: 'stopped', projectName: name, cwd: null });
  }
}
