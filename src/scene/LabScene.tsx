// Étage laboratoire (R&D) : un dossier hors des projets, par défaut /srv/Neron.
// Design propre à cet étage : sol époxy et bandes de sécurité, noyau IA au centre, paillasses,
// bras robotisé, imprimante 3D, baie de calcul, écran des modules et tableau d'équations.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import { IsoRig } from './IsoRig';
import { Plant, Workstation } from './FloorScene';
import type { Floor } from '../types';
import { formatMonth, formatUsd } from '../types';
import { timeAgo } from '../lib/useTower';

const W = 16;
const D = 11;
const WALL_H = 3;
const ROOM_CAM: [number, number, number] = [14, 14, 14];
const CYAN = '#22d3ee';
const LAB_WHITE = '#f4f7fb';
const STEEL = '#94a3b8';

/** Postes des agents : deux rangées de trois paillasses dans la moitié gauche. */
const SLOTS: [number, number, number][] = [
  [-5, 0, -1.4], [-2, 0, -1.4], [1, 0, -1.4],
  [-5, 0, 2.2], [-2, 0, 2.2], [1, 0, 2.2],
];

interface Props {
  floor: Floor;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  /** Clic sur l'écran des modules : suivi des coûts de l'étage. */
  onOpenCost?: () => void;
}

export function LabScene({ floor, selectedId, onSelect, onOpenCost }: Props) {
  return (
    <>
      <IsoRig
        center={[0, 0.6, 0]}
        offset={ROOM_CAM}
        topInset={{ desktop: 215, mobile: 235 }}
        fit={(w, h) => Math.min(w / ((W + D) * 0.78), h / ((W + D) * 0.5 + 3.5))}
        minZoom={12}
        maxZoom={200}
        minPolar={Math.PI / 5}
        maxPolar={Math.PI / 2.4}
      />
      {/* Éclairage froid de laboratoire, et la lueur du noyau */}
      <hemisphereLight args={['#eef6ff', '#2a3442', 1.3]} />
      <directionalLight
        position={[6, 12, 9]}
        intensity={1.6}
        color="#f1f7ff"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0005}
        shadow-camera-left={-14}
        shadow-camera-right={14}
        shadow-camera-top={14}
        shadow-camera-bottom={-14}
      />
      <pointLight position={[4.5, 2, -1.6]} intensity={6} distance={7} color={CYAN} />

      <mesh rotation-x={-Math.PI / 2} position-y={0.001} onClick={() => onSelect(null)} visible={false}>
        <planeGeometry args={[W, D]} />
      </mesh>

      <LabRoom />
      <ModulesScreen position={[-2, 1.75, -D / 2 + 0.08]} floor={floor} onOpen={onOpenCost} />
      <Whiteboard position={[5.2, 1.6, -D / 2 + 0.07]} />
      <ComputeRacks position={[-W / 2 + 0.45, 0, -3.6]} />
      <AiCore position={[4.5, 0, -1.6]} />
      <RobotArmBench position={[5, 0, 2.8]} />
      <Printer3D position={[W / 2 - 0.75, 0, 0.3]} />
      <Plant position={[-W / 2 + 0.6, 0, D / 2 - 0.7]} tall />

      {SLOTS.map((pos, i) => (
        <group key={floor.agents[i]?.id ?? `bench-${i}`}>
          <Workstation position={pos} agent={floor.agents[i] ?? null} selected={floor.agents[i]?.id === selectedId} onSelect={onSelect} />
          <BenchGear position={[pos[0] - 0.62, 0.77, pos[2] - 0.05]} kind={i % 3} />
        </group>
      ))}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* La salle                                                            */
/* ------------------------------------------------------------------ */

function hazardTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 32;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, 128, 32);
  ctx.fillStyle = '#1f2937';
  for (let x = -32; x < 160; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 32);
    ctx.lineTo(x + 16, 32);
    ctx.lineTo(x + 32, 0);
    ctx.lineTo(x + 16, 0);
    ctx.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function LabRoom() {
  const stripes = useMemo(() => {
    const along = hazardTexture();
    along.repeat.set(W / 0.6, 1);
    const across = hazardTexture();
    across.repeat.set(D / 0.6, 1);
    return { along, across };
  }, []);
  useEffect(() => () => { stripes.along.dispose(); stripes.across.dispose(); }, [stripes]);
  return (
    <group>
      {/* Sol époxy gris-bleu, brillant */}
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[W, D]} />
        <meshStandardMaterial color="#9aa9bb" roughness={0.25} metalness={0.15} />
      </mesh>
      {/* Bandes de sécurité jaunes et noires le long des murs et autour du noyau */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.004, D / 2 - 0.15]}>
        <planeGeometry args={[W, 0.3]} />
        <meshBasicMaterial map={stripes.along} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} rotation-z={Math.PI / 2} position={[W / 2 - 0.15, 0.004, 0]}>
        <planeGeometry args={[D, 0.3]} />
        <meshBasicMaterial map={stripes.across} />
      </mesh>
      {/* Zone du noyau : anneau de sécurité au sol */}
      <mesh rotation-x={-Math.PI / 2} position={[4.5, 0.005, -1.6]}>
        <ringGeometry args={[1.9, 2.05, 6]} />
        <meshBasicMaterial color="#facc15" />
      </mesh>
      {/* Murs : blanc labo, plinthe et bande lumineuse bleue */}
      <mesh position={[0, WALL_H / 2, -D / 2]} receiveShadow>
        <boxGeometry args={[W, WALL_H, 0.12]} />
        <meshStandardMaterial color={LAB_WHITE} />
      </mesh>
      <mesh position={[-W / 2, WALL_H / 2, 0]} receiveShadow>
        <boxGeometry args={[0.12, WALL_H, D]} />
        <meshStandardMaterial color={LAB_WHITE} />
      </mesh>
      <mesh position={[0, 2.85, -D / 2 + 0.07]}>
        <boxGeometry args={[W, 0.05, 0.02]} />
        <meshStandardMaterial color={CYAN} emissive={CYAN} emissiveIntensity={0.9} />
      </mesh>
      <mesh position={[-W / 2 + 0.07, 2.85, 0]}>
        <boxGeometry args={[0.02, 0.05, D]} />
        <meshStandardMaterial color={CYAN} emissive={CYAN} emissiveIntensity={0.9} />
      </mesh>
      <mesh position={[0, 0.06, -D / 2 + 0.07]}>
        <boxGeometry args={[W, 0.12, 0.02]} />
        <meshStandardMaterial color="#334155" />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Noyau IA                                                            */
/* ------------------------------------------------------------------ */

/** Noyau IA « Neron » : cylindre de verre, sphère qui pulse, anneaux en rotation. */
function AiCore({ position }: { position: [number, number, number] }) {
  const ringA = useRef<THREE.Mesh>(null);
  const ringB = useRef<THREE.Mesh>(null);
  const ringC = useRef<THREE.Mesh>(null);
  const orb = useRef<THREE.Mesh>(null);
  const orbMat = useRef<THREE.MeshStandardMaterial>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (ringA.current) { ringA.current.rotation.x = t * 0.7; ringA.current.rotation.y = t * 0.3; }
    if (ringB.current) { ringB.current.rotation.y = -t * 0.9; ringB.current.rotation.z = t * 0.4; }
    if (ringC.current) ringC.current.rotation.z = t * 0.5;
    if (orb.current) orb.current.position.y = 1.55 + Math.sin(t * 1.4) * 0.06;
    if (orbMat.current) orbMat.current.emissiveIntensity = 1.4 + Math.sin(t * 2.2) * 0.5;
  });
  return (
    <group position={position}>
      {/* Socle hexagonal */}
      <mesh position-y={0.15} castShadow receiveShadow>
        <cylinderGeometry args={[1.25, 1.4, 0.3, 6]} />
        <meshStandardMaterial color="#1f2937" metalness={0.6} roughness={0.35} />
      </mesh>
      <mesh position-y={0.31} rotation-x={-Math.PI / 2}>
        <ringGeometry args={[0.95, 1.1, 6]} />
        <meshStandardMaterial color={CYAN} emissive={CYAN} emissiveIntensity={1.2} />
      </mesh>
      {/* Colonne de verre */}
      <mesh position-y={1.55}>
        <cylinderGeometry args={[0.75, 0.75, 2.4, 32, 1, true]} />
        <meshStandardMaterial color="#a5f3fc" transparent opacity={0.16} roughness={0.05} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <mesh position-y={2.78}>
        <cylinderGeometry args={[0.8, 0.8, 0.08, 32]} />
        <meshStandardMaterial color="#334155" metalness={0.6} roughness={0.3} />
      </mesh>
      {/* Sphère qui pulse et anneaux */}
      <mesh ref={orb} position-y={1.55}>
        <icosahedronGeometry args={[0.32, 2]} />
        <meshStandardMaterial ref={orbMat} color="#67e8f9" emissive={CYAN} emissiveIntensity={1.5} roughness={0.2} />
      </mesh>
      <mesh ref={ringA} position-y={1.55}>
        <torusGeometry args={[0.55, 0.018, 8, 64]} />
        <meshStandardMaterial color={CYAN} emissive={CYAN} emissiveIntensity={1.4} />
      </mesh>
      <mesh ref={ringB} position-y={1.55}>
        <torusGeometry args={[0.45, 0.014, 8, 64]} />
        <meshStandardMaterial color="#a78bfa" emissive="#8b5cf6" emissiveIntensity={1.4} />
      </mesh>
      <mesh ref={ringC} position-y={0.55} rotation-x={Math.PI / 2}>
        <torusGeometry args={[0.65, 0.02, 8, 64]} />
        <meshStandardMaterial color={CYAN} emissive={CYAN} emissiveIntensity={1} />
      </mesh>
      {/* Câbles vers le sol */}
      {[0, 1, 2, 3].map((k) => {
        const a = (k * Math.PI) / 2 + Math.PI / 4;
        return (
          <mesh key={k} position={[Math.cos(a) * 1.05, 0.33, Math.sin(a) * 1.05]} rotation-y={-a}>
            <boxGeometry args={[0.5, 0.05, 0.08]} />
            <meshStandardMaterial color="#0f172a" />
          </mesh>
        );
      })}
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Équipements                                                         */
/* ------------------------------------------------------------------ */

/** Petit matériel sur chaque paillasse : oscilloscope, carte électronique ou flacons. */
function BenchGear({ position, kind }: { position: [number, number, number]; kind: number }) {
  if (kind === 0) {
    return (
      <group position={position}>
        <mesh position-y={0.1} castShadow>
          <boxGeometry args={[0.36, 0.2, 0.26]} />
          <meshStandardMaterial color="#e2e8f0" />
        </mesh>
        <mesh position={[0, 0.12, 0.131]}>
          <planeGeometry args={[0.2, 0.12]} />
          <meshStandardMaterial color="#064e3b" emissive="#10b981" emissiveIntensity={0.6} />
        </mesh>
      </group>
    );
  }
  if (kind === 1) {
    return (
      <group position={position}>
        <mesh position-y={0.012}>
          <boxGeometry args={[0.34, 0.02, 0.24]} />
          <meshStandardMaterial color="#15803d" />
        </mesh>
        {[[-0.08, -0.05], [0.07, 0.04], [0.1, -0.06]].map(([x, z], i) => (
          <mesh key={i} position={[x, 0.035, z]}>
            <boxGeometry args={[0.07, 0.03, 0.07]} />
            <meshStandardMaterial color="#111827" />
          </mesh>
        ))}
      </group>
    );
  }
  return (
    <group position={position}>
      {[-0.1, 0, 0.1].map((x, i) => (
        <mesh key={x} position={[x, 0.08, 0]}>
          <cylinderGeometry args={[0.035, 0.035, 0.16, 12]} />
          <meshStandardMaterial color={['#22d3ee', '#a78bfa', '#4ade80'][i]} transparent opacity={0.75} />
        </mesh>
      ))}
    </group>
  );
}

/** Paillasse avec un bras robotisé articulé qui « travaille ». */
function RobotArmBench({ position }: { position: [number, number, number] }) {
  const base = useRef<THREE.Group>(null);
  const shoulder = useRef<THREE.Group>(null);
  const elbow = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (base.current) base.current.rotation.y = Math.sin(t * 0.6) * 1.1;
    if (shoulder.current) shoulder.current.rotation.z = -0.5 + Math.sin(t * 0.9) * 0.35;
    if (elbow.current) elbow.current.rotation.z = 1.2 + Math.sin(t * 1.3 + 1) * 0.4;
  });
  const orange = '#f97316';
  return (
    <group position={position}>
      <RoundedBox args={[2.4, 0.08, 1.1]} radius={0.02} position-y={0.86} castShadow receiveShadow>
        <meshStandardMaterial color="#e5e7eb" />
      </RoundedBox>
      {[[-1.1, -0.45], [1.1, -0.45], [-1.1, 0.45], [1.1, 0.45]].map(([x, z], i) => (
        <mesh key={i} position={[x, 0.42, z]}>
          <boxGeometry args={[0.06, 0.84, 0.06]} />
          <meshStandardMaterial color={STEEL} metalness={0.6} roughness={0.3} />
        </mesh>
      ))}
      {/* Pièce en cours d'assemblage */}
      <mesh position={[0.65, 0.97, 0.1]} castShadow>
        <boxGeometry args={[0.32, 0.14, 0.32]} />
        <meshStandardMaterial color="#334155" />
      </mesh>
      {/* Bras : base tournante, épaule, coude, pince */}
      <group ref={base} position={[-0.4, 0.9, 0]}>
        <mesh position-y={0.08} castShadow>
          <cylinderGeometry args={[0.18, 0.22, 0.16, 20]} />
          <meshStandardMaterial color="#1f2937" />
        </mesh>
        <group ref={shoulder} position-y={0.2}>
          <mesh position-y={0.32} castShadow>
            <boxGeometry args={[0.13, 0.64, 0.13]} />
            <meshStandardMaterial color={orange} />
          </mesh>
          <group ref={elbow} position-y={0.64}>
            <mesh position-y={0.25} castShadow>
              <boxGeometry args={[0.1, 0.5, 0.1]} />
              <meshStandardMaterial color={orange} />
            </mesh>
            <mesh position-y={0.52}>
              <sphereGeometry args={[0.07, 12, 10]} />
              <meshStandardMaterial color="#1f2937" />
            </mesh>
            {[-0.04, 0.04].map((x) => (
              <mesh key={x} position={[x, 0.62, 0]}>
                <boxGeometry args={[0.025, 0.12, 0.05]} />
                <meshStandardMaterial color="#9ca3af" metalness={0.7} />
              </mesh>
            ))}
          </group>
        </group>
      </group>
    </group>
  );
}

/** Imprimante 3D fermée : cadre, vitre et plateau éclairé. */
function Printer3D({ position }: { position: [number, number, number] }) {
  const head = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (head.current) head.current.position.x = Math.sin(clock.elapsedTime * 2.2) * 0.22;
  });
  return (
    <group position={position} rotation-y={-Math.PI / 2}>
      <mesh position-y={0.4} castShadow receiveShadow>
        <boxGeometry args={[1, 0.8, 0.9]} />
        <meshStandardMaterial color="#e5e7eb" />
      </mesh>
      <mesh position-y={1.2} castShadow>
        <boxGeometry args={[0.9, 0.8, 0.8]} />
        <meshStandardMaterial color="#cbd5e1" transparent opacity={0.35} roughness={0.05} depthWrite={false} />
      </mesh>
      <mesh position-y={0.83}>
        <boxGeometry args={[0.7, 0.02, 0.6]} />
        <meshStandardMaterial color="#1e293b" emissive="#0ea5e9" emissiveIntensity={0.35} />
      </mesh>
      <mesh position={[0, 0.88, 0]}>
        <boxGeometry args={[0.2, 0.08, 0.2]} />
        <meshStandardMaterial color={CYAN} emissive={CYAN} emissiveIntensity={0.6} />
      </mesh>
      <mesh ref={head} position={[0, 1.4, 0]}>
        <boxGeometry args={[0.12, 0.1, 0.12]} />
        <meshStandardMaterial color="#f97316" />
      </mesh>
      <mesh position={[0, 1.42, 0]}>
        <boxGeometry args={[0.8, 0.03, 0.03]} />
        <meshStandardMaterial color={STEEL} metalness={0.6} />
      </mesh>
    </group>
  );
}

/** Baie de calcul : trois armoires, diodes en un seul InstancedMesh. */
function ComputeRacks({ position }: { position: [number, number, number] }) {
  const COUNT = 3 * 14;
  const leds = useRef<THREE.InstancedMesh>(null);
  const colors = useMemo(() => [new THREE.Color(CYAN), new THREE.Color('#a78bfa'), new THREE.Color('#1e293b')], []);
  useEffect(() => {
    const m = new THREE.Matrix4();
    for (let i = 0; i < COUNT; i++) {
      const r = Math.floor(i / 14), k = i % 14;
      m.setPosition(0.31, 0.3 + Math.floor(k / 2) * 0.24, -0.82 + r * 0.82 + (k % 2) * 0.16);
      leds.current?.setMatrixAt(i, m);
    }
    if (leds.current) leds.current.instanceMatrix.needsUpdate = true;
  }, [COUNT]);
  const acc = useRef(0);
  useFrame((_, dt) => {
    acc.current += dt;
    if (!leds.current || acc.current < 0.25) return;
    acc.current = 0;
    for (let i = 0; i < COUNT; i++) {
      const r = Math.random();
      leds.current.setColorAt(i, r < 0.55 ? colors[0] : r < 0.75 ? colors[1] : colors[2]);
    }
    if (leds.current.instanceColor) leds.current.instanceColor.needsUpdate = true;
  });
  return (
    <group position={position}>
      {[-0.82, 0, 0.82].map((z) => (
        <mesh key={z} position={[0, 1.05, z]} castShadow receiveShadow>
          <boxGeometry args={[0.6, 2.1, 0.78]} />
          <meshStandardMaterial color="#111827" metalness={0.4} roughness={0.4} />
        </mesh>
      ))}
      <instancedMesh ref={leds} args={[undefined, undefined, COUNT]}>
        <boxGeometry args={[0.01, 0.04, 0.1]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
    </group>
  );
}

/** Tableau blanc couvert d'équations et de schémas. */
function Whiteboard({ position }: { position: [number, number, number] }) {
  const tex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 768;
    c.height = 384;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.font = 'italic 34px Georgia, serif';
    ctx.fillStyle = '#1d4ed8';
    ctx.fillText('softmax(QKᵀ / √dₖ) · V', 40, 70);
    ctx.fillStyle = '#b91c1c';
    ctx.fillText('∇θ L = Σ ∂ℓ/∂θ', 40, 140);
    ctx.fillStyle = '#065f46';
    ctx.fillText('p(x) = Π p(xₜ | x<ₜ)', 40, 210);
    // Schéma : trois couches reliées
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    const layers = [[500, [80, 150, 220]], [600, [110, 190]], [690, [150]]] as const;
    for (let l = 0; l < layers.length - 1; l++) {
      for (const y1 of layers[l][1]) for (const y2 of layers[l + 1][1]) {
        ctx.beginPath(); ctx.moveTo(layers[l][0], y1); ctx.lineTo(layers[l + 1][0], y2); ctx.stroke();
      }
    }
    for (const [x, ys] of layers) for (const y of ys) { ctx.beginPath(); ctx.arc(x, y, 14, 0, Math.PI * 2); ctx.fillStyle = '#e0f2fe'; ctx.fill(); ctx.stroke(); }
    ctx.fillStyle = '#0f172a';
    ctx.font = '600 28px system-ui, sans-serif';
    ctx.fillText('TODO : mémoire long terme → neronMemory', 40, 320);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }, []);
  useEffect(() => () => tex.dispose(), [tex]);
  return (
    <group position={position}>
      <RoundedBox args={[3.3, 1.7, 0.05]} radius={0.02} castShadow>
        <meshStandardMaterial color="#cbd5e1" />
      </RoundedBox>
      <mesh position-z={0.03}>
        <planeGeometry args={[3.18, 1.58]} />
        <meshBasicMaterial map={tex} />
      </mesh>
    </group>
  );
}

/** Grand écran : les modules du laboratoire (sous-dossiers), leur dernière modification, et le coût du mois. */
function ModulesScreen({ position, floor, onOpen }: { position: [number, number, number]; floor: Floor; onOpen?: () => void }) {
  const [hover, setHover] = useState(false);
  const modules = floor.modules ?? [];
  const tex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 1280;
    c.height = 560;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#0b1220';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = CYAN;
    ctx.fillRect(0, 0, c.width, 8);
    ctx.fillStyle = '#e0f2fe';
    ctx.font = '700 46px system-ui, -apple-system, sans-serif';
    ctx.fillText(`${floor.name.toUpperCase()} · LABO R&D`, 44, 70);
    ctx.fillStyle = '#7dd3fc';
    ctx.font = '500 24px system-ui, -apple-system, sans-serif';
    ctx.fillText(`${modules.length} modules · ${floor.path}`, 44, 108);
    if (floor.cost) {
      ctx.textAlign = 'right';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText(`Coût de ${formatMonth(floor.cost.currentMonth)}`, 1236, 62);
      ctx.fillStyle = '#fbbf24';
      ctx.font = '700 44px system-ui, -apple-system, sans-serif';
      ctx.fillText(formatUsd(floor.cost.month), 1236, 108);
      ctx.textAlign = 'left';
    }
    // Grille des modules : 3 colonnes, le plus récent en surbrillance
    const cols = 3, cw = 400, rh = 44, x0 = 44, y0 = 150;
    modules.slice(0, 24).forEach((m, k) => {
      const x = x0 + (k % cols) * cw, y = y0 + Math.floor(k / cols) * (rh + 6);
      const recent = Date.now() - Date.parse(m.updatedAt) < 24 * 3600_000;
      ctx.fillStyle = recent ? 'rgba(34, 211, 238, 0.16)' : '#111c2e';
      ctx.fillRect(x, y, cw - 16, rh);
      ctx.fillStyle = recent ? CYAN : '#334155';
      ctx.fillRect(x, y, 5, rh);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = '600 22px ui-monospace, Menlo, monospace';
      ctx.fillText(m.name, x + 18, y + 29, 230);
      ctx.fillStyle = '#64748b';
      ctx.font = '500 17px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(timeAgo(m.updatedAt), x + cw - 30, y + 28);
      ctx.textAlign = 'left';
    });
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }, [floor.name, floor.path, floor.cost, modules]);
  useEffect(() => () => tex.dispose(), [tex]);
  return (
    <group
      position={position}
      scale={hover ? 1.03 : 1}
      onPointerOver={(e) => { if (!onOpen) return; e.stopPropagation(); setHover(true); document.body.style.cursor = 'pointer'; }}
      onPointerOut={() => { setHover(false); document.body.style.cursor = ''; }}
      onClick={(e) => { if (!onOpen) return; e.stopPropagation(); onOpen(); }}
    >
      <RoundedBox args={[5.6, 2.45, 0.08]} radius={0.03} castShadow>
        <meshStandardMaterial color={hover ? CYAN : '#0f172a'} />
      </RoundedBox>
      <mesh position-z={0.045}>
        <planeGeometry args={[5.46, 2.32]} />
        <meshBasicMaterial map={tex} />
      </mesh>
    </group>
  );
}
