import { floorTitle } from '../types';
import type { Floor } from '../types';
import { PROJECT_STATUS_LABEL, STATUS_COLOR } from '../types';
import { floorLabel } from '../lib/useTower';

interface Props {
  floors: Floor[];
  onGo: (index: number) => void;
  onClose: () => void;
}

/** Fenêtre du plan des étages, ouverte depuis le tableau d'orientation du Hall. */
export function Directory({ floors, onGo, onClose }: Props) {
  const rows = floors.map((f, i) => ({ f, i })).filter(({ f }) => !f.isLobby).reverse();
  return (
    <div className="modal-backdrop" onClick={onClose}>
    <nav className="directory" aria-label="Plan des étages" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
      <header className="directory__head">
        <strong>Plan des étages</strong>
        <span>{rows.length} projets</span>
        <button className="btn btn--icon" onClick={onClose} aria-label="Fermer">✕</button>
      </header>
      <ol className="directory__list">
        {rows.map(({ f, i }) => {
          const working = f.agents.filter((a) => a.status === 'working' || a.status === 'waiting').length;
          const waiting = f.agents.some((a) => a.status === 'waiting');
          const present = f.agents.filter((a) => a.status !== 'away').length;
          const hb = f.homebox;
          const inactive = hb && hb.status !== 'active';
          const sub = [
            inactive ? PROJECT_STATUS_LABEL[hb.status] : null,
            working ? `${working} au travail` : present ? `${present} en pause` : null,
            hb?.up ? 'en ligne' : null,
          ].filter(Boolean).join(' · ');
          return (
            <li key={f.id}>
              <button
                className={`directory__row${inactive ? ' is-inactive' : ''}`}
                onClick={() => onGo(i)}
              >
                <span className="directory__num">{floorLabel(i, f)}</span>
                <span className="directory__name">
                  {floorTitle(f)}
                  {sub && <small>{sub}</small>}
                </span>
                <span
                  className="directory__dot"
                  style={{ background: waiting ? STATUS_COLOR.waiting : working ? STATUS_COLOR.working : present ? STATUS_COLOR.idle : 'transparent' }}
                  title={waiting ? 'Un agent attend ta réponse' : undefined}
                />
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
    </div>
  );
}
