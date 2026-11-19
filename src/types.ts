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
}

export interface Floor {
  id: string;
  name: string;
  path: string;
  isLobby: boolean;
  branch: string | null;
  description: string | null;
  agents: Agent[];
  totalAgents: number;
}

export interface Tower {
  name: string;
  generatedAt: string;
  stats: { floors: number; agents: number; working: number };
  floors: Floor[]; // floors[0] = Hall (rez-de-chaussée), puis étages 1..N
}

export const STATUS_LABEL: Record<AgentStatus, string> = {
  working: 'Au travail',
  waiting: 'Attend ta réponse',
  idle: 'En pause',
  away: 'Absent',
};

export const STATUS_COLOR: Record<AgentStatus, string> = {
  working: '#4ade80',
  waiting: '#fbbf24',
  idle: '#60a5fa',
  away: '#64748b',
};
