import { floorTitle } from '../types';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html, RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import { IsoRig } from './IsoRig';
import type { Agent, AgentStatus, Floor } from '../types';
import { STATUS_COLOR, formatMonth, formatUsd, isFloorLit } from '../types';
import { makeCodeTexture, makeHillsTexture } from '../lib/textures';

const DESK_DX = 3;
const DESK_DZ = 3.2;
/** Chaque étage compte toujours 4 bureaux (2 × 2) : 4 agents au plus. */
const DESKS = 4;
const COLS = 2;
const WALL_H = 2.8;
/** Aile (autre projet de l'étage) : 2 × 2 bureaux derrière une cloison vitrée, à droite. */
const WING_COLS = 2;
const WING_DESKS = 4;
const WING_GAP = 1.6; // passage de part et d'autre de la cloison
const ROOM_CAM: [number, number, number] = [14, 14, 14];

// Palette claire, façon campus tech
const WHITE = '#26394b';
const OAK = '#624b38';
const FLOOR = '#101c2a';
const WALL = '#182a3b';
const GREY = '#50677b';

interface Props {
  floor: Floor;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  /** Clic sur le tableau mural : historique des coûts de l'étage. */
  onOpenCost?: () => void;
}

export function FloorScene({ floor, selectedId, onSelect, onOpenCost }: Props) {
  const lit = isFloorLit(floor);
  const desks = DESKS;
  const rows = Math.ceil(desks / COLS);
  const mainW = COLS * DESK_DX + 2.5;
  const roomD = rows * DESK_DZ + 3;
  const wing = floor.wings?.[0] ?? null;
  const wingW = wing ? WING_COLS * DESK_DX + WING_GAP : 0;
  const roomW = mainW + wingW;
  /** La pièce principale reste centrée en 0 : l'aile prolonge la pièce vers +x. */
  const cx = wingW / 2;
  const sepX = mainW / 2 - 0.4;
  const mainAgents = wing ? floor.agents.filter((a) => a.wing !== wing.name) : floor.agents;
  const wingAgents = wing ? floor.agents.filter((a) => a.wing === wing.name) : [];
  const wingSlots = useMemo(
    () =>
      Array.from({ length: wing ? WING_DESKS : 0 }, (_, i) => {
        const c = i % WING_COLS;
        const r = Math.floor(i / WING_COLS);
        return [sepX + WING_GAP / 2 + (c + 0.5) * DESK_DX, 0, (r - (rows - 1) / 2) * DESK_DZ + 0.8] as [number, number, number];
      }),
    [wing, sepX, rows],
  );

  const slots = useMemo(
    () =>
      Array.from({ length: desks }, (_, i) => {
        const c = i % COLS;
        const r = Math.floor(i / COLS);
        return [(c - (COLS - 1) / 2) * DESK_DX, 0, (r - (rows - 1) / 2) * DESK_DZ + 0.8] as [number, number, number];
      }),
    [desks, rows],
  );

  return (
    <>
      <IsoRig
        center={[cx, 0.6, 0]}
        offset={ROOM_CAM}
        // En-tête de l'étage (nom, statut, boutons d'action) : la pièce est cadrée en dessous.
        topInset={{ desktop: 215, mobile: 235 }}
        fit={(w, h) => Math.min(w / ((roomW + roomD) * 0.78), h / ((roomW + roomD) * 0.5 + 3.5))}
        minZoom={15}
        maxZoom={200}
        minPolar={Math.PI / 5}
        maxPolar={Math.PI / 2.4}
      />
      {/* Projet actif : lumières allumées ; en pause : pièce dans la pénombre, seul le jour de la baie éclaire */}
      <hemisphereLight args={lit ? ['#8bc5dc', '#101a28', 0.82] : ['#58728a', '#080f18', 0.28]} />
      <directionalLight
        position={[6, 12, 9]}
        intensity={lit ? 1.05 : 0.22}
        color={lit ? '#9bcde0' : '#6b8296'}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0005}
        shadow-camera-left={-14}
        shadow-camera-right={14}
        shadow-camera-top={14}
        shadow-camera-bottom={-14}
      />
      <group position-x={cx}>
        <Room w={roomW} d={roomD} floor={floor} onOpenCost={onOpenCost} />
      </group>
      {wing && <WingPartition x={sepX} d={roomD} right={cx + roomW / 2} name={wing.name} count={wingAgents.filter((a) => a.status !== 'away').length} />}
      {/* Clic dans le vide : on ferme la fiche de l'agent */}
      <mesh rotation-x={-Math.PI / 2} position={[cx, 0.001, 0]} onClick={() => onSelect(null)} visible={false}>
        <planeGeometry args={[roomW, roomD]} />
      </mesh>
      {slots.map((pos, i) => (
        <Workstation
          key={mainAgents[i]?.id ?? `empty-${i}`}
          position={pos}
          agent={mainAgents[i] ?? null}
          selected={mainAgents[i]?.id === selectedId}
          onSelect={onSelect}
        />
      ))}
      {wingSlots.map((pos, i) => (
        <Workstation
          key={wingAgents[i]?.id ?? `wing-empty-${i}`}
          position={pos}
          agent={wingAgents[i] ?? null}
          selected={wingAgents[i]?.id === selectedId}
          onSelect={onSelect}
        />
      ))}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* La pièce                                                            */
/* ------------------------------------------------------------------ */

function Room({ w, d, floor, onOpenCost }: { w: number; d: number; floor: Floor; onOpenCost?: () => void }) {
  const hills = useMemo(() => makeHillsTexture(floor.name.length * 13 + 7), [floor.name]);
  useEffect(() => () => hills.dispose(), [hills]);
  const active = floor.agents.filter((a) => a.status !== 'away').length;

  return (
    <group>
      {/* Parquet clair et tapis gris */}
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[w, d]} />
        <meshStandardMaterial color={FLOOR} roughness={0.7} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.004} receiveShadow>
        <planeGeometry args={[w - 1.6, d - 1.8]} />
        <meshStandardMaterial color="#1a2a3b" roughness={1} />
      </mesh>

      {/* Mur du fond (-z) : grande baie sur les collines */}
      <mesh position={[0, WALL_H / 2, -d / 2]} receiveShadow>
        <boxGeometry args={[w, WALL_H, 0.12]} />
        <meshStandardMaterial color={WALL} />
      </mesh>
      <mesh position={[0, 1.5, -d / 2 + 0.065]}>
        <planeGeometry args={[w - 0.8, 2.1]} />
        <meshBasicMaterial map={hills} />
      </mesh>
      {Array.from({ length: 5 }, (_, i) => (
        <mesh key={i} position={[(-0.5 + i / 4) * (w - 0.8), 1.5, -d / 2 + 0.09]}>
          <boxGeometry args={[0.04, 2.1, 0.03]} />
          <meshStandardMaterial color={WHITE} />
        </mesh>
      ))}

      {/* Mur de gauche (-x) : écran mural au nom du projet */}
      <mesh position={[-w / 2, WALL_H / 2, 0]} receiveShadow>
        <boxGeometry args={[0.12, WALL_H, d]} />
        <meshStandardMaterial color={WALL} />
      </mesh>
      <WallScreen position={[-w / 2 + 0.08, 1.6, 0]} floor={floor} active={active} onOpen={onOpenCost} />

      <Plant position={[-w / 2 + 0.6, 0, -d / 2 + 0.6]} tall />
      <Plant position={[w / 2 - 0.6, 0, -d / 2 + 0.6]} />
      <CoffeeBar position={[-w / 2 + 0.45, 0, d / 2 - 1.1]} />
    </group>
  );
}

/**
 * Séparation de l'aile : sol bleuté, cloison vitrée basse (avec un passage côté entrée)
 * et un panneau au nom du projet installé derrière.
 */
function WingPartition({ x, d, right, name, count }: { x: number; d: number; right: number; name: string; count: number }) {
  const len = d - 2.2; // la cloison s'arrête avant l'avant de la pièce : on peut passer
  const z0 = -d / 2 + len / 2;
  const tex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(0, 0, 18, c.height);
    let size = 96;
    ctx.font = `700 ${size}px system-ui, -apple-system, sans-serif`;
    while (ctx.measureText(name).width > 900 && size > 36) {
      size -= 4;
      ctx.font = `700 ${size}px system-ui, -apple-system, sans-serif`;
    }
    ctx.fillStyle = '#ffffff';
    ctx.textBaseline = 'middle';
    ctx.fillText(name, 60, 110);
    ctx.font = '500 40px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(`${count} agent${count > 1 ? 's' : ''} présent${count > 1 ? 's' : ''}`, 60, 200);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }, [name, count]);
  useEffect(() => () => tex.dispose(), [tex]);
  const floorW = right - x - 0.8;
  const posts = Math.max(2, Math.round(len / 1.6) + 1);
  return (
    <group>
      {/* Sol de l'aile : tapis bleuté, distinct de celui de l'étage */}
      <mesh rotation-x={-Math.PI / 2} position={[x + 0.4 + floorW / 2, 0.006, 0]} receiveShadow>
        <planeGeometry args={[floorW, d - 1.8]} />
        <meshStandardMaterial color="#102b40" roughness={1} />
      </mesh>
      {/* Cloison : socle en chêne, vitre dépolie, montants blancs */}
      <mesh position={[x, 0.08, z0]} castShadow receiveShadow>
        <boxGeometry args={[0.16, 0.16, len]} />
        <meshStandardMaterial color={OAK} roughness={0.6} />
      </mesh>
      <mesh position={[x, 0.16 + 0.6, z0]}>
        <boxGeometry args={[0.04, 1.2, len]} />
        <meshPhysicalMaterial color="#e0f2fe" transparent opacity={0.35} roughness={0.15} metalness={0} />
      </mesh>
      {Array.from({ length: posts }, (_, i) => (
        <mesh key={i} position={[x, 0.76, -d / 2 + (i / (posts - 1)) * len]} castShadow>
          <boxGeometry args={[0.07, 1.36, 0.07]} />
          <meshStandardMaterial color={WHITE} />
        </mesh>
      ))}
      <mesh position={[x, 1.38, z0]}>
        <boxGeometry args={[0.09, 0.05, len]} />
        <meshStandardMaterial color={WHITE} />
      </mesh>
      {/* Panneau au nom du projet, au bout de la cloison, face à l'entrée */}
      <group position={[x, 0, -d / 2 + len + 0.05]} rotation-y={Math.PI / 4} scale={1.7}>
        <mesh position-y={0.8}>
          <boxGeometry args={[0.06, 1.6, 0.06]} />
          <meshStandardMaterial color="#1f2937" />
        </mesh>
        <mesh position={[0.9, 1.75, 0]} castShadow>
          <boxGeometry args={[2, 0.5, 0.05]} />
          <meshStandardMaterial color="#1f2937" />
        </mesh>
        <mesh position={[0.9, 1.75, 0.03]}>
          <planeGeometry args={[1.94, 0.44]} />
          <meshBasicMaterial map={tex} />
        </mesh>
      </group>
    </group>
  );
}

/** Écran mural : nom du projet, branche et présence, en typographie sobre. */
function WallScreen({ position, floor, active, onOpen }: { position: [number, number, number]; floor: Floor; active: number; onOpen?: () => void }) {
  const [hover, setHover] = useState(false);
  const monthCost = floor.cost?.month ?? null;
  const tex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 480;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = '#0f172a';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    let size = 120;
    ctx.font = `700 ${size}px system-ui, -apple-system, sans-serif`;
    while (ctx.measureText(floorTitle(floor)).width > 900 && size > 40) {
      size -= 4;
      ctx.font = `700 ${size}px system-ui, -apple-system, sans-serif`;
    }
    ctx.fillText(floorTitle(floor), 64, 190);
    ctx.font = '500 44px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#64748b';
    const sub = [floor.branch ? `branche ${floor.branch}` : null, `${active} agent${active > 1 ? 's' : ''} présent${active > 1 ? 's' : ''}`]
      .filter(Boolean)
      .join('  ·  ');
    ctx.fillText(sub, 64, 265);
    ctx.fillStyle = '#2563eb';
    ctx.fillRect(64, 295, 120, 8);
    // Coût du mois en cours (remis à zéro le 1er de chaque mois)
    if (monthCost !== null) {
      ctx.fillStyle = '#64748b';
      ctx.font = '500 36px system-ui, -apple-system, sans-serif';
      ctx.fillText(`Coût de ${formatMonth(floor.cost!.currentMonth)}`, 64, 370);
      ctx.fillStyle = '#0f172a';
      ctx.font = '700 64px system-ui, -apple-system, sans-serif';
      ctx.fillText(formatUsd(monthCost), 64, 440);
      ctx.fillStyle = '#2563eb';
      ctx.font = '600 28px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('Historique ›', 960, 440);
      ctx.textAlign = 'left';
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }, [floor.name, floor.branch, active, monthCost, floor.cost]);
  useEffect(() => () => tex.dispose(), [tex]);
  return (
    <group
      position={position}
      rotation-y={Math.PI / 2}
      scale={hover ? 1.04 : 1}
      onPointerOver={(e) => { if (!onOpen) return; e.stopPropagation(); setHover(true); document.body.style.cursor = 'pointer'; }}
      onPointerOut={() => { setHover(false); document.body.style.cursor = ''; }}
      onClick={(e) => { if (!onOpen) return; e.stopPropagation(); onOpen(); }}
    >
      <RoundedBox args={[3.3, 1.6, 0.06]} radius={0.03} castShadow>
        <meshStandardMaterial color={hover ? '#2563eb' : '#1f2937'} />
      </RoundedBox>
      <mesh position-z={0.035}>
        <planeGeometry args={[3.18, 1.48]} />
        <meshBasicMaterial map={tex} />
      </mesh>
    </group>
  );
}

export function Plant({ position, tall = false }: { position: [number, number, number]; tall?: boolean }) {
  const h = tall ? 1.5 : 1;
  return (
    <group position={position}>
      <mesh position-y={0.25} castShadow>
        <cylinderGeometry args={[0.26, 0.22, 0.5, 24]} />
        <meshStandardMaterial color={WHITE} />
      </mesh>
      <mesh position-y={0.5 + h / 2 - 0.15}>
        <cylinderGeometry args={[0.02, 0.025, h - 0.3, 6]} />
        <meshStandardMaterial color="#7c6a55" />
      </mesh>
      {[0, 1, 2, 3, 4].map((i) => (
        <mesh key={i} position={[Math.cos(i * 1.3) * 0.18, 0.55 + h * (0.45 + (i % 3) * 0.18), Math.sin(i * 1.3) * 0.18]} castShadow>
          <sphereGeometry args={[0.22 + (i % 2) * 0.06, 16, 12]} />
          <meshStandardMaterial color={i % 2 ? '#5f9e63' : '#70b374'} roughness={0.9} />
        </mesh>
      ))}
    </group>
  );
}

/** Coin café : comptoir en chêne, machine à expresso, tasses. */
function CoffeeBar({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.45, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.6, 0.9, 1.4]} />
        <meshStandardMaterial color={WHITE} />
      </mesh>
      <mesh position={[0, 0.92, 0]} castShadow>
        <boxGeometry args={[0.66, 0.05, 1.46]} />
        <meshStandardMaterial color={OAK} roughness={0.6} />
      </mesh>
      <mesh position={[0, 1.15, -0.35]} castShadow>
        <boxGeometry args={[0.35, 0.4, 0.35]} />
        <meshStandardMaterial color="#9ca3af" metalness={0.6} roughness={0.3} />
      </mesh>
      {[0.15, 0.35].map((z) => (
        <mesh key={z} position={[0.05, 1, z]}>
          <cylinderGeometry args={[0.05, 0.04, 0.1, 12]} />
          <meshStandardMaterial color="#ffffff" />
        </mesh>
      ))}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Les postes de travail                                               */
/* ------------------------------------------------------------------ */

interface WorkstationProps {
  position: [number, number, number];
  agent: Agent | null;
  selected: boolean;
  onSelect: (id: string | null) => void;
  /** Personnage décoratif (réceptionniste) : ni bulle ni clic. */
  decor?: boolean;
}

/** Un poste : bureau blanc au plateau en chêne, écran fin, siège, et l'agent s'il est là. */
export function Workstation({ position, agent, selected, onSelect, decor = false }: WorkstationProps) {
  const status: AgentStatus = agent?.status ?? 'away';
  // À son bureau seulement quand il travaille (ou attend une réponse) : en pause, il est en salle de repos.
  const present = Boolean(agent) && (status === 'working' || status === 'waiting');

  return (
    <group
      position={position}
      onClick={(e) => { if (agent && !decor) { e.stopPropagation(); onSelect(agent.id); } }}
      onPointerOver={() => { if (agent && !decor) document.body.style.cursor = 'pointer'; }}
      onPointerOut={() => { document.body.style.cursor = ''; }}
    >
      {/* Plateau en chêne (l'agent est assis côté +z et regarde vers le fond -z) */}
      <RoundedBox args={[1.8, 0.05, 0.85]} radius={0.02} position-y={0.74} castShadow receiveShadow>
        <meshStandardMaterial color={OAK} roughness={0.55} />
      </RoundedBox>
      {/* Pieds blancs en cadre */}
      {[-0.82, 0.82].map((x) => (
        <mesh key={x} position={[x, 0.36, 0]} castShadow>
          <boxGeometry args={[0.04, 0.72, 0.7]} />
          <meshStandardMaterial color={WHITE} />
        </mesh>
      ))}
      {/* Témoin discret de l'état, sur la tranche du plateau */}
      {agent && (
        <mesh position={[0.7, 0.74, 0.43]}>
          <boxGeometry args={[0.18, 0.02, 0.01]} />
          <meshBasicMaterial color={STATUS_COLOR[status]} />
        </mesh>
      )}

      <Monitor status={status} />

      {/* Clavier et souris */}
      <mesh position={[0, 0.775, 0.12]} castShadow>
        <boxGeometry args={[0.55, 0.015, 0.16]} />
        <meshStandardMaterial color="#e5e7eb" />
      </mesh>
      <mesh position={[0.42, 0.775, 0.14]}>
        <boxGeometry args={[0.07, 0.02, 0.11]} />
        <meshStandardMaterial color="#e5e7eb" />
      </mesh>
      {status === 'idle' && <Mug />}
      {status !== 'away' && <Notebook />}
      <Chair pushedOut={!present} color={agent?.color ?? GREY} />
      {present && agent && <Person agent={agent} />}

      {selected && <SelectionRing color={agent?.color ?? '#2563eb'} />}
      {/* Pas de bulle pour un agent en pause : il est en salle de repos, son écran reste allumé. */}
      {agent && !decor && status !== 'idle' && (
        <Html position={[0, 2.25, 0.7]} center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
          <div className={`bubble bubble--${status}${selected ? ' is-selected' : ''}`}>
            <span className="bubble__dot" style={{ background: STATUS_COLOR[status] }} />
            <span className="bubble__activity">{agent.activity}</span>
          </div>
        </Html>
      )}
    </group>
  );
}

/** Écran fin sur pied alu. Code qui défile au travail, allumé (code figé) en pause, noir si absent. */
function Monitor({ status }: { status: AgentStatus }) {
  const tex = useMemo(() => makeCodeTexture(), []);
  useEffect(() => () => tex.dispose(), [tex]);
  useFrame((_, dt) => { if (status === 'working') tex.offset.y -= dt * 0.12; });
  // En pause, l'agent est en salle de repos mais son poste reste allumé (le code ne défile plus).
  const on = status !== 'away';
  return (
    <group position={[0, 0, -0.22]}>
      {/* Pied */}
      <mesh position={[0, 0.775, 0]}>
        <boxGeometry args={[0.28, 0.012, 0.2]} />
        <meshStandardMaterial color="#d1d5db" metalness={0.5} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.92, -0.04]} rotation-x={-0.12}>
        <boxGeometry args={[0.06, 0.3, 0.02]} />
        <meshStandardMaterial color="#d1d5db" metalness={0.5} roughness={0.3} />
      </mesh>
      {/* Dalle */}
      <RoundedBox args={[1, 0.6, 0.03]} radius={0.012} position-y={1.25} castShadow>
        <meshStandardMaterial color="#e5e7eb" metalness={0.3} roughness={0.4} />
      </RoundedBox>
      <mesh position={[0, 1.255, 0.017]}>
        <planeGeometry args={[0.94, 0.54]} />
        {on ? (
          <meshBasicMaterial map={tex} />
        ) : (
          <meshStandardMaterial color="#111827" roughness={0.2} />
        )}
      </mesh>
      {status === 'waiting' && (
        <mesh position={[0, 1.255, 0.018]}>
          <ringGeometry args={[0.07, 0.1, 24]} />
          <meshBasicMaterial color="#f59e0b" />
        </mesh>
      )}
    </group>
  );
}

function SelectionRing({ color }: { color: string }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    const s = 1 + Math.sin(clock.elapsedTime * 3) * 0.03;
    ref.current.scale.set(s, s, 1);
  });
  return (
    <mesh ref={ref} rotation-x={-Math.PI / 2} position={[0, 0.012, 0.5]}>
      <ringGeometry args={[1.1, 1.17, 48]} />
      <meshBasicMaterial color={color} transparent opacity={0.85} />
    </mesh>
  );
}

function Mug() {
  return (
    <mesh position={[0.62, 0.83, 0.18]} castShadow>
      <cylinderGeometry args={[0.06, 0.05, 0.13, 16]} />
      <meshStandardMaterial color="#ffffff" />
    </mesh>
  );
}

function Notebook() {
  return (
    <mesh position={[-0.6, 0.775, 0.12]} rotation-y={0.25}>
      <boxGeometry args={[0.24, 0.02, 0.32]} />
      <meshStandardMaterial color="#334155" />
    </mesh>
  );
}

function Chair({ pushedOut, color }: { pushedOut: boolean; color: string }) {
  return (
    <group position={[pushedOut ? 0.5 : 0, 0, pushedOut ? 1.2 : 0.85]} rotation-y={pushedOut ? 0.6 : 0}>
      <mesh position-y={0.25}>
        <cylinderGeometry args={[0.03, 0.04, 0.4, 12]} />
        <meshStandardMaterial color="#d1d5db" metalness={0.5} roughness={0.3} />
      </mesh>
      <mesh position-y={0.04} castShadow>
        <cylinderGeometry args={[0.3, 0.3, 0.03, 5]} />
        <meshStandardMaterial color="#d1d5db" metalness={0.5} roughness={0.3} />
      </mesh>
      <RoundedBox args={[0.55, 0.08, 0.5]} radius={0.03} position-y={0.47} castShadow>
        <meshStandardMaterial color={color} roughness={0.8} />
      </RoundedBox>
      <RoundedBox args={[0.55, 0.7, 0.06]} radius={0.03} position={[0, 0.86, 0.24]} castShadow>
        <meshStandardMaterial color="#f1f5f9" roughness={0.8} />
      </RoundedBox>
    </group>
  );
}

const SKIN = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac'];
const HAIR = ['#1f2937', '#78350f', '#a16207', '#111827', '#9ca3af'];

/** L'agent assis : il tape quand il travaille, lève la main quand il t'attend, s'adosse en pause. */
export function Person({ agent }: { agent: Agent }) {
  const body = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const armL = useRef<THREE.Group>(null);
  const armR = useRef<THREE.Group>(null);
  const h = parseInt(agent.id.replace(/[^0-9a-f]/gi, '').slice(0, 6) || '0', 16);
  const skin = SKIN[h % SKIN.length];
  const hair = HAIR[(h >>> 4) % HAIR.length];
  const phase = useMemo(() => Math.random() * 10, []);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime + phase;
    if (!body.current || !head.current || !armL.current || !armR.current) return;
    if (agent.status === 'working') {
      body.current.rotation.x = -0.08;
      head.current.position.y = 1.42 + Math.sin(t * 2) * 0.015;
      head.current.rotation.y = Math.sin(t * 0.7) * 0.15;
      armL.current.rotation.x = 1.2 + Math.sin(t * 18) * 0.12;
      armR.current.rotation.x = 1.2 + Math.cos(t * 16) * 0.12;
      armR.current.rotation.z = 0;
    } else if (agent.status === 'waiting') {
      body.current.rotation.x = 0;
      head.current.rotation.y = Math.sin(t * 1.5) * 0.3;
      armL.current.rotation.x = 1.1;
      armR.current.rotation.x = 2.9 + Math.sin(t * 6) * 0.15; // main levée
      armR.current.rotation.z = -0.2;
    } else {
      body.current.rotation.x = 0.18 + Math.sin(t * 0.8) * 0.02; // adossé
      head.current.position.y = 1.42;
      head.current.rotation.y = Math.sin(t * 0.3) * 0.5;
      armL.current.rotation.x = 0.3;
      armR.current.rotation.x = 0.3;
      armR.current.rotation.z = 0;
    }
  });

  return (
    <group position={[0, 0, 0.85]}>
      <group ref={body}>
        {/* Sweat à la couleur de l'agent */}
        <mesh position-y={0.9} castShadow>
          <capsuleGeometry args={[0.2, 0.35, 4, 16]} />
          <meshStandardMaterial color={agent.color} roughness={0.85} />
        </mesh>
        <group ref={head} position-y={1.42}>
          <mesh castShadow>
            <sphereGeometry args={[0.17, 24, 16]} />
            <meshStandardMaterial color={skin} roughness={0.7} />
          </mesh>
          {/* Cheveux : calotte vers l'arrière (côté caméra) */}
          <mesh position={[0, 0.04, 0.02]} rotation-x={-0.4}>
            <sphereGeometry args={[0.175, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshStandardMaterial color={hair} roughness={0.9} />
          </mesh>
          {/* Casque audio quand il travaille */}
          {agent.status === 'working' && (
            <mesh position-y={0.02} rotation-z={Math.PI / 2}>
              <torusGeometry args={[0.19, 0.022, 8, 24, Math.PI]} />
              <meshStandardMaterial color="#f8fafc" roughness={0.4} />
            </mesh>
          )}
        </group>
        {([['L', -0.25, armL], ['R', 0.25, armR]] as const).map(([k, x, ref]) => (
          <group key={k} ref={ref} position={[x, 1.1, 0]}>
            <mesh position-y={-0.2} castShadow>
              <capsuleGeometry args={[0.06, 0.3, 4, 8]} />
              <meshStandardMaterial color={agent.color} roughness={0.85} />
            </mesh>
            <mesh position-y={-0.4}>
              <sphereGeometry args={[0.05, 12, 8]} />
              <meshStandardMaterial color={skin} />
            </mesh>
          </group>
        ))}
      </group>
      {/* Jambes (jean) */}
      {[-0.1, 0.1].map((x) => (
        <mesh key={x} position={[x, 0.55, -0.2]} rotation-x={Math.PI / 2} castShadow>
          <capsuleGeometry args={[0.07, 0.3, 4, 8]} />
          <meshStandardMaterial color="#475569" roughness={0.9} />
        </mesh>
      ))}
    </group>
  );
}
