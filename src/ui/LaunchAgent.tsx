import { useState } from 'react';
import type { AgentLaunch, Floor } from '../types';
import { timeAgo } from '../lib/useTower';

async function post(url: string, body: unknown): Promise<AgentLaunch> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Tower-Action': '1' },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `Erreur ${res.status}`);
  return data as AgentLaunch;
}

/**
 * « Nouvel agent » : lance une session Claude Code sur le projet, avec la permission
 * « modifier le code » (lecture et modification des fichiers, pas de commandes ni de web).
 */
export function LaunchAgent({ floor }: { floor: Floor }) {
  const [open, setOpen] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // État local juste après le lancement, puis celui renvoyé par le serveur (rafraîchi toutes les 4 s).
  const [local, setLocal] = useState<AgentLaunch | null>(null);
  const [showResult, setShowResult] = useState(false);
  const launch = floor.launch && (!local || floor.launch.sessionId === local.sessionId || floor.launch.startedAt > local.startedAt) ? floor.launch : local;
  const running = launch?.status === 'running';
  const base = `/api/projects/${encodeURIComponent(floor.name)}/agents`;

  const submit = async () => {
    if (!prompt.trim()) return;
    if (!window.confirm(`Lancer un agent sur ${floor.name} ?\n\nIl pourra lire et modifier les fichiers du projet (sans commandes système ni accès au web). Coût plafonné.`)) return;
    setBusy(true);
    setError(null);
    try {
      setLocal(await post(base, { prompt }));
      setOpen(false);
      setPrompt('');
      setShowResult(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const stop = async () => {
    if (!window.confirm("Arrêter l'agent ? Les fichiers déjà modifiés le restent.")) return;
    try { setLocal(await post(`${base}/stop`, {})); } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
  };

  return (
    <>
      <div className="actions__row">
        <button className="btn btn--sm btn--primary" disabled={running} onClick={() => { setError(null); setOpen(true); }}>
          + Nouvel agent
        </button>
      </div>
      {error && !open && <p className="actions__error">{error}</p>}
      {launch && (
        <div className={`actions__status actions__status--${launch.status === 'running' ? 'running' : launch.status === 'ok' ? 'ok' : 'error'}`}>
          <span>
            {launch.status === 'running' && <><i className="spinner" /> Agent au travail depuis {timeAgo(launch.startedAt).replace('il y a ', '')}…</>}
            {launch.status === 'ok' && <>✓ Agent terminé{launch.costUSD !== null ? ` · ${launch.costUSD.toFixed(2)} $` : ''}</>}
            {launch.status === 'error' && <>✕ Agent en échec</>}
            {launch.status === 'stopped' && <>■ Agent arrêté</>}
          </span>
          {running && <button className="link-btn" onClick={stop}>Arrêter</button>}
          {!running && (launch.result || launch.error) && (
            <button className="link-btn" onClick={() => setShowResult((v) => !v)}>{showResult ? 'Masquer' : 'Voir la réponse'}</button>
          )}
          <span className="actions__prompt" title={launch.prompt}>« {launch.prompt} »</span>
          {showResult && <pre className="actions__output">{launch.result ?? launch.error}</pre>}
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
                <li>✕ Pas de commandes système (ni tests, ni git, ni installation)</li>
                <li>✕ Pas d'accès au web</li>
                <li>Coût plafonné, durée limitée à 30 min, arrêt possible à tout moment</li>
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
