import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Grid, Html } from '@react-three/drei';
import * as THREE from 'three';
import { IsoRig } from './IsoRig';
import { NEON, NEON_PINK, NeonEffects, NeonRect } from './neon';
import type { Agent, AgentStatus, Floor } from '../types';
import { STATUS_COLOR } from '../types';
import { makeCodeTexture, makeLabelTexture, makeSkylineTexture } from '../lib/textures';

const DESK_DX = 3;
const DESK_DZ = 3.2;
const MIN_DESKS = 4;
const WALL_H = 2.8;
const ROOM_CAM: [number, number, number] = [14, 14, 14];

interface Props {
  floor: Floor;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}

export function FloorScene({ floor, selectedId, onSelect }: Props) {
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
      <ambientLight intensity={0.7} color="#818cf8" />
      <hemisphereLight args={['#cffafe', '#1e1b4b', 1.1]} />
      <directionalLight position={[8, 14, 10]} intensity={2} color="#e0f2fe" />
      <directionalLight position={[-6, 8, 12]} intensity={0.6} color="#f0abfc" />
      <pointLight position={[-roomW / 4, 2.4, 0]} intensity={8} distance={10} color={NEON} />
      <pointLight position={[roomW / 4, 2.4, -roomD / 4]} intensity={6} distance={10} color={NEON_PINK} />
      <Room w={roomW} d={roomD} floor={floor} />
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
      <NeonEffects intensity={0.9} />
    </>
  );
}

/* ------------------------------------------------------------------ */
/* La pièce                                                            */
/* ------------------------------------------------------------------ */

function Room({ w, d, floor }: { w: number; d: number; floor: Floor }) {
  const skyline = useMemo(() => makeSkylineTexture(floor.name.length * 13 + 7), [floor.name]);
  useEffect(() => () => skyline.dispose(), [skyline]);
  const active = floor.agents.filter((a) => a.status !== 'away').length;

  return (
    <group>
      {/* Sol sombre et brillant, grille et liseré */}
      <mesh rotation-x={-Math.PI / 2}>
        <planeGeometry args={[w, d]} />
        <meshStandardMaterial color="#0c1426" metalness={0.3} roughness={0.45} />
      </mesh>
      <Grid
        position-y={0.004}
        args={[w, d]}
        cellSize={0.5}
        cellThickness={0.4}
        cellColor="#13284a"
        sectionSize={DESK_DX}
        sectionThickness={0.8}
        sectionColor="#155e75"
        fadeDistance={60}
      />
      <NeonRect w={w - 0.1} d={d - 0.1} y={0.012} color={NEON} thickness={0.04} opacity={0.85} />

      {/* Mur du fond (-z) : grande baie sur la ville */}
      <mesh position={[0, WALL_H / 2, -d / 2]}>
        <boxGeometry args={[w, WALL_H, 0.12]} />
        <meshStandardMaterial color="#0b1222" metalness={0.6} roughness={0.4} />
      </mesh>
      <mesh position={[0, 1.5, -d / 2 + 0.07]}>
        <planeGeometry args={[w - 0.8, 2]} />
        <meshBasicMaterial map={skyline} toneMapped={false} />
      </mesh>
      {/* Montants de la baie */}
      {Array.from({ length: 5 }, (_, i) => (
        <mesh key={i} position={[(-0.5 + i / 4) * (w - 0.8), 1.5, -d / 2 + 0.09]}>
          <boxGeometry args={[0.05, 2, 0.03]} />
          <meshStandardMaterial color="#1e293b" metalness={0.9} roughness={0.3} />
        </mesh>
      ))}
      <mesh position={[0, 0.48, -d / 2 + 0.09]}>
        <boxGeometry args={[w - 0.8, 0.03, 0.03]} />
        <meshBasicMaterial color={NEON} toneMapped={false} />
      </mesh>
      <mesh position={[0, 2.52, -d / 2 + 0.09]}>
        <boxGeometry args={[w - 0.8, 0.03, 0.03]} />
        <meshBasicMaterial color={NEON_PINK} toneMapped={false} />
      </mesh>

      {/* Mur de gauche (-x) : panneaux et bandes lumineuses verticales */}
      <mesh position={[-w / 2, WALL_H / 2, 0]}>
        <boxGeometry args={[0.12, WALL_H, d]} />
        <meshStandardMaterial color="#16213a" metalness={0.2} roughness={0.6} />
      </mesh>
      {[-d / 2 + 0.6, d / 2 - 0.6].map((z) => (
        <mesh key={z} position={[-w / 2 + 0.07, WALL_H / 2, z]}>
          <boxGeometry args={[0.02, WALL_H - 0.4, 0.04]} />
          <meshBasicMaterial color={NEON} toneMapped={false} />
        </mesh>
      ))}
      <HoloBoard position={[-w / 2 + 0.35, 1.65, 0]} floor={floor} active={active} />

      {/* Plinthes lumineuses en haut des murs */}
      <mesh position={[0, WALL_H, -d / 2]}>
        <boxGeometry args={[w, 0.03, 0.14]} />
        <meshBasicMaterial color={NEON_PINK} toneMapped={false} />
      </mesh>
      <mesh position={[-w / 2, WALL_H, 0]}>
        <boxGeometry args={[0.14, 0.03, d]} />
        <meshBasicMaterial color={NEON} toneMapped={false} />
      </mesh>

      <HydroPillar position={[-w / 2 + 0.6, 0, -d / 2 + 0.6]} />
      <HydroPillar position={[w / 2 - 0.6, 0, -d / 2 + 0.6]} />
      <ServerRack position={[-w / 2 + 0.55, 0, d / 2 - 0.9]} busy={floor.agents.some((a) => a.status === 'working')} />
    </group>
  );
}

/** Tableau holographique : nom du projet, branche, présence. */
function HoloBoard({ position, floor, active }: { position: [number, number, number]; floor: Floor; active: number }) {
  const title = useMemo(
    () => makeLabelTexture(floor.name, { bg: 'transparent', fg: '#67e8f9', width: 1024, height: 200, font: '800 120px system-ui, sans-serif' }),
    [floor.name],
  );
  const sub = useMemo(() => {
    const parts = [floor.branch ? `⎇ ${floor.branch}` : null, `${active} agent${active > 1 ? 's' : ''} présent${active > 1 ? 's' : ''}`].filter(Boolean);
    return makeLabelTexture(parts.join('   ·   '), { bg: 'transparent', fg: '#f0abfc', width: 1024, height: 120, font: '600 56px system-ui, sans-serif' });
  }, [floor.branch, active]);
  useEffect(() => () => { title.dispose(); sub.dispose(); }, [title, sub]);
  const group = useRef<THREE.Group>(null);
  const panel = useRef<THREE.MeshBasicMaterial>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (group.current) group.current.position.y = position[1] + Math.sin(t * 1.1) * 0.04;
    // léger scintillement d'hologramme
    if (panel.current) panel.current.opacity = 0.1 + (Math.sin(t * 9) > 0.97 ? 0.08 : 0) + Math.sin(t * 2) * 0.02;
  });
  return (
    <group ref={group} position={position} rotation-y={Math.PI / 2}>
      <mesh>
        <planeGeometry args={[3.4, 1.5]} />
        <meshBasicMaterial ref={panel} color={NEON} transparent opacity={0.1} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      <NeonRectVertical w={3.4} h={1.5} color={NEON} />
      <mesh position-y={0.2}>
        <planeGeometry args={[3.1, 0.6]} />
        <meshBasicMaterial map={title} transparent toneMapped={false} depthWrite={false} />
      </mesh>
      <mesh position-y={-0.38}>
        <planeGeometry args={[3.1, 0.36]} />
        <meshBasicMaterial map={sub} transparent toneMapped={false} depthWrite={false} />
      </mesh>
      {/* Projecteur au sol */}
      <mesh position={[0, -1.55 + 0.05, 0]} rotation-x={-Math.PI / 2}>
        <circleGeometry args={[0.15, 6]} />
        <meshBasicMaterial color={NEON} toneMapped={false} />
      </mesh>
    </group>
  );
}

/** Cadre lumineux dans un plan vertical (pour les hologrammes). */
function NeonRectVertical({ w, h, color }: { w: number; h: number; color: string }) {
  const t = 0.025;
  return (
    <group>
      {([[0, h / 2, w, t], [0, -h / 2, w, t], [w / 2, 0, t, h], [-w / 2, 0, t, h]] as const).map(([x, y, sx, sy], i) => (
        <mesh key={i} position={[x, y, 0]}>
          <boxGeometry args={[sx, sy, t]} />
          <meshBasicMaterial color={color} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

/** Colonne hydroponique : un tube de verre avec des plantes éclairées. */
function HydroPillar({ position }: { position: [number, number, number] }) {
  const core = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => { if (core.current) core.current.rotation.y = clock.elapsedTime * 0.3; });
  return (
    <group position={position}>
      <mesh position-y={0.1}>
        <cylinderGeometry args={[0.32, 0.36, 0.2, 6]} />
        <meshStandardMaterial color="#111827" metalness={0.8} roughness={0.3} />
      </mesh>
      <mesh ref={core} position-y={1.1}>
        <icosahedronGeometry args={[0.24, 1]} />
        <meshStandardMaterial color="#22c55e" emissive="#16a34a" emissiveIntensity={0.9} flatShading />
      </mesh>
      <mesh position-y={1.1}>
        <cylinderGeometry args={[0.3, 0.3, 1.8, 16, 1, true]} />
        <meshStandardMaterial color="#67e8f9" transparent opacity={0.16} metalness={0.2} roughness={0} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      {[0.2, 2].map((y) => (
        <mesh key={y} position-y={y} rotation-x={Math.PI / 2}>
          <torusGeometry args={[0.31, 0.015, 6, 24]} />
          <meshBasicMaterial color="#4ade80" toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

/** Baie de serveurs : ses diodes clignotent plus vite quand un agent travaille. */
function ServerRack({ position, busy }: { position: [number, number, number]; busy: boolean }) {
  const leds = useRef<THREE.InstancedMesh>(null);
  const COUNT = 24;
  const colors = useMemo(() => [new THREE.Color('#22d3ee'), new THREE.Color('#4ade80'), new THREE.Color('#0b1222')], []);
  useEffect(() => {
    const m = new THREE.Matrix4();
    for (let i = 0; i < COUNT; i++) {
      m.setPosition(0.235, 0.25 + Math.floor(i / 3) * 0.2, -0.12 + (i % 3) * 0.12);
      leds.current?.setMatrixAt(i, m);
      leds.current?.setColorAt(i, colors[0]);
    }
    if (leds.current) leds.current.instanceMatrix.needsUpdate = true;
  }, [colors]);
  const acc = useRef(0);
  useFrame((_, dt) => {
    acc.current += dt;
    if (!leds.current || acc.current < (busy ? 0.08 : 0.5)) return;
    acc.current = 0;
    for (let i = 0; i < COUNT; i++) {
      const r = Math.random();
      leds.current.setColorAt(i, r < 0.35 ? colors[2] : r < 0.8 ? colors[0] : colors[1]);
    }
    if (leds.current.instanceColor) leds.current.instanceColor.needsUpdate = true;
  });
  return (
    <group position={position}>
      <mesh position-y={0.9}>
        <boxGeometry args={[0.45, 1.8, 0.5]} />
        <meshStandardMaterial color="#1e293b" metalness={0.3} roughness={0.45} />
      </mesh>
      <instancedMesh ref={leds} args={[undefined, undefined, COUNT]}>
        <boxGeometry args={[0.01, 0.03, 0.06]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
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

const DIM = '#334155';

/** Un poste : bureau en verre sombre, écrans holographiques, siège, et l'agent s'il est là. */
function Workstation({ position, agent, selected, onSelect }: WorkstationProps) {
  const status: AgentStatus = agent?.status ?? 'away';
  const present = Boolean(agent) && status !== 'away';
  const accent = agent && status !== 'away' ? STATUS_COLOR[status] : DIM;

  return (
    <group
      position={position}
      onClick={(e) => { if (agent) { e.stopPropagation(); onSelect(agent.id); } }}
      onPointerOver={() => { if (agent) document.body.style.cursor = 'pointer'; }}
      onPointerOut={() => { document.body.style.cursor = ''; }}
    >
      {/* Plateau (l'agent est assis côté +z et regarde vers le fond -z) */}
      <mesh position-y={0.74}>
        <boxGeometry args={[1.8, 0.05, 0.85]} />
        <meshStandardMaterial color="#334155" metalness={0.3} roughness={0.25} />
      </mesh>
      {/* Bord lumineux côté agent, à la couleur de son état */}
      <mesh position={[0, 0.74, 0.43]}>
        <boxGeometry args={[1.8, 0.035, 0.02]} />
        <meshBasicMaterial color={accent} toneMapped={false} />
      </mesh>
      {/* Pied central */}
      <mesh position-y={0.37}>
        <boxGeometry args={[0.5, 0.72, 0.25]} />
        <meshStandardMaterial color="#1e293b" metalness={0.3} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.37, 0.13]}>
        <boxGeometry args={[0.03, 0.6, 0.01]} />
        <meshBasicMaterial color={accent} toneMapped={false} />
      </mesh>

      <HoloScreens status={status} />

      {/* Clavier holographique */}
      <mesh position={[0, 0.77, 0.12]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[0.62, 0.2]} />
        <meshBasicMaterial color={present ? NEON : '#1e293b'} transparent opacity={present ? 0.45 : 0.3} toneMapped={false} />
      </mesh>
      {status === 'idle' && <Mug />}
      <Chair pushedOut={!present} color={agent?.color ?? '#475569'} />
      {present && agent && <Person agent={agent} />}

      {selected && <SelectionRing color={agent?.color ?? NEON} />}
      {agent && (
        <Html position={[0, 2.35, 0.7]} center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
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

/** Écran principal + écran latéral, flottants. Code qui défile au travail, veille violette en pause. */
function HoloScreens({ status }: { status: AgentStatus }) {
  const tex = useMemo(() => makeCodeTexture(), []);
  const side = useMemo(() => { const t = makeCodeTexture(); t.offset.y = 0.5; return t; }, []);
  useEffect(() => () => { tex.dispose(); side.dispose(); }, [tex, side]);
  const idleMat = useRef<THREE.MeshBasicMaterial>(null);

  useFrame(({ clock }, dt) => {
    if (status === 'working') { tex.offset.y -= dt * 0.12; side.offset.y -= dt * 0.05; }
    if (idleMat.current) idleMat.current.opacity = 0.25 + Math.sin(clock.elapsedTime * 1.5) * 0.1;
  });

  if (status === 'away') {
    // Écrans éteints : seul le projecteur reste en veille.
    return (
      <mesh position={[0, 0.78, -0.25]}>
        <boxGeometry args={[0.5, 0.03, 0.06]} />
        <meshBasicMaterial color="#1e293b" />
      </mesh>
    );
  }

  const on = status === 'working' || status === 'waiting';
  return (
    <group>
      {/* Projecteur */}
      <mesh position={[0, 0.78, -0.25]}>
        <boxGeometry args={[0.5, 0.03, 0.06]} />
        <meshBasicMaterial color={on ? NEON : '#a78bfa'} toneMapped={false} />
      </mesh>
      {/* Faisceau */}
      <mesh position={[0, 0.94, -0.25]}>
        <planeGeometry args={[0.5, 0.3]} />
        <meshBasicMaterial color={on ? NEON : '#a78bfa'} transparent opacity={0.08} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      {/* Écran principal */}
      <mesh position={[0, 1.25, -0.25]}>
        <planeGeometry args={[1, 0.58]} />
        {on ? (
          <meshBasicMaterial map={tex} transparent opacity={0.9} toneMapped={false} depthWrite={false} side={THREE.DoubleSide} />
        ) : (
          <meshBasicMaterial ref={idleMat} color="#a78bfa" transparent opacity={0.25} toneMapped={false} depthWrite={false} side={THREE.DoubleSide} />
        )}
      </mesh>
      <group position={[0, 1.25, -0.25]}>
        <NeonRectVertical w={1} h={0.58} color={status === 'waiting' ? '#fbbf24' : on ? NEON : '#a78bfa'} />
      </group>
      {/* Écran latéral, légèrement tourné vers l'agent */}
      {on && (
        <group position={[0.75, 1.2, -0.1]} rotation-y={-0.5}>
          <mesh>
            <planeGeometry args={[0.45, 0.4]} />
            <meshBasicMaterial map={side} transparent opacity={0.75} toneMapped={false} depthWrite={false} side={THREE.DoubleSide} />
          </mesh>
          <NeonRectVertical w={0.45} h={0.4} color={NEON_PINK} />
        </group>
      )}
    </group>
  );
}

function SelectionRing({ color }: { color: string }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    ref.current.rotation.z = clock.elapsedTime * 0.6;
    const s = 1 + Math.sin(clock.elapsedTime * 3) * 0.03;
    ref.current.scale.set(s, s, 1);
  });
  return (
    <mesh ref={ref} rotation-x={-Math.PI / 2} position={[0, 0.015, 0.5]}>
      <ringGeometry args={[1.1, 1.18, 6]} />
      <meshBasicMaterial color={color} toneMapped={false} />
    </mesh>
  );
}

function Mug() {
  return (
    <group position={[0.62, 0.84, 0.18]}>
      <mesh>
        <cylinderGeometry args={[0.06, 0.05, 0.14, 12]} />
        <meshStandardMaterial color="#1e293b" metalness={0.6} roughness={0.3} />
      </mesh>
      <mesh position-y={0.04}>
        <cylinderGeometry args={[0.062, 0.062, 0.015, 12]} />
        <meshBasicMaterial color="#e879f9" toneMapped={false} />
      </mesh>
    </group>
  );
}

function Chair({ pushedOut, color }: { pushedOut: boolean; color: string }) {
  return (
    <group position={[pushedOut ? 0.5 : 0, 0, pushedOut ? 1.2 : 0.85]} rotation-y={pushedOut ? 0.6 : 0}>
      <mesh position-y={0.25}>
        <cylinderGeometry args={[0.04, 0.06, 0.4, 8]} />
        <meshStandardMaterial color="#1e293b" metalness={0.9} roughness={0.3} />
      </mesh>
      <mesh position-y={0.04}>
        <cylinderGeometry args={[0.3, 0.32, 0.04, 6]} />
        <meshStandardMaterial color="#111827" metalness={0.8} roughness={0.3} />
      </mesh>
      <mesh position-y={0.47}>
        <boxGeometry args={[0.55, 0.08, 0.5]} />
        <meshStandardMaterial color="#334155" metalness={0.2} roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.87, 0.24]}>
        <boxGeometry args={[0.55, 0.75, 0.07]} />
        <meshStandardMaterial color="#334155" metalness={0.2} roughness={0.5} />
      </mesh>
      {/* Bande lumineuse à la couleur de l'agent */}
      <mesh position={[0, 0.87, 0.28]}>
        <boxGeometry args={[0.05, 0.6, 0.01]} />
        <meshBasicMaterial color={color} toneMapped={false} />
      </mesh>
    </group>
  );
}

const SKIN = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac'];

/** L'agent assis : il tape quand il travaille, lève la main quand il t'attend, s'adosse en pause. */
function Person({ agent }: { agent: Agent }) {
  const body = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const armL = useRef<THREE.Group>(null);
  const armR = useRef<THREE.Group>(null);
  const skin = SKIN[parseInt(agent.id.replace(/[^0-9a-f]/gi, '').slice(0, 6) || '0', 16) % SKIN.length];
  const phase = useMemo(() => Math.random() * 10, []);
  const visor = STATUS_COLOR[agent.status];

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
        {/* Combinaison sombre, liseré à la couleur de l'agent */}
        <mesh position-y={0.9}>
          <capsuleGeometry args={[0.2, 0.35, 4, 12]} />
          <meshStandardMaterial color="#475569" metalness={0.2} roughness={0.5} />
        </mesh>
        <mesh position={[0, 0.95, 0.19]}>
          <boxGeometry args={[0.04, 0.4, 0.02]} />
          <meshBasicMaterial color={agent.color} toneMapped={false} />
        </mesh>
        <mesh position-y={1.17} rotation-x={Math.PI / 2}>
          <torusGeometry args={[0.13, 0.025, 6, 20]} />
          <meshBasicMaterial color={agent.color} toneMapped={false} />
        </mesh>
        {/* Tête + visière lumineuse à la couleur de son état */}
        <group ref={head} position-y={1.42}>
          <mesh>
            <sphereGeometry args={[0.17, 16, 16]} />
            <meshStandardMaterial color={skin} />
          </mesh>
          <mesh position={[0, 0.03, -0.12]} rotation-y={Math.PI}>
            <torusGeometry args={[0.14, 0.03, 6, 20, Math.PI]} />
            <meshBasicMaterial color={visor} toneMapped={false} />
          </mesh>
        </group>
        {/* Bras : pivot à l'épaule */}
        {([['L', -0.25, armL], ['R', 0.25, armR]] as const).map(([k, x, ref]) => (
          <group key={k} ref={ref} position={[x, 1.1, 0]}>
            <mesh position-y={-0.2}>
              <capsuleGeometry args={[0.06, 0.3, 4, 8]} />
              <meshStandardMaterial color="#475569" metalness={0.2} roughness={0.5} />
            </mesh>
            <mesh position-y={-0.4}>
              <sphereGeometry args={[0.05, 8, 8]} />
              <meshBasicMaterial color={agent.color} toneMapped={false} />
            </mesh>
          </group>
        ))}
      </group>
      {/* Jambes */}
      {[-0.1, 0.1].map((x) => (
        <mesh key={x} position={[x, 0.55, -0.2]} rotation-x={Math.PI / 2}>
          <capsuleGeometry args={[0.07, 0.3, 4, 8]} />
          <meshStandardMaterial color="#1e293b" metalness={0.2} roughness={0.5} />
        </mesh>
      ))}
    </group>
  );
}
