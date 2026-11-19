import type { Floor } from '../types';
import { PROJECT_STATUS_LABEL, STATUS_COLOR } from '../types';
import { floorLabel } from '../lib/useTower';

interface Props {
  floors: Floor[];
  onGo: (index: number) => void;
  onHover: (index: number | null) => void;
}

/** Plan des étages affiché au Hall, comme le panneau d'orientation d'un immeuble. Remplace l'ascenseur au RDC. */
export function Directory({ floors, onGo, onHover }: Props) {
  const rows = floors.map((f, i) => ({ f, i })).filter(({ f }) => !f.isLobby).reverse();
  return (
    <nav className="directory" aria-label="Plan des étages">
      <header className="directory__head">
        <strong>Plan des étages</strong>
        <span>{rows.length} projets</span>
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
                onMouseEnter={() => onHover(i)}
                onMouseLeave={() => onHover(null)}
              >
                <span className="directory__num">{floorLabel(i)}</span>
                <span className="directory__name">
                  {f.name}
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
  );
}
