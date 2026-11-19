import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Grid, Stars } from '@react-three/drei';
import { Bloom, EffectComposer, Vignette } from '@react-three/postprocessing';
import * as THREE from 'three';
import { IsoRig } from './IsoRig';
import type { Floor, Tower } from '../types';
import { STATUS_COLOR } from '../types';
import { makeLabelTexture } from '../lib/textures';

export const FLOOR_H = 1.25;
const BASE = 6; // largeur au pied de la tour
const TAPER = 0.22; // la tour s'affine de 22 % jusqu'au sommet
const TWIST = 0.045; // rotation par étage (rad) : la tour vrille en montant
const WINDOWS_PER_FACE = 6;
const TOWER_CAM: [number, number, number] = [30, 24, 30];

const NEON = '#22d3ee';
const NEON_HOVER = '#f0abfc';
const GLASS = '#0a1830';

const widthAt = (i: number, n: number) => BASE * (1 - TAPER * (i / Math.max(1, n - 1)));

interface Props {
  tower: Tower;
  onEnter: (index: number) => void;
  hovered: number | null;
  onHover: (index: number | null) => void;
}

export function TowerScene({ tower, onEnter, hovered, onHover }: Props) {
  const n = tower.floors.length;
  const height = n * FLOOR_H;
  const busy = tower.stats.working > 0;
  return (
    <>
      <IsoRig
        center={[0, height / 2, 0]}
        offset={TOWER_CAM}
        fit={(w, h) => Math.min(h / (height * 0.95 + 9), w / 14)}
        minZoom={8}
        maxZoom={120}
        minPolar={Math.PI / 4}
        maxPolar={Math.PI / 2.6}
      />
      <fog attach="fog" args={['#05070f', 40, 95]} />
      <Lights />
      <Stars radius={60} depth={30} count={1500} factor={3} fade speed={0.6} />
      <Plaza />
      {tower.floors.map((floor, i) => (
        <FloorBlock
          key={floor.id}
          floor={floor}
          index={i}
          count={n}
          hovered={hovered === i}
          onHover={(h) => { if (h) onHover(i); else if (hovered === i) onHover(null); }}
          onEnter={() => onEnter(i)}
        />
      ))}
      <ScanRing height={height} count={n} fast={busy} />
      <Crown y={height} topWidth={widthAt(n - 1, n)} twist={(n - 1) * TWIST} name={tower.name} />
      <EffectComposer multisampling={0}>
        <Bloom mipmapBlur intensity={1.1} luminanceThreshold={0.55} luminanceSmoothing={0.2} radius={0.7} />
        <Vignette eskil={false} offset={0.25} darkness={0.7} />
      </EffectComposer>
    </>
  );
}

function Lights() {
  return (
    <>
      <ambientLight intensity={0.25} color="#6366f1" />
      <hemisphereLight args={['#67e8f9', '#0b1020', 0.6]} />
      <directionalLight position={[14, 30, 10]} intensity={1.6} color="#e0f2fe" />
      <directionalLight position={[-12, 8, -14]} intensity={0.5} color="#a21caf" />
      <pointLight position={[0, 1.5, 6]} intensity={30} distance={14} color={NEON} />
    </>
  );
}

/** Esplanade : grille lumineuse, anneaux au pied de la tour, bornes holographiques. */
function Plaza() {
  const pylons = useMemo(() => [[-8, -6], [-9, 3], [8, -8], [-5, 9], [9.5, 4], [3.5, 10]] as const, []);
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.03}>
        <circleGeometry args={[40, 64]} />
        <meshStandardMaterial color="#050814" />
      </mesh>
      <Grid
        position-y={-0.01}
        args={[80, 80]}
        cellSize={1}
        cellThickness={0.5}
        cellColor="#1e3a5f"
        sectionSize={5}
        sectionThickness={1.1}
        sectionColor="#0e7490"
        fadeDistance={45}
        fadeStrength={1.5}
        infiniteGrid
      />
      {/* Socle */}
      <mesh position-y={0.08}>
        <cylinderGeometry args={[6.2, 6.6, 0.16, 6]} />
        <meshStandardMaterial color="#0b1222" metalness={0.4} roughness={0.6} />
      </mesh>
      {[6.9, 8.2].map((r, i) => (
        <mesh key={r} rotation-x={-Math.PI / 2} position-y={0.02}>
          <ringGeometry args={[r, r + (i ? 0.04 : 0.08), 6]} />
          <meshBasicMaterial color={i ? '#a855f7' : NEON} toneMapped={false} />
        </mesh>
      ))}
      {pylons.map(([x, z], i) => <Pylon key={i} position={[x, 0, z]} phase={i} />)}
    </group>
  );
}

function Pylon({ position, phase }: { position: [number, number, number]; phase: number }) {
  const holo = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (!holo.current) return;
    holo.current.rotation.y = clock.elapsedTime * 0.8 + phase;
    holo.current.position.y = 1.5 + Math.sin(clock.elapsedTime * 1.5 + phase) * 0.12;
  });
  const color = phase % 2 ? '#a855f7' : NEON;
  return (
    <group position={position}>
      <mesh position-y={0.5}>
        <cylinderGeometry args={[0.07, 0.12, 1, 6]} />
        <meshStandardMaterial color="#1e293b" metalness={0.9} roughness={0.3} />
      </mesh>
      <mesh position-y={1.02}>
        <cylinderGeometry args={[0.14, 0.14, 0.04, 16]} />
        <meshBasicMaterial color={color} toneMapped={false} />
      </mesh>
      <mesh ref={holo} position-y={1.5}>
        <octahedronGeometry args={[0.22, 0]} />
        <meshBasicMaterial color={color} wireframe toneMapped={false} />
      </mesh>
    </group>
  );
}

/** Cadre lumineux carré (4 barres) : un liseré sans face pleine. */
function NeonFrame({ size, y, color, thickness = 0.03, opacity = 1 }: { size: number; y: number; color: string; thickness?: number; opacity?: number }) {
  const h = size / 2;
  const bars: [number, number, number, number][] = [
    [0, h, size + thickness, thickness], [0, -h, size + thickness, thickness],
    [h, 0, thickness, size], [-h, 0, thickness, size],
  ];
  return (
    <group position-y={y}>
      {bars.map(([x, z, sx, sz], i) => (
        <mesh key={i} position={[x, 0, z]}>
          <boxGeometry args={[sx, thickness, sz]} />
          <meshBasicMaterial color={color} toneMapped={false} transparent={opacity < 1} opacity={opacity} />
        </mesh>
      ))}
    </group>
  );
}

interface FloorProps {
  floor: Floor;
  index: number;
  count: number;
  hovered: boolean;
  onHover: (h: boolean) => void;
  onEnter: () => void;
}

function FloorBlock({ floor, index, count, hovered, onHover, onEnter }: FloorProps) {
  const w = widthAt(index, count);
  const glassH = FLOOR_H - 0.1;
  const edge = hovered ? NEON_HOVER : NEON;

  // Une baie allumée par agent présent, à la couleur de son état ; les autres restent éteintes.
  const windows = useMemo(() => {
    const active = floor.agents.filter((a) => a.status !== 'away');
    const step = w / WINDOWS_PER_FACE;
    const slots: { pos: [number, number, number]; rot: number; color: string | null }[] = [];
    for (let face = 0; face < 2; face++) {
      for (let k = 0; k < WINDOWS_PER_FACE; k++) {
        const along = -w / 2 + step * (k + 0.5);
        const agent = active[face * WINDOWS_PER_FACE + k];
        slots.push({
          pos: face === 0 ? [along, 0.05 + glassH / 2, w / 2 + 0.006] : [w / 2 + 0.006, 0.05 + glassH / 2, -along],
          rot: face === 0 ? 0 : Math.PI / 2,
          color: agent ? STATUS_COLOR[agent.status] : null,
        });
      }
    }
    return slots;
  }, [floor.agents, w, glassH]);

  const corners = useMemo(
    () => [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([x, z]) => [x * (w / 2), z * (w / 2)] as const),
    [w],
  );

  return (
    <group
      position-y={index * FLOOR_H + 0.16}
      rotation-y={index * TWIST}
      onPointerOver={(e) => { e.stopPropagation(); onHover(true); document.body.style.cursor = 'pointer'; }}
      onPointerOut={() => { onHover(false); document.body.style.cursor = ''; }}
      onClick={(e) => { e.stopPropagation(); onEnter(); }}
    >
      {/* Dalle sombre + liseré néon */}
      <mesh position-y={0.03}>
        <boxGeometry args={[w + 0.3, 0.06, w + 0.3]} />
        <meshStandardMaterial color="#0f172a" metalness={0.9} roughness={0.25} />
      </mesh>
      <NeonFrame size={w + 0.3} y={0.065} color={edge} opacity={hovered ? 1 : 0.8} />
      {/* Verre teinté */}
      <mesh position-y={0.05 + glassH / 2}>
        <boxGeometry args={[w, glassH, w]} />
        <meshStandardMaterial
          color={hovered ? '#1e3a8a' : floor.isLobby ? '#111c33' : GLASS}
          metalness={0.95}
          roughness={0.12}
          emissive={hovered ? '#7c3aed' : '#0c4a6e'}
          emissiveIntensity={hovered ? 0.35 : 0.12}
        />
      </mesh>
      {/* Baies */}
      {windows.map((win, i) => (
        <mesh key={i} position={win.pos} rotation-y={win.rot}>
          <planeGeometry args={[w / WINDOWS_PER_FACE - 0.14, glassH * 0.7]} />
          {win.color ? (
            <meshBasicMaterial color={win.color} toneMapped={false} />
          ) : (
            <meshStandardMaterial color="#0b1a33" emissive="#1e40af" emissiveIntensity={0.18} metalness={0.9} roughness={0.1} />
          )}
        </mesh>
      ))}
      {/* Arêtes lumineuses : d'étage en étage elles dessinent la vrille de la tour */}
      {corners.map(([x, z], i) => (
        <mesh key={i} position={[x, 0.05 + glassH / 2, z]}>
          <boxGeometry args={[0.06, glassH, 0.06]} />
          <meshBasicMaterial color={i === 0 ? '#e879f9' : edge} toneMapped={false} />
        </mesh>
      ))}
      {floor.isLobby && <LobbyGate w={w} />}
    </group>
  );
}

function LobbyGate({ w }: { w: number }) {
  return (
    <group position={[0, 0, w / 2 + 0.02]}>
      <mesh position-y={0.5}>
        <planeGeometry args={[1.6, 0.9]} />
        <meshBasicMaterial color="#67e8f9" toneMapped={false} transparent opacity={0.55} />
      </mesh>
      <mesh position-y={0.97}>
        <boxGeometry args={[1.8, 0.05, 0.05]} />
        <meshBasicMaterial color="#e879f9" toneMapped={false} />
      </mesh>
    </group>
  );
}

/** Anneau de scan qui balaie la tour de bas en haut ; plus rapide quand des agents travaillent. */
function ScanRing({ height, count, fast }: { height: number; count: number; fast: boolean }) {
  const ref = useRef<THREE.Mesh>(null);
  const t = useRef(0);
  useFrame((_, dt) => {
    if (!ref.current) return;
    t.current = (t.current + dt * (fast ? 0.22 : 0.08)) % 1;
    const y = t.current * height;
    const i = Math.min(count - 1, y / FLOOR_H);
    const s = widthAt(i, count) / BASE;
    ref.current.position.y = y + 0.2;
    ref.current.rotation.y = i * TWIST;
    ref.current.scale.set(s, 1, s);
    (ref.current.material as THREE.MeshBasicMaterial).opacity = Math.sin(t.current * Math.PI) * 0.9;
  });
  return (
    <mesh ref={ref}>
      <boxGeometry args={[BASE + 0.5, 0.04, BASE + 0.5]} />
      <meshBasicMaterial color="#a5f3fc" toneMapped={false} transparent wireframe={false} depthWrite={false} />
    </mesh>
  );
}

/** Couronne : flèche, anneaux holographiques, balise et enseigne flottante. */
function Crown({ y, topWidth, twist, name }: { y: number; topWidth: number; twist: number; name: string }) {
  const ring1 = useRef<THREE.Mesh>(null);
  const ring2 = useRef<THREE.Mesh>(null);
  const beacon = useRef<THREE.MeshBasicMaterial>(null);
  const sign = useRef<THREE.Group>(null);
  const tex = useMemo(
    () => makeLabelTexture(name.toUpperCase(), { bg: 'transparent', fg: '#67e8f9', width: 1024, height: 160, font: '800 104px system-ui, sans-serif' }),
    [name],
  );
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (ring1.current) ring1.current.rotation.z = t * 0.6;
    if (ring2.current) ring2.current.rotation.z = -t * 0.4;
    if (beacon.current) beacon.current.color.set(Math.sin(t * 3) > 0.4 ? '#f43f5e' : '#4c0519');
    if (sign.current) sign.current.position.y = 1.15 + Math.sin(t * 1.2) * 0.06;
  });
  return (
    <group position-y={y + 0.16} rotation-y={twist}>
      {/* Toit */}
      <mesh position-y={0.08}>
        <boxGeometry args={[topWidth + 0.3, 0.16, topWidth + 0.3]} />
        <meshStandardMaterial color="#0b1222" metalness={0.3} roughness={0.7} />
      </mesh>
      <NeonFrame size={topWidth + 0.3} y={0.17} color="#e879f9" />
      {/* Plateforme hexagonale */}
      <mesh position-y={0.3}>
        <cylinderGeometry args={[1.5, 1.7, 0.25, 6]} />
        <meshStandardMaterial color="#111827" metalness={0.5} roughness={0.5} />
      </mesh>
      {/* Flèche */}
      <mesh position-y={2.4}>
        <coneGeometry args={[0.45, 4, 6]} />
        <meshStandardMaterial color="#0b1a33" metalness={1} roughness={0.15} emissive="#0e7490" emissiveIntensity={0.3} />
      </mesh>
      <mesh position-y={2.4}>
        <coneGeometry args={[0.47, 4.02, 6]} />
        <meshBasicMaterial color={NEON} wireframe toneMapped={false} transparent opacity={0.35} />
      </mesh>
      <mesh ref={ring1} position-y={2} rotation-x={Math.PI / 2}>
        <torusGeometry args={[1.25, 0.03, 8, 64]} />
        <meshBasicMaterial color={NEON} toneMapped={false} />
      </mesh>
      <mesh ref={ring2} position-y={3.1} rotation-x={Math.PI / 2.2}>
        <torusGeometry args={[0.85, 0.025, 8, 48]} />
        <meshBasicMaterial color="#e879f9" toneMapped={false} />
      </mesh>
      <mesh position-y={4.5}>
        <sphereGeometry args={[0.12, 12, 12]} />
        <meshBasicMaterial ref={beacon} color="#f43f5e" toneMapped={false} />
      </mesh>
      {/* Enseigne holographique, face à la caméra côté gauche */}
      <group ref={sign} position={[0, 1.15, topWidth / 2 + 0.25]}>
        <mesh>
          <planeGeometry args={[topWidth + 0.6, 0.5]} />
          <meshBasicMaterial map={tex} transparent toneMapped={false} depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
      </group>
    </group>
  );
}
