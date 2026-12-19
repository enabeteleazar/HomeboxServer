import { floorTitle } from '../types';
import { useEffect, useRef, useState } from 'react';
import type { Floor } from '../types';
import { HEALTH_COLOR, HEALTH_LABEL, PROJECT_STATUS_LABEL, STATUS_COLOR } from '../types';
import type { ServerHealth } from '../types';
import { floorLabel } from '../lib/useTower';

interface Props {
  floors: Floor[];
  health: ServerHealth | null;
  current: number | null;
  hovered: number | null;
  onHover: (i: number | null) => void;
  onGo: (i: number | null) => void;
}

/** Le panneau de l'ascenseur : du dernier étage au rez-de-chaussée. */
export function Elevator({ floors, health, current, hovered, onHover, onGo }: Props) {
  const [open, setOpen] = useState(false);
  const activeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { activeRef.current?.scrollIntoView({ block: 'nearest' }); }, [current]);

  return (
    <nav className={`elevator${open ? ' is-open' : ''}`} aria-label="Ascenseur">
      <button className="elevator__toggle" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        Ascenseur {current !== null ? `· ${floorLabel(current, floors[current])}` : ''}
      </button>
      <div className="elevator__shaft">
        {current !== null && (
          <div className="elevator__arrows">
            <button className="btn" disabled={current >= floors.length - 1} onClick={() => onGo(current + 1)} aria-label="Monter">▲</button>
            <button className="btn" disabled={current <= 0} onClick={() => onGo(current - 1)} aria-label="Descendre">▼</button>
          </div>
        )}
        <ol>
          {floors.map((f, i) => ({ f, i })).reverse().map(({ f, i }) => {
            const working = f.agents.filter((a) => a.status === 'working' || a.status === 'waiting').length;
            return (
              <li key={f.id}>
                <button
                  ref={i === current ? activeRef : undefined}
                  className={`elevator__btn${i === current ? ' is-current' : ''}${i === hovered ? ' is-hovered' : ''}${f.homebox && f.homebox.status !== 'active' ? ' is-inactive' : ''}`}
                  onMouseEnter={() => onHover(i)}
                  onMouseLeave={() => onHover(null)}
                  onClick={() => { onGo(i); setOpen(false); }}
                >
                  <span className="elevator__num">{floorLabel(i, f)}</span>
                  <span className="elevator__name">
                    {floorTitle(f)}
                    {f.isLobby && health && (
                      <small className="elevator__health" style={{ color: HEALTH_COLOR[health.level] }}>
                        ● Serveur : {HEALTH_LABEL[health.level].toLowerCase()}
                      </small>
                    )}
                    {f.homebox && f.homebox.status !== 'active' && (
                      <small className={`elevator__status elevator__status--${f.homebox.status}`}>{PROJECT_STATUS_LABEL[f.homebox.status]}</small>
                    )}
                  </span>
                  <span className="elevator__dots">
                    {f.agents.slice(0, 6).map((a) => (
                      <i key={a.id} style={{ background: STATUS_COLOR[a.status] }} title={a.name} />
                    ))}
                  </span>
                  {working > 0 && <span className="sr-only">{working} au travail</span>}
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    </nav>
  );
}
