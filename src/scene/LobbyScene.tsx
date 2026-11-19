// Le rez-de-chaussée : deux pièces séparées par une cloison vitrée.
// À gauche (-x) la salle serveur, à droite (+x) l'accueil du bâtiment.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Center, Html, RoundedBox, Text3D } from '@react-three/drei';
import * as THREE from 'three';
import fontBold from 'three/examples/fonts/helvetiker_bold.typeface.json';
import { IsoRig } from './IsoRig';
import { Plant, Workstation } from './FloorScene';
import type { Floor, ServerHealth } from '../types';
import { HEALTH_COLOR, HEALTH_LABEL } from '../types';
import { floorLabel } from '../lib/useTower';

const WALL_H = 2.8;
const ROOM_CAM: [number, number, number] = [14, 14, 14];
const D = 11; // profondeur commune
const SERVER_W = 8; // largeur de la salle serveur
const SPLIT = -1; // x de la cloison vitrée
const WHITE = '#f8fafc';
const OAK = '#d9b98f';

interface Props {
  floor: Floor;
  health: ServerHealth | null;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  /** Clic sur le tableau d'orientation : ouvre le plan des étages. */
  onOpenDirectory: () => void;
  /** Clic sur l'écran mural de la salle serveur : ouvre l'état des serveurs. */
  onOpenHealth: () => void;
  /** Tous les étages, pour le tableau d'orientation. */
  floors: Floor[];
}

export function LobbyScene({ floor, floors, health, selectedId, onSelect, onOpenDirectory, onOpenHealth }: Props) {
  // La banque d'accueil s'allonge avec le nombre d'agents du Hall (2 postes minimum, 5 maximum).
  const seats = Math.min(5, Math.max(2, floor.agents.length));
  const lobbyW = Math.max(10, seats * 2.2 + 5);
  const left = SPLIT - SERVER_W;
  const right = SPLIT + lobbyW;
  const totalW = right - left;
  const cx = (left + right) / 2;

  return (
    <>
      <IsoRig
        center={[cx, 0.8, 0]}
        offset={ROOM_CAM}
        // Pas d'ascenseur au Hall (le plan des étages s'ouvre depuis le tableau) ; en-tête au-dessus
        sidePanel={false}
        topInset={{ desktop: 80, mobile: 90 }}
        fit={(w, h) => Math.min(w / ((totalW + D) * 0.74), h / ((totalW + D) * 0.48 + 3.5))}
        minZoom={12}
        maxZoom={200}
        minPolar={Math.PI / 5}
        maxPolar={Math.PI / 2.4}
      />
      <hemisphereLight args={['#ffffff', '#d6cfc2', 1.45]} />
      <directionalLight
        position={[6, 12, 9]}
        intensity={1.7}
        color="#fff8ec"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0005}
        shadow-camera-left={-16}
        shadow-camera-right={16}
        shadow-camera-top={16}
        shadow-camera-bottom={-16}
      />
      {/* Clic dans le vide : on ferme la fiche de l'agent */}
      <mesh rotation-x={-Math.PI / 2} position={[cx, 0.001, 0]} onClick={() => onSelect(null)} visible={false}>
        <planeGeometry args={[totalW, D]} />
      </mesh>

      <ServerRoom x0={left} x1={SPLIT} health={health} onOpenHealth={onOpenHealth} />
      <Partition x={SPLIT} />
      <Reception x0={SPLIT} x1={right} floor={floor} floors={floors} seats={seats} selectedId={selectedId} onSelect={onSelect} onOpenDirectory={onOpenDirectory} />
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Salle serveur                                                       */
/* ------------------------------------------------------------------ */

function ServerRoom({ x0, x1, health, onOpenHealth }: { x0: number; x1: number; health: ServerHealth | null; onOpenHealth: () => void }) {
  const w = x1 - x0;
  const cx = (x0 + x1) / 2;
  const level = health?.level ?? 'off';
  const tiles = useMemo(() => {
    // Faux plancher : dalles de 0,6 m dessinées sur une texture répétée
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(0, 0, 64, 64);
    ctx.strokeStyle = '#b6c2d1';
    ctx.lineWidth = 3;
    ctx.strokeRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(w / 0.8, D / 0.8);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, [w]);
  useEffect(() => () => tiles.dispose(), [tiles]);

  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[cx, 0.06, 0]} receiveShadow>
        <planeGeometry args={[w, D]} />
        <meshStandardMaterial map={tiles} roughness={0.6} />
      </mesh>
      {/* Plinthe du faux plancher */}
      <mesh position={[cx, 0.03, D / 2]}>
        <boxGeometry args={[w, 0.06, 0.02]} />
        <meshStandardMaterial color="#94a3b8" />
      </mesh>
      {/* Murs : fond (-z) et gauche (-x), gris technique */}
      <mesh position={[cx, WALL_H / 2, -D / 2]} receiveShadow>
        <boxGeometry args={[w, WALL_H, 0.12]} />
        <meshStandardMaterial color="#e5e9ef" />
      </mesh>
      <mesh position={[x0, WALL_H / 2, 0]} receiveShadow>
        <boxGeometry args={[0.12, WALL_H, D]} />
        <meshStandardMaterial color="#e5e9ef" />
      </mesh>
      {/* Chemin de câbles au plafond, au-dessus des baies */}
      {[-1.6, 1.6].map((z) => (
        <mesh key={z} position={[cx, WALL_H - 0.15, z - 0.6]}>
          <boxGeometry args={[w - 0.6, 0.06, 0.4]} />
          <meshStandardMaterial color="#cbd5e1" metalness={0.5} roughness={0.4} />
        </mesh>
      ))}

      {health && <HealthWall position={[cx, 1.65, -D / 2 + 0.08]} health={health} onOpen={onOpenHealth} />}
      <StatusBeacon position={[x0 + 0.1, 2.3, -D / 2 + 1.2]} level={level} />
      <RackRows x0={x0} x1={x1} level={level} />
      <RoomLabel position={[x0 + 1.6, WALL_H + 0.35, -D / 2 + 0.3]} text="Salle serveur" />
      {/* Climatiseur de salle */}
      <RoundedBox args={[0.9, 1.9, 0.7]} radius={0.04} position={[x0 + 0.6, 0.95 + 0.06, D / 2 - 1.2]} castShadow>
        <meshStandardMaterial color="#f1f5f9" />
      </RoundedBox>
      <mesh position={[x0 + 1.06, 1.4, D / 2 - 1.2]} rotation-y={Math.PI / 2}>
        <planeGeometry args={[0.5, 0.9]} />
        <meshStandardMaterial color="#cbd5e1" />
      </mesh>
    </group>
  );
}

/** Deux rangées de baies face à face (allée froide au milieu), diodes en un seul InstancedMesh. */
function RackRows({ x0, x1, level }: { x0: number; x1: number; level: ServerHealth['level'] }) {
  const RACK_W = 0.62;
  const rows = [-1.9, 1.3]; // z des deux rangées
  const racks = useMemo(() => {
    const out: { x: number; z: number; face: 1 | -1 }[] = [];
    const n = Math.floor((x1 - x0 - 2.4) / (RACK_W + 0.04));
    const start = x0 + 1.5;
    rows.forEach((z, r) => {
      for (let k = 0; k < n; k++) out.push({ x: start + k * (RACK_W + 0.04), z, face: r === 0 ? 1 : -1 });
    });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [x0, x1]);

  const LEDS_PER = 10;
  const count = racks.length * LEDS_PER;
  const leds = useRef<THREE.InstancedMesh>(null);
  const colors = useMemo(() => ({
    level: new THREE.Color(HEALTH_COLOR[level]),
    ok: new THREE.Color('#22c55e'),
    blue: new THREE.Color('#38bdf8'),
    dim: new THREE.Color('#1e293b'),
  }), [level]);

  useEffect(() => {
    const m = new THREE.Matrix4();
    racks.forEach((rk, r) => {
      for (let i = 0; i < LEDS_PER; i++) {
        // Face avant de la baie (tournée vers l'allée)
        m.setPosition(rk.x - 0.18 + (i % 2) * 0.12, 0.45 + Math.floor(i / 2) * 0.32, rk.z + rk.face * 0.41);
        leds.current?.setMatrixAt(r * LEDS_PER + i, m);
      }
    });
    if (leds.current) leds.current.instanceMatrix.needsUpdate = true;
  }, [racks]);

  const acc = useRef(0);
  useFrame((_, dt) => {
    acc.current += dt;
    if (!leds.current || acc.current < 0.3) return;
    acc.current = 0;
    for (let r = 0; r < racks.length; r++) {
      for (let i = 0; i < LEDS_PER; i++) {
        const idx = r * LEDS_PER + i;
        let c: THREE.Color;
        if (i < 2) c = level === 'ok' || Math.random() < 0.55 ? colors.level : colors.dim; // voyant d'état
        else c = Math.random() < 0.65 ? (i % 3 ? colors.ok : colors.blue) : colors.dim; // activité
        leds.current.setColorAt(idx, c);
      }
    }
    if (leds.current.instanceColor) leds.current.instanceColor.needsUpdate = true;
  });

  return (
    <group>
      {racks.map((rk, i) => (
        <group key={i} position={[rk.x, 0.06, rk.z]}>
          <mesh position-y={1} castShadow receiveShadow>
            <boxGeometry args={[RACK_W, 2, 0.8]} />
            <meshStandardMaterial color="#1f2937" roughness={0.45} metalness={0.3} />
          </mesh>
          {/* Porte vitrée fumée */}
          <mesh position={[0, 1, rk.face * 0.402]} rotation-y={rk.face > 0 ? 0 : Math.PI}>
            <planeGeometry args={[RACK_W - 0.08, 1.85]} />
            <meshStandardMaterial color="#334155" transparent opacity={0.55} metalness={0.4} roughness={0.15} />
          </mesh>
        </group>
      ))}
      <instancedMesh ref={leds} args={[undefined, undefined, count]}>
        <boxGeometry args={[0.07, 0.03, 0.01]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      {/* Bandes de l'allée froide */}
      <mesh rotation-x={-Math.PI / 2} position={[(x0 + x1) / 2 + 0.2, 0.065, (rows[0] + rows[1]) / 2]}>
        <planeGeometry args={[x1 - x0 - 2.2, 1.2]} />
        <meshStandardMaterial color="#bfdbfe" transparent opacity={0.45} />
      </mesh>
    </group>
  );
}

/** Gyrophare d'état au mur : vert fixe si tout va bien, clignote s'il y a un souci. */
function StatusBeacon({ position, level }: { position: [number, number, number]; level: ServerHealth['level'] }) {
  const mat = useRef<THREE.MeshStandardMaterial>(null);
  useFrame(({ clock }) => {
    if (!mat.current) return;
    const blink = level === 'crit' ? 4 : level === 'warn' ? 1.5 : 0;
    mat.current.emissiveIntensity = blink ? (Math.sin(clock.elapsedTime * blink * Math.PI) > 0 ? 1.6 : 0.2) : 0.9;
  });
  const color = HEALTH_COLOR[level];
  return (
    <group position={position}>
      <mesh rotation-z={Math.PI / 2}>
        <cylinderGeometry args={[0.1, 0.1, 0.06, 16]} />
        <meshStandardMaterial color="#94a3b8" />
      </mesh>
      <mesh position-x={0.1}>
        <sphereGeometry args={[0.12, 16, 12, 0, Math.PI * 2, 0, Math.PI]} />
        <meshStandardMaterial ref={mat} color={color} emissive={color} emissiveIntensity={1} transparent opacity={0.9} />
      </mesh>
    </group>
  );
}

/** Écran mural : les voyants du serveur, dessinés comme la vue d'ensemble du dashboard. */
function HealthWall({ position, health, onOpen }: { position: [number, number, number]; health: ServerHealth; onOpen: () => void }) {
  const [hover, setHover] = useState(false);
  const tex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 500;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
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
    const cols = 3, cw = 310, ch = 64, x0 = 44, y0 = 122;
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
    ctx.fillStyle = '#2563eb';
    ctx.font = '600 22px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('Touchez pour le détail ›', 980, 486);
    ctx.textAlign = 'left';
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }, [health]);
  useEffect(() => () => tex.dispose(), [tex]);
  return (
    <group
      position={position}
      scale={hover ? 1.04 : 1}
      onPointerOver={(e) => { e.stopPropagation(); setHover(true); document.body.style.cursor = 'pointer'; }}
      onPointerOut={() => { setHover(false); document.body.style.cursor = ''; }}
      onClick={(e) => { e.stopPropagation(); onOpen(); }}
    >
      <RoundedBox args={[3.6, 1.8, 0.06]} radius={0.03} castShadow>
        <meshStandardMaterial color={hover ? '#2563eb' : '#1f2937'} />
      </RoundedBox>
      <mesh position-z={0.035}>
        <planeGeometry args={[3.48, 1.68]} />
        <meshBasicMaterial map={tex} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Cloison vitrée                                                      */
/* ------------------------------------------------------------------ */

function Partition({ x }: { x: number }) {
  const DOOR_Z = D / 2 - 2.6; // porte côté entrée
  const DOOR_W = 1.3;
  const segs: [number, number][] = [[-D / 2, DOOR_Z - DOOR_W / 2], [DOOR_Z + DOOR_W / 2, D / 2]];
  return (
    <group>
      {segs.map(([z0, z1], i) => (
        <group key={i}>
          <mesh position={[x, WALL_H / 2, (z0 + z1) / 2]}>
            <boxGeometry args={[0.04, WALL_H, z1 - z0]} />
            <meshStandardMaterial color="#cfe3f2" transparent opacity={0.28} roughness={0.05} metalness={0.2} depthWrite={false} />
          </mesh>
          {/* Montants */}
          {[z0, z1].map((z) => (
            <mesh key={z} position={[x, WALL_H / 2, z]}>
              <boxGeometry args={[0.08, WALL_H, 0.08]} />
              <meshStandardMaterial color="#e2e8f0" />
            </mesh>
          ))}
        </group>
      ))}
      {/* Traverse haute et linteau de porte */}
      <mesh position={[x, WALL_H, 0]}>
        <boxGeometry args={[0.1, 0.08, D]} />
        <meshStandardMaterial color="#e2e8f0" />
      </mesh>
      <mesh position={[x, 2.2, DOOR_Z]}>
        <boxGeometry args={[0.1, 0.08, DOOR_W]} />
        <meshStandardMaterial color="#e2e8f0" />
      </mesh>
      {/* Lecteur de badge */}
      <mesh position={[x + 0.06, 1.2, DOOR_Z + DOOR_W / 2 + 0.2]}>
        <boxGeometry args={[0.03, 0.18, 0.1]} />
        <meshStandardMaterial color="#1f2937" />
      </mesh>
      <mesh position={[x + 0.08, 1.24, DOOR_Z + DOOR_W / 2 + 0.2]} rotation-y={Math.PI / 2}>
        <circleGeometry args={[0.025, 12]} />
        <meshBasicMaterial color="#22c55e" />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ */
/* Accueil du bâtiment                                                 */
/* ------------------------------------------------------------------ */

interface ReceptionProps {
  x0: number;
  x1: number;
  floor: Floor;
  seats: number;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  floors: Floor[];
  onOpenDirectory: () => void;
}

function Reception({ x0, x1, floor, floors, seats, selectedId, onSelect, onOpenDirectory }: ReceptionProps) {
  const w = x1 - x0;
  const cx = (x0 + x1) / 2;
  const counterX = x0 + 1.6 + (seats * 2.2) / 2; // banque d'accueil, côté cloison
  const counterZ = -1.2;
  const counterLen = seats * 2.2 + 0.4;

  return (
    <group>
      {/* Sol clair, chemin de bois vers l'entrée */}
      <mesh rotation-x={-Math.PI / 2} receiveShadow position={[cx, 0, 0]}>
        <planeGeometry args={[w, D]} />
        <meshStandardMaterial color="#f1f2f4" roughness={0.35} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} receiveShadow position={[counterX, 0.004, counterZ + (D / 2 - counterZ) / 2 + 0.6]}>
        <planeGeometry args={[2.2, D / 2 - counterZ - 1.2]} />
        <meshStandardMaterial color={OAK} roughness={0.7} />
      </mesh>
      {/* Paillasson d'entrée */}
      <mesh rotation-x={-Math.PI / 2} position={[counterX, 0.006, D / 2 - 0.6]}>
        <planeGeometry args={[2.6, 0.9]} />
        <meshStandardMaterial color="#475569" roughness={1} />
      </mesh>

      {/* Mur du fond (-z) : logo Devstream Solutions et ascenseurs */}
      <mesh position={[cx, WALL_H / 2, -D / 2]} receiveShadow>
        <boxGeometry args={[w, WALL_H, 0.12]} />
        <meshStandardMaterial color={WHITE} />
      </mesh>
      <mesh position={[counterX, 1.75, -D / 2 + 0.07]}>
        <planeGeometry args={[5, 1.45]} />
        <meshStandardMaterial color={OAK} roughness={0.6} />
      </mesh>
      <Center position={[counterX, 1.92, -D / 2 + 0.17]}>
        <Text3D font={fontBold as never} size={0.38} height={0.06} letterSpacing={0.05} curveSegments={3}>
          DEVSTREAM
          <meshStandardMaterial color="#1d4ed8" metalness={0.3} roughness={0.3} />
        </Text3D>
      </Center>
      <Center position={[counterX, 1.45, -D / 2 + 0.16]}>
        <Text3D font={fontBold as never} size={0.24} height={0.05} letterSpacing={0.14} curveSegments={3}>
          SOLUTIONS
          <meshStandardMaterial color="#1e293b" metalness={0.3} roughness={0.3} />
        </Text3D>
      </Center>
      <ElevatorDoors position={[x1 - 2.2, 0, -D / 2 + 0.07]} />
      <DirectoryStand position={[x1 - 0.55, 0, -D / 2 + 1.7]} floors={floors} onOpen={onOpenDirectory} />

      {/* Banque d'accueil : les agents du Hall y sont assis face aux visiteurs */}
      <group position={[counterX, 0, counterZ]}>
        {Array.from({ length: seats }, (_, k) => {
          const agent = floor.agents[k] ?? null;
          return (
            <group key={agent?.id ?? `seat-${k}`} position={[(k - (seats - 1) / 2) * 2.2, 0, 0]} rotation-y={Math.PI}>
              <Workstation position={[0, 0, 0]} agent={agent} selected={agent?.id === selectedId} onSelect={onSelect} />
            </group>
          );
        })}
        {/* Façade du comptoir, côté visiteurs */}
        <RoundedBox args={[counterLen, 1.12, 0.12]} radius={0.04} position={[0, 0.56, 0.55]} castShadow receiveShadow>
          <meshStandardMaterial color={WHITE} />
        </RoundedBox>
        <RoundedBox args={[counterLen + 0.1, 0.05, 0.42]} radius={0.02} position={[0, 1.14, 0.62]} castShadow>
          <meshStandardMaterial color={OAK} roughness={0.5} />
        </RoundedBox>
        <mesh position={[0, 0.3, 0.615]}>
          <boxGeometry args={[counterLen - 0.2, 0.02, 0.01]} />
          <meshBasicMaterial color="#2563eb" />
        </mesh>
      </group>

      <Lounge position={[x1 - 2.6, 0, 1.8]} />
      <Plant position={[x0 + 0.7, 0, -D / 2 + 0.7]} tall />
      <Plant position={[x1 - 0.7, 0, D / 2 - 0.8]} tall />
      <RoomLabel position={[x0 + 1, WALL_H + 0.35, -D / 2 + 0.3]} text="Accueil" />
    </group>
  );
}

/**
 * Tableau d'orientation sur pied, à côté des ascenseurs : la liste des étages en petit.
 * Un clic ouvre la fenêtre du plan des étages ; un voyant bleu pulse pour inviter à cliquer.
 */
function DirectoryStand({ position, floors, onOpen }: { position: [number, number, number]; floors: Floor[]; onOpen: () => void }) {
  const [hover, setHover] = useState(false);
  const light = useRef<THREE.MeshStandardMaterial>(null);
  const tex = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 760;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(0, 0, c.width, 110);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 46px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PLAN DES ÉTAGES', 256, 72);
    ctx.textAlign = 'left';
    const rows = floors.map((f, i) => ({ f, i })).filter(({ f }) => !f.isLobby).reverse();
    const lh = Math.min(34, 560 / Math.max(1, rows.length));
    rows.forEach(({ f, i }, k) => {
      const y = 150 + k * lh;
      ctx.fillStyle = '#2563eb';
      ctx.font = `700 ${Math.round(lh * 0.66)}px system-ui, -apple-system, sans-serif`;
      ctx.fillText(floorLabel(i), 36, y);
      ctx.fillStyle = '#0f172a';
      ctx.font = `500 ${Math.round(lh * 0.66)}px system-ui, -apple-system, sans-serif`;
      ctx.fillText(f.name, 100, y, 380);
    });
    ctx.fillStyle = '#64748b';
    ctx.font = '600 30px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Touchez pour ouvrir', 256, 735);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }, [floors]);
  useEffect(() => () => tex.dispose(), [tex]);
  useFrame(({ clock }) => {
    if (light.current) light.current.emissiveIntensity = 0.6 + Math.sin(clock.elapsedTime * 3) * 0.5;
  });

  return (
    <group
      position={position}
      rotation-y={Math.PI / 4} // face à la caméra
      scale={hover ? 1.38 : 1.3}
      onPointerOver={(e) => { e.stopPropagation(); setHover(true); document.body.style.cursor = 'pointer'; }}
      onPointerOut={() => { setHover(false); document.body.style.cursor = ''; }}
      onClick={(e) => { e.stopPropagation(); onOpen(); }}
    >
      {/* Zone cliquable élargie (invisible), pratique au doigt sur mobile */}
      <mesh position-y={1} visible={false}>
        <boxGeometry args={[1.4, 2.2, 0.6]} />
      </mesh>
      {/* Socle et pied */}
      <mesh position-y={0.02} castShadow receiveShadow>
        <boxGeometry args={[0.5, 0.04, 0.3]} />
        <meshStandardMaterial color="#cbd5e1" metalness={0.5} roughness={0.3} />
      </mesh>
      <mesh position-y={0.32} castShadow>
        <boxGeometry args={[0.05, 0.6, 0.05]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.6} roughness={0.3} />
      </mesh>
      {/* Panneau */}
      <RoundedBox args={[0.82, 1.2, 0.05]} radius={0.02} position-y={1.2} castShadow>
        <meshStandardMaterial color={hover ? '#2563eb' : '#e2e8f0'} />
      </RoundedBox>
      <mesh position={[0, 1.2, 0.027]}>
        <planeGeometry args={[0.76, 1.13]} />
        <meshBasicMaterial map={tex} />
      </mesh>
      {/* Voyant qui invite à cliquer */}
      <mesh position={[0, 1.86, 0]}>
        <sphereGeometry args={[0.05, 16, 12]} />
        <meshStandardMaterial ref={light} color="#3b82f6" emissive="#3b82f6" emissiveIntensity={1} />
      </mesh>
    </group>
  );
}

/** Portes d'ascenseur en inox, avec indicateur d'étage. */
function ElevatorDoors({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      {[-0.75, 0.75].map((x) => (
        <group key={x} position={[x, 0, 0]}>
          <mesh position={[0, 1.1, 0.02]}>
            <boxGeometry args={[1.25, 2.2, 0.04]} />
            <meshStandardMaterial color="#e2e8f0" />
          </mesh>
          {[-0.29, 0.29].map((dx) => (
            <mesh key={dx} position={[dx, 1.05, 0.045]}>
              <planeGeometry args={[0.56, 2]} />
              <meshStandardMaterial color="#cbd5e1" metalness={0.7} roughness={0.25} />
            </mesh>
          ))}
          <mesh position={[0, 2.38, 0.045]}>
            <planeGeometry args={[0.4, 0.12]} />
            <meshBasicMaterial color="#0f172a" />
          </mesh>
          <mesh position={[0.12, 2.38, 0.05]}>
            <circleGeometry args={[0.03, 12]} />
            <meshBasicMaterial color="#38bdf8" />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Coin salon : deux canapés, table basse, magazines. */
function Lounge({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      {/* Tapis */}
      <mesh rotation-x={-Math.PI / 2} position-y={0.005}>
        <planeGeometry args={[3.4, 3]} />
        <meshStandardMaterial color="#dbe4ee" roughness={1} />
      </mesh>
      <Sofa position={[0, 0, -1]} />
      <Sofa position={[-1.2, 0, 0.3]} rotY={Math.PI / 2} />
      {/* Table basse */}
      <RoundedBox args={[1.2, 0.06, 0.7]} radius={0.02} position={[0.1, 0.4, 0.2]} castShadow>
        <meshStandardMaterial color={OAK} roughness={0.5} />
      </RoundedBox>
      {[[-0.5, -0.25], [0.7, -0.25], [-0.5, 0.65], [0.7, 0.65]].map(([x, z], i) => (
        <mesh key={i} position={[x, 0.19, z]}>
          <cylinderGeometry args={[0.02, 0.02, 0.38, 6]} />
          <meshStandardMaterial color="#94a3b8" />
        </mesh>
      ))}
      <mesh position={[0.25, 0.44, 0.15]} rotation-y={0.3}>
        <boxGeometry args={[0.3, 0.02, 0.4]} />
        <meshStandardMaterial color="#2563eb" />
      </mesh>
    </group>
  );
}

function Sofa({ position, rotY = 0 }: { position: [number, number, number]; rotY?: number }) {
  const c = '#94a3b8';
  return (
    <group position={position} rotation-y={rotY}>
      <RoundedBox args={[2, 0.35, 0.8]} radius={0.08} position-y={0.3} castShadow receiveShadow>
        <meshStandardMaterial color={c} roughness={0.9} />
      </RoundedBox>
      <RoundedBox args={[2, 0.5, 0.2]} radius={0.08} position={[0, 0.65, -0.32]} castShadow>
        <meshStandardMaterial color={c} roughness={0.9} />
      </RoundedBox>
      {[-1, 1].map((s) => (
        <RoundedBox key={s} args={[0.2, 0.5, 0.8]} radius={0.08} position={[s * 0.92, 0.45, 0]} castShadow>
          <meshStandardMaterial color={c} roughness={0.9} />
        </RoundedBox>
      ))}
    </group>
  );
}

/** Nom de la pièce, au-dessus de son mur du fond. */
function RoomLabel({ position, text }: { position: [number, number, number]; text: string }) {
  return (
    <Html position={position} center zIndexRange={[15, 0]} style={{ pointerEvents: 'none' }}>
      <div className="room-label">{text}</div>
    </Html>
  );
}
