// Lancement d'agents Claude Code depuis la tour, avec la permission « modifier le code » :
// lecture et modification des fichiers du projet, sans commandes système ni accès au web.
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { config } from './tower.js';

export const launcherConfig = {
  claudeBin: process.env.CLAUDE_BIN ?? path.join(os.homedir(), '.local', 'bin', 'claude'),
  maxBudgetUsd: Number(process.env.AGENT_MAX_BUDGET_USD ?? 2),
  maxMinutes: Number(process.env.AGENT_MAX_MINUTES ?? 30),
  maxPromptChars: 4000,
};

/** Outils autorisés : lire et modifier le code, rien d'autre. */
export const ALLOWED_TOOLS = ['Read', 'Edit', 'MultiEdit', 'Write', 'Glob', 'Grep', 'NotebookEdit', 'TodoWrite'];
/** Interdits explicitement : commandes système, web, sous-agents (qui pourraient contourner la liste). */
export const DISALLOWED_TOOLS = ['Bash', 'WebFetch', 'WebSearch', 'Agent', 'Task'];

export function buildArgs(prompt, sessionId) {
  return [
    '-p', prompt,
    '--session-id', sessionId,
    '--name', 'Agent lancé depuis la tour',
    '--permission-mode', 'dontAsk', // aucune question : tout ce qui n'est pas autorisé est refusé
    '--allowedTools', ...ALLOWED_TOOLS,
    '--disallowedTools', ...DISALLOWED_TOOLS,
    '--max-budget-usd', String(launcherConfig.maxBudgetUsd),
    '--output-format', 'json',
  ];
}

/** Un lancement par projet : en cours ou dernier terminé. */
const launches = new Map(); // projet -> { sessionId, prompt, startedAt, status, result, error, child }

const publicView = (l) => l && {
  sessionId: l.sessionId,
  prompt: l.prompt,
  startedAt: l.startedAt,
  finishedAt: l.finishedAt ?? null,
  status: l.status, // running | ok | error | stopped
  result: l.result ?? null,
  costUSD: l.costUSD ?? null,
  error: l.error ?? null,
};

export function launchOf(project) {
  return publicView(launches.get(project)) ?? null;
}

async function projectDir(name) {
  if (!/^[A-Za-z0-9._-]+$/.test(name) || name.startsWith('.')) return null;
  const dir = path.join(config.projectsRoot, name);
  try {
    return (await fs.stat(dir)).isDirectory() ? dir : null;
  } catch {
    return null;
  }
}

/** Démarre un agent dans le dossier du projet. Renvoie { status, body }. */
export async function launchAgent(name, rawPrompt) {
  const prompt = String(rawPrompt ?? '').trim();
  if (!prompt) return { status: 422, body: { error: 'La consigne est vide.' } };
  if (prompt.length > launcherConfig.maxPromptChars) return { status: 422, body: { error: `Consigne trop longue (${launcherConfig.maxPromptChars} caractères au plus).` } };
  const dir = await projectDir(name);
  if (!dir) return { status: 404, body: { error: `Projet inconnu : ${name}` } };
  if (launches.get(name)?.status === 'running') return { status: 409, body: { error: 'Un agent lancé depuis la tour travaille déjà à cet étage.' } };

  const sessionId = randomUUID();
  let child;
  try {
    child = spawn(launcherConfig.claudeBin, buildArgs(prompt, sessionId), {
      cwd: dir,
      env: process.env,
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: true, // groupe de processus à part : « Arrêter » coupe aussi ses enfants
    });
  } catch (err) {
    return { status: 500, body: { error: `Impossible de lancer Claude Code : ${err.message}` } };
  }

  const launch = { sessionId, prompt, startedAt: new Date().toISOString(), status: 'running', child };
  launches.set(name, launch);
  let out = '';
  let errOut = '';
  child.stdout.on('data', (d) => { out = (out + d).slice(-200_000); });
  child.stderr.on('data', (d) => { errOut = (errOut + d).slice(-4000); });
  const timer = setTimeout(() => stop(launch, 'Durée maximale atteinte'), launcherConfig.maxMinutes * 60_000);

  child.on('error', (err) => {
    launch.status = 'error';
    launch.error = `Claude Code introuvable ou refusé : ${err.message}`;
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

export function stopAgent(name) {
  const launch = launches.get(name);
  if (!launch || launch.status !== 'running') return { status: 404, body: { error: 'Aucun agent en cours à cet étage.' } };
  stop(launch, 'Arrêté depuis la tour');
  return { status: 200, body: publicView(launch) };
}

/** À l'arrêt du serveur, on n'abandonne pas d'agent orphelin. */
export function stopAll() {
  for (const l of launches.values()) stop(l, 'Arrêt du serveur de la tour');
}
