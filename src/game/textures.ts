import * as THREE from 'three';

function hash2d(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

export interface ProceduralTextureSet {
  soilAlbedo: THREE.CanvasTexture;
  soilBump: THREE.CanvasTexture;
  clayAlbedo: THREE.CanvasTexture;
  clayBump: THREE.CanvasTexture;
  barkAlbedo: THREE.CanvasTexture;
  barkBump: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const configureTex = (canvas: HTMLCanvasElement, isColor: boolean, repeat = 6) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat, repeat);
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
    tex.needsUpdate = true;
    return tex;
  };

  // 1. Forest floor loam + moss albedo & bump
  const soilCanvas = document.createElement('canvas');
  soilCanvas.width = 256;
  soilCanvas.height = 256;
  const sctx = soilCanvas.getContext('2d')!;
  sctx.fillStyle = '#3c2e1c';
  sctx.fillRect(0, 0, 256, 256);

  const soilBumpCanvas = document.createElement('canvas');
  soilBumpCanvas.width = 256;
  soilBumpCanvas.height = 256;
  const sbctx = soilBumpCanvas.getContext('2d')!;
  sbctx.fillStyle = '#808080';
  sbctx.fillRect(0, 0, 256, 256);

  // Soft mossy patches
  for (let i = 0; i < 80; i++) {
    const x = hash2d(i, 1) * 256;
    const y = hash2d(i, 2) * 256;
    const r = 14 + hash2d(i, 3) * 34;
    const isMoss = hash2d(i, 4) > 0.36;
    const grad = sctx.createRadialGradient(x, y, 0, x, y, r);
    if (isMoss) {
      grad.addColorStop(0, 'rgba(46, 78, 28, 0.72)');
      grad.addColorStop(1, 'rgba(46, 78, 28, 0)');
    } else {
      grad.addColorStop(0, 'rgba(84, 58, 32, 0.55)');
      grad.addColorStop(1, 'rgba(84, 58, 32, 0)');
    }
    sctx.fillStyle = grad;
    sctx.beginPath();
    sctx.arc(x, y, r, 0, Math.PI * 2);
    sctx.fill();
  }

  // Fine soil grains, pebbles & bump relief
  for (let i = 0; i < 1600; i++) {
    const x = hash2d(i, 11) * 256;
    const y = hash2d(i, 12) * 256;
    const sz = 1 + hash2d(i, 13) * 3.0;
    const v = hash2d(i, 14);
    const shade = Math.floor(38 + v * 62);
    sctx.fillStyle = `rgba(${shade + 20}, ${shade + 7}, ${Math.floor(shade * 0.55)}, 0.58)`;
    sctx.fillRect(x, y, sz, sz);

    const bv = Math.floor(75 + v * 130);
    sbctx.fillStyle = `rgba(${bv},${bv},${bv},0.72)`;
    sbctx.beginPath();
    sbctx.arc(x, y, sz * 0.85, 0, Math.PI * 2);
    sbctx.fill();
  }

  // Tiny fallen pine needles / twigs
  for (let i = 0; i < 140; i++) {
    const x = hash2d(i, 21) * 256;
    const y = hash2d(i, 22) * 256;
    const ang = hash2d(i, 23) * Math.PI * 2;
    const len = 4 + hash2d(i, 24) * 9;
    sctx.strokeStyle = hash2d(i, 25) > 0.5 ? 'rgba(92,64,34,0.6)' : 'rgba(124,96,52,0.5)';
    sctx.lineWidth = 1.2;
    sctx.beginPath();
    sctx.moveTo(x, y);
    sctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    sctx.stroke();
  }

  // 2. Sculpted clay anthill chamber texture
  const clayCanvas = document.createElement('canvas');
  clayCanvas.width = 256;
  clayCanvas.height = 256;
  const cctx = clayCanvas.getContext('2d')!;
  cctx.fillStyle = '#734a2b';
  cctx.fillRect(0, 0, 256, 256);

  const clayBumpCanvas = document.createElement('canvas');
  clayBumpCanvas.width = 256;
  clayBumpCanvas.height = 256;
  const cbctx = clayBumpCanvas.getContext('2d')!;
  cbctx.fillStyle = '#787878';
  cbctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 8) {
    const wave = Math.sin(y * 0.08) * 14;
    cctx.fillStyle = y % 16 === 0 ? 'rgba(58, 34, 18, 0.25)' : 'rgba(138, 92, 52, 0.2)';
    cctx.fillRect(0, y, 256, 5);
    cbctx.fillStyle = y % 16 === 0 ? 'rgba(40,40,40,0.35)' : 'rgba(195,195,195,0.28)';
    cbctx.fillRect(0, y + (wave > 0 ? 1 : 0), 256, 4);
  }
  for (let i = 0; i < 900; i++) {
    const x = hash2d(i, 31) * 256;
    const y = hash2d(i, 32) * 256;
    const r = 1 + hash2d(i, 33) * 2.8;
    const b = hash2d(i, 34);
    cctx.fillStyle = b > 0.5 ? 'rgba(155, 108, 66, 0.35)' : 'rgba(42, 24, 12, 0.38)';
    cctx.beginPath();
    cctx.arc(x, y, r, 0, Math.PI * 2);
    cctx.fill();
    const bv = Math.floor(60 + b * 160);
    cbctx.fillStyle = `rgba(${bv},${bv},${bv},0.55)`;
    cbctx.beginPath();
    cbctx.arc(x, y, r, 0, Math.PI * 2);
    cbctx.fill();
  }

  // 3. Tree bark vertical furrows
  const barkCanvas = document.createElement('canvas');
  barkCanvas.width = 256;
  barkCanvas.height = 256;
  const bctx = barkCanvas.getContext('2d')!;
  bctx.fillStyle = '#473323';
  bctx.fillRect(0, 0, 256, 256);

  const barkBumpCanvas = document.createElement('canvas');
  barkBumpCanvas.width = 256;
  barkBumpCanvas.height = 256;
  const bbctx = barkBumpCanvas.getContext('2d')!;
  bbctx.fillStyle = '#707070';
  bbctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 120; i++) {
    const x = hash2d(i, 41) * 256;
    const w = 3 + hash2d(i, 42) * 10;
    const dark = hash2d(i, 43) > 0.45;
    bctx.fillStyle = dark ? 'rgba(32, 21, 14, 0.6)' : 'rgba(98, 72, 48, 0.48)';
    bctx.fillRect(x, 0, w, 256);
    bbctx.fillStyle = dark ? 'rgba(30,30,30,0.65)' : 'rgba(220,220,220,0.55)';
    bbctx.fillRect(x, 0, w, 256);
  }

  // 4. Radial soft contact shadow disc
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 128;
  shadowCanvas.height = 128;
  const shctx = shadowCanvas.getContext('2d')!;
  const sg = shctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  sg.addColorStop(0, 'rgba(12, 8, 4, 0.68)');
  sg.addColorStop(0.55, 'rgba(12, 8, 4, 0.28)');
  sg.addColorStop(1, 'rgba(12, 8, 4, 0)');
  shctx.fillStyle = sg;
  shctx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shadowCanvas);
  contactShadow.colorSpace = THREE.SRGBColorSpace;
  contactShadow.needsUpdate = true;

  const soilAlbedo = configureTex(soilCanvas, true, 7);
  const soilBump = configureTex(soilBumpCanvas, false, 7);
  const clayAlbedo = configureTex(clayCanvas, true, 3);
  const clayBump = configureTex(clayBumpCanvas, false, 3);
  const barkAlbedo = configureTex(barkCanvas, true, 2);
  const barkBump = configureTex(barkBumpCanvas, false, 2);

  return {
    soilAlbedo,
    soilBump,
    clayAlbedo,
    clayBump,
    barkAlbedo,
    barkBump,
    contactShadow,
    dispose: () => {
      soilAlbedo.dispose();
      soilBump.dispose();
      clayAlbedo.dispose();
      clayBump.dispose();
      barkAlbedo.dispose();
      barkBump.dispose();
      contactShadow.dispose();
    },
  };
}
