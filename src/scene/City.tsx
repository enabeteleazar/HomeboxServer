// La ville autour de la tour : avenues, îlots de bureaux, parcs et parkings.
// Tout est généré de façon déterministe (même ville à chaque visite).
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';

/** Demi-côté du campus central (pelouse carrée autour de la tour) : les avenues s'y arrêtent. */
export const CAMPUS_HALF = 10;
const ROAD_W = 2.4;
const GRID_ROAD = 28; // avenues parallèles aux axes, à ±28
const EXTENT = 44;
const LOT = 5.6;

const ASPHALT = '#9aa3ad';
const GROUND = '#cfe3c6';
const SIDEWALK = '#e7e9ec';

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s ^ (s >>> 15), 2246822519) ^ Math.imul(s ^ (s >>> 13), 3266489917)) >>> 0;
    return s / 4294967296;
  };
}

type Kind = 'office' | 'glass' | 'campus' | 'dome' | 'park';
interface Lot { x: number; z: number; kind: Kind; floors: number; w: number; d: number; tint: number; rot: number }

function planLots(): Lot[] {
  const r = rng(2026);
  const lots: Lot[] = [];
  // Ville allégée : pas de parkings, couronne extérieure retirée, un îlot sur cinq laissé en pelouse.
  const kinds: Kind[] = ['office', 'office', 'office', 'glass', 'glass', 'campus', 'campus', 'dome', 'park'];
  for (let x = -32.5; x <= 32.5; x += 6.5) {
    for (let z = -32.5; z <= 32.5; z += 6.5) {
      const nearAxis = Math.abs(x) < 4 || Math.abs(z) < 4;
      const nearGrid = Math.abs(Math.abs(x) - GRID_ROAD) < 4 || Math.abs(Math.abs(z) - GRID_ROAD) < 4;
      if (nearAxis || nearGrid || Math.max(Math.abs(x), Math.abs(z)) < CAMPUS_HALF + 3) continue;
      const kind = kinds[Math.floor(r() * kinds.length)];
      const empty = r() < 0.2;
      const floors = kind === 'glass' ? 6 + Math.floor(r() * 6) : kind === 'office' ? 2 + Math.floor(r() * 5) : 2;
      const w = kind === 'campus' ? 5 : 3.4 + r() * 1.6;
      const d = kind === 'campus' ? 3.2 + r() * 0.8 : 3.4 + r() * 1.6;
      const tint = Math.floor(r() * 4);
      const rot = kind === 'campus' && r() < 0.5 ? Math.PI / 2 : 0;
      if (!empty) lots.push({ x, z, kind, floors, w, d, tint, rot });
    }
  }
  return lots;
}

/* ------------------------------------------------------------------ */
/* Façades : une texture par style, répétée selon la taille            */
/* ------------------------------------------------------------------ */

const FACADES = [
  { wall: '#f8fafc', win: '#7fb2d6' }, // bureaux blancs, vitres bleues
  { wall: '#efe7dc', win: '#8fb8cf' }, // pierre claire
  { wall: '#e5e7eb', win: '#5f8fb3' }, // gris
  { wall: '#fdf6ec', win: '#9ec5dd' }, // crème
];
const GLASS_FACADES = ['#8fc1e3', '#7aa9cc', '#a6cfe0', '#94b8d9'];
const facadeCanvas = new Map<string, HTMLCanvasElement>();

function facadeTexture(style: number, glass: boolean, bays: number, floors: number) {
  const key = `${glass ? 'g' : 'o'}${style}`;
  let c = facadeCanvas.get(key);
  if (!c) {
    c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    if (glass) {
      ctx.fillStyle = GLASS_FACADES[style];
      ctx.fillRect(0, 0, 64, 64);
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.fillRect(0, 0, 64, 8); // reflet
      ctx.fillStyle = '#f1f5f9';
      ctx.fillRect(0, 58, 64, 6); // nez de dalle
      ctx.fillRect(0, 0, 3, 64); // montant
    } else {
      const f = FACADES[style];
      ctx.fillStyle = f.wall;
      ctx.fillRect(0, 0, 64, 64);
      ctx.fillStyle = f.win;
      ctx.fillRect(10, 14, 44, 30);
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      ctx.fillRect(10, 14, 44, 6);
    }
    facadeCanvas.set(key, c);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(bays, floors);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* ------------------------------------------------------------------ */
/* Bâtiments                                                           */
/* ------------------------------------------------------------------ */

const FLOOR_H = 0.7;

function Building({ lot }: { lot: Lot }) {
  const glass = lot.kind === 'glass';
  const h = lot.floors * FLOOR_H;
  const mats = useMemo(() => {
    const side = (len: number) => new THREE.MeshStandardMaterial({ map: facadeTexture(lot.tint, glass, Math.max(2, Math.round(len / 0.9)), lot.floors), roughness: glass ? 0.2 : 0.7, metalness: glass ? 0.2 : 0 });
    const sx = side(lot.d);
    const sz = side(lot.w);
    const roof = new THREE.MeshStandardMaterial({ color: lot.kind === 'campus' ? '#9fcf8f' : '#e2e8f0', roughness: 0.8 });
    return [sx, sx, roof, roof, sz, sz];
  }, [lot, glass]);
  useEffect(() => () => { new Set(mats).forEach((m) => { m.map?.dispose(); m.dispose(); }); }, [mats]);

  return (
    <group rotation-y={lot.rot}>
      <mesh position-y={h / 2 + 0.05} material={mats} castShadow receiveShadow>
        <boxGeometry args={[lot.w, h, lot.d]} />
      </mesh>
      {/* Équipements de toiture */}
      {lot.kind !== 'campus' && (
        <mesh position={[lot.w * 0.18, h + 0.25, -lot.d * 0.15]} castShadow>
          <boxGeometry args={[lot.w * 0.35, 0.4, lot.d * 0.3]} />
          <meshStandardMaterial color="#cbd5e1" />
        </mesh>
      )}
      {lot.kind === 'office' && lot.floors >= 4 && (
        <mesh position={[-lot.w * 0.2, h + 0.08, lot.d * 0.2]}>
          <cylinderGeometry args={[0.5, 0.5, 0.06, 24]} />
          <meshStandardMaterial color="#94a3b8" />
        </mesh>
      )}
    </group>
  );
}

function Dome({ lot }: { lot: Lot }) {
  return (
    <group>
      <mesh position-y={0.5} castShadow receiveShadow>
        <cylinderGeometry args={[2.2, 2.2, 1, 32]} />
        <meshStandardMaterial color="#f8fafc" />
      </mesh>
      <mesh position-y={1} castShadow>
        <sphereGeometry args={[2.1, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color={GLASS_FACADES[lot.tint]} roughness={0.15} metalness={0.2} />
      </mesh>
    </group>
  );
}

function Park({ seed }: { seed: number }) {
  const trees = useMemo(() => {
    const r = rng(seed);
    return Array.from({ length: 3 }, () => [(r() - 0.5) * 3.6, (r() - 0.5) * 3.6, 0.8 + r() * 0.5] as const);
  }, [seed]);
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position-y={0.07} receiveShadow>
        <planeGeometry args={[LOT - 0.4, LOT - 0.4]} />
        <meshStandardMaterial color="#9fd38f" />
      </mesh>
      {trees.map(([x, z, s], i) => (
        <group key={i} position={[x, 0.07, z]} scale={s}>
          <mesh position-y={0.4} castShadow>
            <cylinderGeometry args={[0.05, 0.07, 0.8, 6]} />
            <meshStandardMaterial color="#8b7765" />
          </mesh>
          <mesh position-y={1.05} castShadow>
            <sphereGeometry args={[0.5, 16, 12]} />
            <meshStandardMaterial color={i % 2 ? '#5fae63' : '#73bf6f'} roughness={0.9} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function LotView({ lot, i }: { lot: Lot; i: number }) {
  return (
    <group position={[lot.x, 0, lot.z]}>
      {/* Trottoir de l'îlot */}
      <mesh position-y={0.035} receiveShadow>
        <boxGeometry args={[LOT, 0.07, LOT]} />
        <meshStandardMaterial color={SIDEWALK} />
      </mesh>
      {lot.kind === 'park' ? <Park seed={i + 1} />
        : lot.kind === 'dome' ? <Dome lot={lot} />
        : <Building lot={lot} />}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Routes                                               */
/* ------------------------------------------------------------------ */

function Roads() {
  const straight: [number, number, number, number][] = [];
  // Avenues qui partent du campus
  for (const s of [-1, 1]) {
    const len = EXTENT - CAMPUS_HALF + 2;
    const c = s * (CAMPUS_HALF + len / 2);
    straight.push([c, 0, len, ROAD_W], [0, c, ROAD_W, len]);
  }
  // Avenues parallèles
  for (const s of [-1, 1]) straight.push([s * GRID_ROAD, 0, ROAD_W, EXTENT * 2], [0, s * GRID_ROAD, EXTENT * 2, ROAD_W]);

  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.03} receiveShadow>
        <circleGeometry args={[90, 64]} />
        <meshStandardMaterial color={GROUND} />
      </mesh>
      {straight.map(([x, z, w, d], i) => (
        <mesh key={i} rotation-x={-Math.PI / 2} position={[x, 0.005 + i * 0.0005, z]} receiveShadow>
          <planeGeometry args={[w, d]} />
          <meshStandardMaterial color={ASPHALT} />
        </mesh>
      ))}
      {/* Pointillés centraux */}
      {straight.map(([x, z, w, d], i) => (
        <mesh key={`l${i}`} rotation-x={-Math.PI / 2} position={[x, 0.012, z]}>
          <planeGeometry args={[w > d ? w : 0.06, w > d ? 0.06 : d]} />
          <meshBasicMaterial color="#f8fafc" transparent opacity={0.7} />
        </mesh>
      ))}
    </group>
  );
}


/* ------------------------------------------------------------------ */
/* Enseignes des projets sur les toits                                 */
/* ------------------------------------------------------------------ */

/** La ville autour du campus : routes et îlots, sans enseignes ni circulation. */
export function City() {
  const lots = useMemo(planLots, []);
  return (
    <group>
      <Roads />
      {lots.map((lot, i) => <LotView key={`${lot.x},${lot.z}`} lot={lot} i={i} />)}
    </group>
  );
}
