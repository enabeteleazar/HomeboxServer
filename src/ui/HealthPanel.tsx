import { useState } from 'react';
import type { ServerHealth, Tower } from '../types';
import { HEALTH_COLOR, HEALTH_LABEL, homeboxDashboardUrl } from '../types';

const GROUPS: [string, string][] = [['machine', 'Machine'], ['services', 'Services et projets'], ['protection', 'Protection']];

/** Santé du serveur au Hall : niveau global, problèmes et voyants par groupe (vue d'ensemble HomeboxServer). */
export function HealthPanel({ health, tower }: { health: ServerHealth; tower: Tower }) {
  const [open, setOpen] = useState(() => window.innerWidth > 720);
  const color = HEALTH_COLOR[health.level];
  return (
    <section className="health" style={{ borderLeftColor: color }}>
      <button className="health__head" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <i style={{ background: color }} />
        <strong>Serveur homebox · {HEALTH_LABEL[health.level]}</strong>
        <span>{health.problems ? `${health.problems} problème${health.problems > 1 ? 's' : ''}` : 'aucun problème'}</span>
        <em>{open ? '▴' : '▾'}</em>
      </button>
      {open && (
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
      )}
    </section>
  );
}
