import { useEffect, useState } from 'react';
import type { Floor, Tower } from '../types';
import { DIRECTION_FLOOR } from '../types';

const POLL_MS = 4000;

/** Interroge /api/tower régulièrement. Garde la dernière tour connue si l'API tombe. */
export function useTower() {
  const [tower, setTower] = useState<Tower | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    let timer: number | undefined;
    const tick = async () => {
      try {
        const res = await fetch('/api/tower', { cache: 'no-store' });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as Tower;
        data.floors.push(DIRECTION_FLOOR); // dernier étage : la direction
        if (alive) { setTower(data); setError(null); }
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : String(e));
      } finally {
        // Onglet en arrière-plan : on ralentit.
        if (alive) timer = window.setTimeout(tick, document.hidden ? POLL_MS * 5 : POLL_MS);
      }
    };
    tick();
    return () => { alive = false; window.clearTimeout(timer); };
  }, []);

  return { tower, error };
}

export function timeAgo(iso: string, now = Date.now()) {
  const s = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (s < 60) return "à l'instant";
  const m = Math.round(s / 60);
  if (m < 60) return `il y a ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `il y a ${h} h`;
  const d = Math.round(h / 24);
  return `il y a ${d} j`;
}

export const floorLabel = (index: number, floor?: Floor | null) =>
  floor?.isDirection ? 'DIR' : floor?.isLab ? 'LAB' : index === 0 ? 'RDC' : String(index);
