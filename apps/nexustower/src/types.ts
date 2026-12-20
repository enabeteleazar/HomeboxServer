export type AgentStatus = 'working' | 'waiting' | 'idle' | 'away';

export interface Agent {
  id: string;
  name: string;
  color: string;
  title: string | null;
  status: AgentStatus;
  activity: string;
  lastPrompt: string | null;
  lastMessage: string | null;
  model: string | null;
  branch: string | null;
  costUSD: number | null;
  lastActivity: string;
  /** Aile de l'étage où il travaille (autre projet installé derrière la cloison), sinon null. */
  wing?: string | null;
  /** Identité permanente HomeboxServer si cette session a été affectée. */
  agentSlug?: string | null;
  permanentAgent?: boolean;
}

export type ProjectStatus = 'active' | 'paused' | 'done' | 'idea';

/** Infos du registre HomeboxServer pour ce projet. */
export interface HomeboxInfo {
  name: string;
  status: ProjectStatus;
  priority: 'low' | 'normal' | 'high';
  description: string | null;
  up: boolean;
  port: number | null;
  type: string | null;
  githubUrl: string | null;
  vercelEnabled: boolean;
  /** Une action est déjà en cours sur ce projet (côté dashboard). */
  busy: boolean;
}

/** Agent Claude Code lancé depuis la tour (permission « modifier le code »). */
export interface AgentLaunch {
  /** Identifiant du lancement (une même session peut être remise au travail plusieurs fois). */
  id: string;
  sessionId: string;
  /** Vrai si c'est un agent en pause remis au travail (reprise de sa session), pas un nouvel agent. */
  resumed?: boolean;
  prompt: string;
  startedAt: string;
  finishedAt: string | null;
  status: 'running' | 'ok' | 'error' | 'stopped';
  result: string | null;
  costUSD: number | null;
  error: string | null;
}

/** Coût estimé au tarif API (dollars) : mois en cours et 12 derniers mois (du plus récent au plus ancien). */
export interface CostSummary {
  currentMonth: string; // « AAAA-MM »
  month: number;
  history: { month: string; usd: number }[];
}

export interface Floor {
  id: string;
  name: string;
  path: string;
  isLobby: boolean;
  /** L'étage de l'application elle-même : pas d'enseigne en ville. */
  isSelf: boolean;
  /** Dernier étage : la direction (bureau du directeur et son assistant), ajouté côté client. */
  isDirection?: boolean;
  /** Étage laboratoire (R&D), rattaché à un dossier hors des projets (ex. /srv/Neron). */
  isLab?: boolean;
  /** Laboratoire : ses modules (sous-dossiers) et leur dernière modification. */
  modules?: { name: string; updatedAt: string }[];
  branch: string | null;
  description: string | null;
  agents: Agent[];
  totalAgents: number;
  homebox: HomeboxInfo | null;
  /** Agents lancés depuis la tour à cet étage, du plus récent au plus ancien (en cours et derniers terminés). */
  launches?: AgentLaunch[];
  cost?: CostSummary | null;
  /** Autres dossiers qui partagent cet étage (ex. HomeboxServer avec NexusTower). */
  sharedWith?: string[];
  /** Dossiers « <étage>-<suffixe> » rangés à cet étage (ex. StackMonsters-donald). */
  variants?: string[];
  /** Ailes : autre projet installé dans un coin de l'étage, derrière une cloison vitrée. */
  wings?: { name: string; path: string; totalAgents: number }[];
  /** Nombre d'agents lancés depuis la tour qui peuvent travailler en même temps à cet étage. */
  launchLimit?: number;
}

export type HealthLevel = 'ok' | 'warn' | 'crit' | 'off';

/** Voyants de la vue d'ensemble HomeboxServer, affichés au Hall. */
export interface ServerHealth {
  level: HealthLevel;
  problems: number;
  issues: string[];
  tiles: { key: string; label: string; level: HealthLevel; value: string; note: string | null; group: string | null }[];
  generatedAt: string | null;
}

export const HEALTH_COLOR: Record<HealthLevel, string> = { ok: '#16a34a', warn: '#d97706', crit: '#dc2626', off: '#94a3b8' };
export const HEALTH_LABEL: Record<HealthLevel, string> = { ok: 'Tout va bien', warn: 'À surveiller', crit: 'Problème', off: 'Inconnu' };

export interface Tower {
  name: string;
  generatedAt: string;
  stats: { floors: number; agents: number; working: number };
  health: ServerHealth | null;
  /** Coût de tous les étages, avec le détail du mois par étage. */
  cost: CostSummary & { byFloor: { name: string; usd: number }[] };
  homebox: { connected: boolean; error: string | null; dashboardUrl: string | null };
  floors: Floor[]; // floors[0] = Hall (rez-de-chaussée), puis étages 1..N
}

export const STATUS_LABEL: Record<AgentStatus, string> = {
  working: 'Au travail',
  waiting: 'Attend ta réponse',
  idle: 'En pause',
  away: 'Absent',
};

export const STATUS_COLOR: Record<AgentStatus, string> = {
  working: '#22d3ee',
  waiting: '#fbbf24',
  idle: '#a78bfa',
  away: '#475569',
};

export const PROJECT_STATUS_LABEL: Record<ProjectStatus, string> = {
  active: 'Actif',
  paused: 'En pause',
  done: 'Terminé',
  idea: 'Idée',
};

export const PRIORITY_LABEL = { low: 'Priorité basse', normal: 'Priorité normale', high: 'Priorité haute' } as const;

/** Adresse du dashboard HomeboxServer (même machine, port 5199, sauf configuration explicite). */
export function homeboxDashboardUrl(tower: Tower) {
  return (tower.homebox.dashboardUrl ?? `http://${window.location.hostname}:5199`).replace(/\/$/, '');
}

/** Une action lancée depuis la tour, suivie dans le journal HomeboxServer. */
export interface Activity {
  id: number;
  project: string | null;
  action: string;
  status: 'running' | 'ok' | 'error';
  startedAt: string | null;
  finishedAt: string | null;
  durationMs: number | null;
  exitCode: number | null;
  output: string;
}

/** Le dernier étage, « Direction » : il n'est lié à aucun projet. */
export const DIRECTION_FLOOR: Floor = {
  id: '__direction__',
  name: 'Direction',
  path: '',
  isLobby: false,
  isSelf: false,
  isDirection: true,
  branch: null,
  description: 'Le bureau du directeur et de son assistant.',
  agents: [],
  totalAgents: 0,
  homebox: null,
};

/** « 12,34 $ » */
export const formatUsd = (usd: number) =>
  `${usd.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} $`;

/** « novembre 2026 » à partir de « 2026-11 » */
export const formatMonth = (key: string) => {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
};

/**
 * Éclairage d'un étage d'après le statut HomeboxServer du projet :
 * « actif » → allumé, « en pause » → éteint. Hall, Direction et projets hors registre restent allumés.
 */
export const isFloorLit = (floor: Floor) => floor.homebox?.status !== 'paused';

/** Nom affiché d'un étage : « NexusTower + HomeboxServer » si d'autres dossiers le partagent. */
export const floorTitle = (f: Floor) => [f.name, ...(f.sharedWith ?? []), ...(f.wings ?? []).map((w) => w.name)].join(' + ');
