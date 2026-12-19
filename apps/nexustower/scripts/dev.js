// Lance l'API et Vite ensemble ; Ctrl+C arrête les deux.
import { spawn } from 'node:child_process';
import net from 'node:net';

// Premier port libre à partir de `start` (8791 est souvent pris par le service nexus-tower).
function freePort(start) {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.once('error', () => resolve(freePort(start + 1)));
    srv.listen(start, '127.0.0.1', () => srv.close(() => resolve(start)));
  });
}
const apiPort = process.env.PORT ?? String(await freePort(8791));
if (apiPort !== '8791') console.log(`API de dev sur le port ${apiPort} (8791 occupé).`);

const procs = [
  ['api', 'node', ['--watch', 'server/index.js']],
  ['web', 'pnpm', ['exec', 'vite', '--host', '0.0.0.0']],
].map(([name, cmd, args]) => {
  const p = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, HOST: process.env.HOST, PORT: apiPort, API_PORT: apiPort } });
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
