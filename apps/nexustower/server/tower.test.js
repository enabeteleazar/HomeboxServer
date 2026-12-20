import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarizeSession, describeTool, encodePath, withSubagents, groupFolders, floorGroups } from './tower.js';

const now = Date.parse('2026-11-19T12:00:00Z');
const ts = (minAgo) => new Date(now - minAgo * 60_000).toISOString();
const base = { sessionId: 'abc123', mtimeMs: 0, now };

test('encodePath suit le format de Claude Code', () => {
  assert.equal(encodePath('/srv/Projects/StackMonsters'), '-srv-Projects-StackMonsters');
});

test('un outil en cours = au travail, avec une activité lisible', () => {
  const a = summarizeSession([
    { type: 'user', timestamp: ts(2), message: { content: 'Ajoute un bouton' } },
    { type: 'assistant', timestamp: ts(1), message: { stop_reason: 'tool_use', content: [{ type: 'tool_use', name: 'Edit', input: { file_path: '/x/App.tsx' } }] } },
  ], base);
  assert.equal(a.status, 'working');
  assert.equal(a.activity, 'Modifie App.tsx');
  assert.equal(a.lastPrompt, 'Ajoute un bouton');
});

test('un résultat d’outil en dernier = l’agent réfléchit', () => {
  const a = summarizeSession([
    { type: 'assistant', timestamp: ts(1), message: { content: [{ type: 'tool_use', name: 'Bash', input: {} }] } },
    { type: 'user', timestamp: ts(0.5), message: { content: [{ type: 'tool_result', content: 'ok' }] } },
  ], base);
  assert.equal(a.status, 'working');
  assert.equal(a.activity, 'Réfléchit…');
});

test('tour terminé = en pause ; plus de 24 h = absent', () => {
  const ended = [{ type: 'assistant', timestamp: ts(10), message: { stop_reason: 'end_turn', content: [{ type: 'text', text: 'Fini' }] } }];
  assert.equal(summarizeSession(ended, base).status, 'idle');
  const sameDay = [{ type: 'assistant', timestamp: ts(60 * 5), message: { stop_reason: 'end_turn', content: [] } }];
  assert.equal(summarizeSession(sameDay, base).status, 'idle'); // 5 h : encore en pause (seuil 24 h)
  const old = [{ type: 'assistant', timestamp: ts(60 * 25), message: { stop_reason: 'end_turn', content: [] } }];
  assert.equal(summarizeSession(old, base).status, 'away');
});

test('une question posée = attend ta réponse', () => {
  const a = summarizeSession([
    { type: 'assistant', timestamp: ts(20), message: { stop_reason: 'tool_use', content: [{ type: 'tool_use', name: 'AskUserQuestion', input: {} }] } },
  ], base);
  assert.equal(a.status, 'waiting');
});

test('titre personnalisé et nom stable', () => {
  const ev = [{ type: 'custom-title', customTitle: 'Refonte' }];
  const a = summarizeSession(ev, base);
  assert.equal(a.title, 'Refonte');
  assert.equal(a.name, summarizeSession(ev, base).name);
});

test('describeTool', () => {
  assert.equal(describeTool('Bash', { description: 'Lance les tests' }), 'Lance les tests');
  assert.equal(describeTool('mcp__notion__search'), 'Outil search');
});

test('toHomeboxInfo ne garde que les champs affichés', async () => {
  const { toHomeboxInfo } = await import('./homebox.js');
  const info = toHomeboxInfo({
    name: 'Duolingo', status: 'paused', status_label: 'En pause', priority: 'high', priority_label: 'Haute',
    description: '', up: true, port: 5180, type: 'web', github_url: 'https://github.com/x/y',
    start: 'npx serve', path: '/srv/Projects/Duolingo',
  });
  assert.equal(info.status, 'paused');
  assert.equal(info.description, null);
  assert.equal(info.up, true);
  assert.equal('start' in info, false);
});

test('toHealth résume la vue d’ensemble', async () => {
  const { toHealth } = await import('./homebox.js');
  const h = toHealth({
    level: 'crit', problems: 2,
    status: { issues: ['Pare-feu UFW inactif'], backups: { directory: '/srv/backups' } },
    tiles: [{ key: 'cpu', label: 'Processeur', level: 'ok', value: '13 %', note: 'charge 0.29', href: '/system', group: 'machine' }],
  });
  assert.equal(h.level, 'crit');
  assert.deepEqual(h.issues, ['Pare-feu UFW inactif']);
  assert.equal(h.tiles[0].value, '13 %');
  assert.equal('href' in h.tiles[0], false);
  assert.equal('backups' in h, false);
});

test('actions : liste blanche et format des activités', async () => {
  const { runProjectAction, toActivity, TOWER_ACTIONS } = await import('./homebox.js');
  assert.equal(TOWER_ACTIONS.includes('vercel-link'), false);
  assert.equal(TOWER_ACTIONS.includes('dev'), false);
  const refused = await runProjectAction('Duolingo', 'rm -rf');
  assert.equal(refused.status, 422);
  const a = toActivity({ id: 3, project: 'Duolingo', action: 'build', status: 'ok', output: 'x'.repeat(7000), duration_ms: 1200, exit_code: 0 });
  assert.equal(a.status, 'ok');
  assert.ok(a.output.length < 6100);
  assert.equal(a.durationMs, 1200);
});

test('projectOf : étage d’après le dossier de travail', async () => {
  const { projectOf } = await import('./tower.js');
  const projects = ['NexusTower', 'Duolingo'];
  assert.equal(projectOf('/srv/Projects/NexusTower', '/srv/Projects', projects), 'NexusTower');
  assert.equal(projectOf('/srv/Projects/NexusTower/src/scene', '/srv/Projects', projects), 'NexusTower');
  assert.equal(projectOf('/srv/Projects', '/srv/Projects', projects), null);
  assert.equal(projectOf('/srv/HomeboxServer', '/srv/Projects', projects), null);
  assert.equal(projectOf('/srv/Projects/Inconnu', '/srv/Projects', projects), null);
  assert.equal(projectOf(null, '/srv/Projects', projects), null);
});

test('summarizeSession retient les dossiers de travail récents', () => {
  const a = summarizeSession([
    { type: 'user', cwd: '/srv/Projects', timestamp: ts(5), message: { content: 'go' } },
    { type: 'assistant', cwd: '/srv/Projects/NexusTower', timestamp: ts(1), message: { content: [] } },
  ], base);
  assert.deepEqual(a.cwds, ['/srv/Projects/NexusTower', '/srv/Projects']);
});

test('lanceur : tous les droits, budget plafonné', async () => {
  const { buildArgs, ALLOWED_TOOLS, DISALLOWED_TOOLS, launchAgent, agentEnv } = await import('./launcher.js');
  const args = buildArgs('fais X', '00000000-0000-0000-0000-000000000000', { agentSlug: 'donald' });
  assert.equal(args[args.indexOf('--permission-mode') + 1], 'dontAsk');
  assert.equal(args[args.indexOf('--agent') + 1], 'donald');
  for (const t of ['Edit', 'Write', 'Bash', 'WebFetch', 'WebSearch', 'Agent']) assert.ok(ALLOWED_TOOLS.includes(t));
  assert.equal(DISALLOWED_TOOLS.length, 0);
  assert.equal(args.includes('--disallowedTools'), false);
  assert.ok(args.includes('--max-budget-usd'));
  assert.ok(agentEnv().PATH.includes('pnpm'));
  assert.equal((await launchAgent('Duolingo', '   ')).status, 422);
  assert.equal((await launchAgent('../etc', 'x', 'donald')).status, 404);
  assert.equal((await launchAgent('Inexistant', 'x', 'donald')).status, 404);
});

test('lanceur : plusieurs agents par étage, plafond, arrêt d’un agent précis', async () => {
  const { launcherConfig, launchAgent, launchesOf, stopAgent, stopAll } = await import('./launcher.js');
  const { mkdtemp, writeFile, chmod, rm } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  // Faux binaire Claude : patiente puis répond comme `claude -p --output-format json`.
  const dir = await mkdtemp(join(tmpdir(), 'tour-'));
  const fake = join(dir, 'claude');
  await writeFile(fake, '#!/bin/sh\nsleep "${FAKE_SLEEP:-2}"\necho \'{"result":"Fait.","total_cost_usd":0.01,"is_error":false}\'\n');
  await chmod(fake, 0o755);
  const saved = { ...launcherConfig };
  Object.assign(launcherConfig, { claudeBin: fake, maxPerFloor: 2 });
  try {
    const project = 'NexusTower';
    const a = await launchAgent(project, 'tâche A', 'donald');
    const b = await launchAgent(project, 'tâche B', 'donald');
    assert.deepEqual([a.status, b.status], [202, 202], 'deux agents en même temps');
    const c = await launchAgent(project, 'tâche C', 'donald');
    assert.equal(c.status, 409, 'plafond atteint');
    assert.match(c.body.error, /maximum 2/);
    assert.deepEqual(launchesOf(project).map((l) => [l.prompt, l.status]), [['tâche B', 'running'], ['tâche A', 'running']]);

    const stopped = stopAgent(project, a.body.sessionId);
    assert.equal(stopped.status, 200);
    assert.equal(stopped.body.status, 'stopped');
    assert.equal(launchesOf(project).find((l) => l.sessionId === b.body.sessionId).status, 'running', 'B continue');
    assert.equal(stopAgent(project, a.body.sessionId).status, 404, 'A ne travaille plus');

    const d = await launchAgent(project, 'tâche D', 'donald');
    assert.equal(d.status, 202, 'une place s’est libérée');

    // B et D terminent normalement.
    await new Promise((resolve) => setTimeout(resolve, 3000));
    const done = launchesOf(project);
    assert.deepEqual(done.map((l) => l.status), ['ok', 'ok', 'stopped']);
    assert.equal(done[0].result, 'Fait.');
    assert.equal(done[0].costUSD, 0.01);

    // Arrêter tout l'étage.
    await launchAgent(project, 'tâche E', 'donald');
    await launchAgent(project, 'tâche F', 'donald');
    const all = stopAgent(project);
    assert.equal(all.status, 200);
    assert.equal(all.body.launches.filter((l) => l.status === 'running').length, 0);
    assert.equal(stopAgent(project).status, 404);
  } finally {
    stopAll();
    Object.assign(launcherConfig, saved);
    await rm(dir, { recursive: true, force: true });
  }
});

test('coûts : tarif Opus 5.5 et cumul mensuel', async () => {
  const { costOfUsage, monthKey } = await import('./costs.js');
  const { summarizeCost } = await import('./tower.js');
  // Session réelle : 0,1403466 $ enregistrés par Claude Code
  const usd = costOfUsage('claude-opus-5-5', { input_tokens: 4, output_tokens: 439, cache_read_input_tokens: 28633, cache_creation_input_tokens: 15728, cache_creation: { ephemeral_1h_input_tokens: 15728, ephemeral_5m_input_tokens: 0 } });
  assert.ok(Math.abs(usd - 0.1403466) < 1e-6);
  assert.ok(Math.abs(costOfUsage('claude-opus-5-5', { output_tokens: 1e6, speed: 'fast' }) - 40) < 1e-9);
  assert.equal(monthKey(new Date(2026, 0, 31)), '2026-01');
  const s = summarizeCost(new Map([['2026-11', 12.345], ['2026-10', 3]]), '2026-11');
  assert.equal(s.month, 12.35);
  assert.equal(s.history.length, 12);
  assert.deepEqual(s.history[1], { month: '2026-10', usd: 3 });
  assert.equal(summarizeCost(new Map([['2026-11', 50]]), '2026-12').month, 0); // remise à zéro au 1er du mois
});

test('commande longue sans résultat : toujours au travail', () => {
  const ev = [{ type: 'assistant', timestamp: ts(40), message: { stop_reason: 'tool_use', content: [{ type: 'tool_use', name: 'Bash', input: { description: 'Lance le build' } }] } }];
  assert.equal(summarizeSession(ev, base).status, 'working'); // 40 min de build : pas en pause
  const thinking = [{ type: 'user', timestamp: ts(8), message: { content: [{ type: 'tool_result', content: 'ok' }] } }];
  assert.equal(summarizeSession(thinking, base).status, 'working'); // 8 min de réflexion
  const stale = [{ type: 'assistant', timestamp: ts(150), message: { stop_reason: 'tool_use', content: [{ type: 'tool_use', name: 'Bash', input: {} }] } }];
  assert.equal(summarizeSession(stale, base).status, 'idle'); // plus de 2 h : session sans doute coupée
});

test('laboratoire : rattachement des dossiers de /srv/Neron', async () => {
  const { labFloorOf, LAB_FLOORS } = await import('./tower.js');
  assert.equal(LAB_FLOORS.Neron, '/srv/Neron');
  assert.equal(labFloorOf('/srv/Neron'), 'Neron');
  assert.equal(labFloorOf('/srv/Neron/neronOS/src'), 'Neron');
  assert.equal(labFloorOf('/srv/NeronBis'), null);
  assert.equal(labFloorOf('/srv/Projects/Duolingo'), null);
});

test('sous-agent en arrière-plan encore actif : l’agent reste au travail', () => {
  const idle = summarizeSession([
    { type: 'assistant', timestamp: ts(8), message: { stop_reason: 'end_turn', content: [{ type: 'text', text: 'Je délègue.' }] } },
  ], base);
  assert.equal(idle.status, 'idle');
  const busy = withSubagents(idle, [
    { agentType: 'hedy', description: 'Audit', finished: true, mtimeMs: now - 60_000 },
    { agentType: 'donald', description: 'Fix #38 then #39', finished: false, mtimeMs: now - 30_000 },
  ], now);
  assert.equal(busy.status, 'working');
  assert.equal(busy.activity, 'Délègue à donald : Fix #38 then #39');
  assert.equal(busy.lastActivity, new Date(now - 30_000).toISOString());
  // Terminé, ou silencieux depuis trop longtemps : plus au travail.
  assert.equal(withSubagents(idle, [{ agentType: 'donald', finished: true, mtimeMs: now }], now).status, 'idle');
  assert.equal(withSubagents(idle, [{ agentType: 'donald', finished: false, mtimeMs: now - 3_600_000 }], now).status, 'idle');
});

test('dossiers <Projet>-<suffixe> rangés à l’étage du projet', () => {
  const g = groupFolders(['StackMonsters', 'StackMonsters-donald', 'StackMonsters-recette', 'DashboardStackMonster', 'devstream-solutions', 'A', 'A-b', 'A-b-c']);
  assert.equal(g.get('StackMonsters-donald'), 'StackMonsters');
  assert.equal(g.get('StackMonsters-recette'), 'StackMonsters');
  assert.equal(g.has('DashboardStackMonster'), false);
  assert.equal(g.has('devstream-solutions'), false); // pas de projet « devstream »
  assert.equal(g.has('StackMonsters'), false);
  assert.equal(g.get('A-b-c'), 'A');
});

test('dossier rattaché à un autre étage (HomeboxServer → NexusTower)', () => {
  const g = floorGroups(['HomeboxServer', 'NexusTower', 'StackMonsters', 'StackMonsters-donald'], '/srv/Projects',
    { NexusTower: ['/srv/Projects/HomeboxServer', '/srv/HomeboxServer'] });
  assert.equal(g.get('HomeboxServer'), 'NexusTower');
  assert.equal(g.get('StackMonsters-donald'), 'StackMonsters');
  assert.equal(g.has('NexusTower'), false);
});

test('aile : un autre projet rejoint l’étage hôte, avec ses propres dossiers', () => {
  const g = floorGroups(['StackMonsters', 'StackMonsters-donald', 'DashboardStackMonster', 'DashboardStackMonster-x'], '/srv/Projects', {},
    { StackMonsters: ['DashboardStackMonster'] });
  assert.equal(g.get('DashboardStackMonster'), 'StackMonsters');
  assert.equal(g.get('DashboardStackMonster-x'), 'StackMonsters');
  assert.equal(g.get('StackMonsters-donald'), 'StackMonsters');
});
