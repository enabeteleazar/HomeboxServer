import type { Tower } from '../types';
import { floorTitle, formatUsd, HEALTH_LABEL } from '../types';

export function Dashboard({ tower, error, onOpenFloor }: { tower: Tower; error: string | null; onOpenFloor: (index: number) => void }) {
  const agents = tower.floors.flatMap((floor) => floor.agents.map((agent) => ({ ...agent, floor: floor.name })));
  const active = agents.filter((agent) => agent.status === 'working').length;
  const waiting = agents.filter((agent) => agent.status === 'waiting').length;
  const paused = agents.filter((agent) => agent.status === 'idle').length;
  const away = agents.filter((agent) => agent.status === 'away').length;
  return <main className="dashboard">
    <header className="dashboard__heading"><div><p className="dashboard__eyebrow">CENTRE DE SUPERVISION</p><h1>Dashboard</h1><p>Vue d’ensemble de votre campus et de vos agents.</p></div><span className={error ? 'dashboard__connection is-down' : 'dashboard__connection'}><i />{error ? 'Connexion API indisponible' : 'Système connecté'}</span></header>
    <section className="dashboard__metrics" aria-label="Indicateurs">
      <article><span>Projets / étages</span><strong>{tower.stats.floors}</strong><small>Dans le campus</small></article>
      <article><span>Agents au travail</span><strong>{active}</strong><small>En activité</small></article>
      <article><span>En attente</span><strong>{waiting}</strong><small>Réponse requise</small></article>
      <article><span>En pause</span><strong>{paused}</strong><small>{away} absent(s)</small></article>
      <article><span>Coût du mois</span><strong>{formatUsd(tower.cost.month)}</strong><small>{tower.cost.currentMonth}</small></article>
    </section>
    <section className="dashboard__section"><div className="dashboard__section-head"><div><p className="dashboard__eyebrow">CAMPUS</p><h2>Projets et étages</h2></div><span>{tower.floors.length} niveaux</span></div>
      <div className="dashboard__projects">{tower.floors.map((floor, index) => <button className="dashboard__project" key={floor.id} onClick={() => onOpenFloor(index)}><span className="dashboard__project-icon">{floor.isLobby ? '⌂' : floor.isDirection ? '◆' : floor.isLab ? '⌘' : '▦'}</span><span className="dashboard__project-copy"><strong>{floorTitle(floor)}</strong><small>{floor.isLobby ? 'Accueil du campus' : floor.description || floor.path}</small></span><span className="dashboard__project-agents">{floor.agents.length} agent(s)</span><span className="dashboard__arrow">↗</span></button>)}</div>
    </section>
    <section className="dashboard__footer"><div><span className="dashboard__eyebrow">ÉTAT DU SERVEUR</span><strong>{tower.health ? HEALTH_LABEL[tower.health.level] : 'État non renseigné'}</strong></div><div><span className="dashboard__eyebrow">HOMEBOXSERVER</span><strong>{tower.homebox.connected ? 'Connecté' : 'Non connecté'}</strong></div><div><span className="dashboard__eyebrow">DERNIÈRE SYNCHRONISATION</span><strong>{new Date(tower.generatedAt).toLocaleString('fr-FR')}</strong></div></section>
  </main>;
}
