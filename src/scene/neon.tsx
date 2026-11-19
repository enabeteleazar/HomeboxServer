import { Bloom, EffectComposer, Vignette } from '@react-three/postprocessing';

export const NEON = '#22d3ee';
export const NEON_PINK = '#e879f9';

/** Cadre lumineux rectangulaire (4 barres) : un liseré sans face pleine. */
export function NeonRect({
  w, d, y = 0, color, thickness = 0.03, opacity = 1,
}: { w: number; d: number; y?: number; color: string; thickness?: number; opacity?: number }) {
  const bars: [number, number, number, number][] = [
    [0, d / 2, w + thickness, thickness], [0, -d / 2, w + thickness, thickness],
    [w / 2, 0, thickness, d], [-w / 2, 0, thickness, d],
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

/** Halo lumineux (bloom) et vignettage communs aux scènes. */
export function NeonEffects({ intensity = 1.1 }: { intensity?: number }) {
  return (
    <EffectComposer multisampling={0}>
      <Bloom mipmapBlur intensity={intensity} luminanceThreshold={0.55} luminanceSmoothing={0.2} radius={0.7} />
      <Vignette eskil={false} offset={0.25} darkness={0.7} />
    </EffectComposer>
  );
}
