import type { ServerHealth, Tower } from '../types';
import { HEALTH_COLOR, HEALTH_LABEL, homeboxDashboardUrl } from '../types';

const GROUPS: [string, string][] = [['machine', 'Machine'], ['services', 'Services et projets'], ['protection', 'Protection']];

/**
 * Fenêtre « état des serveurs », ouverte depuis l'écran mural de la salle serveur (Hall) :
 * niveau global, problèmes en cours et voyants par groupe (vue d'ensemble HomeboxServer).
 */
export function HealthPanel({ health, tower, onClose }: { health: ServerHealth; tower: Tower; onClose: () => void }) {
  const color = HEALTH_COLOR[health.level];
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section
        className="health"
        style={{ borderTopColor: color }}
        role="dialog"
        aria-modal="true"
        aria-label="État des serveurs"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="health__head">
          <i style={{ background: color }} />
          <strong>Serveur homebox · {HEALTH_LABEL[health.level]}</strong>
          <span>{health.problems ? `${health.problems} problème${health.problems > 1 ? 's' : ''}` : 'aucun problème'}</span>
          <button className="btn btn--icon" onClick={onClose} aria-label="Fermer">✕</button>
        </header>
        <div className="health__body">
          {health.issues.length > 0 && (
            <ul className="health__issues">
              {health.issues.map((it) => <li key={it}>{it}</li>)}
            </ul>
          )}
          {GROUPS.map(([key, title]) => {
            const tiles = health.tiles.filter((t) => t.group === key);
            if (!tiles.length) return null;
            return (
              <div key={key} className="health__group">
                <h4>{title}</h4>
                <div className="health__tiles">
                  {tiles.map((t) => (
                    <div key={t.key} className={`health__tile health__tile--${t.level}`} title={t.note ?? undefined}>
                      <i style={{ background: HEALTH_COLOR[t.level] }} />
                      <span>{t.label}</span>
                      <b>{t.value}</b>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
          <a className="hb-link" href={`${homeboxDashboardUrl(tower)}/overview`} target="_blank" rel="noopener">Vue d'ensemble HomeboxServer ↗</a>
        </div>
      </section>
    </div>
  );
}
