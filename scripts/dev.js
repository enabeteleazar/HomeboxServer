// Lance l'API et Vite ensemble ; Ctrl+C arrête les deux.
import { spawn } from 'node:child_process';

const procs = [
  ['api', 'node', ['--watch', 'server/index.js']],
  ['web', 'pnpm', ['exec', 'vite']],
].map(([name, cmd, args]) => {
  const p = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, HOST: process.env.HOST } });
  const tag = name === 'api' ? '\x1b[36m[api]\x1b[0m' : '\x1b[35m[web]\x1b[0m';
  for (const s of [p.stdout, p.stderr]) s.on('data', (d) => process.stdout.write(String(d).replace(/^(?=.)/gm, `${tag} `)));
  p.on('exit', (code) => { console.log(`${tag} arrêté (${code})`); shutdown(); });
  return p;
});

function shutdown() {
  for (const p of procs) if (p.exitCode === null) p.kill();
  process.exit();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
