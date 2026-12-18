import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { RoundedBox, Text3D, Center } from '@react-three/drei';
import fontBold from 'three/examples/fonts/helvetiker_bold.typeface.json';
import * as THREE from 'three';
import { IsoRig } from './IsoRig';
import { City, CAMPUS_HALF } from './City';
import type { Floor, Tower } from '../types';
import { STATUS_COLOR, isFloorLit } from '../types';
import { makeLabelTexture } from '../lib/textures';

export const FLOOR_H = 1.25;
const W = 6;
const D = 6;
const MULLIONS = 8; // montants verticaux par façade
const TOWER_CAM: [number, number, number] = [30, 24, 30];

// Palette Midnight Glass : verre fumé, métal anthracite et accents cyan
const SLAB = '#172333';
const GLASS = '#102b3d';
const GLASS_HOVER = '#22d3ee';
const FRAME = '#263746';
const LAWN = '#0b2528';
const PLAZA = '#0a1421';

interface Props {
  tower: Tower;
  /** Clic sur la tour : on entre par le Hall. */
  onEnterTower: () => void;
  hovered: number | null;
  onHover: (index: number | null) => void;
}

export function TowerScene({ tower, onEnterTower, hovered, onHover }: Props) {
  // Taille réelle : un projet = un étage.
  const shown = tower.floors.filter((f) => !f.isDirection);
  const direction = tower.floors.find((f) => f.isDirection);
  // Le dernier étage, la Direction, est un penthouse en verre fumé au sommet.
  const height = (shown.length + (direction ? 1 : 0)) * FLOOR_H;
  return (
    <>
      <IsoRig
        center={[0, height * 0.4, 0]}
        offset={TOWER_CAM}
        // Pas d'ascenseur sur la vue de la tour : cadrage sur toute la largeur
        sidePanel={false}
        topInset={{ desktop: 70, mobile: 80 }}
        // La tour et son campus, avec un peu de ville autour
        fit={(w, h) => Math.min(h / (height * 0.87 + 17), w / 30)}
        minZoom={8}
        maxZoom={120}
        minPolar={Math.PI / 4}
        maxPolar={Math.PI / 2.6}
      />
      <fog attach="fog" args={['#091522', 70, 140]} />
      <Lights height={height} />
      <City />
      <Campus />
      <group position-y={0.12}>
        {shown.map((floor, i) => (
          <FloorBlock
            key={floor.id}
            floor={floor}
            index={i}
            hovered={hovered === i}
            onHover={(h) => { if (h) onHover(i); else if (hovered === i) onHover(null); }}
            onEnter={onEnterTower}
          />
        ))}
        {direction && <Penthouse y={shown.length * FLOOR_H} onEnter={onEnterTower} />}
        <Roof y={height} />
        {/* Sous les étages laboratoire, pour ne pas masquer leur façade */}
        <FacadeSign top={(shown.length - shown.filter((f) => f.isLab).length) * FLOOR_H} />
        <GlassElevator height={height} target={hovered !== null && hovered < shown.length ? hovered : null} />
        <Signage name={tower.name} />
      </group>
    </>
  );
}

function Lights({ height }: { height: number }) {
  return (
    <>
      <hemisphereLight args={['#a8d7e8', '#08111d', 0.72]} />
      <directionalLight
        position={[16, height + 20, 8]}
        intensity={2.2}
        color="#9bc9dc"
        castShadow
        shadow-mapSize={[4096, 4096]}
        shadow-bias={-0.0004}
        shadow-camera-left={-46}
        shadow-camera-right={46}
        shadow-camera-top={46}
        shadow-camera-bottom={-46}
        shadow-camera-near={1}
        shadow-camera-far={120}
      />
      <directionalLight position={[-12, 10, -6]} intensity={0.5} color="#16465d" />
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Le campus : esplanade, pelouses, arbres, bassin                     */
/* ------------------------------------------------------------------ */

function Campus() {
  const trees = useMemo(
    () => [[-8, -2.5], [-8, 3.5], [-2.8, -8], [3.5, -8], [8, -2.5], [-8, -8], [8, -8], [-8, 8], [8, 8]] as const,
    [],
  );
  return (
    <group>
      {/* Pelouse carrée du campus, bordée d'un trottoir */}
      <RoundedBox args={[CAMPUS_HALF * 2 + 0.6, 0.06, CAMPUS_HALF * 2 + 0.6]} radius={0.03} position-y={0.02} receiveShadow>
        <meshStandardMaterial color="#182638" />
      </RoundedBox>
      <RoundedBox args={[CAMPUS_HALF * 2 - 0.4, 0.07, CAMPUS_HALF * 2 - 0.4]} radius={0.03} position-y={0.03} receiveShadow>
        <meshStandardMaterial color={LAWN} />
      </RoundedBox>
      {/* Esplanade */}
      <RoundedBox args={[W + 5, 0.1, D + 5]} radius={0.05} position-y={0.04} receiveShadow>
        <meshStandardMaterial color={PLAZA} />
      </RoundedBox>
      {/* Bassin devant l'entrée */}
      <RoundedBox args={[5, 0.06, 1.6]} radius={0.03} position={[0, 0.1, D / 2 + 1.5]} receiveShadow>
        <meshStandardMaterial color="#17445a" emissive="#0b2738" emissiveIntensity={0.25} metalness={0.45} roughness={0.12} />
      </RoundedBox>
      {/* Allée vers le rond-point */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.095, (D / 2 + 2.5 + CAMPUS_HALF) / 2]} receiveShadow>
        <planeGeometry args={[1.4, CAMPUS_HALF - D / 2 - 2.5]} />
        <meshStandardMaterial color="#263849" />
      </mesh>
      {trees.map(([x, z], i) => <Tree key={i} position={[x, 0.02, z]} scale={0.75 + (i % 3) * 0.12} />)}
    </group>
  );
}

function Tree({ position, scale }: { position: [number, number, number]; scale: number }) {
  return (
    <group position={position} scale={scale}>
      <mesh position-y={0.55} castShadow>
        <cylinderGeometry args={[0.05, 0.07, 1.1, 8]} />
        <meshStandardMaterial color="#263746" />
      </mesh>
      <mesh position-y={1.45} castShadow>
        <sphereGeometry args={[0.6, 24, 16]} />
        <meshStandardMaterial color="#17443b" emissive="#09251f" emissiveIntensity={0.12} roughness={0.9} />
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
  // Statut HomeboxServer : projet en pause → étage éteint (verre sombre, sans lumière intérieure)
  const lit = isFloorLit(floor);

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
        {floor.isLab ? (
          // Laboratoire R&D : verre bleu pétrole, plus sombre que les étages de bureaux
          <meshStandardMaterial color={hovered ? GLASS_HOVER : '#1f4e5f'} metalness={0.3} roughness={0.1} emissive={hovered ? '#1d4ed8' : '#0e7490'} emissiveIntensity={hovered ? 0.25 : 0.35} />
        ) : (
          <meshStandardMaterial color={hovered ? GLASS_HOVER : lobby ? '#173449' : lit ? GLASS : '#263746'} metalness={0.15} roughness={0.12} emissive={hovered ? '#1d4ed8' : lit ? '#ffe7b0' : '#000000'} emissiveIntensity={hovered ? 0.25 : lit ? 0.22 : 0} />
        )}
      </mesh>
      {/* Travées occupées : un voile coloré derrière le verre */}
      {panes.map((p, i) => (
        <mesh key={i} position={p.pos} rotation-y={p.rot}>
          <planeGeometry args={[W / MULLIONS - 0.06, glassH * 0.82]} />
          <meshStandardMaterial color={p.color} emissive={p.color} emissiveIntensity={0.55} transparent opacity={0.85} />
        </mesh>
      ))}
      <Mullions glassH={glassH} />
      {floor.isLab && (
        <>
          <mesh position={[0, 0.05 + glassH * 0.5, D / 2 - 0.02]}>
            <boxGeometry args={[W - 0.1, 0.07, 0.02]} />
            <meshStandardMaterial color="#22d3ee" emissive="#22d3ee" emissiveIntensity={1.2} />
          </mesh>
          <mesh position={[W / 2 - 0.02, 0.05 + glassH * 0.5, 0]}>
            <boxGeometry args={[0.02, 0.07, D - 0.1]} />
            <meshStandardMaterial color="#22d3ee" emissive="#22d3ee" emissiveIntensity={1.2} />
          </mesh>
        </>
      )}
      {lobby && <Entrance />}
    </group>
  );
}

/** Penthouse de la Direction : verre fumé bronze, dalle et liseré dorés, légèrement en retrait. */
function Penthouse({ y, onEnter }: { y: number; onEnter: () => void }) {
  const glassH = FLOOR_H - 0.1;
  return (
    <group position-y={y} onClick={(e) => { e.stopPropagation(); onEnter(); }}>
      <mesh position-y={0.05} castShadow receiveShadow>
        <boxGeometry args={[W + 0.3, 0.1, D + 0.3]} />
        <meshStandardMaterial color={SLAB} roughness={0.6} />
      </mesh>
      <mesh position-y={0.105}>
        <boxGeometry args={[W + 0.32, 0.02, D + 0.32]} />
        <meshStandardMaterial color="#b88b45" metalness={0.8} roughness={0.25} />
      </mesh>
      <mesh position-y={0.05 + glassH / 2} castShadow>
        <boxGeometry args={[W - 0.5, glassH, D - 0.5]} />
        <meshStandardMaterial color="#6b5a45" metalness={0.4} roughness={0.1} emissive="#3b2f22" emissiveIntensity={0.15} />
      </mesh>
      {/* Terrasse : garde-corps vitré devant le retrait */}
      <mesh position={[0, 0.35, D / 2 + 0.1]}>
        <boxGeometry args={[W + 0.2, 0.4, 0.03]} />
        <meshStandardMaterial color="#dbeafe" transparent opacity={0.5} roughness={0.05} />
      </mesh>
      <mesh position={[W / 2 + 0.1, 0.35, 0]}>
        <boxGeometry args={[0.03, 0.4, D + 0.2]} />
        <meshStandardMaterial color="#dbeafe" transparent opacity={0.5} roughness={0.05} />
      </mesh>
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
    () => makeLabelTexture(name, { bg: '#102238', fg: '#c8f7ff', width: 1024, height: 256, font: '600 120px system-ui, -apple-system, sans-serif' }),
    [name],
  );
  return (
    <group position={[-3.6, 0.09, D / 2 + 2.6]}>
      <mesh position-y={0.45} castShadow>
        <boxGeometry args={[2.2, 0.8, 0.16]} />
        <meshStandardMaterial color="#15283b" roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.45, 0.091]}>
        <planeGeometry args={[2.05, 0.52]} />
        <meshStandardMaterial map={tex} roughness={0.6} />
      </mesh>
    </group>
  );
}

/**
 * Enseigne « DEVSTREAM SOLUTIONS » fixée sur la façade avant (+z), en haut de la tour :
 * lettres pleines sur deux lignes, légèrement décollées du verre.
 */
function FacadeSign({ top }: { top: number }) {
  const z = D / 2 + 0.2; // devant les nez de dalle
  return (
    <group position={[0, 0, z]}>
      <Center position={[0, top - 0.95, 0]}>
        <Text3D font={fontBold as never} size={0.62} height={0.08} letterSpacing={0.06} curveSegments={3}>
          DEVSTREAM
          <meshStandardMaterial color="#67e8f9" emissive="#0891b2" emissiveIntensity={0.45} metalness={0.3} roughness={0.3} />
        </Text3D>
      </Center>
      <Center position={[0, top - 1.75, 0]}>
        <Text3D font={fontBold as never} size={0.42} height={0.06} letterSpacing={0.14} curveSegments={3}>
          SOLUTIONS
          <meshStandardMaterial color="#22d3ee" emissive="#0891b2" emissiveIntensity={0.4} metalness={0.3} roughness={0.3} />
        </Text3D>
      </Center>
    </group>
  );
}
