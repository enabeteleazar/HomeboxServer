import type { Floor, Tower } from '../types';
import { PRIORITY_LABEL, PROJECT_STATUS_LABEL, homeboxDashboardUrl } from '../types';

/** Statut, priorité et service du projet d'après le registre HomeboxServer, avec un lien vers sa fiche. */
export function HomeboxBadges({ floor, tower }: { floor: Floor; tower: Tower }) {
  const hb = floor.homebox;
  if (!hb) return null;
  const url = `${homeboxDashboardUrl(tower)}/projects/${encodeURIComponent(hb.name)}`;
  return (
    <div className="hb-badges">
      <span className={`hb-chip hb-chip--${hb.status}`}>{PROJECT_STATUS_LABEL[hb.status] ?? hb.status}</span>
      {hb.priority !== 'normal' && <span className={`hb-chip hb-chip--prio-${hb.priority}`}>{PRIORITY_LABEL[hb.priority]}</span>}
      <span className={`hb-chip ${hb.up ? 'hb-chip--up' : 'hb-chip--down'}`}>
        <i />
        {hb.up ? 'Service en ligne' : 'Service arrêté'}
        {hb.port ? ` · port ${hb.port}` : ''}
      </span>
      <a className="hb-link" href={url} target="_blank" rel="noopener">Fiche HomeboxServer ↗</a>
    </div>
  );
}
