import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html, RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import { IsoRig } from './IsoRig';
import type { Agent, AgentStatus, Floor, ServerHealth } from '../types';
import { HEALTH_COLOR, HEALTH_LABEL, STATUS_COLOR } from '../types';
import { makeCodeTexture, makeHillsTexture } from '../lib/textures';

const DESK_DX = 3;
const DESK_DZ = 3.2;
const MIN_DESKS = 4;
const WALL_H = 2.8;
const ROOM_CAM: [number, number, number] = [14, 14, 14];

// Palette claire, façon campus tech
const WHITE = '#f8fafc';
const OAK = '#d9b98f';
const FLOOR = '#e8dcc8';
const WALL = '#f1f5f9';
const GREY = '#cbd5e1';

interface Props {
  floor: Floor;
  /** Santé du serveur, affichée au Hall. */
  health: ServerHealth | null;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}

export function FloorScene({ floor, health, selectedId, onSelect }: Props) {
  const n = floor.agents.length;
  const COLS = n <= 4 ? 2 : n <= 9 ? 3 : 4;
  const desks = Math.max(MIN_DESKS, Math.ceil(n / COLS) * COLS);
  const rows = Math.ceil(desks / COLS);
  const roomW = COLS * DESK_DX + 2.5;
  const roomD = rows * DESK_DZ + 3;

  const slots = useMemo(
    () =>
      Array.from({ length: desks }, (_, i) => {
        const c = i % COLS;
        const r = Math.floor(i / COLS);
        return [(c - (COLS - 1) / 2) * DESK_DX, 0, (r - (rows - 1) / 2) * DESK_DZ + 0.8] as [number, number, number];
      }),
    [desks, rows, COLS],
  );

  return (
    <>
      <IsoRig
        center={[0, 0.6, 0]}
        offset={ROOM_CAM}
        fit={(w, h) => Math.min(w / ((roomW + roomD) * 0.78), h / ((roomW + roomD) * 0.5 + 3.5))}
        minZoom={15}
        maxZoom={200}
        minPolar={Math.PI / 5}
        maxPolar={Math.PI / 2.4}
      />
      <hemisphereLight args={['#ffffff', '#d6cfc2', 1.5]} />
      <directionalLight
        position={[6, 12, 9]}
        intensity={1.8}
        color="#fff8ec"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0005}
        shadow-camera-left={-14}
        shadow-camera-right={14}
        shadow-camera-top={14}
        shadow-camera-bottom={-14}
      />
      <Room w={roomW} d={roomD} floor={floor} health={health} />
      {/* Clic dans le vide : on ferme la fiche de l'agent */}
      <mesh rotation-x={-Math.PI / 2} position-y={0.001} onClick={() => onSelect(null)} visible={false}>
        <planeGeometry args={[roomW, roomD]} />
      </mesh>
      {slots.map((pos, i) => (
        <Workstation
          key={floor.agents[i]?.id ?? `empty-${i}`}
          position={pos}
          agent={floor.agents[i] ?? null}
          selected={floor.agents[i]?.id === selectedId}
          onSelect={onSelect}
        />
      ))}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* La pièce                                                            */
/* ------------------------------------------------------------------ */

function Room({ w, d, floor, health }: { w: number; d: number; floor: Floor; health: ServerHealth | null }) {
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
        <meshStandardMaterial color="#e2e5ea" roughness={1} />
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
      {health ? (
        <HealthWall position={[-w / 2 + 0.08, 1.6, 0]} health={health} />
      ) : (
        <WallScreen position={[-w / 2 + 0.08, 1.6, 0]} floor={floor} active={active} />
      )}
      {health && <ServerRack position={[w / 2 - 0.6, 0, d / 2 - 1.2]} health={health} />}

      <Plant position={[-w / 2 + 0.6, 0, -d / 2 + 0.6]} tall />
      <Plant position={[w / 2 - 0.6, 0, -d / 2 + 0.6]} />
      <CoffeeBar position={[-w / 2 + 0.45, 0, d / 2 - 1.1]} />
    </group>
  );
}

/** Écran mural : nom du projet, branche et présence, en typographie sobre. */
function WallScreen({ position, floor, active }: { position: [number, number, number]; floor: Floor; active: number }) {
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
    while (ctx.measureText(floor.name).width > 900 && size > 40) {
      size -= 4;
      ctx.font = `700 ${size}px system-ui, -apple-system, sans-serif`;
    }
    ctx.fillText(floor.name, 64, 230);
    ctx.font = '500 44px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#64748b';
    const sub = [floor.branch ? `branche ${floor.branch}` : null, `${active} agent${active > 1 ? 's' : ''} présent${active > 1 ? 's' : ''}`]
      .filter(Boolean)
      .join('  ·  ');
    ctx.fillText(sub, 64, 320);
    ctx.fillStyle = '#2563eb';
    ctx.fillRect(64, 360, 120, 8);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }, [floor.name, floor.branch, active]);
  useEffect(() => () => tex.dispose(), [tex]);
  return (
    <group position={position} rotation-y={Math.PI / 2}>
      <RoundedBox args={[3.3, 1.6, 0.06]} radius={0.03} castShadow>
        <meshStandardMaterial color="#1f2937" />
      </RoundedBox>
      <mesh position-z={0.035}>
        <planeGeometry args={[3.18, 1.48]} />
        <meshBasicMaterial map={tex} />
      </mesh>
    </group>
  );
}

/** Écran mural du Hall : les voyants du serveur, dessinés comme la vue d'ensemble du dashboard. */
function HealthWall({ position, health }: { position: [number, number, number]; health: ServerHealth }) {
  const tex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 500;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
    // En-tête : niveau global
    ctx.fillStyle = HEALTH_COLOR[health.level];
    ctx.fillRect(0, 0, c.width, 14);
    ctx.beginPath();
    ctx.arc(66, 72, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.font = '700 50px system-ui, -apple-system, sans-serif';
    ctx.fillText(`Serveur · ${HEALTH_LABEL[health.level]}`, 100, 90);
    ctx.fillStyle = '#64748b';
    ctx.font = '500 30px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(health.problems ? `${health.problems} problème${health.problems > 1 ? 's' : ''}` : 'aucun problème', 980, 86);
    ctx.textAlign = 'left';
    // Grille des voyants : 3 colonnes
    const cols = 3, cw = 310, ch = 64, x0 = 44, y0 = 130;
    health.tiles.slice(0, 15).forEach((t, k) => {
      const x = x0 + (k % cols) * cw, y = y0 + Math.floor(k / cols) * (ch + 10);
      ctx.fillStyle = t.level === 'crit' ? '#fef2f2' : t.level === 'warn' ? '#fffbeb' : '#f1f5f9';
      ctx.fillRect(x, y, cw - 14, ch);
      ctx.fillStyle = HEALTH_COLOR[t.level];
      ctx.beginPath();
      ctx.arc(x + 20, y + ch / 2, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#64748b';
      ctx.font = '500 21px system-ui, -apple-system, sans-serif';
      ctx.fillText(t.label, x + 40, y + 26, cw - 60);
      ctx.fillStyle = '#0f172a';
      ctx.font = '700 24px system-ui, -apple-system, sans-serif';
      ctx.fillText(t.value, x + 40, y + 52, cw - 60);
    });
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }, [health]);
  useEffect(() => () => tex.dispose(), [tex]);
  return (
    <group position={position} rotation-y={Math.PI / 2}>
      <RoundedBox args={[3.5, 1.75, 0.06]} radius={0.03} castShadow>
        <meshStandardMaterial color="#1f2937" />
      </RoundedBox>
      <mesh position-z={0.035}>
        <planeGeometry args={[3.38, 1.63]} />
        <meshBasicMaterial map={tex} />
      </mesh>
    </group>
  );
}

/** Baie de serveurs du Hall : diodes à la couleur de l'état du serveur, qui clignotent s'il y a un souci. */
function ServerRack({ position, health }: { position: [number, number, number]; health: ServerHealth }) {
  const leds = useRef<THREE.InstancedMesh>(null);
  const COUNT = 18;
  const on = useMemo(() => new THREE.Color(HEALTH_COLOR[health.level]), [health.level]);
  const ok = useMemo(() => new THREE.Color(HEALTH_COLOR.ok), []);
  const dim = useMemo(() => new THREE.Color('#334155'), []);
  useEffect(() => {
    const m = new THREE.Matrix4();
    for (let i = 0; i < COUNT; i++) {
      m.setPosition(-0.16 + (i % 3) * 0.08, 0.3 + Math.floor(i / 3) * 0.24, 0.256);
      leds.current?.setMatrixAt(i, m);
    }
    if (leds.current) leds.current.instanceMatrix.needsUpdate = true;
  }, []);
  const acc = useRef(0);
  useFrame((_, dt) => {
    acc.current += dt;
    if (!leds.current || acc.current < 0.35) return;
    acc.current = 0;
    for (let i = 0; i < COUNT; i++) {
      // La première rangée montre le niveau global ; les autres, de l'activité « réseau ».
      const color = i < 3 ? (health.level === 'ok' || Math.random() < 0.6 ? on : dim) : Math.random() < 0.7 ? ok : dim;
      leds.current.setColorAt(i, color);
    }
    if (leds.current.instanceColor) leds.current.instanceColor.needsUpdate = true;
  });
  return (
    <group position={position} rotation-y={-Math.PI / 2}>
      <RoundedBox args={[0.6, 1.7, 0.5]} radius={0.03} position-y={0.85} castShadow receiveShadow>
        <meshStandardMaterial color="#1f2937" roughness={0.5} />
      </RoundedBox>
      <instancedMesh ref={leds} args={[undefined, undefined, COUNT]}>
        <boxGeometry args={[0.05, 0.03, 0.01]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
    </group>
  );
}

function Plant({ position, tall = false }: { position: [number, number, number]; tall?: boolean }) {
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
}

/** Un poste : bureau blanc au plateau en chêne, écran fin, siège, et l'agent s'il est là. */
function Workstation({ position, agent, selected, onSelect }: WorkstationProps) {
  const status: AgentStatus = agent?.status ?? 'away';
  const present = Boolean(agent) && status !== 'away';

  return (
    <group
      position={position}
      onClick={(e) => { if (agent) { e.stopPropagation(); onSelect(agent.id); } }}
      onPointerOver={() => { if (agent) document.body.style.cursor = 'pointer'; }}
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
      {agent && (
        <Html position={[0, 2.25, 0.7]} center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
          <div className={`bubble bubble--${status}${selected ? ' is-selected' : ''}`}>
            <span className="bubble__dot" style={{ background: STATUS_COLOR[status] }} />
            <strong>{agent.name}</strong>
            <span className="bubble__activity">{agent.activity}</span>
          </div>
        </Html>
      )}
    </group>
  );
}

/** Écran fin sur pied alu. Code qui défile au travail, fond d'écran en pause, noir si absent. */
function Monitor({ status }: { status: AgentStatus }) {
  const tex = useMemo(() => makeCodeTexture(), []);
  useEffect(() => () => tex.dispose(), [tex]);
  useFrame((_, dt) => { if (status === 'working') tex.offset.y -= dt * 0.12; });
  const on = status === 'working' || status === 'waiting';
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
        ) : status === 'idle' ? (
          <meshBasicMaterial color="#bfdbfe" />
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
function Person({ agent }: { agent: Agent }) {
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
