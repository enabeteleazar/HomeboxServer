import { useEffect, useState } from 'react';
import type { Agent } from '../types';
import { STATUS_COLOR, STATUS_LABEL } from '../types';
import { timeAgo } from '../lib/useTower';

/** Fiche de l'agent sélectionné, avec un champ pour lui envoyer directement une nouvelle demande. */
export function AgentPanel({ agent, where = null, onClose }: { agent: Agent; where?: string | null; onClose: () => void }) {
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const busyAgent = agent.status === 'working' || agent.status === 'waiting';
  // Demande et réponse complètes (la liste des étages n'en a que le début), rechargées quand l'agent bouge.
  const [full, setFull] = useState<{ lastPrompt: string | null; lastMessage: string | null } | null>(null);
  useEffect(() => {
    let alive = true;
    fetch(`/api/agents/${agent.id}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (alive && d) setFull(d); })
      .catch(() => {});
    return () => { alive = false; };
  }, [agent.id, agent.lastActivity]);
  const lastPrompt = full?.lastPrompt ?? agent.lastPrompt;
  const lastMessage = full?.lastMessage ?? agent.lastMessage;

  const send = async () => {
    const text = prompt.trim();
    if (!text || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/agents/${agent.id}/resume`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Tower-Action': '1' },
        body: JSON.stringify({ prompt: text }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? `Erreur ${res.status}`);
      setSent(text);
      setPrompt('');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <aside className="agent-panel" style={{ borderColor: agent.color }}>
      <header>
        <span className="agent-panel__avatar" style={{ background: agent.color }}>{agent.name[0]}</span>
        <div>
          <h3>{agent.name}</h3>
          <p className="agent-panel__status">
            <i style={{ background: STATUS_COLOR[agent.status] }} />
            {STATUS_LABEL[agent.status]} · {timeAgo(agent.lastActivity)}
          </p>
        </div>
        <button className="btn btn--icon" onClick={onClose} aria-label="Fermer">✕</button>
      </header>
      {agent.title && <p className="agent-panel__title">{agent.title}</p>}
      {where && <p className="agent-panel__where">{where}</p>}
      <dl>
        <dt>En ce moment</dt>
        <dd>{agent.activity}</dd>
        {lastPrompt && (<><dt>Dernière demande</dt><dd className="quote">{lastPrompt}</dd></>)}
        {lastMessage && (<><dt>Dernière réponse</dt><dd className="quote quote--full">{lastMessage}</dd></>)}
      </dl>

      {/* Envoyer une demande à cet agent : il reprend sa session, sans créer de nouvel agent */}
      <div className="agent-ask">
        <label htmlFor={`ask-${agent.id}`}>Envoyer une demande à {agent.name}</label>
        {busyAgent ? (
          <p className="agent-ask__note">
            {agent.status === 'working'
              ? `${agent.name} travaille déjà : attends qu'il ait fini pour lui confier autre chose.`
              : `${agent.name} attend une réponse dans son terminal : réponds-lui là-bas.`}
          </p>
        ) : (
          <>
            <textarea
              id={`ask-${agent.id}`}
              rows={3}
              maxLength={4000}
              placeholder="Ex. : maintenant, ajoute les tests correspondants et committe sur develop."
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) send(); }}
            />
            <div className="agent-ask__foot">
              <span>Il garde le contexte de sa session.</span>
              <button className="btn btn--sm btn--primary" onClick={send} disabled={busy || !prompt.trim()}>
                {busy ? 'Envoi…' : 'Envoyer'}
              </button>
            </div>
          </>
        )}
        {sent && !error && <p className="agent-ask__ok">✓ Demande envoyée : {agent.name} se remet au travail.</p>}
        {error && <p className="actions__error">{error}</p>}
      </div>

      <footer>
        {agent.branch && <code>{agent.branch}</code>}
        {agent.model && <code>{agent.model}</code>}
        {agent.costUSD !== null && <code>{agent.costUSD.toFixed(2)} $</code>}
        <code title="Identifiant de session">{agent.id.slice(0, 8)}</code>
      </footer>
    </aside>
  );
}
