import * as THREE from 'three';

export interface ProceduralTexturePack {
  woodMap: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  snowParticle: THREE.CanvasTexture;
  sparkParticle: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTexturePack {
  // 1. Varnished mahogany wood plank texture (albedo + bump)
  const woodCanvas = document.createElement('canvas');
  woodCanvas.width = 256;
  woodCanvas.height = 256;
  const wCtx = woodCanvas.getContext('2d')!;
  wCtx.fillStyle = '#6c2f18';
  wCtx.fillRect(0, 0, 256, 256);

  // Subtle plank strips + rich grain streaks
  for (let p = 0; p < 4; p++) {
    const y0 = p * 64;
    const tone = p % 2 === 0 ? '#73331a' : '#652b15';
    wCtx.fillStyle = tone;
    wCtx.fillRect(0, y0, 256, 62);
    wCtx.fillStyle = '#3c1508';
    wCtx.fillRect(0, y0 + 62, 256, 2);

    for (let i = 0; i < 42; i++) {
      const gy = y0 + Math.random() * 60;
      const alpha = 0.06 + Math.random() * 0.12;
      wCtx.strokeStyle = i % 3 === 0 ? `rgba(255,190,130,${alpha * 0.5})` : `rgba(38,12,4,${alpha})`;
      wCtx.lineWidth = 0.8 + Math.random() * 1.6;
      wCtx.beginPath();
      wCtx.moveTo(0, gy);
      wCtx.bezierCurveTo(85, gy + (Math.random() - 0.5) * 4, 170, gy + (Math.random() - 0.5) * 4, 256, gy);
      wCtx.stroke();
    }
  }

  const woodMap = new THREE.CanvasTexture(woodCanvas);
  woodMap.colorSpace = THREE.SRGBColorSpace;
  woodMap.wrapS = THREE.RepeatWrapping;
  woodMap.wrapT = THREE.RepeatWrapping;
  woodMap.anisotropy = maxAnisotropy;

  // Grayscale bump map for wood grain micro-relief
  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 256;
  bumpCanvas.height = 256;
  const bCtx = bumpCanvas.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 256, 256);
  for (let p = 0; p < 4; p++) {
    const y0 = p * 64;
    bCtx.fillStyle = '#202020';
    bCtx.fillRect(0, y0 + 62, 256, 2);
    for (let i = 0; i < 36; i++) {
      const gy = y0 + Math.random() * 60;
      bCtx.strokeStyle = i % 2 === 0 ? 'rgba(200,200,200,0.22)' : 'rgba(60,60,60,0.25)';
      bCtx.lineWidth = 1;
      bCtx.beginPath();
      bCtx.moveTo(0, gy);
      bCtx.lineTo(256, gy + (Math.random() - 0.5) * 2);
      bCtx.stroke();
    }
  }
  const woodBump = new THREE.CanvasTexture(bumpCanvas);
  woodBump.wrapS = THREE.RepeatWrapping;
  woodBump.wrapT = THREE.RepeatWrapping;
  woodBump.anisotropy = maxAnisotropy;

  // 2. Radial soft particle sprite helper
  const makeRadialTex = (inner: string, mid: string, outer: string, srgb: boolean): THREE.CanvasTexture => {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, inner);
    grad.addColorStop(0.48, mid);
    grad.addColorStop(1, outer);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  const snowParticle = makeRadialTex('rgba(255,255,255,1)', 'rgba(230,242,255,0.75)', 'rgba(255,255,255,0)', true);
  const sparkParticle = makeRadialTex('rgba(255,248,196,1)', 'rgba(250,204,21,0.8)', 'rgba(245,158,11,0)', true);
  const contactShadow = makeRadialTex('rgba(4,9,22,0.72)', 'rgba(4,9,22,0.34)', 'rgba(4,9,22,0)', true);

  return {
    woodMap,
    woodBump,
    snowParticle,
    sparkParticle,
    contactShadow,
    dispose: () => {
      woodMap.dispose();
      woodBump.dispose();
      snowParticle.dispose();
      sparkParticle.dispose();
      contactShadow.dispose();
    },
  };
}
