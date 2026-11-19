import type { Tower } from '../types';

export function TopBar({ tower, error }: { tower: Tower; error: string | null }) {
  return (
    <div className="topbar">
      <h1>{tower.name}</h1>
      <div className="topbar__stats">
        <span>{tower.stats.floors} projets</span>
        <span>{tower.stats.agents} agents</span>
        <span className="topbar__live">
          <i className={error ? 'is-down' : ''} />
          {error ? 'Hors ligne' : `${tower.stats.working} au travail`}
        </span>
      </div>
    </div>
  );
}
