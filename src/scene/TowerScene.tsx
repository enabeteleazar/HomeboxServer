import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import { IsoRig } from './IsoRig';
import type { Floor, Tower } from '../types';
import { STATUS_COLOR } from '../types';
import { makeLabelTexture } from '../lib/textures';

export const FLOOR_H = 1.25;
const W = 6;
const D = 6;
const MULLIONS = 8; // montants verticaux par façade
const TOWER_CAM: [number, number, number] = [30, 24, 30];

// Palette claire, façon campus tech
const SLAB = '#f8fafc';
const GLASS = '#bcd7ea';
const GLASS_HOVER = '#60a5fa';
const FRAME = '#e2e8f0';
const LAWN = '#a3d9a5';
const PLAZA = '#eef2f6';

interface Props {
  tower: Tower;
  onEnter: (index: number) => void;
  hovered: number | null;
  onHover: (index: number | null) => void;
}

export function TowerScene({ tower, onEnter, hovered, onHover }: Props) {
  const n = tower.floors.length;
  const height = n * FLOOR_H;
  return (
    <>
      <IsoRig
        center={[0, height / 2, 0]}
        offset={TOWER_CAM}
        fit={(w, h) => Math.min(h / (height * 0.95 + 8), w / 15)}
        minZoom={8}
        maxZoom={120}
        minPolar={Math.PI / 4}
        maxPolar={Math.PI / 2.6}
      />
      <fog attach="fog" args={['#eaf2f8', 60, 120]} />
      <Lights height={height} />
      <Campus />
      <group position-y={0.12}>
        {tower.floors.map((floor, i) => (
          <FloorBlock
            key={floor.id}
            floor={floor}
            index={i}
            hovered={hovered === i}
            onHover={(h) => { if (h) onHover(i); else if (hovered === i) onHover(null); }}
            onEnter={() => onEnter(i)}
          />
        ))}
        <Roof y={height} />
        <GlassElevator height={height} target={hovered} />
        <Signage name={tower.name} />
      </group>
    </>
  );
}

function Lights({ height }: { height: number }) {
  return (
    <>
      <hemisphereLight args={['#ffffff', '#cbd5e1', 1.4]} />
      <directionalLight
        position={[16, height + 20, 8]}
        intensity={2.2}
        color="#fffaf0"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-camera-left={-22}
        shadow-camera-right={22}
        shadow-camera-top={22}
        shadow-camera-bottom={-22}
        shadow-camera-near={1}
        shadow-camera-far={120}
      />
      <directionalLight position={[-12, 10, -6]} intensity={0.5} color="#dbeafe" />
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Le campus : esplanade, pelouses, arbres, bassin                     */
/* ------------------------------------------------------------------ */

function Campus() {
  const trees = useMemo(
    () => [[-8.5, -4], [-9, 1.5], [-7.5, 6.5], [7, -8.5], [2, -9], [-3.5, -9], [9.5, -3], [9.2, 2.5]] as const,
    [],
  );
  return (
    <group>
      {/* Grand disque de terrain, fondu dans le brouillard */}
      <mesh rotation-x={-Math.PI / 2} position-y={-0.02} receiveShadow>
        <circleGeometry args={[60, 64]} />
        <meshStandardMaterial color="#dfe9e1" />
      </mesh>
      {/* Esplanade */}
      <RoundedBox args={[W + 6, 0.1, D + 6]} radius={0.05} position-y={0.03} receiveShadow>
        <meshStandardMaterial color={PLAZA} />
      </RoundedBox>
      {/* Pelouses */}
      {([[-7.2, 0, 4.2, 15], [0, -7.2, 15, 4.2]] as const).map(([x, z, w, d], i) => (
        <RoundedBox key={i} args={[w, 0.12, d]} radius={0.06} position={[x, 0.04, z]} receiveShadow>
          <meshStandardMaterial color={LAWN} />
        </RoundedBox>
      ))}
      {/* Bassin devant l'entrée */}
      <RoundedBox args={[6, 0.06, 2.2]} radius={0.03} position={[0, 0.09, D / 2 + 1.9]} receiveShadow>
        <meshStandardMaterial color="#7cc3e6" metalness={0.2} roughness={0.05} />
      </RoundedBox>
      {/* Allée vers l'entrée */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.085, D / 2 + 5]} receiveShadow>
        <planeGeometry args={[1.6, 4]} />
        <meshStandardMaterial color="#e2e8f0" />
      </mesh>
      {trees.map(([x, z], i) => <Tree key={i} position={[x, 0.1, z]} scale={0.85 + (i % 3) * 0.15} />)}
    </group>
  );
}

function Tree({ position, scale }: { position: [number, number, number]; scale: number }) {
  return (
    <group position={position} scale={scale}>
      <mesh position-y={0.55} castShadow>
        <cylinderGeometry args={[0.05, 0.07, 1.1, 8]} />
        <meshStandardMaterial color="#8b7765" />
      </mesh>
      <mesh position-y={1.45} castShadow>
        <sphereGeometry args={[0.6, 24, 16]} />
        <meshStandardMaterial color="#6fbf73" roughness={0.9} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* La tour                                                             */
/* ------------------------------------------------------------------ */

interface FloorProps {
  floor: Floor;
  index: number;
  hovered: boolean;
  onHover: (h: boolean) => void;
  onEnter: () => void;
}

function FloorBlock({ floor, index, hovered, onHover, onEnter }: FloorProps) {
  const glassH = FLOOR_H - 0.1;
  const lobby = floor.isLobby;

  // Une travée teintée par agent présent, à la couleur de son état.
  const panes = useMemo(() => {
    const active = floor.agents.filter((a) => a.status !== 'away');
    const step = W / MULLIONS;
    const out: { pos: [number, number, number]; rot: number; color: string }[] = [];
    for (let face = 0; face < 2; face++) {
      for (let k = 0; k < MULLIONS; k++) {
        const agent = active[face * MULLIONS + k];
        if (!agent) continue;
        const along = -W / 2 + step * (k + 0.5);
        out.push({
          pos: face === 0 ? [along, 0.05 + glassH / 2, D / 2 - 0.04] : [W / 2 - 0.04, 0.05 + glassH / 2, -along],
          rot: face === 0 ? 0 : Math.PI / 2,
          color: STATUS_COLOR[agent.status],
        });
      }
    }
    return out;
  }, [floor.agents, glassH]);

  return (
    <group
      position-y={index * FLOOR_H}
      onPointerOver={(e) => { e.stopPropagation(); onHover(true); document.body.style.cursor = 'pointer'; }}
      onPointerOut={() => { onHover(false); document.body.style.cursor = ''; }}
      onClick={(e) => { e.stopPropagation(); onEnter(); }}
    >
      {/* Dalle blanche fine qui déborde légèrement */}
      <mesh position-y={0.05} castShadow receiveShadow>
        <boxGeometry args={[W + 0.3, 0.1, D + 0.3]} />
        <meshStandardMaterial color={hovered ? '#ffffff' : SLAB} roughness={0.6} />
      </mesh>
      {/* Volume vitré, en retrait */}
      <mesh position-y={0.05 + glassH / 2} castShadow>
        <boxGeometry args={[W - 0.1, glassH, D - 0.1]} />
        <meshStandardMaterial color={hovered ? GLASS_HOVER : lobby ? '#d3e5f1' : GLASS} metalness={0.15} roughness={0.12} emissive={hovered ? '#1d4ed8' : '#7fb2d6'} emissiveIntensity={hovered ? 0.25 : 0.12} />
      </mesh>
      {/* Travées occupées : un voile coloré derrière le verre */}
      {panes.map((p, i) => (
        <mesh key={i} position={p.pos} rotation-y={p.rot}>
          <planeGeometry args={[W / MULLIONS - 0.06, glassH * 0.82]} />
          <meshStandardMaterial color={p.color} emissive={p.color} emissiveIntensity={0.55} transparent opacity={0.85} />
        </mesh>
      ))}
      <Mullions glassH={glassH} />
      {lobby && <Entrance />}
    </group>
  );
}

/** Montants verticaux fins sur les quatre façades. */
function Mullions({ glassH }: { glassH: number }) {
  const step = W / MULLIONS;
  const items = useMemo(() => {
    const out: [number, number][] = [];
    for (let k = 0; k <= MULLIONS; k++) {
      const a = -W / 2 + step * k;
      out.push([a, D / 2 - 0.04], [a, -D / 2 + 0.04], [W / 2 - 0.04, a], [-W / 2 + 0.04, a]);
    }
    return out;
  }, [step]);
  return (
    <>
      {items.map(([x, z], i) => (
        <mesh key={i} position={[x, 0.05 + glassH / 2, z]}>
          <boxGeometry args={[0.035, glassH, 0.035]} />
          <meshStandardMaterial color={FRAME} metalness={0.4} roughness={0.4} />
        </mesh>
      ))}
    </>
  );
}

function Entrance() {
  return (
    <group position={[0, 0, D / 2 + 0.05]}>
      {/* Auvent */}
      <mesh position={[0, 1.02, 0.5]} castShadow>
        <boxGeometry args={[2.6, 0.06, 1.1]} />
        <meshStandardMaterial color={SLAB} />
      </mesh>
      {/* Portes vitrées */}
      <mesh position-y={0.52}>
        <planeGeometry args={[1.6, 0.9]} />
        <meshStandardMaterial color="#dbeafe" metalness={0.3} roughness={0.05} transparent opacity={0.9} />
      </mesh>
      <mesh position={[0, 0.52, 0.01]}>
        <boxGeometry args={[0.02, 0.9, 0.02]} />
        <meshStandardMaterial color="#94a3b8" />
      </mesh>
    </group>
  );
}

/** Toit plat : édicule technique et rangées de panneaux solaires. */
function Roof({ y }: { y: number }) {
  const panels = useMemo(() => {
    const out: [number, number][] = [];
    for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) out.push([-1.6 + c * 1.6, -2 + r * 1.05]);
    return out;
  }, []);
  return (
    <group position-y={y}>
      <mesh position-y={0.08} castShadow receiveShadow>
        <boxGeometry args={[W + 0.3, 0.16, D + 0.3]} />
        <meshStandardMaterial color={SLAB} roughness={0.6} />
      </mesh>
      {/* Garde-corps vitré */}
      <mesh position={[0, 0.36, D / 2 + 0.1]}>
        <boxGeometry args={[W + 0.2, 0.4, 0.03]} />
        <meshStandardMaterial color="#dbeafe" transparent opacity={0.5} metalness={0.3} roughness={0.05} />
      </mesh>
      <mesh position={[W / 2 + 0.1, 0.36, 0]}>
        <boxGeometry args={[0.03, 0.4, D + 0.2]} />
        <meshStandardMaterial color="#dbeafe" transparent opacity={0.5} metalness={0.3} roughness={0.05} />
      </mesh>
      {panels.map(([x, z], i) => (
        <mesh key={i} position={[x, 0.3, z]} rotation-x={-0.35} castShadow>
          <boxGeometry args={[1.4, 0.04, 0.8]} />
          <meshStandardMaterial color="#1e3a5f" metalness={0.6} roughness={0.25} />
        </mesh>
      ))}
      <mesh position={[1.9, 0.55, 2]} castShadow>
        <boxGeometry args={[1.4, 0.8, 1]} />
        <meshStandardMaterial color={SLAB} roughness={0.6} />
      </mesh>
    </group>
  );
}

/** Ascenseur panoramique sur la façade droite : il rejoint l'étage survolé. */
function GlassElevator({ height, target }: { height: number; target: number | null }) {
  const cab = useRef<THREE.Group>(null);
  const idleT = useRef(0);
  useFrame((_, dt) => {
    if (!cab.current) return;
    let goal: number;
    if (target !== null) goal = target * FLOOR_H + 0.12;
    else {
      // Au repos : va-et-vient lent sur toute la hauteur
      idleT.current += dt * 0.05;
      goal = ((Math.sin(idleT.current) + 1) / 2) * (height - FLOOR_H) + 0.12;
    }
    cab.current.position.y = THREE.MathUtils.damp(cab.current.position.y, goal, target !== null ? 6 : 1.5, dt);
  });
  return (
    <group position={[W / 2 + 0.55, 0, 1.2]}>
      {/* Gaine vitrée */}
      <mesh position-y={height / 2}>
        <boxGeometry args={[0.8, height, 0.9]} />
        <meshStandardMaterial color="#e0f2fe" transparent opacity={0.22} metalness={0.2} roughness={0.05} depthWrite={false} />
      </mesh>
      {[[-0.4, -0.45], [0.4, -0.45], [-0.4, 0.45], [0.4, 0.45]].map(([dx, dz], i) => (
        <mesh key={i} position={[dx, height / 2, dz]}>
          <boxGeometry args={[0.04, height, 0.04]} />
          <meshStandardMaterial color={FRAME} />
        </mesh>
      ))}
      {/* Cabine */}
      <group ref={cab} position-y={0.12}>
        <mesh position-y={0.5} castShadow>
          <boxGeometry args={[0.66, 0.95, 0.76]} />
          <meshStandardMaterial color="#f1f5f9" metalness={0.3} roughness={0.3} />
        </mesh>
        <mesh position={[0, 0.55, 0.385]}>
          <planeGeometry args={[0.5, 0.65]} />
          <meshStandardMaterial color="#93c5fd" metalness={0.4} roughness={0.05} />
        </mesh>
        <mesh position={[0.335, 0.55, 0]} rotation-y={Math.PI / 2}>
          <planeGeometry args={[0.6, 0.65]} />
          <meshStandardMaterial color="#93c5fd" metalness={0.4} roughness={0.05} />
        </mesh>
      </group>
    </group>
  );
}

/** Totem au nom de la société, devant l'entrée. */
function Signage({ name }: { name: string }) {
  const tex = useMemo(
    () => makeLabelTexture(name, { bg: '#ffffff', fg: '#0f172a', width: 1024, height: 256, font: '600 120px system-ui, -apple-system, sans-serif' }),
    [name],
  );
  return (
    <group position={[-3.3, 0, D / 2 + 3.6]}>
      <mesh position-y={0.45} castShadow>
        <boxGeometry args={[2.6, 0.9, 0.18]} />
        <meshStandardMaterial color="#ffffff" roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.45, 0.091]}>
        <planeGeometry args={[2.4, 0.6]} />
        <meshStandardMaterial map={tex} roughness={0.6} />
      </mesh>
    </group>
  );
}
