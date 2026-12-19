import { useEffect, useRef, useState } from 'react';
import type { Activity, Floor, Tower } from '../types';
import { homeboxDashboardUrl } from '../types';
import { LaunchAgent } from './LaunchAgent';

type ActionKey = 'start' | 'stop' | 'restart' | 'build' | 'test' | 'git-push' | 'deploy' | 'deploy-prod';

const LABELS: Record<ActionKey, string> = {
  start: 'Démarrer',
  stop: 'Arrêter',
  restart: 'Redémarrer',
  build: 'Build',
  test: 'Tests',
  'git-push': 'Git push',
  deploy: 'Déployer (preview)',
  'deploy-prod': 'Mettre en production',
};

const RUNNING: Record<ActionKey, string> = {
  start: 'Démarrage', stop: 'Arrêt', restart: 'Redémarrage', build: 'Build', test: 'Tests',
  'git-push': 'Git push', deploy: 'Déploiement preview', 'deploy-prod': 'Mise en production',
};

/** Fin de phrase accordée : « Tests terminés », « Mise en production terminée »… */
const DONE: Record<ActionKey, string> = {
  start: 'terminé', stop: 'terminé', restart: 'terminé', build: 'terminé', test: 'terminés',
  'git-push': 'terminé', deploy: 'terminé', 'deploy-prod': 'terminée',
};
const FAILED: Record<ActionKey, string> = {
  start: 'en échec', stop: 'en échec', restart: 'en échec', build: 'en échec', test: 'en échec',
  'git-push': 'en échec', deploy: 'en échec', 'deploy-prod': 'en échec',
};

/** Ce qui demande une confirmation avant de partir. */
const CONFIRM: Partial<Record<ActionKey, (name: string) => string>> = {
  stop: (n) => `Arrêter le service de ${n} ?`,
  'git-push': (n) => `Pousser la branche courante de ${n} sur GitHub ?`,
  deploy: (n) => `Déployer ${n} en preview sur Vercel ?`,
  'deploy-prod': (n) => `Mettre ${n} EN PRODUCTION sur Vercel ?\n\nLe site public sera remplacé par la version actuelle du dossier.`,
};

async function postAction(project: string, action: ActionKey): Promise<Activity> {
  const res = await fetch(`/api/projects/${encodeURIComponent(project)}/actions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Tower-Action': '1' },
    body: JSON.stringify({ action }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? `Erreur ${res.status}`);
  return body as Activity;
}

async function postStatus(project: string, status: 'active' | 'paused') {
  const res = await fetch(`/api/projects/${encodeURIComponent(project)}/status`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Tower-Action': '1' },
    body: JSON.stringify({ status }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? `Erreur ${res.status}`);
}

/** Interrupteur « actif / en pause » : statut du projet dans le registre HomeboxServer. */
function StatusToggle({ name, status, onError }: { name: string; status: string; onError: (e: string | null) => void }) {
  // Statut demandé, affiché tant que la tour (relue toutes les 4 s) ne l'a pas encore reflété.
  const [wanted, setWanted] = useState<'active' | 'paused' | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (wanted && status === wanted) setWanted(null); }, [status, wanted]);

  const paused = (wanted ?? status) === 'paused';
  const toggle = async () => {
    const next = paused ? 'active' : 'paused';
    onError(null);
    setSaving(true);
    try {
      await postStatus(name, next);
      setWanted(next);
    } catch (e) {
      onError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };
  return (
    <button
      className={`btn btn--sm status-toggle status-toggle--${paused ? 'paused' : 'active'}`}
      role="switch"
      aria-checked={!paused}
      disabled={saving}
      title={paused ? 'Projet en pause — cliquer pour le réactiver' : 'Projet actif — cliquer pour le mettre en pause'}
      onClick={toggle}
    >
      <span className="status-toggle__track"><span className="status-toggle__knob" /></span>
      {paused ? 'En pause' : 'Actif'}
    </button>
  );
}

const fmtDuration =(ms: number | null) => (ms === null ? '' : ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`);

/** Boutons d'action d'un étage (via HomeboxServer) et suivi de la dernière action lancée. */
export function ProjectActions({ floor, tower }: { floor: Floor; tower: Tower }) {
  const hb = floor.homebox;
  const [activity, setActivity] = useState<Activity | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showOutput, setShowOutput] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  // Suit l'action en cours jusqu'à sa fin.
  useEffect(() => {
    if (!activity || activity.status !== 'running') return;
    timer.current = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/activity/${activity.id}`, { cache: 'no-store' });
        const body = await res.json();
        if (!res.ok) throw new Error(body.error ?? `Erreur ${res.status}`);
        setActivity(body as Activity);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      }
    }, 2000);
    return () => window.clearTimeout(timer.current);
  }, [activity]);

  if (!hb) return floor.isLobby || floor.isDirection ? null : <div className="actions"><LaunchAgent floor={floor} /></div>;

  const running = activity?.status === 'running';
  const actions: ActionKey[] = [];
  // Pas d'arrêt/démarrage de la tour depuis la tour elle-même.
  if (!floor.isSelf) actions.push(...(hb.up ? (['restart', 'stop'] as const) : (['start'] as const)));
  actions.push('build', 'test', 'git-push');
  if (hb.vercelEnabled) actions.push('deploy', 'deploy-prod');

  const launch = async (action: ActionKey) => {
    const ask = CONFIRM[action];
    if (ask && !window.confirm(ask(hb.name))) return;
    setError(null);
    setShowOutput(false);
    try {
      setActivity(await postAction(hb.name, action));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const label = activity ? RUNNING[activity.action as ActionKey] ?? activity.action : '';
  return (
    <div className="actions">
      <LaunchAgent floor={floor} />
      <div className="actions__row">
        <StatusToggle name={hb.name} status={hb.status} onError={setError} />
        {actions.map((a) => (
          <button
            key={a}
            className={`btn btn--sm${a === 'deploy-prod' ? ' btn--danger' : ''}`}
            disabled={running || hb.busy}
            onClick={() => launch(a)}
          >
            {LABELS[a]}
          </button>
        ))}
      </div>
      {hb.busy && !running && <p className="actions__note">Une action est déjà en cours sur ce projet (lancée depuis le dashboard).</p>}
      {error && <p className="actions__error">{error}</p>}
      {activity && (
        <div className={`actions__status actions__status--${activity.status}`}>
          <span>
            {activity.status === 'running' && <><i className="spinner" /> {label} en cours…</>}
            {activity.status === 'ok' && <>✓ {label} {DONE[activity.action as ActionKey] ?? 'terminé'}{activity.durationMs !== null ? ` en ${fmtDuration(activity.durationMs)}` : ''}</>}
            {activity.status === 'error' && <>✕ {label} {FAILED[activity.action as ActionKey] ?? 'en échec'}{activity.exitCode !== null ? ` (code ${activity.exitCode})` : ''}</>}
          </span>
          {activity.status !== 'running' && activity.output && (
            <button className="link-btn" onClick={() => setShowOutput((v) => !v)}>{showOutput ? 'Masquer la sortie' : 'Voir la sortie'}</button>
          )}
          <a className="hb-link" href={`${homeboxDashboardUrl(tower)}/activity/${activity.id}`} target="_blank" rel="noopener">Journal ↗</a>
          {showOutput && <pre className="actions__output">{activity.output}</pre>}
        </div>
      )}
    </div>
  );
}
