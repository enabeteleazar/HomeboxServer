import * as THREE from 'three';

function rand(seed: number) {
  let s = seed >>> 0 || 1;
  return () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) ^ Math.imul(s ^ (s >>> 13), 3266489917)) >>> 0) / 4294967296;
}

const CODE_COLORS = ['#c084fc', '#60a5fa', '#4ade80', '#fbbf24', '#f472b6', '#e2e8f0', '#94a3b8'];
let codeCanvas: HTMLCanvasElement | null = null;

/** Écran d'éditeur de code : une haute bande de lignes colorées qu'on fait défiler. */
export function makeCodeTexture() {
  if (!codeCanvas) {
    codeCanvas = document.createElement('canvas');
    codeCanvas.width = 128;
    codeCanvas.height = 512;
    const ctx = codeCanvas.getContext('2d')!;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, 128, 512);
    const r = rand(42);
    for (let y = 6; y < 512; y += 9) {
      let x = 6 + Math.floor(r() * 4) * 8;
      const tokens = 1 + Math.floor(r() * 4);
      for (let t = 0; t < tokens && x < 118; t++) {
        const w = 6 + Math.floor(r() * 30);
        ctx.fillStyle = CODE_COLORS[Math.floor(r() * CODE_COLORS.length)];
        ctx.fillRect(x, y, Math.min(w, 122 - x), 4);
        x += w + 5;
      }
    }
  }
  const tex = new THREE.CanvasTexture(codeCanvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 0.25);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  return tex;
}

/** Texte peint sur un canvas (tableau blanc, enseignes), sans police à télécharger. */
export function makeLabelTexture(text: string, opts: { bg?: string; fg?: string; width?: number; height?: number; font?: string } = {}) {
  const { bg = '#f8fafc', fg = '#0f172a', width = 512, height = 256, font = '600 64px system-ui, sans-serif' } = opts;
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d')!;
  if (bg !== 'transparent') {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);
  }
  ctx.fillStyle = fg;
  ctx.shadowColor = fg;
  ctx.shadowBlur = bg === 'transparent' ? 18 : 0;
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let size = parseInt(/(\d+)px/.exec(font)?.[1] ?? '64', 10);
  while (ctx.measureText(text).width > width * 0.88 && size > 12) {
    size -= 2;
    ctx.font = font.replace(/\d+px/, `${size}px`);
  }
  ctx.fillText(text, width / 2, height / 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Vue nocturne sur la ville, pour la baie vitrée des étages. */
export function makeSkylineTexture(seed = 7) {
  const W = 1024, H = 320;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#030616');
  sky.addColorStop(0.6, '#1e1b4b');
  sky.addColorStop(1, '#4c1d95');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
  const r = rand(seed);
  for (let i = 0; i < 70; i++) {
    ctx.fillStyle = `rgba(255,255,255,${0.3 + r() * 0.6})`;
    ctx.fillRect(r() * W, r() * H * 0.45, 1.5, 1.5);
  }
  const lights = ['#22d3ee', '#e879f9', '#fbbf24', '#a78bfa', '#e2e8f0'];
  // Deux plans d'immeubles : lointains (sombres) puis proches (fenêtres allumées)
  for (const [shade, minH, maxH, lit] of [['#0b1030', 60, 170, 0.08], ['#05081a', 90, 260, 0.22]] as const) {
    let x = -10;
    while (x < W) {
      const bw = 30 + r() * 70;
      const bh = minH + r() * (maxH - minH);
      ctx.fillStyle = shade;
      ctx.fillRect(x, H - bh, bw, bh);
      for (let wy = H - bh + 8; wy < H - 6; wy += 9) {
        for (let wx = x + 5; wx < x + bw - 5; wx += 8) {
          if (r() < lit) {
            ctx.fillStyle = lights[Math.floor(r() * lights.length)];
            ctx.fillRect(wx, wy, 4, 3);
          }
        }
      }
      if (r() < 0.3) { // antenne lumineuse
        ctx.fillStyle = '#f43f5e';
        ctx.fillRect(x + bw / 2, H - bh - 12, 2, 12);
      }
      x += bw + r() * 6;
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
