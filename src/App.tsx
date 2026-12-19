import { floorTitle } from './types';
import { useEffect, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { useTower, floorLabel } from './lib/useTower';
import { TowerScene } from './scene/TowerScene';
import { FloorScene } from './scene/FloorScene';
import { LobbyScene } from './scene/LobbyScene';
import { DirectionScene } from './scene/DirectionScene';
import { LabScene } from './scene/LabScene';
import { Elevator } from './ui/Elevator';
import { Directory } from './ui/Directory';
import { AgentPanel } from './ui/AgentPanel';
import { TopBar } from './ui/TopBar';
import { HomeboxBadges } from './ui/HomeboxBadges';
import { HealthPanel } from './ui/HealthPanel';
import { CostHistory } from './ui/CostHistory';
import { ProjectActions } from './ui/ProjectActions';
import { Dashboard } from './ui/Dashboard';

export function App() {
  const { tower, error } = useTower();
  const [floorIndex, setFloorIndex] = useState<number | null>(() => {
    const n = Number(new URLSearchParams(location.search).get('etage'));
    return Number.isInteger(n) && location.search.includes('etage') ? n : null;
  });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoveredFloor, setHoveredFloor] = useState<number | null>(null);
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const [healthOpen, setHealthOpen] = useState(false);
  const [costOpen, setCostOpen] = useState(false);
  const [page, setPage] = useState<'tour' | 'dashboard'>(() => new URLSearchParams(location.search).get('page') === 'dashboard' ? 'dashboard' : 'tour');
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try { return localStorage.getItem('nexustower-theme') === 'light' ? 'light' : 'dark'; }
    catch { return 'dark'; }
  });

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem('nexustower-theme', theme); } catch { /* stockage indisponible : thème conservé pour cette session */ }
  }, [theme]);

  const themeToggle = <button className="theme-toggle" type="button" onClick={() => setTheme((current) => current === 'dark' ? 'light' : 'dark')} aria-label={theme === 'dark' ? 'Activer le thème clair' : 'Activer le thème nuit'} title={theme === 'dark' ? 'Passer en mode clair' : 'Passer en mode nuit'}><span aria-hidden="true">{theme === 'dark' ? '☀' : '☾'}</span></button>;

  // Garde l'étage dans l'URL pour pouvoir partager un lien direct ou recharger.
  useEffect(() => {
    const url = new URL(location.href);
    if (floorIndex === null) url.searchParams.delete('etage');
    else url.searchParams.set('etage', String(floorIndex));
    history.replaceState(null, '', url);
  }, [floorIndex]);

  const goTo = (i: number | null) => { setSelectedId(null); setHoveredFloor(null); setDirectoryOpen(false); setHealthOpen(false); setCostOpen(false); setFloorIndex(i); };

  // Lien direct vers un projet par son nom (?projet=Duolingo), utilisé par le dashboard HomeboxServer.
  useEffect(() => {
    if (!tower) return;
    const url = new URL(location.href);
    const name = url.searchParams.get('projet');
    if (!name) return;
    const i = tower.floors.findIndex((f) => f.name.toLowerCase() === name.toLowerCase());
    url.searchParams.delete('projet');
    history.replaceState(null, '', url);
    if (i >= 0) goTo(i);
  }, [tower]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!tower) return;
      if (e.key === 'Escape') { if (directoryOpen) setDirectoryOpen(false); else if (costOpen) setCostOpen(false); else if (healthOpen) setHealthOpen(false); else if (selectedId) setSelectedId(null); else goTo(null); }
      if (floorIndex !== null && e.key === 'ArrowUp') goTo(Math.min(tower.floors.length - 1, floorIndex + 1));
      if (floorIndex !== null && e.key === 'ArrowDown') goTo(Math.max(0, floorIndex - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tower, floorIndex, selectedId, directoryOpen, healthOpen, costOpen]);

  if (!tower) {
    return (
      <div className="splash">
        <div className="splash__tower" />
        <p>
          {!error
            ? 'Ouverture des portes…'
            : !navigator.onLine
              ? 'Pas de connexion. La tour se mettra à jour dès le retour du réseau.'
              : `Impossible de joindre la tour (${error}). Le service tourne-t-il ?`}
        </p>
      </div>
    );
  }

  const floor = floorIndex !== null ? tower.floors[floorIndex] : null;
  const changePage = (next: 'tour' | 'dashboard') => {
    setPage(next);
    const url = new URL(location.href);
    if (next === 'dashboard') { url.searchParams.set('page', 'dashboard'); url.searchParams.delete('etage'); setFloorIndex(null); }
    else url.searchParams.delete('page');
    history.replaceState(null, '', url);
  };

  if (page === 'dashboard') {
    return <div className="app dashboard-app">
      <nav className="page-nav" aria-label="Navigation principale">
        <button className="page-nav__brand" onClick={() => changePage('tour')}>NEXUSTOWER</button>
        <div className="page-nav__links"><button onClick={() => changePage('tour')}>Tour</button><button className="is-active" aria-current="page">Dashboard</button></div>
        {themeToggle}
      </nav>
      <Dashboard tower={tower} error={error} onOpenFloor={(index) => { setFloorIndex(index); changePage('tour'); }} />
    </div>;
  }
  // Agents en pause, tous étages confondus : ils sont en salle de repos (au Hall).
  const resting = tower.floors.flatMap((f) =>
    f.agents.filter((a) => a.status === 'idle').map((agent) => ({ agent, floorName: f.isLobby ? 'Hall' : f.name })),
  );
  // Agents absents (plus de 24 h sans activité) : ils sont au vestiaire (au Hall).
  const absent = tower.floors.flatMap((f) =>
    f.agents.filter((a) => a.status === 'away').map((agent) => ({ agent, floorName: f.isLobby ? 'Hall' : f.name })),
  );
  // Au Hall, on peut cliquer sur un agent de la salle de repos ou du vestiaire, quel que soit son étage.
  const selected = (floor?.isLobby ? [...floor.agents, ...resting.map((r) => r.agent), ...absent.map((r) => r.agent)] : floor?.agents ?? [])
    .find((a) => a.id === selectedId) ?? null;
  const elsewhere = floor?.isLobby && selected
    ? resting.find((r) => r.agent.id === selected.id)
      ? `En salle de repos · son étage : ${resting.find((r) => r.agent.id === selected.id)!.floorName}`
      : absent.find((r) => r.agent.id === selected.id)
        ? `Au vestiaire · son étage : ${absent.find((r) => r.agent.id === selected.id)!.floorName}`
        : null
    : null;

  return (
    <div className={`app${floor ? ' app--floor' : ''}`}>
      <nav className="page-nav" aria-label="Navigation principale">
        <button className="page-nav__brand" onClick={() => { goTo(null); changePage('tour'); }}>NEXUSTOWER</button>
        <div className="page-nav__links"><button className="is-active" aria-current="page">Tour</button><button onClick={() => changePage('dashboard')}>Dashboard</button></div>
        {themeToggle}
      </nav>
      <Canvas orthographic shadows camera={{ position: [30, 30, 30], zoom: 30, near: -200, far: 400 }} dpr={[1, 2]} gl={{ alpha: true }}>
        
        {floor ? (
          floor.isLobby ? (
            <LobbyScene key={floor.id} floor={floor} floors={tower.floors} health={tower.health} resting={resting} absent={absent} selectedId={selectedId} onSelect={setSelectedId} onOpenDirectory={() => setDirectoryOpen(true)} onOpenHealth={() => setHealthOpen(true)} />
          ) : (
            floor.isLab ? (
              <LabScene key={floor.id} floor={floor} selectedId={selectedId} onSelect={setSelectedId} onOpenCost={() => setCostOpen(true)} />
            ) : floor.isDirection ? (
              <DirectionScene key={floor.id} tower={tower} onOpenCost={() => setCostOpen(true)} />
            ) : (
              <FloorScene key={floor.id} floor={floor} selectedId={selectedId} onSelect={setSelectedId} onOpenCost={() => setCostOpen(true)} />
            )
          )
        ) : (
          <TowerScene tower={tower} onEnterTower={() => goTo(0)} hovered={hoveredFloor} onHover={setHoveredFloor} />
        )}
      </Canvas>

      <TopBar tower={tower} error={error} />

      {floor && floorIndex !== null && (
        <header className="floor-head">
          <button className="btn" onClick={() => goTo(null)}>← La tour</button>
          <div className="floor-head__info">
            <span className="floor-head__num">Étage {floorLabel(floorIndex, floor)}</span>
            <h2>{floorTitle(floor)}</h2>
            <p>
              {floor.branch && <code>{floor.branch}</code>}
              {floor.description && <span>{floor.description}</span>}
            </p>
            <HomeboxBadges floor={floor} tower={tower} />
            <ProjectActions key={floor.id} floor={floor} tower={tower} />
          </div>
          {floor.agents.length === 0 && !floor.isLobby && !floor.isDirection && (
            <p className="floor-head__empty">Personne à cet étage. Lance une session Claude Code dans <code>{floor.path}</code> pour y installer un agent.</p>
          )}
          {floor.totalAgents > floor.agents.length && (
            <p className="floor-head__more">+{floor.totalAgents - floor.agents.length} sessions plus anciennes non affichées</p>
          )}
        </header>
      )}

      {/* Ascenseur seulement dans les étages : pas sur la vue de la tour, ni au Hall (le plan s'ouvre depuis le tableau). */}
      {floor && !floor.isLobby && (
        <Elevator floors={tower.floors} health={tower.health} current={floorIndex} hovered={floor ? null : hoveredFloor} onHover={setHoveredFloor} onGo={goTo} />
      )}
      {costOpen && floor && (floor.isDirection ? (
        <CostHistory title="tous les projets" cost={tower.cost} byFloor={tower.cost.byFloor} onClose={() => setCostOpen(false)} />
      ) : floor.cost ? (
        <CostHistory title={floor.name} cost={floor.cost} onClose={() => setCostOpen(false)} />
      ) : null)}
      {floor?.isLobby && healthOpen && tower.health && (
        <HealthPanel health={tower.health} tower={tower} onClose={() => setHealthOpen(false)} />
      )}
      {floor?.isLobby && directoryOpen && (
        <Directory floors={tower.floors} onGo={goTo} onClose={() => setDirectoryOpen(false)} />
      )}
      {selected && (
        <AgentPanel
          key={selected.id}
          agent={selected}
          where={elsewhere}
          onClose={() => setSelectedId(null)}
        />
      )}
    </div>
  );
}
