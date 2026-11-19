// Dernier étage : la Direction. À droite (+x) l'antichambre de l'assistant, à gauche le bureau
// du directeur, séparés par une cloison vitrée. Les deux personnages sont décoratifs.
import { useEffect, useMemo, useState } from 'react';
import { Center, RoundedBox, Text3D } from '@react-three/drei';
import * as THREE from 'three';
import fontBold from 'three/examples/fonts/helvetiker_bold.typeface.json';
import { IsoRig } from './IsoRig';
import { Person, Plant, Workstation } from './FloorScene';
import type { Agent, Tower } from '../types';
import { HEALTH_COLOR, HEALTH_LABEL, formatMonth, formatUsd } from '../types';
import { makeHillsTexture } from '../lib/textures';

const WALL_H = 3;
const D = 10;
const X0 = -8; // mur gauche
const SPLIT = 1.5; // cloison bureau / antichambre
const X1 = 7; // bord droit
const ROOM_CAM: [number, number, number] = [14, 14, 14];

const WALNUT = '#6b4a32';
const WALNUT_DARK = '#4a3222';
const LEATHER = '#2b2420';
const CREAM = '#f6f1e8';
const WHITE = '#f8fafc';
const OAK = '#d9b98f';
const GOLD = '#c9a24a';

const decor = (id: string, name: string, color: string, status: Agent['status']): Agent => ({
  id, name, color, status, title: null, activity: '', lastPrompt: null, lastMessage: null,
  model: null, branch: null, costUSD: null, lastActivity: new Date(0).toISOString(),
});
const DIRECTOR = decor('director-0001', 'Directeur', '#1e293b', 'working');
const ASSISTANT = decor('assistant-0002', 'Assistant', '#0e7490', 'working');

export function DirectionScene({ tower, onOpenCost }: { tower: Tower; onOpenCost?: () => void }) {
  const w = X1 - X0;
  const cx = (X0 + X1) / 2;
  return (
    <>
      <IsoRig
        center={[cx, 0.8, 0]}
        offset={ROOM_CAM}
        topInset={{ desktop: 110, mobile: 130 }}
        fit={(vw, vh) => Math.min(vw / ((w + D) * 0.76), vh / ((w + D) * 0.48 + 3.5))}
        minZoom={12}
        maxZoom={200}
        minPolar={Math.PI / 5}
        maxPolar={Math.PI / 2.4}
      />
      <hemisphereLight args={['#fff8ef', '#d6cfc2', 1.35]} />
      <directionalLight
        position={[6, 12, 9]}
        intensity={1.7}
        color="#fff3e0"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0005}
        shadow-camera-left={-14}
        shadow-camera-right={14}
        shadow-camera-top={14}
        shadow-camera-bottom={-14}
      />
      <DirectorOffice tower={tower} onOpenCost={onOpenCost} />
      <GlassPartition />
      <Antechamber />
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Bureau du directeur                                                 */
/* ------------------------------------------------------------------ */

function DirectorOffice({ tower, onOpenCost }: { tower: Tower; onOpenCost?: () => void }) {
  const w = SPLIT - X0;
  const cx = (X0 + SPLIT) / 2;
  const view = useMemo(() => makeHillsTexture(2027), []);
  useEffect(() => () => view.dispose(), [view]);
  const deskX = cx + 0.4;
  const deskZ = -1.2;

  return (
    <group>
      {/* Parquet noyer et grand tapis */}
      <mesh rotation-x={-Math.PI / 2} position={[cx, 0, 0]} receiveShadow>
        <planeGeometry args={[w, D]} />
        <meshStandardMaterial color="#8a6648" roughness={0.6} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[deskX, 0.004, deskZ + 0.4]} receiveShadow>
        <planeGeometry args={[5.2, 4.4]} />
        <meshStandardMaterial color="#d8cbb4" roughness={1} />
      </mesh>

      {/* Mur du fond : baie panoramique sur les collines */}
      <mesh position={[cx, WALL_H / 2, -D / 2]} receiveShadow>
        <boxGeometry args={[w, WALL_H, 0.12]} />
        <meshStandardMaterial color={CREAM} />
      </mesh>
      <mesh position={[cx, 1.65, -D / 2 + 0.07]}>
        <planeGeometry args={[w - 0.8, 2.3]} />
        <meshBasicMaterial map={view} />
      </mesh>
      {Array.from({ length: 4 }, (_, i) => (
        <mesh key={i} position={[X0 + 0.4 + ((i + 1) * (w - 0.8)) / 5, 1.65, -D / 2 + 0.09]}>
          <boxGeometry args={[0.05, 2.3, 0.03]} />
          <meshStandardMaterial color={WALNUT_DARK} />
        </mesh>
      ))}

      {/* Mur gauche lambrissé : bibliothèque et écran de pilotage */}
      <mesh position={[X0, WALL_H / 2, 0]} receiveShadow>
        <boxGeometry args={[0.12, WALL_H, D]} />
        <meshStandardMaterial color={CREAM} />
      </mesh>
      <mesh position={[X0 + 0.07, 0.6, 0]}>
        <boxGeometry args={[0.02, 1.2, D]} />
        <meshStandardMaterial color={WALNUT} roughness={0.6} />
      </mesh>
      <Bookshelf position={[X0 + 0.3, 0, -2.8]} />
      <CompanyScreen position={[X0 + 0.1, 1.75, 1.2]} tower={tower} onOpen={onOpenCost} />

      {/* Bureau du directeur : grand plateau en noyer, liseré doré. Tourné pour que le directeur
          fasse face à la porte (et à la caméra) ; les visiteurs s'assoient de l'autre côté. */}
      <group position={[deskX, 0, deskZ]} rotation-y={Math.PI}>
        <RoundedBox args={[3, 0.08, 1.3]} radius={0.03} position-y={0.78} castShadow receiveShadow>
          <meshStandardMaterial color={WALNUT} roughness={0.4} />
        </RoundedBox>
        <mesh position={[0, 0.735, -0.655]}>
          <boxGeometry args={[3, 0.015, 0.01]} />
          <meshStandardMaterial color={GOLD} metalness={0.8} roughness={0.25} />
        </mesh>
        {/* Caisson et voile de face (côté visiteurs) */}
        <mesh position={[-1.2, 0.37, 0]} castShadow>
          <boxGeometry args={[0.5, 0.74, 1.2]} />
          <meshStandardMaterial color={WALNUT_DARK} />
        </mesh>
        <mesh position={[1.2, 0.37, 0]} castShadow>
          <boxGeometry args={[0.5, 0.74, 1.2]} />
          <meshStandardMaterial color={WALNUT_DARK} />
        </mesh>
        <mesh position={[0, 0.45, -0.6]} castShadow>
          <boxGeometry args={[1.9, 0.6, 0.04]} />
          <meshStandardMaterial color={WALNUT_DARK} />
        </mesh>
        {/* Écran, lampe, sous-main, plaque */}
        <RoundedBox args={[1, 0.58, 0.03]} radius={0.012} position={[0, 1.2, -0.35]} castShadow>
          <meshStandardMaterial color="#1f2937" />
        </RoundedBox>
        <mesh position={[0, 1.2, -0.333]}>
          <planeGeometry args={[0.94, 0.52]} />
          <meshBasicMaterial color="#bfdbfe" />
        </mesh>
        <mesh position={[0, 0.9, -0.38]}>
          <boxGeometry args={[0.06, 0.2, 0.06]} />
          <meshStandardMaterial color="#9ca3af" metalness={0.6} />
        </mesh>
        <mesh position={[0, 0.825, 0.15]}>
          <boxGeometry args={[0.9, 0.01, 0.45]} />
          <meshStandardMaterial color={LEATHER} roughness={0.8} />
        </mesh>
        <group position={[1.1, 0.82, -0.3]}>
          <mesh position-y={0.2}>
            <cylinderGeometry args={[0.015, 0.015, 0.4, 8]} />
            <meshStandardMaterial color={GOLD} metalness={0.8} roughness={0.3} />
          </mesh>
          <mesh position-y={0.42}>
            <coneGeometry args={[0.13, 0.14, 20, 1, true]} />
            <meshStandardMaterial color="#14532d" side={THREE.DoubleSide} />
          </mesh>
        </group>
        <mesh position={[0.9, 0.86, -0.45]} rotation-x={0.5}>
          <boxGeometry args={[0.45, 0.1, 0.03]} />
          <meshStandardMaterial color={GOLD} metalness={0.8} roughness={0.3} />
        </mesh>
        {/* Fauteuil de direction en cuir et le directeur */}
        <ExecutiveChair position={[0, 0, 0.95]} />
        <Person agent={DIRECTOR} />
        {/* Deux fauteuils visiteurs */}
        {[-0.75, 0.75].map((x) => (
          <ArmChair key={x} position={[x, 0, -1.15]} color="#7c5a3f" />
        ))}
      </group>

      {/* Coin salon : canapé chesterfield, table basse, globe */}
      <group position={[X0 + 1.7, 0, 3]}>
        <Sofa position={[0, 0, 0]} rotY={Math.PI / 2} />
        <RoundedBox args={[0.8, 0.06, 1.3]} radius={0.02} position={[1.3, 0.42, 0]} castShadow>
          <meshStandardMaterial color={WALNUT} roughness={0.4} />
        </RoundedBox>
        {[[-0.32, -0.55], [0.32, -0.55], [-0.32, 0.55], [0.32, 0.55]].map(([x, z], i) => (
          <mesh key={i} position={[1.3 + x, 0.2, z]}>
            <cylinderGeometry args={[0.02, 0.02, 0.4, 6]} />
            <meshStandardMaterial color={GOLD} metalness={0.8} />
          </mesh>
        ))}
        <ArmChair position={[2.6, 0, 0]} rotY={-Math.PI / 2} color={LEATHER} />
      </group>
      <Globe position={[cx + 3.2, 0, 3.6]} />
      <Plant position={[SPLIT - 0.6, 0, -D / 2 + 0.6]} tall />

      <DoorPlate position={[SPLIT - 0.06, 2.25, 2.4]} />
    </group>
  );
}

function Bookshelf({ position }: { position: [number, number, number] }) {
  const books = useMemo(() => {
    const colors = ['#7f1d1d', '#1e3a8a', '#14532d', '#78350f', '#334155', '#a16207'];
    const out: [number, number, number, string][] = [];
    for (let shelf = 0; shelf < 4; shelf++) {
      let z = -0.85;
      let k = 0;
      while (z < 0.8) {
        const h = 0.26 + ((k * 7 + shelf * 3) % 5) * 0.025;
        out.push([0.5 + shelf * 0.5 + h / 2, z, h, colors[(k + shelf * 2) % colors.length]]);
        z += 0.09 + ((k * 3) % 4) * 0.01;
        k++;
      }
    }
    return out;
  }, []);
  return (
    <group position={position}>
      <mesh position={[0, 1.2, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.4, 2.4, 1.9]} />
        <meshStandardMaterial color={WALNUT_DARK} />
      </mesh>
      {books.map(([y, z, h, c], i) => (
        <mesh key={i} position={[0.12, y, z]}>
          <boxGeometry args={[0.22, h, 0.07]} />
          <meshStandardMaterial color={c} roughness={0.8} />
        </mesh>
      ))}
      {[0.48, 0.98, 1.48, 1.98].map((y) => (
        <mesh key={y} position={[0.12, y, 0]}>
          <boxGeometry args={[0.3, 0.03, 1.8]} />
          <meshStandardMaterial color={WALNUT} />
        </mesh>
      ))}
    </group>
  );
}

/** Écran mural de pilotage : les chiffres de la société, en direct. */
function CompanyScreen({ position, tower, onOpen }: { position: [number, number, number]; tower: Tower; onOpen?: () => void }) {
  const [hover, setHover] = useState(false);
  const tex = useMemo(() => {
    const all = tower.floors.flatMap((f) => f.agents);
    const working = all.filter((a) => a.status === 'working' || a.status === 'waiting').length;
    const idle = all.filter((a) => a.status === 'idle').length;
    const away = all.filter((a) => a.status === 'away').length;
    const online = tower.floors.filter((f) => f.homebox?.up).length;
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 560;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 46px system-ui, -apple-system, sans-serif';
    ctx.fillText(tower.name.toUpperCase(), 50, 80);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 26px system-ui, -apple-system, sans-serif';
    ctx.fillText('Tableau de bord de la direction', 50, 120);
    // Coût total du mois, tous projets (remis à zéro le 1er du mois)
    ctx.textAlign = 'right';
    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 24px system-ui, -apple-system, sans-serif';
    ctx.fillText(`Coût de ${formatMonth(tower.cost.currentMonth)}`, 975, 62);
    ctx.fillStyle = '#fbbf24';
    ctx.font = '700 48px system-ui, -apple-system, sans-serif';
    ctx.fillText(formatUsd(tower.cost.month), 975, 116);
    ctx.textAlign = 'left';
    const cards: [string, string, string][] = [
      ['Projets', String(tower.stats.floors), '#93c5fd'],
      ['Agents au travail', String(working), '#22d3ee'],
      ['En pause', String(idle), '#a78bfa'],
      ['Au vestiaire', String(away), '#94a3b8'],
      ['Services en ligne', String(online), '#4ade80'],
      ['Serveur', tower.health ? HEALTH_LABEL[tower.health.level] : '—', tower.health ? HEALTH_COLOR[tower.health.level] : '#94a3b8'],
    ];
    cards.forEach(([label, value, color], k) => {
      const x = 50 + (k % 3) * 315, y = 170 + Math.floor(k / 3) * 180;
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(x, y, 295, 155);
      ctx.fillStyle = color;
      ctx.fillRect(x, y, 6, 155);
      ctx.fillStyle = '#94a3b8';
      ctx.font = '500 26px system-ui, -apple-system, sans-serif';
      ctx.fillText(label, x + 26, y + 46);
      ctx.fillStyle = color;
      ctx.font = `700 ${value.length > 6 ? 44 : 72}px system-ui, -apple-system, sans-serif`;
      ctx.fillText(value, x + 26, y + 125, 255);
    });
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }, [tower]);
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
      <RoundedBox args={[3.3, 1.85, 0.06]} radius={0.03} castShadow>
        <meshStandardMaterial color={hover ? '#c9a24a' : '#111827'} />
      </RoundedBox>
      <mesh position-z={0.035}>
        <planeGeometry args={[3.18, 1.74]} />
        <meshBasicMaterial map={tex} />
      </mesh>
    </group>
  );
}

function ExecutiveChair({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position-y={0.25}>
        <cylinderGeometry args={[0.04, 0.05, 0.4, 12]} />
        <meshStandardMaterial color="#9ca3af" metalness={0.7} roughness={0.3} />
      </mesh>
      <mesh position-y={0.04}>
        <cylinderGeometry args={[0.32, 0.32, 0.04, 5]} />
        <meshStandardMaterial color="#9ca3af" metalness={0.7} roughness={0.3} />
      </mesh>
      <RoundedBox args={[0.62, 0.12, 0.56]} radius={0.05} position-y={0.48} castShadow>
        <meshStandardMaterial color={LEATHER} roughness={0.55} />
      </RoundedBox>
      {/* Dossier haut capitonné */}
      <RoundedBox args={[0.62, 1.05, 0.12]} radius={0.05} position={[0, 1.05, 0.28]} castShadow>
        <meshStandardMaterial color={LEATHER} roughness={0.55} />
      </RoundedBox>
      {[-0.34, 0.34].map((x) => (
        <RoundedBox key={x} args={[0.08, 0.08, 0.5]} radius={0.03} position={[x, 0.72, 0]} castShadow>
          <meshStandardMaterial color={LEATHER} roughness={0.55} />
        </RoundedBox>
      ))}
    </group>
  );
}

function ArmChair({ position, rotY = 0, color }: { position: [number, number, number]; rotY?: number; color: string }) {
  return (
    <group position={position} rotation-y={rotY}>
      <RoundedBox args={[0.75, 0.4, 0.7]} radius={0.08} position-y={0.3} castShadow receiveShadow>
        <meshStandardMaterial color={color} roughness={0.6} />
      </RoundedBox>
      <RoundedBox args={[0.75, 0.5, 0.15]} radius={0.06} position={[0, 0.7, -0.28]} castShadow>
        <meshStandardMaterial color={color} roughness={0.6} />
      </RoundedBox>
      {[-0.34, 0.34].map((x) => (
        <RoundedBox key={x} args={[0.12, 0.3, 0.65]} radius={0.05} position={[x, 0.6, 0]} castShadow>
          <meshStandardMaterial color={color} roughness={0.6} />
        </RoundedBox>
      ))}
    </group>
  );
}

function Sofa({ position, rotY = 0 }: { position: [number, number, number]; rotY?: number }) {
  return (
    <group position={position} rotation-y={rotY}>
      <RoundedBox args={[2.2, 0.4, 0.85]} radius={0.1} position-y={0.3} castShadow receiveShadow>
        <meshStandardMaterial color={LEATHER} roughness={0.55} />
      </RoundedBox>
      <RoundedBox args={[2.2, 0.5, 0.22]} radius={0.1} position={[0, 0.7, -0.32]} castShadow>
        <meshStandardMaterial color={LEATHER} roughness={0.55} />
      </RoundedBox>
      {[-1.02, 1.02].map((x) => (
        <RoundedBox key={x} args={[0.22, 0.55, 0.85]} radius={0.1} position={[x, 0.5, 0]} castShadow>
          <meshStandardMaterial color={LEATHER} roughness={0.55} />
        </RoundedBox>
      ))}
    </group>
  );
}

function Globe({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position-y={0.4}>
        <cylinderGeometry args={[0.04, 0.18, 0.8, 12]} />
        <meshStandardMaterial color={WALNUT} />
      </mesh>
      <mesh position-y={1.05} rotation-z={0.4}>
        <sphereGeometry args={[0.28, 24, 16]} />
        <meshStandardMaterial color="#3b82f6" roughness={0.4} />
      </mesh>
      <mesh position-y={1.05} rotation-z={0.4}>
        <torusGeometry args={[0.32, 0.012, 6, 32]} />
        <meshStandardMaterial color={GOLD} metalness={0.8} roughness={0.3} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Cloison vitrée                                                      */
/* ------------------------------------------------------------------ */

function GlassPartition() {
  const DOOR_Z = 2.4;
  const DOOR_W = 1.2;
  const segs: [number, number][] = [[-D / 2, DOOR_Z - DOOR_W / 2], [DOOR_Z + DOOR_W / 2, D / 2]];
  return (
    <group>
      {segs.map(([a, b], i) => (
        <mesh key={i} position={[SPLIT, WALL_H / 2, (a + b) / 2]}>
          <boxGeometry args={[0.04, WALL_H, b - a]} />
          <meshStandardMaterial color="#d6e4ef" transparent opacity={0.3} roughness={0.05} depthWrite={false} />
        </mesh>
      ))}
      {[-D / 2, DOOR_Z - DOOR_W / 2, DOOR_Z + DOOR_W / 2, D / 2].map((z) => (
        <mesh key={z} position={[SPLIT, WALL_H / 2, z]}>
          <boxGeometry args={[0.08, WALL_H, 0.08]} />
          <meshStandardMaterial color={WALNUT_DARK} />
        </mesh>
      ))}
      <mesh position={[SPLIT, WALL_H, 0]}>
        <boxGeometry args={[0.1, 0.08, D]} />
        <meshStandardMaterial color={WALNUT_DARK} />
      </mesh>
      <mesh position={[SPLIT, 2.25, DOOR_Z]}>
        <boxGeometry args={[0.1, 0.08, DOOR_W]} />
        <meshStandardMaterial color={WALNUT_DARK} />
      </mesh>
    </group>
  );
}

/** Plaque « DIRECTION » à côté de la porte. */
function DoorPlate({ position }: { position: [number, number, number] }) {
  return (
    <group position={position} rotation-y={Math.PI / 2}>
      <mesh>
        <planeGeometry args={[1.1, 0.28]} />
        <meshStandardMaterial color={GOLD} metalness={0.7} roughness={0.3} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Antichambre de l'assistant                                          */
/* ------------------------------------------------------------------ */

function Antechamber() {
  const w = X1 - SPLIT;
  const cx = (SPLIT + X1) / 2;
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[cx, 0, 0]} receiveShadow>
        <planeGeometry args={[w, D]} />
        <meshStandardMaterial color="#efe9df" roughness={0.45} />
      </mesh>
      <mesh position={[cx, WALL_H / 2, -D / 2]} receiveShadow>
        <boxGeometry args={[w, WALL_H, 0.12]} />
        <meshStandardMaterial color={CREAM} />
      </mesh>
      {/* Mention « DIRECTION » en lettres dorées au mur */}
      <Center position={[cx, 2.05, -D / 2 + 0.12]}>
        <Text3D font={fontBold as never} size={0.36} height={0.05} letterSpacing={0.18} curveSegments={3}>
          DIRECTION
          <meshStandardMaterial color={GOLD} metalness={0.75} roughness={0.3} />
        </Text3D>
      </Center>
      {/* Bureau de l'assistant, face à l'entrée, et l'assistant au travail */}
      <group position={[cx - 0.2, 0, -1.6]}>
        <Workstation position={[0, 0, 0]} agent={ASSISTANT} decor selected={false} onSelect={() => {}} />
      </group>
      {/* Attente des visiteurs : deux fauteuils et une table basse */}
      <ArmChair position={[X1 - 1.1, 0, 1.6]} rotY={-Math.PI / 2} color="#94a3b8" />
      <ArmChair position={[X1 - 1.1, 0, 3]} rotY={-Math.PI / 2} color="#94a3b8" />
      <mesh position={[X1 - 2.1, 0.35, 2.3]} castShadow>
        <cylinderGeometry args={[0.35, 0.35, 0.05, 24]} />
        <meshStandardMaterial color={OAK} />
      </mesh>
      <mesh position={[X1 - 2.1, 0.17, 2.3]}>
        <cylinderGeometry args={[0.04, 0.12, 0.34, 10]} />
        <meshStandardMaterial color={WHITE} />
      </mesh>
      <Plant position={[X1 - 0.6, 0, -D / 2 + 0.6]} tall />
      <Plant position={[SPLIT + 0.6, 0, D / 2 - 0.6]} />
    </group>
  );
}
