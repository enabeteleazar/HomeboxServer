// La ville autour de la tour : rond-point, avenues, îlots de bureaux, parcs, parkings
// et voitures qui circulent. Tout est généré de façon déterministe (même ville à chaque visite).
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { MOBILE_MAX } from './IsoRig';
import * as THREE from 'three';
import type { Floor } from '../types';
import { PROJECT_STATUS_LABEL, STATUS_COLOR } from '../types';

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

type Kind = 'office' | 'glass' | 'campus' | 'dome' | 'park' | 'parking';
interface Lot { x: number; z: number; kind: Kind; floors: number; w: number; d: number; tint: number; rot: number; size?: number }

function planLots(): Lot[] {
  const r = rng(2026);
  const lots: Lot[] = [];
  const kinds: Kind[] = ['office', 'office', 'office', 'glass', 'glass', 'campus', 'campus', 'dome', 'park', 'park', 'parking'];
  for (let x = -39; x <= 39; x += 6.5) {
    for (let z = -39; z <= 39; z += 6.5) {
      const nearAxis = Math.abs(x) < 4 || Math.abs(z) < 4;
      const nearGrid = Math.abs(Math.abs(x) - GRID_ROAD) < 4 || Math.abs(Math.abs(z) - GRID_ROAD) < 4;
      if (nearAxis || nearGrid || Math.max(Math.abs(x), Math.abs(z)) < CAMPUS_HALF + 3) continue;
      const kind = kinds[Math.floor(r() * kinds.length)];
      const floors = kind === 'glass' ? 6 + Math.floor(r() * 6) : kind === 'office' ? 2 + Math.floor(r() * 5) : 2;
      lots.push({
        x, z, kind, floors,
        w: kind === 'campus' ? 5 : 3.4 + r() * 1.6,
        d: kind === 'campus' ? 3.2 + r() * 0.8 : 3.4 + r() * 1.6,
        tint: Math.floor(r() * 4),
        rot: kind === 'campus' && r() < 0.5 ? Math.PI / 2 : 0,
      });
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
    return Array.from({ length: 5 }, () => [(r() - 0.5) * 4, (r() - 0.5) * 4, 0.7 + r() * 0.5] as const);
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

const CAR_COLORS = ['#ef4444', '#f59e0b', '#3b82f6', '#f8fafc', '#10b981', '#1f2937', '#eab308', '#ec4899'];

function Parking({ seed }: { seed: number }) {
  const cars = useMemo(() => {
    const r = rng(seed);
    const out: [number, number, string][] = [];
    for (let row = 0; row < 2; row++) for (let k = 0; k < 5; k++) if (r() < 0.7) out.push([-2 + k * 1, row ? 1.2 : -1.2, CAR_COLORS[Math.floor(r() * CAR_COLORS.length)]]);
    return out;
  }, [seed]);
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position-y={0.07} receiveShadow>
        <planeGeometry args={[LOT - 0.4, LOT - 0.4]} />
        <meshStandardMaterial color="#b8bec6" />
      </mesh>
      {Array.from({ length: 6 }, (_, k) => [-1, 1].map((side) => (
        <mesh key={`${k}${side}`} rotation-x={-Math.PI / 2} position={[-2.5 + k, 0.075, side * 1.2]}>
          <planeGeometry args={[0.04, 1]} />
          <meshBasicMaterial color="#ffffff" />
        </mesh>
      )))}
      {cars.map(([x, z, c], i) => (
        <mesh key={i} position={[x, 0.27, z]} castShadow>
          <boxGeometry args={[0.45, 0.35, 0.85]} />
          <meshStandardMaterial color={c} roughness={0.4} />
        </mesh>
      ))}
    </group>
  );
}

function LotView({ lot, i }: { lot: Lot; i: number }) {
  return (
    <group position={[lot.x, 0, lot.z]}>
      {/* Trottoir de l'îlot */}
      <mesh position-y={0.035} receiveShadow>
        <boxGeometry args={[lot.size ?? LOT, 0.07, lot.size ?? LOT]} />
        <meshStandardMaterial color={SIDEWALK} />
      </mesh>
      {lot.kind === 'park' ? <Park seed={i + 1} />
        : lot.kind === 'parking' ? <Parking seed={i + 7} />
        : lot.kind === 'dome' ? <Dome lot={lot} />
        : <Building lot={lot} />}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Routes et circulation                                               */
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

type Path = { axis: 'x' | 'z'; offset: number; lane: number; dir: 1 | -1; side: 1 | -1 };

/** Voitures : un seul InstancedMesh, positions recalculées à chaque image. */
function Traffic() {
  const COUNT = 46;
  const body = useRef<THREE.InstancedMesh>(null);
  const cabin = useRef<THREE.InstancedMesh>(null);
  const cars = useMemo(() => {
    const r = rng(77);
    return Array.from({ length: COUNT }, (_, i) => {
      const dir = (r() < 0.5 ? 1 : -1) as 1 | -1;
      const axis = r() < 0.5 ? 'x' : 'z';
      const offsets = [0, 0, GRID_ROAD, -GRID_ROAD];
      const side = (r() < 0.5 ? 1 : -1) as 1 | -1;
      const path: Path = { axis, offset: offsets[(i + Math.floor(r() * 4)) % offsets.length], lane: dir * 0.55, dir, side };
      return { path, t: r(), speed: 0.012 + r() * 0.012, color: new THREE.Color(CAR_COLORS[Math.floor(r() * CAR_COLORS.length)]) };
    });
  }, []);

  useEffect(() => {
    cars.forEach((c, i) => body.current?.setColorAt(i, c.color));
    if (body.current?.instanceColor) body.current.instanceColor.needsUpdate = true;
  }, [cars]);

  const m = useMemo(() => new THREE.Matrix4(), []);
  const q = useMemo(() => new THREE.Quaternion(), []);
  const up = useMemo(() => new THREE.Vector3(0, 1, 0), []);
  const pos = useMemo(() => new THREE.Vector3(), []);
  const one = useMemo(() => new THREE.Vector3(1, 1, 1), []);

  useFrame((_, dt) => {
    if (!body.current || !cabin.current) return;
    cars.forEach((c, i) => {
      c.t = (c.t + c.speed * dt * c.path.dir + 1) % 1;
      let heading: number;
      const p = c.path;
      // Les avenues centrales s'arrêtent au campus : on n'y roule que d'un côté.
      const s = p.offset === 0
        ? p.side * (CAMPUS_HALF + 0.5 + c.t * (EXTENT - CAMPUS_HALF))
        : (c.t * 2 - 1) * EXTENT;
      if (p.axis === 'x') { pos.set(s, 0, p.offset + p.lane); heading = p.dir > 0 ? Math.PI / 2 : -Math.PI / 2; }
      else { pos.set(p.offset + p.lane, 0, s); heading = p.dir > 0 ? 0 : Math.PI; }
      q.setFromAxisAngle(up, heading);
      pos.y = 0.2;
      m.compose(pos, q, one);
      body.current!.setMatrixAt(i, m);
      pos.y = 0.42;
      m.compose(pos, q, one);
      cabin.current!.setMatrixAt(i, m);
    });
    body.current.instanceMatrix.needsUpdate = true;
    cabin.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <group>
      <instancedMesh ref={body} args={[undefined, undefined, COUNT]} castShadow>
        <boxGeometry args={[0.42, 0.24, 0.85]} />
        <meshStandardMaterial roughness={0.35} />
      </instancedMesh>
      <instancedMesh ref={cabin} args={[undefined, undefined, COUNT]}>
        <boxGeometry args={[0.36, 0.2, 0.45]} />
        <meshStandardMaterial color="#dbeafe" roughness={0.1} metalness={0.3} />
      </instancedMesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Enseignes des projets sur les toits                                 */
/* ------------------------------------------------------------------ */

const SIGN_COLORS = ['#2563eb', '#0891b2', '#7c3aed', '#db2777', '#ea580c', '#16a34a', '#ca8a04', '#dc2626'];

function hashColor(name: string) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return SIGN_COLORS[h % SIGN_COLORS.length];
}

const roofHeight = (lot: Lot) => lot.floors * FLOOR_H + 0.05;

// Projection isométrique de la caméra (vue depuis +x +z, élévation ≈ 29,5°)
const COS_EL = 0.87;
const SIN_EL = 0.493;
/** Position à l'écran (unités monde) d'un point : horizontale et verticale. */
export const screenOf = (x: number, y: number, z: number) => ({
  h: (x - z) / Math.SQRT2,
  v: y * COS_EL - ((x + z) / Math.SQRT2) * SIN_EL,
});

/** Un immeuble par projet : les plus proches de la tour à l'écran, hors de la zone qu'elle cache, rangés en tournant. */
function assignSigns(lots: Lot[], count: number) {
  return lots
    .filter((l) => l.kind === 'office' || l.kind === 'glass' || l.kind === 'campus')
    .filter((l) => !(l.x + l.z < 0 && Math.abs(l.x - l.z) < 12))
    .map((l) => ({ l, d: Math.hypot(screenOf(l.x, 0, l.z).h, screenOf(l.x, 0, l.z).v) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, count)
    .map(({ l }) => l)
    .sort((a, b) => Math.atan2(a.z, a.x) - Math.atan2(b.z, b.x));
}

/** Emprise à l'écran des enseignes (pour le cadrage d'ouverture). */
export function signBounds(count: number) {
  const signs = assignSigns(planLots(), count);
  let hMax = 0, vMin = Infinity, vMax = -Infinity;
  for (const l of signs) {
    const top = roofHeight(l) + 2.4;
    const a = screenOf(l.x, top, l.z);
    const b = screenOf(l.x, 0, l.z);
    hMax = Math.max(hMax, Math.abs(a.h) + 2.3);
    vMax = Math.max(vMax, a.v);
    vMin = Math.min(vMin, b.v);
  }
  return { hMax, vMin, vMax };
}

interface SignProps {
  lot: Lot;
  floor: Floor;
  hovered: boolean;
  onHover: (h: boolean) => void;
  onEnter: () => void;
}

/** Panneau blanc sur deux pieds, tourné vers la caméra : nom du projet et activité. */
function RoofSign({ lot, floor, hovered, onHover, onEnter }: SignProps) {
  const accent = hashColor(floor.name);
  const working = floor.agents.filter((a) => a.status === 'working' || a.status === 'waiting').length;
  const present = floor.agents.filter((a) => a.status !== 'away').length;
  const tex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 380;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, 28, c.height);
    ctx.fillStyle = '#0f172a';
    ctx.textBaseline = 'alphabetic';
    let size = 130;
    ctx.font = `700 ${size}px system-ui, -apple-system, sans-serif`;
    while (ctx.measureText(floor.name).width > 900 && size > 40) {
      size -= 4;
      ctx.font = `700 ${size}px system-ui, -apple-system, sans-serif`;
    }
    ctx.fillText(floor.name, 70, 185);
    // Ligne d'activité
    ctx.font = '600 76px system-ui, -apple-system, sans-serif';
    const dot = working ? STATUS_COLOR.working : present ? STATUS_COLOR.idle : '#cbd5e1';
    ctx.fillStyle = dot;
    ctx.beginPath();
    ctx.arc(96, 292, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#64748b';
    const hb = floor.homebox;
    const parts = [working ? `${working} au travail` : present ? `${present} en pause` : 'calme'];
    if (hb && hb.status !== 'active') parts.unshift(PROJECT_STATUS_LABEL[hb.status].toLowerCase());
    if (hb?.up) parts.push('en ligne');
    const label = parts.join(' · ');
    let small = 76;
    while (ctx.measureText(label).width > 860 && small > 36) {
      small -= 4;
      ctx.font = `600 ${small}px system-ui, -apple-system, sans-serif`;
    }
    ctx.fillText(label, 140, 318);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }, [floor.name, floor.homebox, accent, working, present]);
  useEffect(() => () => tex.dispose(), [tex]);

  const y = roofHeight(lot);
  const w = 3;
  const h = w * 0.37;
  return (
    <group
      position={[lot.x, y, lot.z]}
      rotation-y={Math.PI / 4}
      scale={hovered ? SIGN_SCALE + 0.1 : SIGN_SCALE}
      onPointerOver={(e) => { e.stopPropagation(); onHover(true); document.body.style.cursor = 'pointer'; }}
      onPointerOut={() => { onHover(false); document.body.style.cursor = ''; }}
      onClick={(e) => { e.stopPropagation(); onEnter(); }}
    >
      {[-w * 0.32, w * 0.32].map((x) => (
        <mesh key={x} position={[x, 0.3, -0.05]} castShadow>
          <boxGeometry args={[0.06, 0.6, 0.06]} />
          <meshStandardMaterial color="#94a3b8" metalness={0.5} roughness={0.4} />
        </mesh>
      ))}
      <mesh position-y={0.6 + h / 2} castShadow>
        <boxGeometry args={[w + 0.08, h + 0.08, 0.06]} />
        <meshStandardMaterial color={hovered ? accent : '#e2e8f0'} />
      </mesh>
      <mesh position={[0, 0.6 + h / 2, 0.032]}>
        <planeGeometry args={[w, h]} />
        <meshBasicMaterial map={tex} toneMapped={false} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Étiquettes lisibles sur mobile                                      */
/* ------------------------------------------------------------------ */

const SIGN_SCALE = 1.4;
const SIGN_TOP = (0.6 + 3 * 0.37 + 0.15) * SIGN_SCALE; // haut de l'enseigne au-dessus du toit

interface LabelItem { key: string; name: string; anchor: THREE.Vector3; accent: string; dot: string; working: number; inactive: boolean; onEnter: () => void }

/**
 * Une seule couche HTML au-dessus du canvas : chaque étiquette est projetée à l'écran à chaque image,
 * puis décalée vers le bas si elle chevauche une étiquette déjà placée.
 */
function MobileSignLabels({ items }: { items: LabelItem[] }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const { camera, size } = useThree();
  const v = useMemo(() => new THREE.Vector3(), []);
  const last = useRef<string>('');

  useFrame(() => {
    const boxes: { x: number; y: number; w: number; h: number; i: number }[] = [];
    items.forEach((it, i) => {
      const el = refs.current[i];
      if (!el) return;
      v.copy(it.anchor).project(camera);
      const w = el.offsetWidth, h = el.offsetHeight;
      const x = ((v.x + 1) / 2) * size.width - w / 2;
      // Toujours dans l'écran, avec une marge de 6 px
      boxes.push({ x: Math.min(Math.max(x, 6), size.width - w - 6), y: ((1 - v.y) / 2) * size.height - h, w, h, i });
    });
    // Placement glouton, de haut en bas : on descend une étiquette tant qu'elle touche une étiquette placée.
    boxes.sort((a, b) => a.y - b.y);
    const placed: typeof boxes = [];
    for (const b of boxes) {
      let moved = true;
      for (let guard = 0; moved && guard < 12; guard++) {
        moved = false;
        for (const p of placed) {
          if (b.x < p.x + p.w + 2 && b.x + b.w + 2 > p.x && b.y < p.y + p.h + 2 && b.y + b.h + 2 > p.y) {
            b.y = p.y + p.h + 2;
            moved = true;
          }
        }
      }
      placed.push(b);
    }
    const sig = placed.map((b) => `${Math.round(b.x)},${Math.round(b.y)}`).join(';');
    if (sig === last.current) return; // rien n'a bougé : pas d'écriture dans le DOM
    last.current = sig;
    for (const b of placed) {
      const el = refs.current[b.i];
      if (el) el.style.transform = `translate(${Math.round(b.x)}px, ${Math.round(b.y)}px)`;
    }
  });

  return (
    <Html fullscreen zIndexRange={[12, 0]} style={{ pointerEvents: 'none' }}>
      {items.map((it, i) => (
        <button
          key={it.key}
          ref={(el) => { refs.current[i] = el; }}
          type="button"
          className={`sign-chip${it.inactive ? ' is-inactive' : ''}`}
          style={{ borderLeftColor: it.accent }}
          onClick={it.onEnter}
        >
          <i style={{ background: it.dot }} />
          <span>{it.name}</span>
          {it.working > 0 && <b>{it.working}</b>}
        </button>
      ))}
    </Html>
  );
}

interface CityProps {
  /** Étages-projets (hors Hall), avec leur index dans la tour. */
  projects: { floor: Floor; index: number }[];
  hovered: number | null;
  onHover: (index: number | null) => void;
  onEnter: (index: number) => void;
}

export function City({ projects, hovered, onHover, onEnter }: CityProps) {
  const lots = useMemo(planLots, []);
  const signLots = useMemo(() => assignSigns(lots, projects.length), [lots, projects.length]);
  const mobile = useThree((st) => st.size.width <= MOBILE_MAX);
  return (
    <group>
      <Roads />
      {lots.map((lot, i) => <LotView key={`${lot.x},${lot.z}`} lot={lot} i={i} />)}
      {signLots.map((lot, k) => {
        const p = projects[k];
        if (!p) return null;
        return (
          <RoofSign
            key={p.floor.id}
            lot={lot}
            floor={p.floor}
            hovered={hovered === p.index}
            onHover={(h) => { if (h) onHover(p.index); else if (hovered === p.index) onHover(null); }}
            onEnter={() => onEnter(p.index)}
          />
        );
      })}
      {mobile && (
        <MobileSignLabels
          items={signLots.flatMap((lot, k) => {
            const p = projects[k];
            if (!p) return [];
            const working = p.floor.agents.filter((a) => a.status === 'working' || a.status === 'waiting').length;
            const present = p.floor.agents.filter((a) => a.status !== 'away').length;
            return [{
              key: p.floor.id,
              name: p.floor.name,
              anchor: new THREE.Vector3(lot.x, roofHeight(lot) + SIGN_TOP, lot.z),
              accent: hashColor(p.floor.name),
              dot: working ? STATUS_COLOR.working : present ? STATUS_COLOR.idle : '#cbd5e1',
              working,
              inactive: Boolean(p.floor.homebox && p.floor.homebox.status !== 'active'),
              onEnter: () => onEnter(p.index),
            }];
          })}
        />
      )}
      <Traffic />
    </group>
  );
}
