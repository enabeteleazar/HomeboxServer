import { useEffect, useMemo } from 'react';
import { useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';

export const MOBILE_MAX = 720;
const PANEL_W = 290; // largeur de l'ascenseur sur desktop (avec sa marge)

interface Props {
  /** Point visé, au centre de ce qu'on veut montrer. */
  center: [number, number, number];
  /** Direction de la caméra depuis le point visé (vue isométrique). */
  offset: [number, number, number];
  /** Zoom pour la zone disponible (en pixels). */
  fit: (width: number, height: number) => number;
  /** Décalage horizontal supplémentaire du contenu à l'écran, en pixels (positif = vers la droite). */
  shiftPx?: { desktop?: number; mobile?: number };
  /** Hauteur réservée en haut de l'écran (en-tête HTML), en pixels : la scène est cadrée en dessous. */
  topInset?: { desktop?: number; mobile?: number };
  /** Panneau latéral (ascenseur) à droite sur desktop, et tiroir en bas sur mobile. */
  sidePanel?: boolean;
  minZoom: number;
  maxZoom: number;
  minPolar: number;
  maxPolar: number;
}

/**
 * Caméra orthographique cadrée une fois à l'arrivée, puis libre (rotation, zoom, déplacement).
 * Sur desktop, on décale le contenu pour qu'il ne passe pas sous l'ascenseur.
 */
export function IsoRig({ center, offset, fit, shiftPx = {}, topInset = {}, sidePanel = true, minZoom, maxZoom, minPolar, maxPolar }: Props) {
  const { camera, size } = useThree();

  const { zoom, target } = useMemo(() => {
    const mobile = size.width <= MOBILE_MAX;
    const panel = sidePanel && !mobile ? PANEL_W : 0;
    const top = (mobile ? topInset.mobile : topInset.desktop) ?? 0;
    const bottom = mobile ? (sidePanel ? 90 : 16) : 0;
    const availW = size.width - (mobile ? 32 : panel);
    const availH = size.height - top - bottom;
    const z = fit(availW, availH);
    // Repère de l'écran : droite (au sol) et haut, vus depuis la caméra.
    const dir = new THREE.Vector3(...offset).normalize().negate();
    const right = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize();
    const up = new THREE.Vector3().crossVectors(right, dir).normalize();
    // Contenu décalé de sx px vers la droite = cible déplacée vers la gauche.
    const sx = -panel / 2 + ((mobile ? shiftPx.mobile : shiftPx.desktop) ?? 0);
    // Contenu descendu de sy px (sous l'en-tête) = cible remontée.
    const sy = (top - bottom) / 2;
    const t = new THREE.Vector3(...center).addScaledVector(right, -sx / z).addScaledVector(up, sy / z);
    return { zoom: z, target: t };
    // Cadrage calculé à l'arrivée seulement : redimensionner la fenêtre ne doit pas recadrer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const cam = camera as THREE.OrthographicCamera;
    cam.position.set(target.x + offset[0], target.y + offset[1], target.z + offset[2]);
    cam.zoom = zoom;
    cam.lookAt(target);
    cam.updateProjectionMatrix();
  }, [camera, zoom, target, offset]);

  return (
    <OrbitControls
      target={target}
      enablePan
      screenSpacePanning
      minPolarAngle={minPolar}
      maxPolarAngle={maxPolar}
      minZoom={minZoom}
      maxZoom={maxZoom}
      makeDefault
    />
  );
}
