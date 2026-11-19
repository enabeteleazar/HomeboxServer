import { useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { IsoRig } from './IsoRig';
import * as THREE from 'three';
import type { Floor, Tower } from '../types';
import { STATUS_COLOR } from '../types';
import { floorLabel } from '../lib/useTower';
import { makeLabelTexture } from '../lib/textures';

export const FLOOR_H = 1.25;
const W = 6;
const D = 6;
const WINDOWS_PER_FACE = 6;
const TOWER_CAM: [number, number, number] = [30, 24, 30];

interface Props {
  tower: Tower;
  onEnter: (index: number) => void;
}

export function TowerScene({ tower, onEnter }: Props) {
  const height = tower.floors.length * FLOOR_H;
  const [hovered, setHovered] = useState<number | null>(null);
  return (
    <>
      <IsoRig
        center={[0, height / 2, 0]}
        offset={TOWER_CAM}
        fit={(w, h) => Math.min(h / (height * 0.95 + 8), w / 22)}
        shiftPx={{ mobile: 55 }}
        minZoom={8}
        maxZoom={120}
        minPolar={Math.PI / 4}
        maxPolar={Math.PI / 2.6}
      />
      <Lights />
      <Ground />
      {tower.floors.map((floor, i) => (
        <FloorBlock
          key={floor.id}
          floor={floor}
          index={i}
          hovered={hovered === i}
          onHover={(h) => setHovered((cur) => (h ? i : cur === i ? null : cur))}
          onEnter={() => onEnter(i)}
        />
      ))}
      <Roof y={height} name={tower.name} />
    </>
  );
}

function Lights() {
  return (
    <>
      <hemisphereLight args={['#bfdbfe', '#1e293b', 1.3]} />
      <directionalLight position={[12, 30, 8]} intensity={1.3} color="#fde68a" />
      <directionalLight position={[-10, 10, -14]} intensity={0.35} color="#a5b4fc" />
    </>
  );
}

function Ground() {
  const trees = useMemo(
    () => [[-7, -5], [-8, 2], [7, -7], [-5, 8], [8.5, 4], [3, 9]] as const,
    [],
  );
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position-y={-0.02}>
        <circleGeometry args={[16, 48]} />
        <meshStandardMaterial color="#1e293b" />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0}>
        <planeGeometry args={[W + 3, D + 3]} />
        <meshStandardMaterial color="#334155" />
      </mesh>
      {trees.map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          <mesh position-y={0.4}>
            <cylinderGeometry args={[0.1, 0.14, 0.8]} />
            <meshStandardMaterial color="#78350f" />
          </mesh>
          <mesh position-y={1.2}>
            <coneGeometry args={[0.6, 1.4, 8]} />
            <meshStandardMaterial color="#166534" flatShading />
          </mesh>
        </group>
      ))}
    </group>
  );
}

interface FloorProps {
  floor: Floor;
  index: number;
  hovered: boolean;
  onHover: (h: boolean) => void;
  onEnter: () => void;
}

function FloorBlock({ floor, index, hovered, onHover, onEnter }: FloorProps) {
  const y = index * FLOOR_H;
  const working = floor.agents.filter((a) => a.status === 'working' || a.status === 'waiting').length;
  const glassColor = floor.isLobby ? '#475569' : hovered ? '#3b82f6' : '#2b4a9e';

  // Une fenêtre allumée par agent présent, couleur selon son état. Les autres restent sombres.
  const windows = useMemo(() => {
    const active = floor.agents.filter((a) => a.status !== 'away');
    const slots: { pos: [number, number, number]; rot: number; color: string; lit: boolean }[] = [];
    const step = W / WINDOWS_PER_FACE;
    for (let face = 0; face < 2; face++) {
      for (let k = 0; k < WINDOWS_PER_FACE; k++) {
        const along = -W / 2 + step * (k + 0.5);
        const n = face * WINDOWS_PER_FACE + k;
        const agent = active[n];
        slots.push({
          pos: face === 0 ? [along, FLOOR_H * 0.52, D / 2 + 0.01] : [W / 2 + 0.01, FLOOR_H * 0.52, -along],
          rot: face === 0 ? 0 : Math.PI / 2,
          color: agent ? (agent.status === 'idle' ? '#fde68a' : '#fbbf24') : '#1e293b',
          lit: Boolean(agent),
        });
      }
    }
    return slots;
  }, [floor.agents]);

  return (
    <group
      position-y={y}
      onPointerOver={(e) => { e.stopPropagation(); onHover(true); document.body.style.cursor = 'pointer'; }}
      onPointerOut={() => { onHover(false); document.body.style.cursor = ''; }}
      onClick={(e) => { e.stopPropagation(); onEnter(); }}
    >
      {/* Dalle */}
      <mesh position-y={0.06}>
        <boxGeometry args={[W + 0.25, 0.12, D + 0.25]} />
        <meshStandardMaterial color={hovered ? '#e2e8f0' : '#94a3b8'} />
      </mesh>
      {/* Façade vitrée */}
      <mesh position-y={FLOOR_H / 2 + 0.06}>
        <boxGeometry args={[W, FLOOR_H - 0.12, D]} />
        <meshStandardMaterial color={glassColor} metalness={0.3} roughness={0.35} emissive={hovered ? '#1d4ed8' : '#000'} emissiveIntensity={0.4} />
      </mesh>
      {windows.map((w, i) => (
        <mesh key={i} position={w.pos} rotation-y={w.rot}>
          <planeGeometry args={[W / WINDOWS_PER_FACE - 0.18, FLOOR_H * 0.55]} />
          <meshStandardMaterial color={w.color} emissive={w.lit ? w.color : '#1e3a8a'} emissiveIntensity={w.lit ? 1.2 : 0.25} metalness={0.4} roughness={0.2} />
        </mesh>
      ))}
      {floor.isLobby && <LobbyDoor />}
      <Html position={[-W / 2 - 0.2, FLOOR_H / 2, D / 2]} center={false} zIndexRange={[10, 0]} style={{ pointerEvents: 'none' }}>
        <div className={`floor-tag${hovered ? ' is-hovered' : ''}`}>
          <span className="floor-tag__num">{floorLabel(index)}</span>
          <span className="floor-tag__name">{floor.name}</span>
          {floor.agents.length > 0 && (
            <span className="floor-tag__count" style={{ color: working ? STATUS_COLOR.working : undefined }}>
              {working > 0 ? `● ${working}` : floor.agents.length}
            </span>
          )}
        </div>
      </Html>
    </group>
  );
}

function LobbyDoor() {
  return (
    <mesh position={[0, 0.5, D / 2 + 0.02]}>
      <planeGeometry args={[1.4, 0.85]} />
      <meshStandardMaterial color="#fef3c7" emissive="#fbbf24" emissiveIntensity={0.6} />
    </mesh>
  );
}

function Roof({ y, name }: { y: number; name: string }) {
  const light = useRef<THREE.MeshStandardMaterial>(null);
  const sign = useMemo(
    () => makeLabelTexture(name.toUpperCase(), { bg: '#0b1020', fg: '#38bdf8', width: 1024, height: 160, font: '800 110px system-ui, sans-serif' }),
    [name],
  );
  useFrame(({ clock }) => {
    if (light.current) light.current.emissiveIntensity = Math.sin(clock.elapsedTime * 3) > 0.3 ? 3 : 0.2;
  });
  return (
    <group position-y={y}>
      <mesh position-y={0.1}>
        <boxGeometry args={[W + 0.4, 0.2, D + 0.4]} />
        <meshStandardMaterial color="#64748b" />
      </mesh>
      <mesh position={[0, 0.65, D / 2 - 0.2]}>
        <planeGeometry args={[W - 0.4, 0.9]} />
        <meshStandardMaterial map={sign} emissive="#ffffff" emissiveMap={sign} emissiveIntensity={0.9} />
      </mesh>
      <mesh position={[-1.5, 1.6, -1.5]}>
        <cylinderGeometry args={[0.05, 0.08, 3]} />
        <meshStandardMaterial color="#cbd5e1" />
      </mesh>
      <mesh position={[-1.5, 3.15, -1.5]}>
        <sphereGeometry args={[0.15, 12, 12]} />
        <meshStandardMaterial ref={light} color="#ef4444" emissive="#ef4444" />
      </mesh>
    </group>
  );
}
