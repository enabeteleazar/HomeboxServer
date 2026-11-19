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
