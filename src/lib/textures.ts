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

/** Vue de jour sur des collines ensoleillées, pour la baie vitrée des étages. */
export function makeHillsTexture(seed = 7) {
  const W = 1024, H = 320;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#9cc9ec');
  sky.addColorStop(0.65, '#dcecf7');
  sky.addColorStop(1, '#f4f1e6');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
  const r = rand(seed);
  // Soleil voilé
  const sx = 150 + r() * 700;
  const sun = ctx.createRadialGradient(sx, 70, 4, sx, 70, 90);
  sun.addColorStop(0, 'rgba(255,250,230,1)');
  sun.addColorStop(0.25, 'rgba(255,244,214,0.8)');
  sun.addColorStop(1, 'rgba(255,244,214,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, W, H);
  // Nuages
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  for (let i = 0; i < 6; i++) {
    const cx = r() * W, cy = 30 + r() * 70;
    for (let k = 0; k < 4; k++) {
      ctx.beginPath();
      ctx.ellipse(cx + k * 18, cy + (k % 2) * 4, 26, 10, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Trois rangées de collines, de la plus lointaine à la plus proche
  const rows: [string, number, number][] = [['#b7cfc0', 175, 28], ['#9cc39a', 215, 34], ['#7fb07a', 260, 26]];
  for (const [color, base, amp] of rows) {
    const f1 = 0.004 + r() * 0.004, f2 = 0.011 + r() * 0.006, p1 = r() * 10, p2 = r() * 10;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += 8) ctx.lineTo(x, base - Math.sin(x * f1 + p1) * amp - Math.sin(x * f2 + p2) * amp * 0.4);
    ctx.lineTo(W, H);
    ctx.fill();
  }
  // Quelques arbres au premier plan
  for (let i = 0; i < 14; i++) {
    const x = r() * W, y = 250 + r() * 50, s = 6 + r() * 8;
    ctx.fillStyle = '#5e9a5c';
    ctx.beginPath();
    ctx.ellipse(x, y - s, s * 0.8, s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
