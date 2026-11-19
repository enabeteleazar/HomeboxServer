import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { IsoRig } from './IsoRig';
import * as THREE from 'three';
import type { Agent, Floor } from '../types';
import { STATUS_COLOR } from '../types';
import { makeCodeTexture, makeLabelTexture } from '../lib/textures';

const DESK_DX = 3;
const DESK_DZ = 3.2;
const MIN_DESKS = 4;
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
      <hemisphereLight args={['#e0e7ff', '#1e293b', 0.8]} />
      <directionalLight position={[8, 14, 10]} intensity={1.4} color="#fff7ed" />
      <pointLight position={[0, 3, 0]} intensity={6} distance={14} color="#fde68a" />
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
    </>
  );
}

function Room({ w, d, floor }: { w: number; d: number; floor: Floor }) {
  const board = useMemo(
    () => makeLabelTexture(floor.name, { bg: '#f8fafc', fg: '#1e3a8a', font: '700 72px system-ui, sans-serif' }),
    [floor.name],
  );
  useEffect(() => () => board.dispose(), [board]);
  const wallH = 2.6;
  return (
    <group>
      {/* Sol */}
      <mesh rotation-x={-Math.PI / 2}>
        <planeGeometry args={[w, d]} />
        <meshStandardMaterial color="#a16207" roughness={0.8} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.005}>
        <planeGeometry args={[w - 1.2, d - 1.2]} />
        <meshStandardMaterial color="#475569" roughness={1} />
      </mesh>
      {/* Mur du fond (-z) avec baies vitrées sur la ville */}
      <mesh position={[0, wallH / 2, -d / 2]}>
        <boxGeometry args={[w, wallH, 0.15]} />
        <meshStandardMaterial color="#cbd5e1" />
      </mesh>
      {Array.from({ length: Math.floor(w / 2.2) }, (_, i) => (
        <mesh key={i} position={[(i - (Math.floor(w / 2.2) - 1) / 2) * 2.2, 1.45, -d / 2 + 0.08]}>
          <planeGeometry args={[1.7, 1.3]} />
          <meshStandardMaterial color="#1e3a8a" emissive="#1d4ed8" emissiveIntensity={0.35} />
        </mesh>
      ))}
      {/* Mur de gauche (-x) avec le tableau blanc du projet */}
      <mesh position={[-w / 2, wallH / 2, 0]}>
        <boxGeometry args={[0.15, wallH, d]} />
        <meshStandardMaterial color="#e2e8f0" />
      </mesh>
      <mesh position={[-w / 2 + 0.09, 1.5, 0]} rotation-y={Math.PI / 2}>
        <planeGeometry args={[3.2, 1.6]} />
        <meshStandardMaterial map={board} />
      </mesh>
      <Plant position={[-w / 2 + 0.6, 0, -d / 2 + 0.6]} />
      <Plant position={[w / 2 - 0.6, 0, -d / 2 + 0.6]} />
      <WaterCooler position={[-w / 2 + 0.5, 0, d / 2 - 0.8]} />
    </group>
  );
}

function Plant({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position-y={0.25}>
        <cylinderGeometry args={[0.25, 0.2, 0.5, 12]} />
        <meshStandardMaterial color="#b45309" />
      </mesh>
      <mesh position-y={0.85}>
        <icosahedronGeometry args={[0.45, 0]} />
        <meshStandardMaterial color="#15803d" flatShading />
      </mesh>
    </group>
  );
}

function WaterCooler({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position-y={0.5}>
        <boxGeometry args={[0.45, 1, 0.45]} />
        <meshStandardMaterial color="#f1f5f9" />
      </mesh>
      <mesh position-y={1.25}>
        <cylinderGeometry args={[0.18, 0.18, 0.5, 12]} />
        <meshStandardMaterial color="#7dd3fc" transparent opacity={0.7} />
      </mesh>
    </group>
  );
}

interface WorkstationProps {
  position: [number, number, number];
  agent: Agent | null;
  selected: boolean;
  onSelect: (id: string | null) => void;
}

/** Un poste de travail : bureau, écran, chaise et, s'il est là, l'agent. */
function Workstation({ position, agent, selected, onSelect }: WorkstationProps) {
  const status = agent?.status ?? 'away';
  const present = agent && status !== 'away';
  const screenTex = useMemo(() => makeCodeTexture(), []);
  useEffect(() => () => screenTex.dispose(), [screenTex]);

  useFrame((_, dt) => {
    if (status === 'working') screenTex.offset.y -= dt * 0.12;
  });

  const screenOn = status === 'working' || status === 'waiting';
  return (
    <group
      position={position}
      onClick={(e) => { if (agent) { e.stopPropagation(); onSelect(agent.id); } }}
      onPointerOver={() => { if (agent) document.body.style.cursor = 'pointer'; }}
      onPointerOut={() => { document.body.style.cursor = ''; }}
    >
      {/* Bureau : l'agent est assis côté +z et regarde vers le fond (-z) */}
      <mesh position-y={0.72}>
        <boxGeometry args={[1.8, 0.06, 0.9]} />
        <meshStandardMaterial color="#e7e5e4" />
      </mesh>
      {[-0.82, 0.82].map((x) => (
        <mesh key={x} position={[x, 0.36, 0]}>
          <boxGeometry args={[0.06, 0.72, 0.8]} />
          <meshStandardMaterial color="#57534e" />
        </mesh>
      ))}
      {/* Écran, tourné vers l'agent (et donc vers la caméra) */}
      <mesh position={[0, 1.12, -0.25]}>
        <boxGeometry args={[0.95, 0.6, 0.05]} />
        <meshStandardMaterial color="#1c1917" />
      </mesh>
      <mesh position={[0, 1.12, -0.22]}>
        <planeGeometry args={[0.87, 0.52]} />
        {screenOn ? (
          <meshStandardMaterial map={screenTex} emissive="#ffffff" emissiveMap={screenTex} emissiveIntensity={0.9} />
        ) : (
          <meshStandardMaterial color={status === 'idle' ? '#1e3a8a' : '#0c0a09'} emissive={status === 'idle' ? '#1d4ed8' : '#000'} emissiveIntensity={0.4} />
        )}
      </mesh>
      <mesh position={[0, 0.82, -0.25]}>
        <boxGeometry args={[0.08, 0.2, 0.08]} />
        <meshStandardMaterial color="#1c1917" />
      </mesh>
      {/* Clavier */}
      <mesh position={[0, 0.765, 0.12]}>
        <boxGeometry args={[0.6, 0.03, 0.2]} />
        <meshStandardMaterial color="#44403c" />
      </mesh>
      {status === 'idle' && <Mug />}
      <Chair pushedOut={!present} color={agent?.color ?? '#475569'} />
      {present && agent && <Person agent={agent} />}
      {selected && (
        <mesh rotation-x={-Math.PI / 2} position={[0, 0.01, 0.5]}>
          <ringGeometry args={[1.05, 1.2, 40]} />
          <meshBasicMaterial color={agent?.color ?? '#fff'} />
        </mesh>
      )}
      {agent && (
        <Html position={[0, 2.3, 0.7]} center zIndexRange={[20, 0]} style={{ pointerEvents: 'none' }}>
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

function Mug() {
  return (
    <mesh position={[0.6, 0.82, 0.15]}>
      <cylinderGeometry args={[0.06, 0.05, 0.14, 12]} />
      <meshStandardMaterial color="#dc2626" />
    </mesh>
  );
}

function Chair({ pushedOut, color }: { pushedOut: boolean; color: string }) {
  return (
    <group position={[pushedOut ? 0.5 : 0, 0, pushedOut ? 1.2 : 0.85]} rotation-y={pushedOut ? 0.6 : 0}>
      <mesh position-y={0.25}>
        <cylinderGeometry args={[0.04, 0.04, 0.4]} />
        <meshStandardMaterial color="#334155" />
      </mesh>
      <mesh position-y={0.05}>
        <cylinderGeometry args={[0.3, 0.3, 0.04, 5]} />
        <meshStandardMaterial color="#334155" />
      </mesh>
      <mesh position-y={0.47}>
        <boxGeometry args={[0.55, 0.08, 0.5]} />
        <meshStandardMaterial color={color} />
      </mesh>
      <mesh position={[0, 0.85, 0.24]}>
        <boxGeometry args={[0.55, 0.7, 0.07]} />
        <meshStandardMaterial color={color} />
      </mesh>
    </group>
  );
}

const SKIN = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac'];

/** L'agent assis : il tape quand il travaille, lève la main quand il t'attend, s'étire en pause. */
function Person({ agent }: { agent: Agent }) {
  const body = useRef<THREE.Group>(null);
  const head = useRef<THREE.Mesh>(null);
  const armL = useRef<THREE.Group>(null);
  const armR = useRef<THREE.Group>(null);
  const skin = SKIN[parseInt(agent.id.replace(/[^0-9a-f]/gi, '').slice(0, 6) || '0', 16) % SKIN.length];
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
        {/* Torse */}
        <mesh position-y={0.9}>
          <capsuleGeometry args={[0.2, 0.35, 4, 12]} />
          <meshStandardMaterial color={agent.color} />
        </mesh>
        {/* Tête */}
        <mesh ref={head} position-y={1.42}>
          <sphereGeometry args={[0.17, 16, 16]} />
          <meshStandardMaterial color={skin} />
        </mesh>
        {/* Bras : pivot à l'épaule */}
        {([['L', -0.25, armL], ['R', 0.25, armR]] as const).map(([k, x, ref]) => (
          <group key={k} ref={ref} position={[x, 1.1, 0]}>
            <mesh position-y={-0.2}>
              <capsuleGeometry args={[0.06, 0.3, 4, 8]} />
              <meshStandardMaterial color={agent.color} />
            </mesh>
          </group>
        ))}
      </group>
      {/* Jambes */}
      {[-0.1, 0.1].map((x) => (
        <mesh key={x} position={[x, 0.55, -0.2]} rotation-x={Math.PI / 2}>
          <capsuleGeometry args={[0.07, 0.3, 4, 8]} />
          <meshStandardMaterial color="#1e293b" />
        </mesh>
      ))}
    </group>
  );
}
