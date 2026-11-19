import { test } from 'node:test';
import assert from 'node:assert/strict';
import { summarizeSession, describeTool, encodePath } from './tower.js';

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

test('lanceur : permission « modifier le code » uniquement', async () => {
  const { buildArgs, ALLOWED_TOOLS, DISALLOWED_TOOLS, launchAgent } = await import('./launcher.js');
  const args = buildArgs('fais X', '00000000-0000-0000-0000-000000000000');
  assert.equal(args[args.indexOf('--permission-mode') + 1], 'dontAsk');
  assert.ok(ALLOWED_TOOLS.includes('Edit') && ALLOWED_TOOLS.includes('Write'));
  for (const t of ['Bash', 'WebFetch', 'WebSearch', 'Agent']) {
    assert.equal(ALLOWED_TOOLS.includes(t), false);
    assert.ok(DISALLOWED_TOOLS.includes(t));
  }
  assert.ok(args.includes('--max-budget-usd'));
  assert.equal((await launchAgent('Duolingo', '   ')).status, 422);
  assert.equal((await launchAgent('../etc', 'x')).status, 404);
  assert.equal((await launchAgent('Inexistant', 'x')).status, 404);
});
