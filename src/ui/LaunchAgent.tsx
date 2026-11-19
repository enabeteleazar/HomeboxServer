import { useState } from 'react';
import type { AgentLaunch, Floor } from '../types';
import { timeAgo } from '../lib/useTower';

async function post<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Tower-Action': '1' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `Erreur ${res.status}`);
  return data as T;
}

/** Lancements affichés : ceux du serveur (rafraîchis toutes les 4 s), complétés par les changements locaux récents. */
function mergeLaunches(server: AgentLaunch[], local: Record<string, AgentLaunch>): AgentLaunch[] {
  const byId = new Map(server.map((l) => [l.sessionId, l]));
  for (const l of Object.values(local)) {
    const known = byId.get(l.sessionId);
    // Un arrêt ou un lancement local prime tant que le serveur ne l'a pas encore pris en compte.
    if (!known || (known.status === 'running' && l.status !== 'running')) byId.set(l.sessionId, l);
  }
  return [...byId.values()].sort((a, b) => b.startedAt.localeCompare(a.startedAt));
}

const STATUS_CLASS: Record<AgentLaunch['status'], string> = { running: 'running', ok: 'ok', error: 'error', stopped: 'error' };

function LaunchRow({ launch, onStop }: { launch: AgentLaunch; onStop: (l: AgentLaunch) => void }) {
  const [showResult, setShowResult] = useState(false);
  const running = launch.status === 'running';
  return (
    <div className={`actions__status actions__status--${STATUS_CLASS[launch.status]}`}>
      <span>
        {running && <><i className="spinner" /> Au travail depuis {timeAgo(launch.startedAt).replace('il y a ', '')}…</>}
        {launch.status === 'ok' && <>✓ Terminé{launch.costUSD !== null ? ` · ${launch.costUSD.toFixed(2)} $` : ''}</>}
        {launch.status === 'error' && <>✕ En échec</>}
        {launch.status === 'stopped' && <>■ Arrêté</>}
      </span>
      {running && <button className="link-btn" onClick={() => onStop(launch)}>Arrêter</button>}
      {!running && (launch.result || launch.error) && (
        <button className="link-btn" onClick={() => setShowResult((v) => !v)}>{showResult ? 'Masquer' : 'Voir la réponse'}</button>
      )}
      <span className="actions__prompt" title={launch.prompt}>« {launch.prompt} »</span>
      {showResult && <pre className="actions__output">{launch.result ?? launch.error}</pre>}
    </div>
  );
}

/**
 * « Nouvel agent » : lance une session Claude Code sur le projet, avec la permission
 * « modifier le code » (lecture et modification des fichiers, pas de commandes ni de web).
 * Plusieurs agents peuvent travailler en même temps au même étage, dans la limite fixée par le serveur.
 */
export function LaunchAgent({ floor }: { floor: Floor }) {
  const [open, setOpen] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [local, setLocal] = useState<Record<string, AgentLaunch>>({});
  const [showAll, setShowAll] = useState(false);
  const launches = mergeLaunches(floor.launches ?? [], local);
  const running = launches.filter((l) => l.status === 'running');
  const limit = floor.launchLimit ?? 3;
  const full = running.length >= limit;
  const base = `/api/projects/${encodeURIComponent(floor.name)}/agents`;
  // Les agents en cours sont toujours visibles ; des terminés, seulement le dernier (sauf « tout afficher »).
  const finished = launches.filter((l) => l.status !== 'running');
  const visible = [...running, ...(showAll ? finished : finished.slice(0, 1))];

  const remember = (l: AgentLaunch) => setLocal((prev) => ({ ...prev, [l.sessionId]: l }));

  const submit = async () => {
    if (!prompt.trim()) return;
    const others = running.length
      ? `\n\n${running.length} autre${running.length > 1 ? 's' : ''} agent${running.length > 1 ? 's' : ''} déjà au travail à cet étage : ils peuvent modifier les mêmes fichiers en même temps.`
      : '';
    if (!window.confirm(`Lancer un agent sur ${floor.name} ?\n\nIl aura tous les droits : modifier les fichiers, lancer des commandes (tests, installation), committer et pousser sur GitHub, accéder au web. Coût plafonné.${others}`)) return;
    setBusy(true);
    setError(null);
    try {
      remember(await post<AgentLaunch>(base, { prompt }));
      setOpen(false);
      setPrompt('');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const stop = async (launch: AgentLaunch) => {
    if (!window.confirm(`Arrêter l'agent « ${launch.prompt.slice(0, 80)} » ?\n\nLes fichiers déjà modifiés le restent.`)) return;
    try {
      remember(await post<AgentLaunch>(`${base}/${launch.sessionId}/stop`, {}));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <>
      <div className="actions__row">
        <button
          className="btn btn--sm btn--primary"
          disabled={full}
          title={full ? `Déjà ${limit} agents au travail à cet étage (maximum)` : undefined}
          onClick={() => { setError(null); setOpen(true); }}
        >
          + Nouvel agent
        </button>
        {running.length > 0 && (
          <span className="launches__count">{running.length} / {limit} au travail</span>
        )}
      </div>
      {error && !open && <p className="actions__error">{error}</p>}
      {visible.length > 0 && (
        <div className="launches">
          {visible.map((l) => <LaunchRow key={l.sessionId} launch={l} onStop={stop} />)}
          {finished.length > 1 && (
            <button className="link-btn launches__more" onClick={() => setShowAll((v) => !v)}>
              {showAll ? 'Masquer les agents terminés' : `Voir les ${finished.length} agents terminés`}
            </button>
          )}
        </div>
      )}

      {open && (
        <div className="modal-backdrop" onClick={() => !busy && setOpen(false)}>
          <section className="launch" role="dialog" aria-modal="true" aria-label="Nouvel agent" onClick={(e) => e.stopPropagation()}>
            <header className="launch__head">
              <strong>Nouvel agent · {floor.name}</strong>
              <button className="btn btn--icon" onClick={() => setOpen(false)} aria-label="Fermer" disabled={busy}>✕</button>
            </header>
            <div className="launch__body">
              <label htmlFor="launch-prompt">Que doit faire l'agent ?</label>
              <textarea
                id="launch-prompt"
                autoFocus
                rows={5}
                maxLength={4000}
                placeholder="Ex. : corrige l'affichage du menu sur mobile et explique ce que tu as changé."
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submit(); }}
              />
              <ul className="launch__rules">
                <li>✓ Lit et modifie les fichiers du projet</li>
                <li>✓ Lance des commandes : tests, build, installation de paquets</li>
                <li>✓ Committe et pousse sur GitHub (attention aux déploiements automatiques)</li>
                <li>✓ Accède au web</li>
                <li>Coût plafonné, durée limitée à 30 min, arrêt possible à tout moment</li>
                <li>Jusqu'à {limit} agents en même temps à cet étage{running.length ? ` (${running.length} déjà au travail)` : ''}</li>
              </ul>
              {error && <p className="actions__error">{error}</p>}
              <div className="launch__foot">
                <button className="btn" onClick={() => setOpen(false)} disabled={busy}>Annuler</button>
                <button className="btn btn--primary" onClick={submit} disabled={busy || !prompt.trim()}>
                  {busy ? 'Lancement…' : "Lancer l'agent"}
                </button>
              </div>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
