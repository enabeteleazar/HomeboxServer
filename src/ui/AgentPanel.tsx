import type { Agent } from '../types';
import { STATUS_COLOR, STATUS_LABEL } from '../types';
import { timeAgo } from '../lib/useTower';

export function AgentPanel({ agent, floorName = null, onClose }: { agent: Agent; floorName?: string | null; onClose: () => void }) {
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
      {floorName && <p className="agent-panel__where">En salle de repos · son étage : <strong>{floorName}</strong></p>}
      <dl>
        <dt>En ce moment</dt>
        <dd>{agent.activity}</dd>
        {agent.lastPrompt && (<><dt>Dernière demande</dt><dd className="quote">{agent.lastPrompt}</dd></>)}
        {agent.lastMessage && (<><dt>Dernier message</dt><dd className="quote">{agent.lastMessage}</dd></>)}
      </dl>
      <footer>
        {agent.branch && <code>{agent.branch}</code>}
        {agent.model && <code>{agent.model}</code>}
        {agent.costUSD !== null && <code>{agent.costUSD.toFixed(2)} $</code>}
        <code title="Identifiant de session">{agent.id.slice(0, 8)}</code>
      </footer>
    </aside>
  );
}
