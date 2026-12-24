import * as THREE from 'three';

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Shared terrain height function — keeps every tree, chalet, fence, lamp, and boot 100% flush */
export function groundHeightAt(x: number, z: number): number {
  const heroKnoll = Math.exp(-(x * x) / 38 - ((z + 2.5) * (z + 2.5)) / 30) * 1.42;
  // Subtle basin carved out in the right-midground for the reflective frozen glacial pond
  const pondBasin = Math.exp(-((x + 8.5) * (x + 8.5)) / 42 - ((z + 17.5) * (z + 17.5)) / 32) * 0.78;
  const valleySide = Math.min(1.0, Math.abs(x) / 30.0);
  const valleyRise = valleySide * valleySide * (5.8 + Math.sin(z * 0.14 + x * 0.08) * 1.45);
  const drifts =
    Math.sin(x * 0.13 + z * 0.06) * 0.42 +
    Math.cos(z * 0.11 - x * 0.07) * 0.36 +
    Math.sin(x * 0.31 + z * 0.27) * 0.11;
  const ridgeDist = Math.max(0, -z - 28);
  const farMountains =
    Math.min(12.0, ridgeDist * 0.26) *
    (0.55 + 0.45 * Math.sin(x * 0.085 + 0.5) * Math.cos(x * 0.044 - 0.35));
  return -0.58 + heroKnoll - pondBasin + valleyRise + drifts + farMountains;
}

export interface PbrTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

/** Generates a real Sobel tangent-space normal map from a grayscale height canvas (huge CGI depth jump!) */
function heightCanvasToNormalTexture(
  src: HTMLCanvasElement,
  strength: number,
  repeatX: number,
  repeatY: number,
  anisotropy: number,
  track: <T extends { dispose: () => void }>(x: T) => T
): THREE.CanvasTexture {
  const w = src.width;
  const h = src.height;
  const sCtx = src.getContext('2d');
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const oCtx = out.getContext('2d');
  if (sCtx && oCtx) {
    const sd = sCtx.getImageData(0, 0, w, h).data;
    const img = oCtx.createImageData(w, h);
    const od = img.data;
    const sample = (x: number, y: number) => {
      const wx = ((x % w) + w) % w;
      const wy = ((y % h) + h) % h;
      return sd[(wy * w + wx) * 4] / 255;
    };
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const tl = sample(x - 1, y - 1);
        const t = sample(x, y - 1);
        const tr = sample(x + 1, y - 1);
        const l = sample(x - 1, y);
        const r = sample(x + 1, y);
        const bl = sample(x - 1, y + 1);
        const b = sample(x, y + 1);
        const br = sample(x + 1, y + 1);
        const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
        const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
        const dz = 1.0;
        const inv = 1.0 / Math.hypot(dx, dy, dz);
        const idx = (y * w + x) * 4;
        od[idx] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
        od[idx + 1] = Math.round((-dy * inv * 0.5 + 0.5) * 255);
        od[idx + 2] = Math.round((dz * inv * 0.5 + 0.5) * 255);
        od[idx + 3] = 255;
      }
    }
    oCtx.putImageData(img, 0, 0);
  }
  const tex = track(new THREE.CanvasTexture(out));
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  return tex;
}

/** 512×512 PBR Snow Set (wind-sculpted sastrugi ripples + micro ice-crystal roughness glints + normal map!) */
export function createSnowPbrSet(
  anisotropy: number,
  track: <T extends { dispose: () => void }>(x: T) => T,
  repeatX = 14,
  repeatY = 12
): PbrTextureSet {
  const size = 256;
  const hCan = document.createElement('canvas');
  hCan.width = size;
  hCan.height = size;
  const hCtx = hCan.getContext('2d')!;
  hCtx.fillStyle = '#808080';
  hCtx.fillRect(0, 0, size, size);

  const cCan = document.createElement('canvas');
  cCan.width = size;
  cCan.height = size;
  const cCtx = cCan.getContext('2d')!;
  cCtx.fillStyle = '#47597a';
  cCtx.fillRect(0, 0, size, size);

  const rCan = document.createElement('canvas');
  rCan.width = size;
  rCan.height = size;
  const rCtx = rCan.getContext('2d')!;
  rCtx.fillStyle = '#c8c8c8';
  rCtx.fillRect(0, 0, size, size);

  const rand = mulberry32(41122);
  // Wind-carved diagonal snow drifts (tile-wrapped!)
  for (let i = 0; i < 320; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 28 + rand() * 88;
    const ry = 8 + rand() * 24;
    const bright = rand() > 0.45;
    for (let ox = -1; ox <= 1; ox++) {
      for (let oy = -1; oy <= 1; oy++) {
        const px = x + ox * size;
        const py = y + oy * size;
        if (px < -rx || px > size + rx || py < -ry || py > size + ry) continue;
        hCtx.save();
        hCtx.translate(px, py);
        hCtx.rotate(0.28);
        const hg = hCtx.createRadialGradient(0, 0, 0, 0, 0, rx);
        hg.addColorStop(0, bright ? 'rgba(215,215,215,0.22)' : 'rgba(55,55,55,0.22)');
        hg.addColorStop(1, 'rgba(128,128,128,0)');
        hCtx.fillStyle = hg;
        hCtx.scale(1, ry / rx);
        hCtx.beginPath();
        hCtx.arc(0, 0, rx, 0, Math.PI * 2);
        hCtx.fill();
        hCtx.restore();

        cCtx.save();
        cCtx.translate(px, py);
        cCtx.rotate(0.28);
        const cg = cCtx.createRadialGradient(0, 0, 0, 0, 0, rx);
        cg.addColorStop(0, bright ? 'rgba(122,148,192,0.18)' : 'rgba(30,42,68,0.22)');
        cg.addColorStop(1, 'rgba(71,89,122,0)');
        cCtx.fillStyle = cg;
        cCtx.scale(1, ry / rx);
        cCtx.beginPath();
        cCtx.arc(0, 0, rx, 0, Math.PI * 2);
        cCtx.fill();
        cCtx.restore();
      }
    }
  }
  // Micro crystalline ice sparkles (low roughness specks catch moonlight crisply!)
  for (let i = 0; i < 4200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const v = rand();
    if (v > 0.92) {
      rCtx.fillStyle = '#242424';
      rCtx.fillRect(x, y, 2, 2);
      cCtx.fillStyle = 'rgba(210,232,255,0.65)';
      cCtx.fillRect(x, y, 1.5, 1.5);
    } else {
      const hv = Math.floor(110 + v * 65);
      hCtx.fillStyle = `rgba(${hv},${hv},${hv},0.22)`;
      hCtx.fillRect(x, y, 2, 2);
    }
  }

  const map = track(new THREE.CanvasTexture(cCan));
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatY);
  map.anisotropy = anisotropy;

  const roughnessMap = track(new THREE.CanvasTexture(rCan));
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeatX, repeatY);
  roughnessMap.anisotropy = anisotropy;

  const normalMap = heightCanvasToNormalTexture(hCan, 2.8, repeatX, repeatY, anisotropy, track);
  return { map, normalMap, roughnessMap };
}

/** 512×512 PBR Horizontal Log-Timber Set with carved chinking, wood grain & normal map */
export function createTimberPbrSet(
  anisotropy: number,
  track: <T extends { dispose: () => void }>(x: T) => T
): PbrTextureSet {
  const size = 256;
  const cCan = document.createElement('canvas');
  cCan.width = size;
  cCan.height = size;
  const cCtx = cCan.getContext('2d')!;

  const hCan = document.createElement('canvas');
  hCan.width = size;
  hCan.height = size;
  const hCtx = hCan.getContext('2d')!;

  const rCan = document.createElement('canvas');
  rCan.width = size;
  rCan.height = size;
  const rCtx = rCan.getContext('2d')!;

  const logs = 8;
  const lh = size / logs;
  const rand = mulberry32(7731);
  for (let i = 0; i < logs; i++) {
    const y0 = i * lh;
    const toneShift = (rand() - 0.5) * 14;
    const g = cCtx.createLinearGradient(0, y0, 0, y0 + lh);
    g.addColorStop(0, '#0d0704');
    g.addColorStop(0.14, `rgb(${54 + toneShift},${30 + toneShift * 0.5},${17})`);
    g.addColorStop(0.46, `rgb(${84 + toneShift},${49 + toneShift * 0.6},${28})`);
    g.addColorStop(0.84, `rgb(${44 + toneShift},${25 + toneShift * 0.4},${14})`);
    g.addColorStop(1, '#090503');
    cCtx.fillStyle = g;
    cCtx.fillRect(0, y0, size, lh);

    const hg = hCtx.createLinearGradient(0, y0, 0, y0 + lh);
    hg.addColorStop(0, '#121212');
    hg.addColorStop(0.18, '#888888');
    hg.addColorStop(0.5, '#f0f0f0');
    hg.addColorStop(0.82, '#888888');
    hg.addColorStop(1, '#121212');
    hCtx.fillStyle = hg;
    hCtx.fillRect(0, y0, size, lh);

    rCtx.fillStyle = '#c4c4c4';
    rCtx.fillRect(0, y0, size, lh);
    rCtx.fillStyle = '#f2f2f2';
    rCtx.fillRect(0, y0, size, 5);

    // Rich dark wood-grain fibers & knots
    for (let s = 0; s < 34; s++) {
      const sy = y0 + rand() * lh;
      const alpha = 0.08 + rand() * 0.16;
      cCtx.fillStyle = `rgba(18,10,5,${alpha})`;
      cCtx.fillRect(0, sy, size, 1 + rand() * 2);
      hCtx.fillStyle = `rgba(60,60,60,${alpha})`;
      hCtx.fillRect(0, sy, size, 1.5);
    }
    const knotX = rand() * size;
    const knotY = y0 + lh * (0.28 + rand() * 0.44);
    cCtx.fillStyle = 'rgba(18,9,5,0.45)';
    cCtx.beginPath();
    cCtx.ellipse(knotX, knotY, 12, 6, 0, 0, Math.PI * 2);
    cCtx.fill();
  }

  const map = track(new THREE.CanvasTexture(cCan));
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = anisotropy;

  const roughnessMap = track(new THREE.CanvasTexture(rCan));
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = anisotropy;

  const normalMap = heightCanvasToNormalTexture(hCan, 3.6, 1, 1, anisotropy, track);
  return { map, normalMap, roughnessMap };
}

/** 512×512 PBR Gothic Ashlar Masonry Stonework with frost-kissed mortar joints & normal map */
export function createStonePbrSet(
  anisotropy: number,
  track: <T extends { dispose: () => void }>(x: T) => T,
  repeatX = 1,
  repeatY = 2
): PbrTextureSet {
  const size = 256;
  const cCan = document.createElement('canvas');
  cCan.width = size;
  cCan.height = size;
  const cCtx = cCan.getContext('2d')!;
  const hCan = document.createElement('canvas');
  hCan.width = size;
  hCan.height = size;
  const hCtx = hCan.getContext('2d')!;
  const rCan = document.createElement('canvas');
  rCan.width = size;
  rCan.height = size;
  const rCtx = rCan.getContext('2d')!;

  cCtx.fillStyle = '#0e131e';
  cCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#181818';
  hCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#f0f0f0';
  rCtx.fillRect(0, 0, size, size);

  const rand = mulberry32(9904);
  const rows = 10;
  const rh = size / rows;
  for (let r = 0; r < rows; r++) {
    const cols = 4;
    const cw = size / cols;
    const off = r % 2 === 0 ? 0 : cw * 0.5;
    for (let col = -1; col <= cols; col++) {
      const bx = col * cw + off + 4;
      const by = r * rh + 4;
      const bw = cw - 8;
      const bh = rh - 8;
      const base = Math.floor(38 + rand() * 34);
      const warm = rand() > 0.72 ? 6 : 0;
      cCtx.fillStyle = `rgb(${base + warm},${base + 6},${base + 18})`;
      cCtx.fillRect(bx, by, bw, bh);

      const hv = Math.floor(155 + rand() * 75);
      hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
      hCtx.fillRect(bx, by, bw, bh);

      const rv = Math.floor(165 + rand() * 65);
      rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rCtx.fillRect(bx, by, bw, bh);

      // Chiseled edge highlights & pitted weathering
      cCtx.strokeStyle = 'rgba(130,156,196,0.16)';
      cCtx.lineWidth = 2;
      cCtx.strokeRect(bx + 1, by + 1, bw - 2, bh - 2);
      for (let p = 0; p < 22; p++) {
        const px = bx + rand() * bw;
        const py = by + rand() * bh;
        const s = 2 + rand() * 5;
        const dark = rand() > 0.4;
        cCtx.fillStyle = dark ? 'rgba(8,10,16,0.22)' : 'rgba(165,186,216,0.12)';
        cCtx.fillRect(px, py, s, s * 0.7);
        hCtx.fillStyle = dark ? 'rgba(70,70,70,0.4)' : 'rgba(240,240,240,0.3)';
        hCtx.fillRect(px, py, s, s * 0.7);
      }
      // Frost dusting on upper edges of blocks
      if (rand() > 0.55) {
        cCtx.fillStyle = 'rgba(160,188,225,0.22)';
        cCtx.fillRect(bx + 2, by, bw - 4, 4);
      }
    }
  }

  const map = track(new THREE.CanvasTexture(cCan));
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatY);
  map.anisotropy = anisotropy;

  const roughnessMap = track(new THREE.CanvasTexture(rCan));
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeatX, repeatY);
  roughnessMap.anisotropy = anisotropy;

  const normalMap = heightCanvasToNormalTexture(hCan, 4.2, repeatX, repeatY, anisotropy, track);
  return { map, normalMap, roughnessMap };
}

/** 512×512 PBR Interlocking European Granite Cobblestone Setts (crisp frost-dusted mortar, zero polka dots!) */
export function createCobblePbrSet(
  anisotropy: number,
  track: <T extends { dispose: () => void }>(x: T) => T,
  repeatX = 10,
  repeatY = 8
): PbrTextureSet {
  const size = 256;
  const cCan = document.createElement('canvas');
  cCan.width = size;
  cCan.height = size;
  const cCtx = cCan.getContext('2d')!;
  const hCan = document.createElement('canvas');
  hCan.width = size;
  hCan.height = size;
  const hCtx = hCan.getContext('2d')!;
  const rCan = document.createElement('canvas');
  rCan.width = size;
  rCan.height = size;
  const rCtx = rCan.getContext('2d')!;

  // Subtle recessed dark frost-slate mortar joints
  cCtx.fillStyle = '#253145';
  cCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = '#3c3c3c';
  hCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#b4b4b4';
  rCtx.fillRect(0, 0, size, size);

  const rand = mulberry32(55210);
  const rows = 10;
  const cols = 6;
  const rw = size / cols;
  const rh = size / rows;
  const drawRoundRect = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, rad: number) => {
    const rr = Math.min(rad, w * 0.4, h * 0.4);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  };

  for (let r = 0; r < rows; r++) {
    const off = r % 2 === 0 ? 0 : rw * 0.5;
    for (let c = -1; c <= cols; c++) {
      const gap = 2.4;
      const x = c * rw + off + gap * 0.5 + (rand() - 0.5) * 1.4;
      const y = r * rh + gap * 0.5;
      const w = rw - gap;
      const h = rh - gap;
      const v = Math.floor(74 + rand() * 32);
      const warm = rand() > 0.68 ? 8 : 0;
      const grad = cCtx.createLinearGradient(x, y, x + w, y + h);
      grad.addColorStop(0, `rgb(${v + warm + 12},${v + 14},${v + 26})`);
      grad.addColorStop(1, `rgb(${v + warm - 10},${v - 6},${v + 8})`);
      cCtx.fillStyle = grad;
      drawRoundRect(cCtx, x, y, w, h, 4.5);
      cCtx.fill();

      // Faint frost dusting on top edges of select setts
      if (rand() > 0.62) {
        cCtx.fillStyle = 'rgba(195,214,240,0.22)';
        drawRoundRect(cCtx, x + 1, y + 1, w - 2, h * 0.36, 3);
        cCtx.fill();
      }

      // Gentle pillowed stone height map
      const hg = hCtx.createLinearGradient(x, y, x, y + h);
      hg.addColorStop(0, '#c8c8c8');
      hg.addColorStop(0.5, '#ededed');
      hg.addColorStop(1, '#a0a0a0');
      hCtx.fillStyle = hg;
      drawRoundRect(hCtx, x, y, w, h, 4.5);
      hCtx.fill();

      // Subtle sheen variation (no black polka holes!)
      const wet = rand() > 0.45;
      rCtx.fillStyle = wet ? '#707070' : '#a2a2a2';
      drawRoundRect(rCtx, x, y, w, h, 4.5);
      rCtx.fill();
    }
  }

  const map = track(new THREE.CanvasTexture(cCan));
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatY);
  map.anisotropy = anisotropy;

  const roughnessMap = track(new THREE.CanvasTexture(rCan));
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeatX, repeatY);
  roughnessMap.anisotropy = anisotropy;

  const normalMap = heightCanvasToNormalTexture(hCan, 2.0, repeatX, repeatY, anisotropy, track);
  return { map, normalMap, roughnessMap };
}

/** Procedural glowing warm mullioned cottage window with frosted glass corners, wreath silhouette & soft interior depth */
export function createCottageWindowTexture(
  anisotropy: number,
  track: <T extends { dispose: () => void }>(x: T) => T
): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const g = ctx.createRadialGradient(size * 0.5, size * 0.62, 10, size * 0.5, size * 0.5, size * 0.68);
  g.addColorStop(0, '#fff2c4');
  g.addColorStop(0.32, '#ffb64d');
  g.addColorStop(0.7, '#c76818');
  g.addColorStop(1, '#3b1506');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  // Subtle glowing warm Christmas tree silhouette inside window!
  ctx.fillStyle = 'rgba(42,16,6,0.48)';
  ctx.beginPath();
  ctx.moveTo(size * 0.5, size * 0.24);
  ctx.lineTo(size * 0.26, size * 0.88);
  ctx.lineTo(size * 0.74, size * 0.88);
  ctx.closePath();
  ctx.fill();
  // Tiny warm interior ornaments
  ctx.fillStyle = '#ffe9a8';
  [
    [0.5, 0.26],
    [0.44, 0.48],
    [0.56, 0.54],
    [0.38, 0.68],
    [0.6, 0.72],
    [0.5, 0.62],
  ].forEach(([px, py]) => {
    ctx.beginPath();
    ctx.arc(px * size, py * size, 3.6, 0, Math.PI * 2);
    ctx.fill();
  });

  // Side velvet drapes
  ctx.fillStyle = 'rgba(58, 16, 10, 0.55)';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(size * 0.22, 0);
  ctx.quadraticCurveTo(size * 0.12, size * 0.52, size * 0.25, size);
  ctx.lineTo(0, size);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(size, 0);
  ctx.lineTo(size * 0.78, 0);
  ctx.quadraticCurveTo(size * 0.88, size * 0.52, size * 0.75, size);
  ctx.lineTo(size, size);
  ctx.closePath();
  ctx.fill();

  // Crisp timber frame + cross mullions
  ctx.fillStyle = '#140c08';
  ctx.fillRect(0, 0, size, 18);
  ctx.fillRect(0, size - 18, size, 18);
  ctx.fillRect(0, 0, 18, size);
  ctx.fillRect(size - 18, 0, 18, size);
  ctx.fillRect(size * 0.5 - 6, 0, 12, size);
  ctx.fillRect(0, size * 0.52 - 6, size, 12);

  const tex = track(new THREE.CanvasTexture(c));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/** Moody deep indigo storm-cloud puff with crisp silver-blue moonlit rim (so white/gold lyrics pop dramatically!) */
export function createCloudPuffTexture(
  seedOffset: number,
  track: <T extends { dispose: () => void }>(x: T) => T
): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);
  const rand = mulberry32(12000 + seedOffset * 97);
  for (let i = 0; i < 28; i++) {
    const a = rand() * Math.PI * 2;
    const d = Math.pow(rand(), 0.75) * size * 0.25;
    const cx = size * 0.5 + Math.cos(a) * d;
    const cy = size * 0.5 + Math.sin(a) * d * 0.65;
    const r = size * (0.14 + rand() * 0.2);
    const rim = cy < size * 0.44;
    const g = ctx.createRadialGradient(cx, cy - r * 0.14, r * 0.05, cx, cy, r);
    if (rim) {
      g.addColorStop(0, 'rgba(130, 158, 198, 0.26)');
      g.addColorStop(0.55, 'rgba(42, 60, 92, 0.22)');
      g.addColorStop(1, 'rgba(8, 14, 28, 0.0)');
    } else {
      g.addColorStop(0, 'rgba(20, 30, 52, 0.34)');
      g.addColorStop(0.6, 'rgba(10, 16, 30, 0.22)');
      g.addColorStop(1, 'rgba(4, 7, 14, 0.0)');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = track(new THREE.CanvasTexture(c));
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Soft radial glow sprite */
export function createGlowSpriteTexture(
  innerHex: string,
  outerHex: string,
  track: <T extends { dispose: () => void }>(x: T) => T
): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, innerHex);
  g.addColorStop(0.28, outerHex);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = track(new THREE.CanvasTexture(c));
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Volumetric soft smoke curl puff texture */
export function createSmokePuffTexture(
  track: <T extends { dispose: () => void }>(x: T) => T
): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 60);
  g.addColorStop(0, 'rgba(195,212,235,0.42)');
  g.addColorStop(0.45, 'rgba(120,144,180,0.2)');
  g.addColorStop(1, 'rgba(40,56,82,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = track(new THREE.CanvasTexture(c));
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Volumetric soft diagonal light-shaft cone texture */
export function createGodRayTexture(
  warm: boolean,
  track: <T extends { dispose: () => void }>(x: T) => T
): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, h);
  if (warm) {
    g.addColorStop(0, 'rgba(255,214,132,0.34)');
    g.addColorStop(0.45, 'rgba(255,190,104,0.12)');
    g.addColorStop(1, 'rgba(255,175,80,0)');
  } else {
    g.addColorStop(0, 'rgba(166,204,255,0.22)');
    g.addColorStop(0.55, 'rgba(120,162,226,0.08)');
    g.addColorStop(1, 'rgba(80,120,190,0)');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // Soft horizontal fade so cone edges never look sharp!
  ctx.globalCompositeOperation = 'destination-in';
  const hg = ctx.createLinearGradient(0, 0, w, 0);
  hg.addColorStop(0, 'rgba(0,0,0,0)');
  hg.addColorStop(0.32, 'rgba(0,0,0,0.85)');
  hg.addColorStop(0.5, 'rgba(0,0,0,1)');
  hg.addColorStop(0.68, 'rgba(0,0,0,0.85)');
  hg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = hg;
  ctx.fillRect(0, 0, w, h);
  const tex = track(new THREE.CanvasTexture(c));
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Sculpted organic drooping conifer whorl geometry (scalloped lobes, zero stiff cones!) */
export function buildSculptedEvergreenWhorl(
  radius: number,
  height: number,
  yOffset: number,
  lobes: number,
  seed: number,
  track: <T extends { dispose: () => void }>(x: T) => T
): THREE.BufferGeometry {
  const geo = track(new THREE.ConeGeometry(radius, height, lobes * 2, 4));
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r > 0.01) {
      const ang = Math.atan2(z, x);
      const t = 1 - (y + height * 0.5) / height;
      const scallop = 0.78 + 0.26 * Math.cos(ang * lobes + seed);
      const droop = -0.25 * t * t * radius * (0.5 + 0.5 * Math.cos(ang * lobes + seed));
      pos.setXYZ(i, x * scallop, y + yOffset + droop, z * scallop);
    } else {
      pos.setY(i, y + yOffset);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

/** Restrained rim-lit Fresnel shader — deep velvet shadow core + razor-crisp silver/amber rim contour! */
export function createRimSilhouetteMaterial(
  baseHex: number,
  rimHex: number,
  rimPower = 2.8,
  rimStrength = 0.58,
  warmHex = 0xffbd59,
  warmStrength = 0.0
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    uniforms: {
      uBaseColor: { value: new THREE.Color(baseHex) },
      uRimColor: { value: new THREE.Color(rimHex) },
      uWarmColor: { value: new THREE.Color(warmHex) },
      uRimPower: { value: rimPower },
      uRimStrength: { value: rimStrength },
      uWarmStrength: { value: warmStrength },
      uOpacity: { value: 1.0 },
      uPulse: { value: 0.0 },
      uLightDir: { value: new THREE.Vector3(-0.34, 0.72, -0.58).normalize() },
      uWarmDir: { value: new THREE.Vector3(0.85, 0.12, 0.42).normalize() },
    },
    vertexShader: `
      varying vec3 vNormalW;
      varying vec3 vViewDirW;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDirW = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uBaseColor;
      uniform vec3 uRimColor;
      uniform vec3 uWarmColor;
      uniform float uRimPower;
      uniform float uRimStrength;
      uniform float uWarmStrength;
      uniform float uOpacity;
      uniform float uPulse;
      uniform vec3 uLightDir;
      uniform vec3 uWarmDir;
      varying vec3 vNormalW;
      varying vec3 vViewDirW;
      void main() {
        vec3 n = normalize(vNormalW);
        vec3 v = normalize(vViewDirW);
        float ndl = max(0.0, dot(n, uLightDir));
        float ndw = max(0.0, dot(n, uWarmDir));
        float fres = pow(1.0 - max(0.0, dot(n, v)), uRimPower);
        vec3 col = uBaseColor * (0.62 + ndl * 0.65);
        col += uRimColor * fres * (uRimStrength + uPulse * 0.08);
        col += uWarmColor * (ndw * 0.55 + fres * 0.35) * uWarmStrength * (0.9 + uPulse * 0.14);
        gl_FragColor = vec4(col, uOpacity);
      }
    `,
  });
}

/** Towering jagged Alpine mountain range ring with granite-vs-snow slope shader (Unreal horizon scale!) */
export function buildAlpineMountainRange(
  radius: number,
  peaks: number,
  maxH: number,
  seed: number,
  track: <T extends { dispose: () => void }>(x: T) => T
): THREE.Mesh {
  const segs = 180;
  const rows = 14;
  const geo = track(new THREE.PlaneGeometry(Math.PI * 2 * radius, maxH * 1.4, segs, rows));
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const rand = mulberry32(seed);
  const peakHeights: number[] = [];
  for (let i = 0; i <= peaks; i++) peakHeights.push(0.45 + rand() * 0.72);

  for (let i = 0; i < pos.count; i++) {
    const u = i % (segs + 1);
    const v = Math.floor(i / (segs + 1));
    const vn = 1 - v / rows; // 0 = base, 1 = ridge crest
    const ang = (u / segs) * Math.PI * 1.42 - Math.PI * 1.21; // sweeping amphitheater across back horizon
    const pf = (u / segs) * peaks;
    const p0 = Math.floor(pf) % peaks;
    const p1 = (p0 + 1) % peaks;
    const frac = pf - Math.floor(pf);
    const tri = 1 - Math.abs(frac * 2 - 1);
    const hBase = THREE.MathUtils.lerp(peakHeights[p0], peakHeights[p1], frac) * 0.55 + tri * 0.62;
    const ridgeNoise =
      Math.sin(ang * 13.0 + seed) * 0.14 +
      Math.cos(ang * 27.0 - seed * 0.7) * 0.08 +
      Math.sin(ang * 49.0 + vn * 5.0) * 0.04;
    const cragH = (hBase + ridgeNoise) * maxH * Math.pow(vn, 0.86);
    const rad = radius + (1 - vn) * 14.0 + Math.sin(ang * 11.0 + vn * 3.0) * 3.2;
    pos.setXYZ(i, Math.cos(ang) * rad, cragH - 2.6, Math.sin(ang) * rad);
  }
  geo.computeVertexNormals();

  const mat = track(
    new THREE.ShaderMaterial({
      uniforms: {
        uMoonDir: { value: new THREE.Vector3(-0.34, 0.58, -0.74).normalize() },
        uOpacity: { value: 1.0 },
      },
      transparent: true,
      vertexShader: `
        varying vec3 vNorm;
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vNorm = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uMoonDir;
        uniform float uOpacity;
        varying vec3 vNorm;
        varying vec3 vWorldPos;
        void main() {
          vec3 n = normalize(vNorm);
          float h = smoothstep(2.0, 22.0, vWorldPos.y);
          float slopeSnow = smoothstep(0.32, 0.68, max(0.0, n.y)) * h;
          float ndl = max(0.0, dot(n, uMoonDir));
          vec3 granite = vec3(0.025, 0.036, 0.068);
          vec3 snow = vec3(0.28, 0.39, 0.58);
          vec3 base = mix(granite, snow, slopeSnow * 0.82);
          vec3 col = base * (0.48 + ndl * 0.85);
          // Aerial atmospheric mist fading valley bases smoothly into horizon!
          float mist = smoothstep(10.0, -1.5, vWorldPos.y);
          col = mix(col, vec3(0.048, 0.068, 0.125), mist * 0.68);
          gl_FragColor = vec4(col, uOpacity);
        }
      `,
    })
  );
  return new THREE.Mesh(geo, mat);
}

/** Rustic snow-capped post-and-rail timber fence line */
export function buildSnowFence(
  posts: number,
  spacing: number,
  woodMat: THREE.Material,
  snowMat: THREE.Material,
  track: <T extends { dispose: () => void }>(x: T) => T
): THREE.Group {
  const g = new THREE.Group();
  const postGeo = track(new THREE.CylinderGeometry(0.075, 0.095, 1.15, 7));
  const capGeo = track(new THREE.SphereGeometry(0.11, 7, 5));
  capGeo.scale(1.0, 0.45, 1.0);
  const railGeo = track(new THREE.BoxGeometry(spacing, 0.08, 0.08));
  for (let i = 0; i < posts; i++) {
    const px = i * spacing;
    const post = new THREE.Mesh(postGeo, woodMat);
    post.position.set(px, 0.52, 0);
    post.castShadow = true;
    const cap = new THREE.Mesh(capGeo, snowMat);
    cap.position.set(px, 1.12, 0);
    g.add(post, cap);
    if (i < posts - 1) {
      [0.42, 0.82].forEach((ry) => {
        const rail = new THREE.Mesh(railGeo, woodMat);
        rail.position.set(px + spacing * 0.5, ry, 0);
        rail.castShadow = true;
        g.add(rail);
      });
    }
  }
  return g;
}

/** Multi-part architectural Alpine Christmas chalet with snowdrifts, firewood stack, chimney smoke anchor & glowing mullioned windows */
export function buildAlpineChalet(
  scale: number,
  timberPbr: PbrTextureSet,
  stonePbr: PbrTextureSet,
  winTex: THREE.CanvasTexture,
  snowPbr: PbrTextureSet,
  glowTex: THREE.CanvasTexture,
  track: <T extends { dispose: () => void }>(x: T) => T
): { group: THREE.Group; chimneyWorldOffset: THREE.Vector3 } {
  const g = new THREE.Group();
  const stoneMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x7080a0,
      map: stonePbr.map,
      normalMap: stonePbr.normalMap,
      roughnessMap: stonePbr.roughnessMap,
      roughness: 0.9,
      metalness: 0.08,
    })
  );
  const woodMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x9b6e4c,
      map: timberPbr.map,
      normalMap: timberPbr.normalMap,
      roughnessMap: timberPbr.roughnessMap,
      roughness: 0.85,
      metalness: 0.04,
    })
  );
  const snowMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x8eaad2,
      map: snowPbr.map,
      normalMap: snowPbr.normalMap,
      roughnessMap: snowPbr.roughnessMap,
      roughness: 0.72,
      metalness: 0.05,
    })
  );
  const winMat = track(new THREE.MeshBasicMaterial({ map: winTex, color: 0xffe4aa }));
  const eaveDarkMat = track(new THREE.MeshStandardMaterial({ color: 0x1b110c, roughness: 0.9 }));

  const base = new THREE.Mesh(track(new THREE.BoxGeometry(4.48, 0.76, 3.42)), stoneMat);
  base.position.y = 0.36;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  const walls = new THREE.Mesh(track(new THREE.BoxGeometry(4.02, 2.28, 3.02)), woodMat);
  walls.position.y = 1.84;
  walls.castShadow = true;
  walls.receiveShadow = true;
  g.add(walls);

  // Corner log notch butt-ends for true Alpine log-cabin authenticity!
  const notchGeo = track(new THREE.CylinderGeometry(0.11, 0.11, 0.24, 7));
  notchGeo.rotateZ(Math.PI / 2);
  [-1.5, 1.5].forEach((cz) => {
    [-2.06, 2.06].forEach((cx) => {
      for (let row = 0; row < 5; row++) {
        const notch = new THREE.Mesh(notchGeo, woodMat);
        notch.position.set(cx, 0.95 + row * 0.42, cz);
        g.add(notch);
      }
    });
  });

  // Pitched beveled roof overhang with thick sculpted snow cap
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-2.85, 0);
  roofShape.lineTo(0, 2.15);
  roofShape.lineTo(2.85, 0);
  roofShape.lineTo(2.48, -0.24);
  roofShape.lineTo(0, 1.6);
  roofShape.lineTo(-2.48, -0.24);
  roofShape.closePath();
  const roofGeo = track(
    new THREE.ExtrudeGeometry(roofShape, {
      depth: 4.05,
      bevelEnabled: true,
      bevelSegments: 2,
      bevelSize: 0.09,
      bevelThickness: 0.09,
    })
  );
  roofGeo.translate(0, 2.86, -2.02);
  const roof = new THREE.Mesh(roofGeo, snowMat);
  roof.castShadow = true;
  roof.receiveShadow = true;
  g.add(roof);

  // Gable infill triangles
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-2.05, 0);
  gableShape.lineTo(0, 1.6);
  gableShape.lineTo(2.05, 0);
  gableShape.closePath();
  const gableGeo = track(new THREE.ExtrudeGeometry(gableShape, { depth: 3.04, bevelEnabled: false }));
  gableGeo.translate(0, 2.94, -1.52);
  const gable = new THREE.Mesh(gableGeo, woodMat);
  gable.castShadow = true;
  g.add(gable);

  // Stone chimney with cap & warm chimney-top ember hint
  const chimney = new THREE.Mesh(track(new THREE.BoxGeometry(0.72, 2.25, 0.72)), stoneMat);
  chimney.position.set(-1.35, 4.0, -0.65);
  chimney.castShadow = true;
  const chimCap = new THREE.Mesh(track(new THREE.BoxGeometry(0.92, 0.16, 0.92)), snowMat);
  chimCap.position.set(-1.35, 5.14, -0.65);
  g.add(chimney, chimCap);

  // Covered front porch & stone steps
  const porchBase = new THREE.Mesh(track(new THREE.BoxGeometry(1.88, 0.28, 1.0)), stoneMat);
  porchBase.position.set(0, 0.56, 1.94);
  porchBase.receiveShadow = true;
  const postL = new THREE.Mesh(track(new THREE.CylinderGeometry(0.085, 0.1, 2.15, 8)), eaveDarkMat);
  postL.position.set(-0.78, 1.68, 2.28);
  postL.castShadow = true;
  const postR = postL.clone();
  postR.position.x = 0.78;
  const porchRoof = new THREE.Mesh(track(new THREE.BoxGeometry(2.12, 0.22, 1.24)), snowMat);
  porchRoof.position.set(0, 2.76, 2.02);
  porchRoof.rotation.x = 0.22;
  porchRoof.castShadow = true;
  g.add(porchBase, postL, postR, porchRoof);

  // Stacked firewood pile sheltered beneath left side eave
  const logGeo = track(new THREE.CylinderGeometry(0.08, 0.08, 0.56, 6));
  logGeo.rotateX(Math.PI / 2);
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 4 - row; col++) {
      const log = new THREE.Mesh(logGeo, woodMat);
      log.position.set(-2.32, 0.8 + row * 0.14, -0.9 + col * 0.17 + row * 0.08);
      g.add(log);
    }
  }

  // Soft snowdrifts piled against plinth corners
  const driftGeo = track(new THREE.SphereGeometry(0.85, 10, 7));
  driftGeo.scale(1.6, 0.42, 0.9);
  [
    [-1.4, 0.18, 1.82],
    [1.45, 0.2, 1.85],
    [2.15, 0.2, -0.6],
  ].forEach(([dx, dy, dz]) => {
    const d = new THREE.Mesh(driftGeo, snowMat);
    d.position.set(dx, dy, dz);
    d.receiveShadow = true;
    g.add(d);
  });

  // Glowing mullioned windows with snow-capped sills & wooden shutters!
  const shutterGeo = track(new THREE.BoxGeometry(0.24, 0.92, 0.06));
  const sillGeo = track(new THREE.BoxGeometry(1.04, 0.1, 0.18));
  const makeWin = (w: number, h: number, x: number, y: number, z: number, ry = 0) => {
    const wg = new THREE.Group();
    wg.position.set(x, y, z);
    wg.rotation.y = ry;
    const pane = new THREE.Mesh(track(new THREE.PlaneGeometry(w, h)), winMat);
    const sill = new THREE.Mesh(sillGeo, snowMat);
    sill.scale.set(w / 0.82, 1, 1);
    sill.position.set(0, -h * 0.5 - 0.03, 0.06);
    const shL = new THREE.Mesh(shutterGeo, eaveDarkMat);
    shL.scale.set(1, h / 0.86, 1);
    shL.position.set(-w * 0.5 - 0.13, 0, 0.02);
    const shR = shL.clone();
    shR.position.x = w * 0.5 + 0.13;
    wg.add(pane, sill, shL, shR);
    g.add(wg);
  };
  makeWin(0.84, 0.88, -1.24, 1.88, 1.53);
  makeWin(0.84, 0.88, 1.24, 1.88, 1.53);
  makeWin(0.7, 0.72, 0, 3.55, 1.54);
  makeWin(0.82, 0.86, -2.03, 1.88, 0, -Math.PI / 2);
  makeWin(0.82, 0.86, 2.03, 1.88, 0, Math.PI / 2);

  // Heavy oak front door + festive evergreen wreath & bow
  const door = new THREE.Mesh(track(new THREE.BoxGeometry(0.84, 1.58, 0.12)), eaveDarkMat);
  door.position.set(0, 1.46, 1.52);
  const wreath = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.24, 0.065, 8, 16)),
    track(new THREE.MeshStandardMaterial({ color: 0x1b4b2c, roughness: 0.82 }))
  );
  wreath.position.set(0, 1.72, 1.61);
  const bow = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.16, 0.12, 0.08)),
    track(new THREE.MeshStandardMaterial({ color: 0xaa262c, roughness: 0.55 }))
  );
  bow.position.set(0, 1.94, 1.63);
  g.add(door, wreath, bow);

  // Warm eaves fairy-light garland bulbs
  const bulbGeo = track(new THREE.SphereGeometry(0.058, 6, 6));
  const bulbMat = track(new THREE.MeshBasicMaterial({ color: 0xffd27a }));
  for (let i = 0; i <= 12; i++) {
    const f = i / 12;
    const x = (f - 0.5) * 4.95;
    const y = 2.94 + (1 - Math.abs(f - 0.5) * 2) * 1.96;
    const bulb = new THREE.Mesh(bulbGeo, bulbMat);
    bulb.position.set(x, y, 2.09);
    g.add(bulb);
  }

  // Restrained doorway lantern glow (subtle amber, never blowing out lyrics!)
  const doorGlow = new THREE.Sprite(
    track(
      new THREE.SpriteMaterial({
        map: glowTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        opacity: 0.34,
      })
    )
  );
  doorGlow.position.set(0, 1.76, 1.95);
  doorGlow.scale.set(2.0, 1.8, 1);
  g.add(doorGlow);

  g.scale.setScalar(scale);
  return { group: g, chimneyWorldOffset: new THREE.Vector3(-1.35 * scale, 5.25 * scale, -0.65 * scale) };
}

/** Ornate Victorian wrought-iron streetlamp with volumetric light cone */
export function buildStreetLamp(
  glowTex: THREE.CanvasTexture,
  rayTex: THREE.CanvasTexture,
  track: <T extends { dispose: () => void }>(x: T) => T
): THREE.Group {
  const g = new THREE.Group();
  const ironMat = track(new THREE.MeshStandardMaterial({ color: 0x151c26, roughness: 0.34, metalness: 0.88 }));
  const glassMat = track(new THREE.MeshBasicMaterial({ color: 0xffd98a }));

  const base = new THREE.Mesh(track(new THREE.CylinderGeometry(0.18, 0.27, 0.62, 8)), ironMat);
  base.position.y = 0.3;
  base.castShadow = true;
  const collar = new THREE.Mesh(track(new THREE.TorusGeometry(0.14, 0.04, 6, 12)), ironMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.62;
  const pole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.06, 0.095, 3.55, 8)), ironMat);
  pole.position.y = 2.25;
  pole.castShadow = true;
  const arm = new THREE.Mesh(track(new THREE.BoxGeometry(0.68, 0.055, 0.055)), ironMat);
  arm.position.set(0, 3.92, 0);
  const housing = new THREE.Mesh(track(new THREE.CylinderGeometry(0.21, 0.14, 0.38, 6)), glassMat);
  housing.position.y = 4.2;
  const cap = new THREE.Mesh(track(new THREE.ConeGeometry(0.3, 0.28, 6)), ironMat);
  cap.position.y = 4.5;
  const finial = new THREE.Mesh(track(new THREE.SphereGeometry(0.055, 6, 6)), ironMat);
  finial.position.y = 4.66;

  // Tight restrained amber halo + soft downward volumetric pool cone!
  const sprite = new THREE.Sprite(
    track(
      new THREE.SpriteMaterial({
        map: glowTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        opacity: 0.42,
      })
    )
  );
  sprite.position.y = 4.2;
  sprite.scale.set(2.1, 2.1, 1);

  const cone = new THREE.Mesh(
    track(new THREE.ConeGeometry(1.75, 4.05, 16, 1, true)),
    track(
      new THREE.MeshBasicMaterial({
        map: rayTex,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        opacity: 0.22,
      })
    )
  );
  cone.position.y = 2.08;

  g.add(base, collar, pole, arm, housing, cap, finial, sprite, cone);
  return g;
}

/** Decorated village square centerpiece Christmas tree (for rich festive storytelling!) */
export function buildVillageCenterTree(
  snowPbr: PbrTextureSet,
  glowTex: THREE.CanvasTexture,
  track: <T extends { dispose: () => void }>(x: T) => T
): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = track(new THREE.MeshStandardMaterial({ color: 0x261810, roughness: 0.94 }));
  const pineMat = track(new THREE.MeshStandardMaterial({ color: 0x103320, roughness: 0.86, metalness: 0.04 }));
  const snowMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x8eaad2,
      map: snowPbr.map,
      normalMap: snowPbr.normalMap,
      roughness: 0.72,
    })
  );
  const trunk = new THREE.Mesh(track(new THREE.CylinderGeometry(0.18, 0.28, 1.3, 8)), trunkMat);
  trunk.position.y = 0.65;
  trunk.castShadow = true;
  g.add(trunk);

  const tiers = [
    { r: 2.05, h: 2.2, y: 1.8 },
    { r: 1.62, h: 2.0, y: 3.1 },
    { r: 1.2, h: 1.8, y: 4.28 },
    { r: 0.78, h: 1.55, y: 5.3 },
  ];
  const baubleGeo = track(new THREE.SphereGeometry(0.085, 8, 6));
  const goldOrb = track(new THREE.MeshBasicMaterial({ color: 0xffd27a }));
  const redOrb = track(new THREE.MeshStandardMaterial({ color: 0xb6202c, roughness: 0.25, metalness: 0.85 }));
  const rand = mulberry32(2512);

  tiers.forEach((t, ti) => {
    const pg = buildSculptedEvergreenWhorl(t.r, t.h, t.y, 8, ti * 0.9, track);
    const sg = buildSculptedEvergreenWhorl(t.r * 0.76, t.h * 0.34, t.y + t.h * 0.35, 8, ti * 0.9, track);
    const pm = new THREE.Mesh(pg, pineMat);
    pm.castShadow = true;
    pm.receiveShadow = true;
    const sm = new THREE.Mesh(sg, snowMat);
    g.add(pm, sm);
    const bulbs = 14 - ti * 2;
    for (let b = 0; b < bulbs; b++) {
      const a = (b / bulbs) * Math.PI * 2 + rand() * 0.4;
      const rad = t.r * (0.72 + rand() * 0.18);
      const orb = new THREE.Mesh(baubleGeo, rand() > 0.36 ? goldOrb : redOrb);
      orb.position.set(Math.cos(a) * rad, t.y - 0.55 + rand() * 0.5, Math.sin(a) * rad);
      g.add(orb);
    }
  });

  // Top glowing Bethlehem star
  const star = new THREE.Sprite(
    track(
      new THREE.SpriteMaterial({
        map: glowTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        opacity: 0.82,
      })
    )
  );
  star.position.y = 6.28;
  star.scale.set(1.4, 1.4, 1);
  g.add(star);

  // Subtle gift boxes piled around base
  const giftColors = [0x8b1e28, 0x1b4d38, 0xb88b36];
  const boxGeo = track(new THREE.BoxGeometry(0.55, 0.45, 0.55));
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + 0.3;
    const bMat = track(new THREE.MeshStandardMaterial({ color: giftColors[k % 3], roughness: 0.65 }));
    const box = new THREE.Mesh(boxGeo, bMat);
    box.position.set(Math.cos(a) * 1.15, 0.22, Math.sin(a) * 1.15);
    box.rotation.y = rand() * Math.PI;
    box.scale.setScalar(0.8 + rand() * 0.45);
    box.castShadow = true;
    g.add(box);
  }
  return g;
}

/** Gleaming brushed-bronze LatheGeometry cathedral bell inside carved oak yoke with iron hanging chains */
export function buildCathedralBell(
  track: <T extends { dispose: () => void }>(x: T) => T
): THREE.Group {
  const pivot = new THREE.Group();
  const bellBronze = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xd4a448,
      roughness: 0.22,
      metalness: 0.94,
      anisotropy: 0.65,
      clearcoat: 0.3,
      emissive: 0x261503,
      emissiveIntensity: 0.22,
    })
  );
  const oakMat = track(new THREE.MeshStandardMaterial({ color: 0x24160e, roughness: 0.86, metalness: 0.08 }));
  const ironMat = track(new THREE.MeshStandardMaterial({ color: 0x1a2029, roughness: 0.4, metalness: 0.88 }));

  const yoke = new THREE.Mesh(track(new THREE.BoxGeometry(2.15, 0.44, 0.72)), oakMat);
  yoke.castShadow = true;
  const wheel = new THREE.Mesh(track(new THREE.TorusGeometry(0.62, 0.06, 8, 22)), oakMat);
  wheel.rotation.y = Math.PI / 2;
  wheel.position.set(-1.02, 0, 0);
  const bracketL = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 0.56, 0.22)), ironMat);
  bracketL.position.set(-0.62, -0.25, 0);
  const bracketR = bracketL.clone();
  bracketR.position.x = 0.62;
  pivot.add(yoke, wheel, bracketL, bracketR);

  const prof = [
    new THREE.Vector2(0.0, -0.2),
    new THREE.Vector2(0.32, -0.22),
    new THREE.Vector2(0.64, -0.46),
    new THREE.Vector2(0.7, -0.95),
    new THREE.Vector2(0.78, -1.68),
    new THREE.Vector2(0.98, -2.28),
    new THREE.Vector2(1.32, -2.74),
    new THREE.Vector2(1.46, -2.86),
    new THREE.Vector2(1.4, -2.92),
    new THREE.Vector2(1.2, -2.68),
    new THREE.Vector2(0.68, -1.72),
    new THREE.Vector2(0.54, -0.48),
  ];
  const bellGeo = track(new THREE.LatheGeometry(prof, 38));
  const bellMesh = new THREE.Mesh(bellGeo, bellBronze);
  bellMesh.castShadow = true;
  pivot.add(bellMesh);

  [-0.92, -1.9, -2.52].forEach((by, idx) => {
    const r = idx === 0 ? 0.72 : idx === 1 ? 0.88 : 1.18;
    const band = new THREE.Mesh(track(new THREE.TorusGeometry(r, 0.036, 8, 36)), ironMat);
    band.rotation.x = Math.PI / 2;
    band.position.y = by;
    pivot.add(band);
  });

  const clapper = new THREE.Mesh(track(new THREE.SphereGeometry(0.22, 14, 10)), ironMat);
  clapper.position.y = -2.84;
  const rod = new THREE.Mesh(track(new THREE.CylinderGeometry(0.04, 0.04, 2.25, 8)), ironMat);
  rod.position.y = -1.65;
  pivot.add(rod, clapper);

  return pivot;
}

export interface ReindeerRig {
  root: THREE.Group;
  frontLegs: THREE.Group[];
  backLegs: THREE.Group[];
  headGroup: THREE.Group;
  tail: THREE.Mesh;
}

export interface SleighTeamHandle {
  group: THREE.Group;
  reindeer: ReindeerRig[];
  santaUpper: THREE.Group;
  mats: THREE.ShaderMaterial[];
}

/** Extremely detailed Victorian Santa's Sleigh, sculpted Santa Claus, gift sack, & 4 articulated leaping reindeer */
export function buildOrnateSleighTeam(
  glowTex: THREE.CanvasTexture,
  track: <T extends { dispose: () => void }>(x: T) => T
): SleighTeamHandle {
  const group = new THREE.Group();
  const goldTrimMat = track(createRimSilhouetteMaterial(0x7c541a, 0xffe49c, 2.0, 0.85, 0xffc65c, 0.42));
  const sleighLacquerMat = track(createRimSilhouetteMaterial(0x52101a, 0xffb498, 2.3, 0.62, 0xffcc70, 0.28));
  const crimsonSuitMat = track(createRimSilhouetteMaterial(0x6e121e, 0xffa894, 2.4, 0.56, 0xffc466, 0.24));
  const furWhiteMat = track(createRimSilhouetteMaterial(0xc8ccd6, 0xffffff, 2.6, 0.52, 0xffe6ba, 0.22));
  const skinMat = track(createRimSilhouetteMaterial(0x9a6b52, 0xffd2b8, 2.8, 0.36, 0xffc888, 0.22));
  const leatherMat = track(createRimSilhouetteMaterial(0x161418, 0x8ea4c4, 2.9, 0.38));
  const deerMat = track(createRimSilhouetteMaterial(0x3a261c, 0xd4e2f8, 2.2, 0.72, 0xffc472, 0.18));
  const deerBellyMat = track(createRimSilhouetteMaterial(0x6e5444, 0xe8eef8, 2.5, 0.48));
  const harnessRedMat = track(createRimSilhouetteMaterial(0x6a141c, 0xffb492, 2.4, 0.52));
  const antlerMat = track(createRimSilhouetteMaterial(0x624b36, 0xf2dfc0, 2.3, 0.68));
  const giftGreenMat = track(createRimSilhouetteMaterial(0x164a32, 0x9cd8b8, 2.5, 0.42));
  const giftBlueMat = track(createRimSilhouetteMaterial(0x18345e, 0x9ec4f5, 2.5, 0.42));
  const velvetMat = track(createRimSilhouetteMaterial(0x4a0e18, 0xffaa88, 2.6, 0.46));
  const darkEyeMat = track(new THREE.MeshBasicMaterial({ color: 0x0b0a10 }));
  const mats: THREE.ShaderMaterial[] = [
    goldTrimMat,
    sleighLacquerMat,
    crimsonSuitMat,
    furWhiteMat,
    skinMat,
    leatherMat,
    deerMat,
    deerBellyMat,
    harnessRedMat,
    antlerMat,
    giftGreenMat,
    giftBlueMat,
    velvetMat,
  ];

  // ── 1. DOUBLE-CURLED VICTORIAN BRASS RUNNERS, CROSS-BRACES & SCROLLWORK ──
  const runnerCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-2.78, 0.24, 0),
    new THREE.Vector3(-2.55, 0.08, 0),
    new THREE.Vector3(-1.45, -0.05, 0),
    new THREE.Vector3(-0.28, -0.02, 0),
    new THREE.Vector3(0.46, 0.4, 0),
    new THREE.Vector3(0.56, 0.78, 0),
    new THREE.Vector3(0.28, 0.98, 0),
    new THREE.Vector3(0.06, 0.82, 0),
    new THREE.Vector3(0.18, 0.68, 0),
  ]);
  const runnerGeo = track(new THREE.TubeGeometry(runnerCurve, 34, 0.055, 8, false));
  const strutGeo = track(new THREE.CylinderGeometry(0.026, 0.032, 0.42, 8));
  const braceGeo = track(new THREE.CylinderGeometry(0.022, 0.022, 1.08, 6));
  braceGeo.rotateX(Math.PI / 2);

  [-0.54, 0.54].forEach((rz) => {
    const r = new THREE.Mesh(runnerGeo, goldTrimMat);
    r.position.z = rz;
    group.add(r);

    // Ornate curved stanchion struts joining runners to sleigh chassis
    [-2.08, -1.35, -0.58].forEach((sx, i) => {
      const strut = new THREE.Mesh(strutGeo, goldTrimMat);
      strut.position.set(sx, 0.19, rz);
      strut.rotation.z = i === 0 ? 0.18 : i === 2 ? -0.22 : 0;
      group.add(strut);
    });

    // Side golden scrollwork filigree curl along carriage body
    const scrollCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-2.35, 0.48, rz * 1.02),
      new THREE.Vector3(-1.75, 0.62, rz * 1.06),
      new THREE.Vector3(-1.15, 0.44, rz * 1.05),
      new THREE.Vector3(-0.52, 0.78, rz * 1.04),
      new THREE.Vector3(-0.24, 0.96, rz * 1.02),
    ]);
    group.add(new THREE.Mesh(track(new THREE.TubeGeometry(scrollCurve, 22, 0.024, 6, false)), goldTrimMat));

    const rimCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-2.28, 1.54, rz),
      new THREE.Vector3(-2.62, 1.18, rz),
      new THREE.Vector3(-2.45, 0.64, rz),
      new THREE.Vector3(-1.55, 0.96, rz),
      new THREE.Vector3(-0.88, 0.88, rz),
      new THREE.Vector3(-0.24, 1.14, rz),
    ]);
    group.add(new THREE.Mesh(track(new THREE.TubeGeometry(rimCurve, 26, 0.038, 7, false)), goldTrimMat));

    // Twin caged brass coach side lanterns
    const lGrp = new THREE.Group();
    lGrp.position.set(-0.24, 0.98, rz * 1.16);
    const lBase = new THREE.Mesh(track(new THREE.CylinderGeometry(0.06, 0.03, 0.14, 6)), goldTrimMat);
    lBase.position.y = -0.14;
    const lGlass = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.075, 0.062, 0.18, 6)),
      track(new THREE.MeshBasicMaterial({ color: 0xffe094 }))
    );
    const lCap = new THREE.Mesh(track(new THREE.ConeGeometry(0.11, 0.11, 6)), goldTrimMat);
    lCap.position.y = 0.14;
    const lGlow = new THREE.Sprite(
      track(
        new THREE.SpriteMaterial({
          map: glowTex,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          opacity: 0.62,
        })
      )
    );
    lGlow.scale.set(0.75, 0.75, 1);
    lGrp.add(lBase, lGlass, lCap, lGlow);
    group.add(lGrp);
  });

  [-2.08, -0.58].forEach((bx) => {
    const brace = new THREE.Mesh(braceGeo, goldTrimMat);
    brace.position.set(bx, 0.06, 0);
    group.add(brace);
  });

  // Sculpted beveled carriage shell + quilted velvet seat + high curved backrest
  const shell = new THREE.Shape();
  shell.moveTo(-2.52, 0.28);
  shell.quadraticCurveTo(-2.88, 1.16, -2.3, 1.56);
  shell.lineTo(-1.55, 0.96);
  shell.quadraticCurveTo(-0.9, 0.86, -0.26, 1.14);
  shell.lineTo(-0.08, 0.44);
  shell.quadraticCurveTo(-0.78, 0.16, -2.52, 0.28);
  const bodyGeo = track(
    new THREE.ExtrudeGeometry(shell, {
      depth: 1.0,
      bevelEnabled: true,
      bevelSize: 0.055,
      bevelThickness: 0.055,
      bevelSegments: 2,
    })
  );
  bodyGeo.translate(0, 0, -0.5);
  group.add(new THREE.Mesh(bodyGeo, sleighLacquerMat));

  // Plush crimson velvet bench cushion & backrest bolster
  const seat = new THREE.Mesh(track(new THREE.BoxGeometry(0.72, 0.18, 0.96)), velvetMat);
  seat.position.set(-1.32, 0.76, 0);
  const backrest = new THREE.Mesh(track(new THREE.CylinderGeometry(0.16, 0.18, 0.96, 10)).rotateX(Math.PI / 2), velvetMat);
  backrest.position.set(-1.62, 1.12, 0);
  const goldRailBack = new THREE.Mesh(track(new THREE.TorusGeometry(0.42, 0.032, 7, 16, Math.PI)), goldTrimMat);
  goldRailBack.rotation.y = Math.PI / 2;
  goldRailBack.position.set(-2.45, 1.48, 0);
  group.add(seat, backrest, goldRailBack);

  // Brass front curved dash shield & emblem star
  const dash = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 0.56, 1.04)), goldTrimMat);
  dash.position.set(-0.22, 0.84, 0);
  dash.rotation.z = -0.32;
  group.add(dash);

  // ── 2. BULGING VELVET TOY SACK OVERFLOWING WITH WRAPPED GIFTS & CANDY CANE ──
  const sackGroup = new THREE.Group();
  sackGroup.position.set(-2.06, 1.18, 0);
  const sackBag = new THREE.Mesh(track(new THREE.SphereGeometry(0.42, 14, 12)), giftGreenMat);
  sackBag.scale.set(0.95, 1.18, 1.08);
  const sackNeck = new THREE.Mesh(track(new THREE.TorusGeometry(0.24, 0.055, 7, 14)), goldTrimMat);
  sackNeck.rotation.x = Math.PI / 2;
  sackNeck.position.y = 0.42;
  const giftA = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 0.28, 0.3)), crimsonSuitMat);
  giftA.position.set(-0.1, 0.58, 0.18);
  giftA.rotation.set(0.22, 0.4, -0.18);
  const ribA = new THREE.Mesh(track(new THREE.BoxGeometry(0.34, 0.06, 0.06)), goldTrimMat);
  ribA.position.copy(giftA.position);
  ribA.position.y += 0.14;
  ribA.rotation.copy(giftA.rotation);
  const giftB = new THREE.Mesh(track(new THREE.BoxGeometry(0.26, 0.34, 0.26)), giftBlueMat);
  giftB.position.set(0.12, 0.62, -0.16);
  giftB.rotation.set(-0.15, 0.5, 0.24);
  const giftC = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.08, 0.38, 8)), goldTrimMat);
  giftC.position.set(-0.08, 0.64, -0.02);
  giftC.rotation.z = 0.42;
  const caneCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.04, 0.42, 0.24),
    new THREE.Vector3(0.12, 0.78, 0.28),
    new THREE.Vector3(0.18, 0.9, 0.3),
    new THREE.Vector3(0.26, 0.84, 0.32),
  ]);
  const cane = new THREE.Mesh(track(new THREE.TubeGeometry(caneCurve, 12, 0.032, 6, false)), furWhiteMat);
  sackGroup.add(sackBag, sackNeck, giftA, ribA, giftB, giftC, cane);
  group.add(sackGroup);

  // ── 3. SCULPTED SANTA CLAUS (Coat, Shearling Fur Trims, Belt & Buckle, Face, Beard, Hat & Reins Arms!) ──
  const santaUpper = new THREE.Group();
  santaUpper.position.set(-1.24, 0.86, 0);

  const torsoProf = [
    new THREE.Vector2(0.36, 0.0),
    new THREE.Vector2(0.42, 0.24),
    new THREE.Vector2(0.38, 0.52),
    new THREE.Vector2(0.3, 0.72),
    new THREE.Vector2(0.15, 0.82),
  ];
  const sTorso = new THREE.Mesh(track(new THREE.LatheGeometry(torsoProf, 18)), crimsonSuitMat);
  const sHemFur = new THREE.Mesh(track(new THREE.TorusGeometry(0.37, 0.065, 8, 18)).rotateX(Math.PI / 2), furWhiteMat);
  sHemFur.position.y = 0.05;
  const sBelt = new THREE.Mesh(track(new THREE.TorusGeometry(0.4, 0.055, 8, 18)).rotateX(Math.PI / 2), leatherMat);
  sBelt.position.y = 0.32;
  const sBuckle = new THREE.Mesh(track(new THREE.BoxGeometry(0.06, 0.14, 0.16)), goldTrimMat);
  sBuckle.position.set(0.4, 0.32, 0);
  const sPlacket = new THREE.Mesh(track(new THREE.BoxGeometry(0.07, 0.74, 0.1)), furWhiteMat);
  sPlacket.position.set(0.34, 0.42, 0);
  const sCollar = new THREE.Mesh(track(new THREE.TorusGeometry(0.2, 0.065, 8, 16)).rotateX(Math.PI / 2), furWhiteMat);
  sCollar.position.y = 0.76;

  // Head + rosy nose + twinkling eyes + full sculpted flowing white beard & curled mustache
  const sHead = new THREE.Mesh(track(new THREE.SphereGeometry(0.19, 14, 12)), skinMat);
  sHead.position.set(0.04, 0.96, 0);
  const sNose = new THREE.Mesh(track(new THREE.SphereGeometry(0.046, 8, 6)), crimsonSuitMat);
  sNose.position.set(0.22, 0.94, 0);
  [-0.06, 0.06].forEach((ez) => {
    const eye = new THREE.Mesh(track(new THREE.SphereGeometry(0.02, 6, 6)), darkEyeMat);
    eye.position.set(0.2, 0.99, ez);
    santaUpper.add(eye);
  });
  const sBeard = new THREE.Mesh(track(new THREE.ConeGeometry(0.19, 0.38, 12)).rotateX(Math.PI), furWhiteMat);
  sBeard.position.set(0.14, 0.74, 0);
  sBeard.scale.set(0.75, 1.0, 1.05);
  const sBeardUpper = new THREE.Mesh(track(new THREE.SphereGeometry(0.15, 10, 8)), furWhiteMat);
  sBeardUpper.position.set(0.13, 0.85, 0);
  sBeardUpper.scale.set(0.85, 0.7, 1.15);
  [-0.06, 0.06].forEach((mz) => {
    const stache = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.028, 0.075, 4, 6)), furWhiteMat);
    stache.position.set(0.21, 0.89, mz);
    stache.rotation.x = mz > 0 ? 1.1 : -1.1;
    santaUpper.add(stache);
  });

  // Curved floppy Santa hat with white shearling brim & pom-pom!
  const hatBrim = new THREE.Mesh(track(new THREE.TorusGeometry(0.195, 0.055, 8, 16)).rotateX(Math.PI / 2), furWhiteMat);
  hatBrim.position.set(0.01, 1.06, 0);
  hatBrim.rotation.z = 0.16;
  const hatCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.0, 1.08, 0),
    new THREE.Vector3(-0.08, 1.28, 0),
    new THREE.Vector3(-0.26, 1.32, 0.06),
    new THREE.Vector3(-0.34, 1.14, 0.12),
  ]);
  const hatBody = new THREE.Mesh(track(new THREE.TubeGeometry(hatCurve, 14, 0.095, 8, false)), crimsonSuitMat);
  const hatPom = new THREE.Mesh(track(new THREE.SphereGeometry(0.068, 10, 8)), furWhiteMat);
  hatPom.position.set(-0.35, 1.11, 0.12);

  // Articulated arms extending forward holding the golden reins
  const sArmGeo = track(new THREE.CylinderGeometry(0.078, 0.068, 0.48, 8)).rotateZ(Math.PI / 2);
  const sCuffGeo = track(new THREE.TorusGeometry(0.072, 0.026, 6, 10)).rotateY(Math.PI / 2);
  const sMitGeo = track(new THREE.SphereGeometry(0.075, 8, 6));
  [-0.3, 0.3].forEach((az) => {
    const arm = new THREE.Mesh(sArmGeo, crimsonSuitMat);
    arm.position.set(0.28, 0.56, az);
    arm.rotation.z = -0.25;
    arm.rotation.y = az > 0 ? 0.14 : -0.14;
    const cuff = new THREE.Mesh(sCuffGeo, furWhiteMat);
    cuff.position.set(0.5, 0.5, az * 0.92);
    const mitten = new THREE.Mesh(sMitGeo, leatherMat);
    mitten.position.set(0.58, 0.49, az * 0.88);
    santaUpper.add(arm, cuff, mitten);
  });

  santaUpper.add(
    sTorso,
    sHemFur,
    sBelt,
    sBuckle,
    sPlacket,
    sCollar,
    sHead,
    sNose,
    sBeard,
    sBeardUpper,
    hatBrim,
    hatBody,
    hatPom
  );
  group.add(santaUpper);

  // ── 4. 2×2 ARTICULATED LEAPING REINDEER TEAM (Muscular bodies, 4 jointed legs + hooves, harnesses, bells & 4-tine antlers!) ──
  const reindeer: ReindeerRig[] = [];
  const xPairs = [1.65, 3.45];
  const zPairs = [-0.52, 0.52];

  const legUpperGeo = track(new THREE.CylinderGeometry(0.056, 0.04, 0.36, 7));
  legUpperGeo.translate(0, -0.16, 0);
  const legLowerGeo = track(new THREE.CylinderGeometry(0.036, 0.026, 0.34, 7));
  legLowerGeo.translate(0, -0.16, 0);
  const hoofGeo = track(new THREE.CylinderGeometry(0.03, 0.042, 0.075, 6));

  xPairs.forEach((rx, pairIdx) => {
    zPairs.forEach((rz) => {
      const rd = new THREE.Group();
      rd.position.set(rx, 0.62, rz);

      const torso = new THREE.Mesh(track(new THREE.CylinderGeometry(0.165, 0.205, 0.98, 12)).rotateZ(Math.PI / 2), deerMat);
      const belly = new THREE.Mesh(track(new THREE.SphereGeometry(0.16, 10, 8)), deerBellyMat);
      belly.scale.set(2.2, 0.62, 0.82);
      belly.position.set(0.0, -0.09, 0);
      const chest = new THREE.Mesh(track(new THREE.SphereGeometry(0.22, 12, 10)), deerMat);
      chest.position.set(0.4, 0.06, 0);
      const rump = new THREE.Mesh(track(new THREE.SphereGeometry(0.2, 12, 10)), deerMat);
      rump.position.set(-0.4, 0.04, 0);

      // Fluffy white deer tail
      const tail = new THREE.Mesh(track(new THREE.ConeGeometry(0.075, 0.22, 7)).rotateZ(1.15), deerBellyMat);
      tail.position.set(-0.58, 0.09, 0);

      // Crimson leather saddle strap & brass jingle-bell collar harness
      const saddle = new THREE.Mesh(track(new THREE.TorusGeometry(0.19, 0.032, 6, 16)).rotateY(Math.PI / 2), harnessRedMat);
      saddle.position.set(0.04, 0.02, 0);
      const collar = new THREE.Mesh(track(new THREE.TorusGeometry(0.175, 0.038, 6, 14)).rotateZ(-0.55), harnessRedMat);
      collar.position.set(0.46, 0.2, 0);
      const bellGeo = track(new THREE.SphereGeometry(0.032, 6, 6));
      for (let b = 0; b < 3; b++) {
        const ba = -0.6 + b * 0.6;
        const jb = new THREE.Mesh(bellGeo, goldTrimMat);
        jb.position.set(0.56, 0.14 + Math.abs(ba) * 0.06, ba * 0.22);
        rd.add(jb);
      }

      // Arched muscular neck + sculpted elongated head, ears, snout & multi-tine branching antlers
      const neck = new THREE.Mesh(track(new THREE.CylinderGeometry(0.092, 0.155, 0.62, 10)), deerMat);
      neck.position.set(0.52, 0.34, 0);
      neck.rotation.z = -0.56;

      const headGroup = new THREE.Group();
      headGroup.position.set(0.76, 0.56, 0);
      const cranium = new THREE.Mesh(track(new THREE.SphereGeometry(0.135, 12, 10)), deerMat);
      cranium.scale.set(1.22, 0.92, 0.85);
      const snout = new THREE.Mesh(track(new THREE.CylinderGeometry(0.056, 0.092, 0.28, 8)).rotateZ(-Math.PI / 2 - 0.18), deerMat);
      snout.position.set(0.2, -0.04, 0);
      const muzzleTip = new THREE.Mesh(track(new THREE.SphereGeometry(0.058, 8, 6)), deerBellyMat);
      muzzleTip.position.set(0.32, -0.07, 0);

      // Pointed ears & dark twinkling eyes
      [-1, 1].forEach((side) => {
        const ear = new THREE.Mesh(track(new THREE.ConeGeometry(0.038, 0.17, 6)), deerMat);
        ear.position.set(-0.08, 0.12, side * 0.1);
        ear.rotation.set(side * 0.45, 0, 0.65);
        const eye = new THREE.Mesh(track(new THREE.SphereGeometry(0.018, 6, 6)), darkEyeMat);
        eye.position.set(0.09, 0.03, side * 0.088);
        headGroup.add(ear, eye);

        // Rich 4-tine branching antlers via TubeGeometry!
        const antMain = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.05, 0.1, side * 0.055),
          new THREE.Vector3(-0.14, 0.34, side * 0.18),
          new THREE.Vector3(-0.24, 0.58, side * 0.3),
          new THREE.Vector3(-0.16, 0.72, side * 0.34),
        ]);
        headGroup.add(new THREE.Mesh(track(new THREE.TubeGeometry(antMain, 10, 0.017, 5, false)), antlerMat));

        const tine1 = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.1, 0.24, side * 0.13),
          new THREE.Vector3(0.05, 0.34, side * 0.21),
        ]);
        const tine2 = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.18, 0.44, side * 0.23),
          new THREE.Vector3(-0.04, 0.56, side * 0.29),
        ]);
        const tine3 = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-0.21, 0.52, side * 0.27),
          new THREE.Vector3(-0.34, 0.64, side * 0.32),
        ]);
        [tine1, tine2, tine3].forEach((tCurve) => {
          headGroup.add(new THREE.Mesh(track(new THREE.TubeGeometry(tCurve, 4, 0.011, 4, false)), antlerMat));
        });
      });

      // Lead reindeer Rudolph's iconic warm glowing red nose!
      if (pairIdx === 1 && rz > 0) {
        const redNoseMesh = new THREE.Mesh(
          track(new THREE.SphereGeometry(0.054, 10, 8)),
          track(new THREE.MeshBasicMaterial({ color: 0xff4048 }))
        );
        redNoseMesh.position.set(0.36, -0.07, 0);
        const noseGlow = new THREE.Sprite(
          track(
            new THREE.SpriteMaterial({
              map: glowTex,
              color: 0xff4448,
              transparent: true,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
              opacity: 0.85,
            })
          )
        );
        noseGlow.position.set(0.36, -0.07, 0);
        noseGlow.scale.set(0.56, 0.56, 1);
        headGroup.add(redNoseMesh, noseGlow);
      }

      headGroup.add(cranium, snout, muzzleTip);

      // 4 articulated leaping legs (front pair & rear pair, each with upper leg + shin + cloven hoof!)
      const makeLeg = (px: number, pz: number) => {
        const lg = new THREE.Group();
        lg.position.set(px, -0.08, pz);
        const up = new THREE.Mesh(legUpperGeo, deerMat);
        const shin = new THREE.Mesh(legLowerGeo, deerMat);
        shin.position.y = -0.3;
        shin.rotation.z = px > 0 ? 0.35 : -0.35;
        const hoof = new THREE.Mesh(hoofGeo, leatherMat);
        hoof.position.set(px > 0 ? -0.1 : 0.1, -0.62, 0);
        lg.add(up, shin, hoof);
        rd.add(lg);
        return lg;
      };
      const frontLegs = [makeLeg(0.34, -0.12), makeLeg(0.34, 0.12)];
      const backLegs = [makeLeg(-0.34, -0.12), makeLeg(-0.34, 0.12)];

      rd.add(torso, belly, chest, rump, tail, saddle, collar, neck, headGroup);
      group.add(rd);
      reindeer.push({ root: rd, frontLegs, backLegs, headGroup, tail });
    });
  });

  // Glowing golden leather reins & side draft trace tubes linking Santa → harness team
  [-0.52, 0.52].forEach((rz) => {
    const reinCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.66, 1.35, rz * 0.52),
      new THREE.Vector3(0.7, 0.92, rz * 0.85),
      new THREE.Vector3(2.1, 0.82, rz),
      new THREE.Vector3(3.92, 0.88, rz),
    ]);
    group.add(new THREE.Mesh(track(new THREE.TubeGeometry(reinCurve, 22, 0.015, 5, false)), goldTrimMat));

    const traceCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.22, 0.52, rz * 0.96),
      new THREE.Vector3(1.5, 0.58, rz),
      new THREE.Vector3(3.4, 0.64, rz),
    ]);
    group.add(new THREE.Mesh(track(new THREE.TubeGeometry(traceCurve, 18, 0.018, 5, false)), harnessRedMat));
  });

  return { group, reindeer, santaUpper, mats };
}

/** Procedural jewel-toned Gothic stained-glass rose window texture for the Candlelit Ice Cathedral */
export function createRoseWindowTexture(
  anisotropy: number,
  track: <T extends { dispose: () => void }>(x: T) => T
): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;
  const R = size * 0.48;

  ctx.clearRect(0, 0, size, size);
  const bg = ctx.createRadialGradient(cx, cy, 8, cx, cy, R);
  bg.addColorStop(0, '#fff2c8');
  bg.addColorStop(0.24, '#e6a84c');
  bg.addColorStop(0.55, '#3b5fa8');
  bg.addColorStop(0.82, '#8b243c');
  bg.addColorStop(1, '#12182b');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.fill();

  // 12 radial Gothic tracery petals with warm/cool jewel alternating panes
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(a);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,212,118,0.68)' : 'rgba(116,172,255,0.62)';
    ctx.beginPath();
    ctx.ellipse(R * 0.62, 0, R * 0.24, R * 0.11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0d111d';
    ctx.lineWidth = 7;
    ctx.stroke();

    ctx.fillStyle = i % 3 === 0 ? 'rgba(220,66,94,0.72)' : 'rgba(255,232,168,0.76)';
    ctx.beginPath();
    ctx.arc(R * 0.32, 0, R * 0.085, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0d111d';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.restore();
  }

  // Concentric iron-lead rose rings
  ctx.strokeStyle = '#0b0f1a';
  [0.2, 0.44, 0.88, 0.96].forEach((f, idx) => {
    ctx.lineWidth = idx === 3 ? 16 : 8;
    ctx.beginPath();
    ctx.arc(cx, cy, R * f, 0, Math.PI * 2);
    ctx.stroke();
  });

  // 8-point Bethlehem star center medallion
  ctx.fillStyle = '#fff5d8';
  ctx.beginPath();
  for (let p = 0; p < 16; p++) {
    const a = (p / 16) * Math.PI * 2 - Math.PI / 2;
    const rad = p % 2 === 0 ? R * 0.17 : R * 0.07;
    if (p === 0) ctx.moveTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
    else ctx.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
  }
  ctx.closePath();
  ctx.fill();

  const tex = track(new THREE.CanvasTexture(c));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

/** 5 richly detailed Victorian village carolers with distinct hats, fur trims, faces, coats, boots, arms, mittens, hymnbooks & caged lanterns */
export function buildVillageCarolersGroup(
  glowTex: THREE.CanvasTexture,
  track: <T extends { dispose: () => void }>(x: T) => T
): { group: THREE.Group; figures: THREE.Group[] } {
  const group = new THREE.Group();
  const coatPalette = [0x1c2842, 0x5c1824, 0x163c2c, 0x382040, 0x1a3046];
  const scarfPalette = [0x9c2836, 0xd4a44a, 0xa82e3c, 0x3e669e, 0x9c2230];
  const hatPalette = [0x14161e, 0x8f222e, 0x183a2c, 0x2c2018, 0x1e202c];
  const figures: THREE.Group[] = [];
  const positions: [number, number, number][] = [
    [-2.45, -0.1, -6.9],
    [-1.26, -0.1, -7.8],
    [0.0, -0.1, -8.25],
    [1.26, -0.1, -7.8],
    [2.45, -0.1, -6.9],
  ];
  const scales = [0.78, 0.84, 0.88, 0.82, 0.79];

  const coatProf = [
    new THREE.Vector2(0.35, 0.24),
    new THREE.Vector2(0.31, 0.56),
    new THREE.Vector2(0.24, 0.94),
    new THREE.Vector2(0.22, 1.04),
    new THREE.Vector2(0.29, 1.24),
    new THREE.Vector2(0.24, 1.42),
    new THREE.Vector2(0.11, 1.48),
  ];
  const bodyGeo = track(new THREE.LatheGeometry(coatProf, 18));
  const hemFurGeo = track(new THREE.TorusGeometry(0.34, 0.036, 7, 18)).rotateX(Math.PI / 2);
  const capeGeo = track(
    new THREE.LatheGeometry(
      [new THREE.Vector2(0.32, 1.18), new THREE.Vector2(0.27, 1.36), new THREE.Vector2(0.12, 1.48)],
      16
    )
  );
  const bootLegGeo = track(new THREE.CylinderGeometry(0.068, 0.058, 0.32, 8));
  const bootFootGeo = track(new THREE.BoxGeometry(0.11, 0.09, 0.19));
  const headGeo = track(new THREE.SphereGeometry(0.15, 14, 12));
  const noseGeo = track(new THREE.SphereGeometry(0.026, 7, 6));
  const eyeGeo = track(new THREE.SphereGeometry(0.015, 6, 6));
  const cheekGeo = track(new THREE.SphereGeometry(0.026, 6, 6));
  const scarfGeo = track(new THREE.TorusGeometry(0.145, 0.044, 7, 16)).rotateX(Math.PI / 2);
  const scarfEndGeo = track(new THREE.BoxGeometry(0.085, 0.36, 0.032));
  const buttonGeo = track(new THREE.SphereGeometry(0.02, 6, 6));
  const armGeo = track(new THREE.CylinderGeometry(0.056, 0.048, 0.44, 8));
  const cuffGeo = track(new THREE.TorusGeometry(0.052, 0.02, 6, 10)).rotateX(Math.PI / 2);
  const mittenGeo = track(new THREE.SphereGeometry(0.054, 8, 6));
  const bookCoverGeo = track(new THREE.BoxGeometry(0.26, 0.18, 0.03));
  const bookPageGeo = track(new THREE.BoxGeometry(0.22, 0.15, 0.026));

  const furMat = track(createRimSilhouetteMaterial(0xd2d6e0, 0xffffff, 2.6, 0.46));
  const skinMat = track(createRimSilhouetteMaterial(0xa87c64, 0xffd8be, 2.8, 0.36));
  const cheekMat = track(new THREE.MeshBasicMaterial({ color: 0xc86464 }));
  const eyeMat = track(new THREE.MeshBasicMaterial({ color: 0x0c0e14 }));
  const brassMat = track(createRimSilhouetteMaterial(0xb48436, 0xffe49c, 2.0, 0.8));
  const bootMat = track(createRimSilhouetteMaterial(0x141418, 0x7a8ea8, 3.0, 0.35));
  const bookCoverMat = track(new THREE.MeshStandardMaterial({ color: 0x4e141c, roughness: 0.72 }));
  const bookPageMat = track(new THREE.MeshBasicMaterial({ color: 0xf7ecd0 }));

  positions.forEach(([x, y, z], i) => {
    const f = new THREE.Group();
    f.position.set(x, y, z);
    f.scale.setScalar(scales[i]);
    f.rotation.y = Math.atan2(-x * 0.45, 6.2);

    const coatMat = track(createRimSilhouetteMaterial(coatPalette[i], 0xc8dcf8, 2.4, 0.5, 0xffbe58, 0.38));
    const scarfMat = track(createRimSilhouetteMaterial(scarfPalette[i], 0xffd6b0, 2.4, 0.48));
    const hatMat = track(createRimSilhouetteMaterial(hatPalette[i], 0xc8daf5, 2.5, 0.44));

    // Tailored double-breasted winter coat, fur hem, shoulder capelet & brass button rows
    const body = new THREE.Mesh(bodyGeo, coatMat);
    const hemFur = new THREE.Mesh(hemFurGeo, furMat);
    hemFur.position.y = 0.25;
    const cape = new THREE.Mesh(capeGeo, coatMat);
    f.add(body, hemFur, cape);

    for (let r = 0; r < 4; r++) {
      [-0.055, 0.055].forEach((bx) => {
        const btn = new THREE.Mesh(buttonGeo, brassMat);
        btn.position.set(bx, 0.82 + r * 0.13, 0.255);
        f.add(btn);
      });
    }

    // Boots standing firmly in the snow
    [-0.1, 0.1].forEach((lx) => {
      const leg = new THREE.Mesh(bootLegGeo, bootMat);
      leg.position.set(lx, 0.16, 0);
      const foot = new THREE.Mesh(bootFootGeo, bootMat);
      foot.position.set(lx, 0.045, 0.05);
      f.add(leg, foot);
    });

    // Sculpted face with subtle rosy cheeks, nose, eyes & warm smile contour
    const head = new THREE.Mesh(headGeo, skinMat);
    head.position.y = 1.62;
    const nose = new THREE.Mesh(noseGeo, skinMat);
    nose.position.set(0, 1.61, 0.155);
    [-0.05, 0.05].forEach((ex) => {
      const eye = new THREE.Mesh(eyeGeo, eyeMat);
      eye.position.set(ex, 1.645, 0.135);
      const cheek = new THREE.Mesh(cheekGeo, cheekMat);
      cheek.position.set(ex * 1.6, 1.59, 0.125);
      f.add(eye, cheek);
    });
    f.add(head, nose);

    // Lush wrapped scarf with hanging side tassel
    const scarf = new THREE.Mesh(scarfGeo, scarfMat);
    scarf.position.y = 1.44;
    const scarfTail = new THREE.Mesh(scarfEndGeo, scarfMat);
    scarfTail.position.set(0.08, 1.24, 0.18);
    scarfTail.rotation.z = -0.18;
    f.add(scarf, scarfTail);

    // 5 DISTINCT VICTORIAN HATS — zero copy-paste silhouettes!
    if (i === 0 || i === 4) {
      // Classic Victorian top hat with brim & brass-buckled satin ribbon
      const brim = new THREE.Mesh(track(new THREE.CylinderGeometry(0.22, 0.22, 0.028, 14)), hatMat);
      brim.position.y = 1.72;
      const crown = new THREE.Mesh(track(new THREE.CylinderGeometry(0.145, 0.132, 0.26, 14)), hatMat);
      crown.position.y = 1.85;
      const ribbon = new THREE.Mesh(track(new THREE.TorusGeometry(0.138, 0.018, 6, 14)).rotateX(Math.PI / 2), scarfMat);
      ribbon.position.y = 1.755;
      f.add(brim, crown, ribbon);
    } else if (i === 1) {
      // Knitted winter pom-pom beanie
      const dome = new THREE.Mesh(track(new THREE.SphereGeometry(0.16, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.65)), hatMat);
      dome.position.y = 1.64;
      const cuff = new THREE.Mesh(track(new THREE.TorusGeometry(0.155, 0.038, 7, 16)).rotateX(Math.PI / 2), furMat);
      cuff.position.y = 1.68;
      const pom = new THREE.Mesh(track(new THREE.SphereGeometry(0.056, 8, 6)), furMat);
      pom.position.set(0, 1.83, -0.05);
      f.add(dome, cuff, pom);
    } else if (i === 2) {
      // Center lead caroler: wide-brimmed festive felt hat with holly-berry band
      const brim = new THREE.Mesh(track(new THREE.CylinderGeometry(0.26, 0.26, 0.025, 16)), hatMat);
      brim.position.y = 1.72;
      brim.rotation.x = -0.08;
      const crown = new THREE.Mesh(track(new THREE.CylinderGeometry(0.135, 0.155, 0.18, 14)), hatMat);
      crown.position.y = 1.81;
      const band = new THREE.Mesh(track(new THREE.TorusGeometry(0.15, 0.02, 6, 14)).rotateX(Math.PI / 2), brassMat);
      band.position.y = 1.745;
      const berry = new THREE.Mesh(track(new THREE.SphereGeometry(0.028, 6, 6)), scarfMat);
      berry.position.set(0.15, 1.76, 0.08);
      f.add(brim, crown, band, berry);
    } else {
      // Festive winter beret tilted gracefully
      const beret = new THREE.Mesh(track(new THREE.SphereGeometry(0.18, 12, 10)), hatMat);
      beret.scale.set(1.12, 0.44, 1.1);
      beret.position.set(-0.03, 1.74, 0);
      beret.rotation.z = 0.22;
      const pom = new THREE.Mesh(track(new THREE.SphereGeometry(0.032, 6, 6)), brassMat);
      pom.position.set(-0.06, 1.82, 0);
      f.add(beret, pom);
    }

    // Articulated arms with fur cuffs & warm mittens holding an open leather-bound hymnal!
    [-0.24, 0.24].forEach((ax) => {
      const arm = new THREE.Mesh(armGeo, coatMat);
      arm.position.set(ax, 1.18, 0.14);
      arm.rotation.x = -0.78;
      arm.rotation.z = ax > 0 ? 0.24 : -0.24;
      const cuff = new THREE.Mesh(cuffGeo, furMat);
      cuff.position.set(ax * 0.72, 1.12, 0.29);
      cuff.rotation.x = -0.6;
      const mit = new THREE.Mesh(mittenGeo, scarfMat);
      mit.position.set(ax * 0.65, 1.12, 0.34);
      f.add(arm, cuff, mit);
    });

    const bookGrp = new THREE.Group();
    bookGrp.position.set(0, 1.15, 0.36);
    bookGrp.rotation.x = -0.58;
    const cover = new THREE.Mesh(bookCoverGeo, bookCoverMat);
    const pages = new THREE.Mesh(bookPageGeo, bookPageMat);
    pages.position.z = 0.015;
    bookGrp.add(cover, pages);
    f.add(bookGrp);

    // Every other caroler holds a detailed wrought-iron caged glowing lantern!
    if (i % 2 === 0) {
      const lGrp = new THREE.Group();
      lGrp.position.set(0.36, 1.05, 0.34);
      const lBase = new THREE.Mesh(track(new THREE.CylinderGeometry(0.06, 0.072, 0.03, 6)), bootMat);
      lBase.position.y = -0.09;
      const lGlass = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.048, 0.042, 0.14, 6)),
        track(new THREE.MeshBasicMaterial({ color: 0xffd98a }))
      );
      const lCap = new THREE.Mesh(track(new THREE.ConeGeometry(0.08, 0.08, 6)), bootMat);
      lCap.position.y = 0.1;
      const lGlow = new THREE.Sprite(
        track(
          new THREE.SpriteMaterial({
            map: glowTex,
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            opacity: 0.52,
          })
        )
      );
      lGlow.scale.set(0.9, 0.9, 1);
      lGrp.add(lBase, lGlass, lCap, lGlow);
      f.add(lGrp);
    }

    group.add(f);
    figures.push(f);
  });

  return { group, figures };
}

export interface IceCathedralHandle {
  group: THREE.Group;
  roseMesh: THREE.Mesh;
  chandeliers: THREE.Group[];
  candles: { mesh: THREE.Group; basePos: THREE.Vector3; speed: number; phase: number }[];
  altarFlames: THREE.Sprite[];
}

/** Procedural 256x256 checkered obsidian-and-alabaster Gothic marble floor texture */
function createCheckeredMarbleTexture(
  track: <T extends { dispose: () => void }>(x: T) => T
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    const tiles = 4;
    const sz = 256 / tiles;
    for (let y = 0; y < tiles; y++) {
      for (let x = 0; x < tiles; x++) {
        const light = (x + y) % 2 === 0;
        ctx.fillStyle = light ? '#32425e' : '#0c1322';
        ctx.fillRect(x * sz, y * sz, sz, sz);
        // Subtle marble veining
        ctx.strokeStyle = light ? 'rgba(180,206,245,0.2)' : 'rgba(110,145,205,0.16)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(x * sz + 4, y * sz + sz * 0.25);
        ctx.bezierCurveTo(
          x * sz + sz * 0.35,
          y * sz + sz * 0.65,
          x * sz + sz * 0.65,
          y * sz + sz * 0.15,
          x * sz + sz - 4,
          y * sz + sz * 0.8
        );
        ctx.stroke();
        // Crisp grout seam
        ctx.strokeStyle = 'rgba(4,7,14,0.65)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x * sz + 1, y * sz + 1, sz - 2, sz - 2);
      }
    }
  }
  const tex = track(new THREE.CanvasTexture(c));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 8);
  return tex;
}

/** Procedural stained-glass Gothic lancet window texture */
function createLancetGlassTexture(
  hueShift: number,
  track: <T extends { dispose: () => void }>(x: T) => T
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    if (hueShift === 0) {
      grad.addColorStop(0, '#ffd47e');
      grad.addColorStop(0.35, '#9d2b3b');
      grad.addColorStop(0.7, '#27519c');
      grad.addColorStop(1, '#1a2f5e');
    } else {
      grad.addColorStop(0, '#b5dcff');
      grad.addColorStop(0.35, '#2b6cb0');
      grad.addColorStop(0.7, '#b57b28');
      grad.addColorStop(1, '#5d1c2e');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 256);
    // Diamond lead came lattice
    ctx.strokeStyle = 'rgba(10,12,20,0.75)';
    ctx.lineWidth = 3;
    for (let y = -128; y < 384; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(128, y + 128);
      ctx.moveTo(128, y);
      ctx.lineTo(0, y + 128);
      ctx.stroke();
    }
    // Central vertical mullion & arch bar
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(64, 0);
    ctx.lineTo(64, 256);
    ctx.stroke();
    // Rosette medallion at top
    ctx.fillStyle = '#ffdf91';
    ctx.beginPath();
    ctx.arc(64, 48, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  const tex = track(new THREE.CanvasTexture(c));
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Extremely detailed Gothic Candlelit Ice Cathedral: checkered marble floor, crimson runner, 6 pairs of clustered columns, rib vaults, lancet stained glass, carved oak pews, raised altar w/ glowing cross, chandeliers & vigil candles */
export function buildIceCathedralSet(
  stonePbr: PbrTextureSet,
  roseTex: THREE.CanvasTexture,
  glowTex: THREE.CanvasTexture,
  rayTex: THREE.CanvasTexture,
  track: <T extends { dispose: () => void }>(x: T) => T
): IceCathedralHandle {
  const group = new THREE.Group();

  const marbleTex = createCheckeredMarbleTexture(track);
  const lancetTexA = createLancetGlassTexture(0, track);
  const lancetTexB = createLancetGlassTexture(1, track);

  // Checkered marble nave floor catching warm candle & stained glass sheen
  const floorMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: marbleTex,
      roughness: 0.2,
      metalness: 0.44,
    })
  );
  const floor = new THREE.Mesh(track(new THREE.PlaneGeometry(24, 38)).rotateX(-Math.PI / 2), floorMat);
  floor.position.set(0, -0.1, -10.5);
  group.add(floor);

  // Rich crimson velvet center aisle runner with double gold trim borders
  const runnerMat = track(new THREE.MeshStandardMaterial({ color: 0x5c101b, roughness: 0.88, metalness: 0.05 }));
  const goldTrimMat = track(new THREE.MeshStandardMaterial({ color: 0xd9a84a, roughness: 0.32, metalness: 0.82 }));
  const runner = new THREE.Mesh(track(new THREE.BoxGeometry(2.9, 0.03, 27.5)), runnerMat);
  runner.position.set(0, -0.07, -8.5);
  const trimL = new THREE.Mesh(track(new THREE.BoxGeometry(0.11, 0.036, 27.5)), goldTrimMat);
  trimL.position.set(-1.32, -0.068, -8.5);
  const trimR = trimL.clone();
  trimR.position.x = 1.32;
  group.add(runner, trimL, trimR);

  const pillarMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x62779c,
      map: stonePbr.map,
      normalMap: stonePbr.normalMap,
      roughness: 0.46,
      metalness: 0.16,
    })
  );
  const darkStoneMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x26344d,
      map: stonePbr.map,
      normalMap: stonePbr.normalMap,
      roughness: 0.62,
      metalness: 0.12,
    })
  );
  const pewOakMat = track(new THREE.MeshStandardMaterial({ color: 0x3b2416, roughness: 0.82, metalness: 0.06 }));
  const ironMat = track(new THREE.MeshStandardMaterial({ color: 0x1a1e26, roughness: 0.55, metalness: 0.78 }));
  const waxMat = track(new THREE.MeshStandardMaterial({ color: 0xf4ead2, roughness: 0.68 }));

  // Side nave walls & soaring Gothic barrel vault shell
  const wallGeo = track(new THREE.BoxGeometry(0.8, 13.8, 34));
  const wallL = new THREE.Mesh(wallGeo, darkStoneMat);
  wallL.position.set(-8.6, 6.8, -11.5);
  const wallR = new THREE.Mesh(wallGeo, darkStoneMat);
  wallR.position.set(8.6, 6.8, -11.5);
  const farWall = new THREE.Mesh(track(new THREE.BoxGeometry(18.5, 16.5, 1.0)), darkStoneMat);
  farWall.position.set(0, 7.6, -24.8);
  const vaultCeiling = new THREE.Mesh(
    track(new THREE.CylinderGeometry(8.8, 8.8, 34, 24, 1, true, 0, Math.PI)).rotateZ(Math.PI / 2).rotateY(Math.PI / 2),
    track(new THREE.MeshStandardMaterial({ color: 0x162238, roughness: 0.76, metalness: 0.12, side: THREE.BackSide }))
  );
  vaultCeiling.position.set(0, 8.8, -11.5);
  group.add(wallL, wallR, farWall, vaultCeiling);

  // 6 pairs of clustered Gothic columns (core shaft + 4 colonnette ribs + stepped plinth + flaring capital + pointed rib arches!)
  const mainColGeo = track(new THREE.CylinderGeometry(0.42, 0.48, 9.6, 12));
  const colonnetteGeo = track(new THREE.CylinderGeometry(0.14, 0.16, 9.6, 8));
  const plinthBotGeo = track(new THREE.BoxGeometry(1.75, 0.42, 1.75));
  const plinthTopGeo = track(new THREE.BoxGeometry(1.38, 0.34, 1.38));
  const capGeo = track(new THREE.CylinderGeometry(0.76, 0.48, 0.52, 10));
  const neckRingGeo = track(new THREE.TorusGeometry(0.5, 0.08, 6, 14)).rotateX(Math.PI / 2);
  const ridgeGeo = track(new THREE.BoxGeometry(0.32, 0.36, 5.2));
  const bossGeo = track(new THREE.SphereGeometry(0.34, 10, 8));
  const sconceWaxGeo = track(new THREE.CylinderGeometry(0.05, 0.05, 0.28, 6));

  // Pre-build pointed Gothic transverse arch rib curve
  const buildPointedRib = (spanHalf: number, springY: number, apexY: number, thickness: number) => {
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k <= 12; k++) {
      const t = k / 12;
      const x = -spanHalf + t * spanHalf;
      const arch = Math.pow(Math.sin(t * Math.PI * 0.5), 0.72);
      pts.push(new THREE.Vector3(x, springY + arch * (apexY - springY), 0));
    }
    for (let k = 11; k >= 0; k--) {
      const t = k / 12;
      const x = spanHalf - t * spanHalf;
      const arch = Math.pow(Math.sin(t * Math.PI * 0.5), 0.72);
      pts.push(new THREE.Vector3(x, springY + arch * (apexY - springY), 0));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    return track(new THREE.TubeGeometry(curve, 26, thickness, 6, false));
  };
  const transverseRibGeo = buildPointedRib(5.8, 9.5, 14.8, 0.24);

  // Side stained-glass lancet windows
  const lancetPaneGeo = track(new THREE.PlaneGeometry(1.75, 5.2));
  const lancetFrameGeo = track(new THREE.BoxGeometry(0.18, 5.4, 0.22));
  const lancetMatA = track(new THREE.MeshBasicMaterial({ map: lancetTexA, side: THREE.DoubleSide }));
  const lancetMatB = track(new THREE.MeshBasicMaterial({ map: lancetTexB, side: THREE.DoubleSide }));

  const bayZ = [2.2, -3.0, -8.2, -13.4, -18.6, -23.4];
  bayZ.forEach((z, i) => {
    [-5.8, 5.8].forEach((x) => {
      const col = new THREE.Mesh(mainColGeo, pillarMat);
      col.position.set(x, 5.1, z);
      const pBot = new THREE.Mesh(plinthBotGeo, darkStoneMat);
      pBot.position.set(x, 0.11, z);
      const pTop = new THREE.Mesh(plinthTopGeo, pillarMat);
      pTop.position.set(x, 0.48, z);
      const cap = new THREE.Mesh(capGeo, pillarMat);
      cap.position.set(x, 9.7, z);
      const ring = new THREE.Mesh(neckRingGeo, goldTrimMat);
      ring.position.set(x, 9.38, z);
      group.add(col, pBot, pTop, cap, ring);

      // 4 clustered colonnette shafts wrapping each column
      [
        [0.44, 0],
        [-0.44, 0],
        [0, 0.44],
        [0, -0.44],
      ].forEach(([ox, oz]) => {
        const cn = new THREE.Mesh(colonnetteGeo, pillarMat);
        cn.position.set(x + ox, 5.1, z + oz);
        group.add(cn);
      });

      // Brass wall sconce with glowing candle on nave-facing column side
      const sx = x + (x < 0 ? 0.66 : -0.66);
      const bracket = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, 0.08, 0.08)), goldTrimMat);
      bracket.position.set(sx, 3.25, z);
      const sWax = new THREE.Mesh(sconceWaxGeo, waxMat);
      sWax.position.set(sx + (x < 0 ? 0.09 : -0.09), 3.42, z);
      const sFlame = new THREE.Sprite(
        track(
          new THREE.SpriteMaterial({
            map: glowTex,
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            opacity: 0.72,
          })
        )
      );
      sFlame.position.set(sx + (x < 0 ? 0.09 : -0.09), 3.66, z);
      sFlame.scale.set(0.45, 0.52, 1);
      group.add(bracket, sWax, sFlame);
    });

    // Pointed transverse Gothic rib arch + gilded keystone boss
    const rib = new THREE.Mesh(transverseRibGeo, pillarMat);
    rib.position.set(0, 0, z);
    const boss = new THREE.Mesh(bossGeo, goldTrimMat);
    boss.position.set(0, 14.78, z);
    group.add(rib, boss);

    // Longitudinal ridge rib & diagonal groin cross-ribs between bays
    if (i < bayZ.length - 1) {
      const zNext = bayZ[i + 1];
      const zMid = (z + zNext) * 0.5;
      const ridge = new THREE.Mesh(ridgeGeo, pillarMat);
      ridge.position.set(0, 14.8, zMid);
      group.add(ridge);

      // Pair of glowing side lancet stained-glass windows inside each wall bay
      [-8.16, 8.16].forEach((wx, wSide) => {
        const glass = new THREE.Mesh(lancetPaneGeo, (i + wSide) % 2 === 0 ? lancetMatA : lancetMatB);
        glass.position.set(wx, 5.4, zMid);
        glass.rotation.y = wx < 0 ? Math.PI / 2 : -Math.PI / 2;
        const frL = new THREE.Mesh(lancetFrameGeo, pillarMat);
        frL.position.set(wx, 5.4, zMid - 0.92);
        const frR = new THREE.Mesh(lancetFrameGeo, pillarMat);
        frR.position.set(wx, 5.4, zMid + 0.92);
        const topArch = new THREE.Mesh(track(new THREE.TorusGeometry(0.92, 0.14, 6, 16, Math.PI)), pillarMat);
        topArch.position.set(wx, 7.98, zMid);
        topArch.rotation.y = Math.PI / 2;
        group.add(glass, frL, frR, topArch);
      });
    }
  });

  // 5 neat rows of carved dark oak cathedral pews flanking both sides of the crimson runner
  const pewSeatGeo = track(new THREE.BoxGeometry(3.2, 0.1, 0.56));
  const pewBackGeo = track(new THREE.BoxGeometry(3.2, 0.68, 0.1));
  const pewEndGeo = track(new THREE.BoxGeometry(0.14, 0.96, 0.64));
  const pewCapGeo = track(new THREE.SphereGeometry(0.08, 6, 6));
  for (let r = 0; r < 5; r++) {
    const pz = -1.2 - r * 2.85;
    [-3.45, 3.45].forEach((px) => {
      const seat = new THREE.Mesh(pewSeatGeo, pewOakMat);
      seat.position.set(px, 0.42, pz);
      const back = new THREE.Mesh(pewBackGeo, pewOakMat);
      back.position.set(px, 0.78, pz + 0.24);
      back.rotation.x = 0.08;
      const endOut = new THREE.Mesh(pewEndGeo, pewOakMat);
      endOut.position.set(px + (px < 0 ? -1.56 : 1.56), 0.48, pz + 0.04);
      const endIn = new THREE.Mesh(pewEndGeo, pewOakMat);
      endIn.position.set(px + (px < 0 ? 1.56 : -1.56), 0.48, pz + 0.04);
      const finial = new THREE.Mesh(pewCapGeo, goldTrimMat);
      finial.position.set(px + (px < 0 ? 1.56 : -1.56), 1.02, pz + 0.04);
      group.add(seat, back, endOut, endIn, finial);
    });
  }

  // Raised 3-step marble sanctuary dais & draped altar with candlesticks + golden glowing cross!
  for (let s = 0; s < 3; s++) {
    const step = new THREE.Mesh(
      track(new THREE.BoxGeometry(10.8 - s * 1.4, 0.22, 5.4 - s * 0.6)),
      pillarMat
    );
    step.position.set(0, 0.01 + s * 0.22, -20.2 - s * 0.3);
    group.add(step);
  }
  const altarBase = new THREE.Mesh(track(new THREE.BoxGeometry(3.6, 1.05, 1.25)), pillarMat);
  altarBase.position.set(0, 1.08, -20.8);
  const altarCloth = new THREE.Mesh(track(new THREE.BoxGeometry(3.7, 0.36, 1.32)), runnerMat);
  altarCloth.position.set(0, 1.48, -20.8);
  const altarTrim = new THREE.Mesh(track(new THREE.BoxGeometry(3.74, 0.06, 1.35)), goldTrimMat);
  altarTrim.position.set(0, 1.3, -20.8);
  group.add(altarBase, altarCloth, altarTrim);

  // Towering gilded sanctuary cross behind the altar
  const crossMat = track(new THREE.MeshBasicMaterial({ color: 0xffdf94 }));
  const crossV = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 2.35, 0.14)), crossMat);
  crossV.position.set(0, 2.85, -21.05);
  const crossH = new THREE.Mesh(track(new THREE.BoxGeometry(1.18, 0.18, 0.14)), crossMat);
  crossH.position.set(0, 3.25, -21.05);
  const crossHalo = new THREE.Sprite(
    track(
      new THREE.SpriteMaterial({
        map: glowTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        opacity: 0.42,
      })
    )
  );
  crossHalo.position.set(0, 3.15, -21.1);
  crossHalo.scale.set(2.4, 2.4, 1);
  group.add(crossV, crossH, crossHalo);

  // 6 tall brass altar candlesticks with animated flames
  const altarFlames: THREE.Sprite[] = [];
  [-1.42, -1.04, -0.66, 0.66, 1.04, 1.42].forEach((cx) => {
    const stick = new THREE.Mesh(track(new THREE.CylinderGeometry(0.032, 0.075, 0.52, 8)), goldTrimMat);
    stick.position.set(cx, 1.88, -20.75);
    const wax = new THREE.Mesh(track(new THREE.CylinderGeometry(0.03, 0.032, 0.34, 6)), waxMat);
    wax.position.set(cx, 2.28, -20.75);
    const fl = new THREE.Sprite(
      track(
        new THREE.SpriteMaterial({
          map: glowTex,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          opacity: 0.8,
        })
      )
    );
    fl.position.set(cx, 2.52, -20.75);
    fl.scale.set(0.38, 0.46, 1);
    group.add(stick, wax, fl);
    altarFlames.push(fl);
  });

  // Monumental stone-tracery stained-glass rose window crowning the apse wall
  const roseOuter = new THREE.Mesh(track(new THREE.TorusGeometry(4.55, 0.42, 10, 40)), pillarMat);
  roseOuter.position.set(0, 7.6, -24.15);
  const roseGold = new THREE.Mesh(track(new THREE.TorusGeometry(4.2, 0.08, 6, 40)), goldTrimMat);
  roseGold.position.set(0, 7.6, -24.08);
  const roseMesh = new THREE.Mesh(
    track(new THREE.CircleGeometry(4.25, 48)),
    track(
      new THREE.MeshBasicMaterial({
        map: roseTex,
        transparent: true,
        opacity: 0.9,
        color: 0xe6ecff,
      })
    )
  );
  roseMesh.position.set(0, 7.6, -24.22);
  group.add(roseOuter, roseGold, roseMesh);

  // Two hanging wrought-iron Gothic ring chandeliers with glowing wax tapers
  const chandeliers: THREE.Group[] = [];
  [-5.6, -13.4].forEach((cz) => {
    const ch = new THREE.Group();
    ch.position.set(0, 14.6, cz);
    const chain = new THREE.Mesh(track(new THREE.CylinderGeometry(0.032, 0.032, 6.2, 6)), ironMat);
    chain.position.y = -3.1;
    const hoop = new THREE.Mesh(track(new THREE.TorusGeometry(2.05, 0.075, 6, 28)).rotateX(Math.PI / 2), ironMat);
    hoop.position.y = -6.4;
    const hoopGold = new THREE.Mesh(track(new THREE.TorusGeometry(2.05, 0.03, 5, 28)).rotateX(Math.PI / 2), goldTrimMat);
    hoopGold.position.y = -6.32;
    ch.add(chain, hoop, hoopGold);

    for (let t = 0; t < 10; t++) {
      const a = (t / 10) * Math.PI * 2;
      const tx = Math.cos(a) * 2.05;
      const tz = Math.sin(a) * 2.05;
      if (t % 2 === 0) {
        const spoke = new THREE.Mesh(track(new THREE.CylinderGeometry(0.015, 0.015, 2.5, 4)), ironMat);
        spoke.position.set(tx * 0.5, -5.25, tz * 0.5);
        spoke.lookAt(0, -4.0, 0);
        spoke.rotateX(Math.PI / 2);
        ch.add(spoke);
      }
      const wax = new THREE.Mesh(sconceWaxGeo, waxMat);
      wax.position.set(tx, -6.18, tz);
      const fl = new THREE.Sprite(
        track(
          new THREE.SpriteMaterial({
            map: glowTex,
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            opacity: 0.72,
          })
        )
      );
      fl.position.set(tx, -5.94, tz);
      fl.scale.set(0.42, 0.5, 1);
      ch.add(wax, fl);
    }
    group.add(ch);
    chandeliers.push(ch);
  });

  // Soft slanting volumetric stained-glass shafts from rose window
  [-2.0, 0, 2.0].forEach((sx, i) => {
    const sh = new THREE.Mesh(
      track(new THREE.PlaneGeometry(3.1, 16.8)),
      track(
        new THREE.MeshBasicMaterial({
          map: rayTex,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          opacity: i === 1 ? 0.14 : 0.08,
        })
      )
    );
    sh.position.set(sx, 6.2, -18.2);
    sh.rotation.z = sx * -0.11;
    group.add(sh);
  });

  // 46 floating enchanted golden vigil candles drifting along the nave colonnade
  const candles: { mesh: THREE.Group; basePos: THREE.Vector3; speed: number; phase: number }[] = [];
  const floatWaxGeo = track(new THREE.CylinderGeometry(0.052, 0.056, 0.34, 8));
  const rand = mulberry32(314159);
  for (let i = 0; i < 46; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const x = side * (1.7 + rand() * 3.4);
    const y = 1.4 + rand() * 6.8;
    const z = 2.8 - rand() * 23.0;
    const c = new THREE.Group();
    const wax = new THREE.Mesh(floatWaxGeo, waxMat);
    const flame = new THREE.Sprite(
      track(
        new THREE.SpriteMaterial({
          map: glowTex,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          opacity: 0.72,
        })
      )
    );
    flame.position.y = 0.25;
    flame.scale.set(0.42, 0.5, 1);
    c.add(wax, flame);
    c.position.set(x, y, z);
    group.add(c);
    candles.push({ mesh: c, basePos: new THREE.Vector3(x, y, z), speed: 0.45 + rand() * 0.55, phase: rand() * 6.28 });
  }

  return { group, roseMesh, chandeliers, candles, altarFlames };
}

export interface WorkshopHearthHandle {
  group: THREE.Group;
  flames: { sprite: THREE.Sprite; baseY: number; phase: number }[];
  sparks: { sprite: THREE.Sprite; originX: number; phase: number; speed: number }[];
  lantern: THREE.Group;
}

/** Procedural 512×384 woven crimson/navy/antique-gold Persian hearth rug */
function createPersianRugTexture(
  track: <T extends { dispose: () => void }>(x: T) => T
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 384;
  const ctx = c.getContext('2d')!;
  // Deep burgundy wool field
  ctx.fillStyle = '#4e1219';
  ctx.fillRect(0, 0, 512, 384);
  // Subtle woven fiber stripes
  ctx.fillStyle = 'rgba(20,5,8,0.16)';
  for (let y = 0; y < 384; y += 3) ctx.fillRect(0, y, 512, 1);

  // Outer navy & gold borders
  ctx.strokeStyle = '#182438';
  ctx.lineWidth = 28;
  ctx.strokeRect(20, 20, 472, 344);
  ctx.strokeStyle = '#c89b49';
  ctx.lineWidth = 5;
  ctx.strokeRect(36, 36, 440, 312);
  ctx.strokeRect(48, 48, 416, 288);
  ctx.strokeStyle = '#8b2430';
  ctx.lineWidth = 10;
  ctx.strokeRect(58, 58, 396, 268);

  // Corner gold medallions
  ctx.fillStyle = '#b9893d';
  [
    [88, 88],
    [424, 88],
    [88, 296],
    [424, 296],
  ].forEach(([mx, my]) => {
    ctx.beginPath();
    ctx.moveTo(mx, my - 22);
    ctx.lineTo(mx + 22, my);
    ctx.lineTo(mx, my + 22);
    ctx.lineTo(mx - 22, my);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#1d2b44';
    ctx.beginPath();
    ctx.arc(mx, my, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#b9893d';
  });

  // Central diamond floral medallion
  ctx.save();
  ctx.translate(256, 192);
  ctx.fillStyle = '#18263d';
  ctx.beginPath();
  ctx.moveTo(0, -86);
  ctx.lineTo(132, 0);
  ctx.lineTo(0, 86);
  ctx.lineTo(-132, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#d4a652';
  ctx.lineWidth = 5;
  ctx.stroke();

  ctx.fillStyle = '#7c1b24';
  ctx.beginPath();
  ctx.moveTo(0, -54);
  ctx.lineTo(84, 0);
  ctx.lineTo(0, 54);
  ctx.lineTo(-84, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#f0cb78';
  ctx.lineWidth = 3;
  ctx.stroke();

  // 8-point central compass rosette
  ctx.fillStyle = '#e2bb6e';
  for (let i = 0; i < 8; i++) {
    ctx.rotate(Math.PI / 4);
    ctx.beginPath();
    ctx.moveTo(0, -32);
    ctx.lineTo(8, -8);
    ctx.lineTo(0, 0);
    ctx.lineTo(-8, -8);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Tiny geometric border diamonds
  ctx.fillStyle = '#d8ae5c';
  for (let x = 36; x <= 476; x += 26) {
    ctx.fillRect(x - 3, 17, 6, 6);
    ctx.fillRect(x - 3, 361, 6, 6);
  }
  for (let y = 44; y <= 340; y += 26) {
    ctx.fillRect(17, y - 3, 6, 6);
    ctx.fillRect(489, y - 3, 6, 6);
  }

  const tex = track(new THREE.CanvasTexture(c));
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Procedural 512×512 inlaid dark-marble & brushed-brass astronomical compass-rose floor */
function createStarChartFloorTexture(
  track: <T extends { dispose: () => void }>(x: T) => T
): THREE.CanvasTexture {
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const cx = s / 2;
  const cy = s / 2;

  const bg = ctx.createRadialGradient(cx, cy, 24, cx, cy, 260);
  bg.addColorStop(0, '#1e2c44');
  bg.addColorStop(0.58, '#131d30');
  bg.addColorStop(1, '#0b111e');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, s, s);

  // Concentric engraved brass astrolabe rings
  ctx.strokeStyle = 'rgba(222,178,92,0.72)';
  [54, 108, 166, 214, 240].forEach((rad, i) => {
    ctx.lineWidth = i === 2 || i === 4 ? 4 : 2;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.stroke();
  });

  // 12 radial zodiac sectors & 36 degree ticks
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    const isMaj = i % 3 === 0;
    ctx.strokeStyle = isMaj ? 'rgba(232,190,104,0.58)' : 'rgba(232,190,104,0.28)';
    ctx.lineWidth = isMaj ? 2.2 : 1.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (isMaj ? 54 : 204), cy + Math.sin(a) * (isMaj ? 54 : 204));
    ctx.lineTo(cx + Math.cos(a) * 240, cy + Math.sin(a) * 240);
    ctx.stroke();
  }

  // Central gilded 16-point compass star
  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 8; i++) {
    ctx.rotate(Math.PI / 4);
    const len = i % 2 === 0 ? 132 : 84;
    ctx.fillStyle = '#dcb058';
    ctx.beginPath();
    ctx.moveTo(0, -len);
    ctx.lineTo(14, -14);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#8b6826';
    ctx.beginPath();
    ctx.moveTo(0, -len);
    ctx.lineTo(-14, -14);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#f2d082';
  ctx.beginPath();
  ctx.arc(0, 0, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Scattered subtle inlaid constellation dots
  ctx.fillStyle = 'rgba(248,224,158,0.68)';
  const r = mulberry32(4291);
  for (let i = 0; i < 42; i++) {
    const a = r() * Math.PI * 2;
    const rad = 116 + r() * 92;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad, 1.4 + r() * 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = track(new THREE.CanvasTexture(c));
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Shared animated rippling midnight fjord water shader catching moonbeams & warm golden lantern reflections */
function createAnimatedWaterMaterial(
  warmReflectionX: number,
  warmReflectionZ: number,
  warmColorHex: number,
  auroraTintHex: number,
  track: <T extends { dispose: () => void }>(x: T) => T
): THREE.ShaderMaterial {
  return track(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uWarmPos: { value: new THREE.Vector2(warmReflectionX, warmReflectionZ) },
        uWarmCol: { value: new THREE.Color(warmColorHex) },
        uAuroraCol: { value: new THREE.Color(auroraTintHex) },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec2 uWarmPos;
        uniform vec3 uWarmCol;
        uniform vec3 uAuroraCol;
        varying vec3 vWorldPos;
        void main() {
          vec2 p = vWorldPos.xz;
          float w1 = sin(p.x * 0.9 + uTime * 1.4 + cos(p.y * 0.7 - uTime * 0.9) * 1.6);
          float w2 = cos(p.y * 1.45 - uTime * 1.8 + sin(p.x * 1.1 + uTime * 0.7));
          float w3 = sin((p.x + p.y) * 2.3 + uTime * 2.1);
          float ripple = (w1 * 0.45 + w2 * 0.35 + w3 * 0.2);

          // Rich dark midnight sapphire fjord base
          vec3 col = mix(vec3(0.015, 0.036, 0.075), vec3(0.035, 0.072, 0.145), ripple * 0.5 + 0.5);

          // Shimmering vertical moon reflection path
          float moonPath = exp(-pow((p.x + 2.0) * 0.14, 2.0)) * smoothstep(4.0, -32.0, p.y);
          float moonSpark = pow(max(0.0, ripple * 0.5 + 0.5), 4.0);
          col += vec3(0.46, 0.64, 0.92) * moonPath * (0.28 + moonSpark * 0.55);

          // Soft shimmering aurora sheen across distant water
          float aurSheet = exp(-pow((p.y + 18.0) * 0.07, 2.0)) * (0.5 + 0.5 * sin(p.x * 0.22 + uTime * 0.4));
          col += uAuroraCol * aurSheet * (0.14 + ripple * 0.06);

          // Warm golden flickering lantern / lighthouse reflection streak
          float dWarmX = abs(p.x - uWarmPos.x);
          float warmPath = exp(-dWarmX * dWarmX * 0.08) * exp(-abs(p.y - uWarmPos.y) * 0.06);
          float warmSpark = 0.45 + 0.55 * pow(max(0.0, sin(p.y * 2.2 - uTime * 2.4 + ripple * 2.0) * 0.5 + 0.5), 2.5);
          col += uWarmCol * warmPath * warmSpark * 0.62;

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
  );
}

/** Studio-grade cozy North Pole Candlelit Toy Workshop & crackling cobblestone fireplace hearth */
export function buildWorkshopHearthSet(
  timberPbr: PbrTextureSet,
  stonePbr: PbrTextureSet,
  glowTex: THREE.CanvasTexture,
  track: <T extends { dispose: () => void }>(x: T) => T
): WorkshopHearthHandle {
  const group = new THREE.Group();

  const oakMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x5c3822,
      map: timberPbr.map,
      normalMap: timberPbr.normalMap,
      roughness: 0.72,
    })
  );
  const darkWoodMat = track(new THREE.MeshStandardMaterial({ color: 0x26170e, map: timberPbr.map, roughness: 0.82 }));
  const stoneMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x626b7d,
      map: stonePbr.map,
      normalMap: stonePbr.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.86,
    })
  );
  const ironMat = track(new THREE.MeshStandardMaterial({ color: 0x1a1e26, roughness: 0.45, metalness: 0.82 }));
  const redMat = track(new THREE.MeshStandardMaterial({ color: 0x8f1a24, roughness: 0.66 }));
  const burgundyMat = track(new THREE.MeshStandardMaterial({ color: 0x5b1118, roughness: 0.74 }));
  const greenMat = track(new THREE.MeshStandardMaterial({ color: 0x123e24, roughness: 0.8 }));
  const darkGreenMat = track(new THREE.MeshStandardMaterial({ color: 0x0b2a17, roughness: 0.86 }));
  const goldMat = track(new THREE.MeshStandardMaterial({ color: 0xd9a84a, roughness: 0.28, metalness: 0.86 }));
  const creamMat = track(new THREE.MeshStandardMaterial({ color: 0xeee4cf, roughness: 0.82 }));
  const blueGiftMat = track(new THREE.MeshStandardMaterial({ color: 0x1c3d6e, roughness: 0.56 }));

  // Rich oak plank floor + woven Persian crimson-and-gold hearth rug (NO blinding flat red!)
  const floor = new THREE.Mesh(track(new THREE.PlaneGeometry(24, 22)).rotateX(-Math.PI / 2), oakMat);
  floor.position.set(0, -0.1, -2.5);
  const rugTex = createPersianRugTexture(track);
  const rug = new THREE.Mesh(
    track(new THREE.PlaneGeometry(6.8, 4.4)).rotateX(-Math.PI / 2),
    track(new THREE.MeshStandardMaterial({ map: rugTex, roughness: 0.92, metalness: 0.04 }))
  );
  rug.position.set(0, -0.06, -3.5);
  // Subtle braided fringe ends
  [-3.42, 3.42].forEach((fx) => {
    const fringe = new THREE.Mesh(track(new THREE.BoxGeometry(0.12, 0.02, 4.3)), creamMat);
    fringe.position.set(fx, -0.055, -3.5);
    group.add(fringe);
  });
  group.add(floor, rug);

  // Back & side timber walls with dark walnut wainscoting dado rails & crown molding
  const backWall = new THREE.Mesh(track(new THREE.BoxGeometry(22, 11, 0.6)), darkWoodMat);
  backWall.position.set(0, 5.2, -7.8);
  const dado = new THREE.Mesh(track(new THREE.BoxGeometry(22, 0.16, 0.72)), oakMat);
  dado.position.set(0, 2.2, -7.65);
  const baseboard = new THREE.Mesh(track(new THREE.BoxGeometry(22, 0.34, 0.74)), oakMat);
  baseboard.position.set(0, 0.08, -7.64);
  const sideL = new THREE.Mesh(track(new THREE.BoxGeometry(0.6, 11, 18)), darkWoodMat);
  sideL.position.set(-10.5, 5.2, -1);
  const sideR = sideL.clone();
  sideR.position.x = 10.5;
  group.add(backWall, dado, baseboard, sideL, sideR);

  // Exposed heavy timber ceiling beams
  for (let b = 0; b < 4; b++) {
    const beam = new THREE.Mesh(track(new THREE.BoxGeometry(22, 0.45, 0.45)), oakMat);
    beam.position.set(0, 9.2, -6.2 + b * 3.2);
    group.add(beam);
  }

  // Arched frosted mullioned midnight window showing deep snowy night & pine silhouette
  const winGlow = new THREE.Mesh(
    track(new THREE.PlaneGeometry(3.2, 3.6)),
    track(new THREE.MeshBasicMaterial({ color: 0x162f58 }))
  );
  winGlow.position.set(-5.8, 3.9, -7.45);
  const winSill = new THREE.Mesh(track(new THREE.BoxGeometry(3.85, 0.2, 0.42)), oakMat);
  winSill.position.set(-5.8, 2.04, -7.32);
  [-1.65, 0, 1.65].forEach((ox) => {
    const v = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 3.8, 0.22)), oakMat);
    v.position.set(-5.8 + ox, 3.9, -7.36);
    group.add(v);
  });
  [-1.8, 0, 1.8].forEach((oy) => {
    const h = new THREE.Mesh(track(new THREE.BoxGeometry(3.5, 0.14, 0.22)), oakMat);
    h.position.set(-5.8, 3.9 + oy, -7.36);
    group.add(h);
  });
  const winMoon = new THREE.Mesh(
    track(new THREE.CircleGeometry(0.32, 16)),
    track(new THREE.MeshBasicMaterial({ color: 0xd8e8ff }))
  );
  winMoon.position.set(-6.4, 4.75, -7.42);
  group.add(winGlow, winSill, winMoon);

  // Monumental sculpted stone fireplace hearth with pilasters, stepped mantel & wrought-iron fender
  const hearthBase = new THREE.Mesh(track(new THREE.BoxGeometry(5.5, 0.28, 2.35)), stoneMat);
  hearthBase.position.set(0, 0.04, -6.32);
  const chimneyBreast = new THREE.Mesh(track(new THREE.BoxGeometry(3.75, 9.4, 1.55)), stoneMat);
  chimneyBreast.position.set(0, 4.9, -7.2);
  [-1.68, 1.68].forEach((cx) => {
    const cheek = new THREE.Mesh(track(new THREE.BoxGeometry(1.06, 2.55, 1.85)), stoneMat);
    cheek.position.set(cx, 1.4, -6.48);
    const pilaster = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, 2.58, 0.22)), oakMat);
    pilaster.position.set(cx + (cx < 0 ? 0.36 : -0.36), 1.42, -5.52);
    group.add(cheek, pilaster);
  });
  const firebox = new THREE.Mesh(
    track(new THREE.BoxGeometry(2.3, 2.15, 0.6)),
    track(new THREE.MeshBasicMaterial({ color: 0x0b0604 }))
  );
  firebox.position.set(0, 1.15, -6.82);
  const mantel = new THREE.Mesh(track(new THREE.BoxGeometry(5.05, 0.26, 2.18)), oakMat);
  mantel.position.set(0, 2.74, -6.36);
  const mantelTrim = new THREE.Mesh(track(new THREE.BoxGeometry(4.75, 0.14, 1.98)), darkWoodMat);
  mantelTrim.position.set(0, 2.56, -6.38);
  // Brass fireplace fender rail on hearth edge
  const fenderBar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.035, 0.035, 2.9, 8)).rotateZ(Math.PI / 2), goldMat);
  fenderBar.position.set(0, 0.38, -5.36);
  [-1.4, 0, 1.4].forEach((fx) => {
    const post = new THREE.Mesh(track(new THREE.CylinderGeometry(0.04, 0.055, 0.28, 8)), goldMat);
    post.position.set(fx, 0.25, -5.36);
    group.add(post);
  });
  group.add(hearthBase, chimneyBreast, firebox, mantel, mantelTrim, fenderBar);

  // Sculpted iron log grate, charred split-oak logs & glowing ember pebbles (no orange block!)
  for (let i = -2; i <= 2; i++) {
    const bar = new THREE.Mesh(track(new THREE.BoxGeometry(0.06, 0.28, 0.65)), ironMat);
    bar.position.set(i * 0.34, 0.26, -6.25);
    group.add(bar);
  }
  const logGeo = track(new THREE.CylinderGeometry(0.11, 0.15, 1.42, 9)).rotateZ(Math.PI / 2);
  const charredMat = track(new THREE.MeshStandardMaterial({ color: 0x22120b, roughness: 0.96 }));
  const log1 = new THREE.Mesh(logGeo, charredMat);
  log1.position.set(0, 0.42, -6.28);
  log1.rotation.y = 0.24;
  const log2 = new THREE.Mesh(logGeo, charredMat);
  log2.position.set(0.08, 0.54, -6.18);
  log2.rotation.y = -0.38;
  log2.rotation.z = 0.22;
  const log3 = new THREE.Mesh(logGeo, darkWoodMat);
  log3.position.set(-0.18, 0.48, -6.34);
  log3.rotation.y = 0.6;
  group.add(log1, log2, log3);
  const emberMat = track(new THREE.MeshBasicMaterial({ color: 0xff5a1a }));
  const emberHotMat = track(new THREE.MeshBasicMaterial({ color: 0xffb342 }));
  for (let e = 0; e < 14; e++) {
    const em = new THREE.Mesh(
      track(new THREE.DodecahedronGeometry(0.065 + (e % 3) * 0.02, 0)),
      e % 3 === 0 ? emberHotMat : emberMat
    );
    em.position.set((e / 13 - 0.5) * 1.35, 0.24 + (e % 2) * 0.04, -6.28 + ((e % 4) - 1.5) * 0.08);
    group.add(em);
  }

  // Animated crackling flame sprites + rising ember sparks
  const flames: { sprite: THREE.Sprite; baseY: number; phase: number }[] = [];
  [-0.42, -0.14, 0.14, 0.42].forEach((fx, i) => {
    const fl = new THREE.Sprite(
      track(
        new THREE.SpriteMaterial({
          map: glowTex,
          color: i === 1 || i === 2 ? 0xffe48c : 0xff7b29,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          opacity: 0.88,
        })
      )
    );
    const by = 0.82 + (i === 1 || i === 2 ? 0.16 : 0);
    fl.position.set(fx, by, -6.2);
    fl.scale.set(i === 1 ? 1.05 : 0.78, i === 1 ? 1.4 : 1.05, 1);
    group.add(fl);
    flames.push({ sprite: fl, baseY: by, phase: i * 1.55 });
  });

  const sparks: { sprite: THREE.Sprite; originX: number; phase: number; speed: number }[] = [];
  for (let s = 0; s < 12; s++) {
    const sp = new THREE.Sprite(
      track(
        new THREE.SpriteMaterial({
          map: glowTex,
          color: 0xffc058,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          opacity: 0.78,
        })
      )
    );
    sp.scale.set(0.14, 0.14, 1);
    group.add(sp);
    sparks.push({ sprite: sp, originX: (s / 11 - 0.5) * 1.15, phase: s / 12, speed: 0.65 + (s % 3) * 0.18 });
  }

  // Lush multi-layer sculpted holly wreath (irregular needle tufts, berries, pinecones & 4-loop velvet bow!)
  const wreathGrp = new THREE.Group();
  wreathGrp.position.set(0, 4.55, -6.3);
  for (let t = 0; t < 20; t++) {
    const a = (t / 20) * Math.PI * 2;
    const tuft = new THREE.Mesh(
      track(new THREE.DodecahedronGeometry(0.2 + (t % 2) * 0.045, 0)),
      t % 2 === 0 ? greenMat : darkGreenMat
    );
    tuft.position.set(Math.cos(a) * 0.78, Math.sin(a) * 0.78, (t % 3 - 1) * 0.04);
    tuft.rotation.set(t * 0.4, t * 0.7, a);
    wreathGrp.add(tuft);
    if (t % 2 === 0) {
      const berry = new THREE.Mesh(track(new THREE.SphereGeometry(0.055, 6, 6)), redMat);
      berry.position.set(Math.cos(a) * 0.84, Math.sin(a) * 0.84, 0.16);
      wreathGrp.add(berry);
    } else {
      const cone = new THREE.Mesh(track(new THREE.ConeGeometry(0.06, 0.14, 6)), goldMat);
      cone.position.set(Math.cos(a) * 0.74, Math.sin(a) * 0.74, 0.15);
      cone.rotation.z = a + 1.5;
      wreathGrp.add(cone);
    }
  }
  // Sculpted velvet ribbon bow at base of wreath
  const bowKnot = new THREE.Mesh(track(new THREE.SphereGeometry(0.11, 8, 8)), burgundyMat);
  bowKnot.position.set(0, -0.78, 0.18);
  [-1, 1].forEach((s) => {
    const loop = new THREE.Mesh(track(new THREE.TorusGeometry(0.17, 0.055, 6, 12)), redMat);
    loop.position.set(s * 0.22, -0.74, 0.16);
    loop.rotation.z = s * 0.35;
    loop.scale.set(1.25, 0.72, 0.8);
    const tail = new THREE.Mesh(track(new THREE.BoxGeometry(0.12, 0.48, 0.04)), redMat);
    tail.position.set(s * 0.14, -1.04, 0.14);
    tail.rotation.z = s * -0.26;
    wreathGrp.add(loop, tail);
  });
  wreathGrp.add(bowKnot);
  group.add(wreathGrp);

  // Mantelpiece decor: brass candlesticks with glowing tapers, vintage carriage clock & snow globe
  [-1.85, -1.48, 1.48, 1.85].forEach((cx, ci) => {
    const holder = new THREE.Mesh(track(new THREE.CylinderGeometry(0.05, 0.09, 0.22 + (ci % 2) * 0.12, 10)), goldMat);
    holder.position.set(cx, 2.98, -5.82);
    const wax = new THREE.Mesh(track(new THREE.CylinderGeometry(0.035, 0.038, 0.24, 8)), creamMat);
    wax.position.set(cx, 3.18 + (ci % 2) * 0.06, -5.82);
    const wick = new THREE.Sprite(
      track(new THREE.SpriteMaterial({ map: glowTex, color: 0xffd678, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.75 }))
    );
    wick.position.set(cx, 3.36 + (ci % 2) * 0.06, -5.82);
    wick.scale.set(0.32, 0.38, 1);
    group.add(holder, wax, wick);
  });
  const mClock = new THREE.Mesh(track(new THREE.BoxGeometry(0.46, 0.42, 0.22)), goldMat);
  mClock.position.set(0, 3.08, -5.78);
  const mClockFace = new THREE.Mesh(
    track(new THREE.CircleGeometry(0.14, 16)),
    track(new THREE.MeshBasicMaterial({ color: 0xfff3cf }))
  );
  mClockFace.position.set(0, 3.1, -5.66);
  group.add(mClock, mClockFace);

  // Beveled draped pine garland + curvy ExtrudeGeometry stockings with shearling cuffs & gold hooks!
  const garlandCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-2.15, 2.66, -5.3),
    new THREE.Vector3(-0.72, 2.34, -5.26),
    new THREE.Vector3(0.72, 2.34, -5.26),
    new THREE.Vector3(2.15, 2.66, -5.3),
  ]);
  for (let g = 0; g <= 18; g++) {
    const pt = garlandCurve.getPointAt(g / 18);
    const bough = new THREE.Mesh(
      track(new THREE.DodecahedronGeometry(0.13 + (g % 2) * 0.03, 0)),
      g % 2 === 0 ? greenMat : darkGreenMat
    );
    bough.position.copy(pt);
    group.add(bough);
    if (g % 3 === 1) {
      const orb = new THREE.Mesh(track(new THREE.SphereGeometry(0.055, 6, 6)), goldMat);
      orb.position.set(pt.x, pt.y - 0.1, pt.z + 0.09);
      group.add(orb);
    }
  }

  const sockShape = new THREE.Shape();
  sockShape.moveTo(-0.12, 0.0);
  sockShape.lineTo(0.12, 0.0);
  sockShape.lineTo(0.12, -0.34);
  sockShape.quadraticCurveTo(0.12, -0.44, 0.25, -0.48);
  sockShape.quadraticCurveTo(0.35, -0.52, 0.31, -0.62);
  sockShape.quadraticCurveTo(0.26, -0.7, 0.08, -0.68);
  sockShape.lineTo(-0.11, -0.66);
  sockShape.quadraticCurveTo(-0.16, -0.6, -0.14, -0.45);
  sockShape.lineTo(-0.12, 0.0);
  const sockGeo = track(
    new THREE.ExtrudeGeometry(sockShape, {
      depth: 0.08,
      bevelEnabled: true,
      bevelThickness: 0.028,
      bevelSize: 0.025,
      bevelSegments: 2,
    })
  );
  [-1.52, -0.5, 0.5, 1.52].forEach((sx, i) => {
    const sock = new THREE.Group();
    sock.position.set(sx, 2.38, -5.24);
    sock.rotation.z = (i % 2 === 0 ? -0.06 : 0.06);
    const body = new THREE.Mesh(sockGeo, i % 2 === 0 ? redMat : greenMat);
    const cuff = new THREE.Mesh(track(new THREE.CylinderGeometry(0.14, 0.14, 0.13, 12)), creamMat);
    cuff.scale.set(1.05, 1, 0.58);
    cuff.position.set(0, 0.03, 0.04);
    const hook = new THREE.Mesh(track(new THREE.BoxGeometry(0.06, 0.16, 0.05)), goldMat);
    hook.position.set(0, 0.16, 0.03);
    sock.add(body, cuff, hook);
    group.add(sock);
  });

  // Detailed oak toy workbench + wrapped gift boxes with 4-loop satin bows!
  const bench = new THREE.Mesh(track(new THREE.BoxGeometry(3.9, 0.18, 1.55)), oakMat);
  bench.position.set(5.35, 1.15, -5.78);
  const legGeo = track(new THREE.BoxGeometry(0.2, 1.18, 0.2));
  [
    [3.75, -5.22],
    [6.95, -5.22],
    [3.75, -6.34],
    [6.95, -6.34],
  ].forEach(([lx, lz]) => {
    const lg = new THREE.Mesh(legGeo, darkWoodMat);
    lg.position.set(lx, 0.54, lz);
    group.add(lg);
  });
  group.add(bench);

  const addGift = (x: number, y: number, z: number, w: number, h: number, d: number, mat: THREE.Material) => {
    const box = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), mat);
    box.position.set(x, y + h * 0.5, z);
    const lid = new THREE.Mesh(track(new THREE.BoxGeometry(w + 0.05, 0.09, d + 0.05)), mat);
    lid.position.set(x, y + h + 0.01, z);
    const ribA = new THREE.Mesh(track(new THREE.BoxGeometry(w + 0.06, h + 0.07, 0.08)), goldMat);
    ribA.position.copy(box.position);
    const ribB = new THREE.Mesh(track(new THREE.BoxGeometry(0.08, h + 0.07, d + 0.06)), goldMat);
    ribB.position.copy(box.position);
    for (let k = 0; k < 2; k++) {
      const loop = new THREE.Mesh(track(new THREE.TorusGeometry(0.11, 0.025, 6, 10)), goldMat);
      loop.position.set(x, y + h + 0.12, z);
      loop.rotation.y = (k * Math.PI) / 2;
      loop.scale.set(1.2, 0.7, 0.8);
      group.add(loop);
    }
    group.add(box, lid, ribA, ribB);
  };
  addGift(-2.85, -0.08, -5.0, 0.92, 0.68, 0.82, redMat);
  addGift(-2.15, -0.08, -4.25, 0.68, 0.54, 0.66, greenMat);
  addGift(-2.8, 0.6, -5.0, 0.52, 0.42, 0.5, blueGiftMat);
  addGift(2.6, -0.08, -4.85, 0.88, 0.62, 0.82, blueGiftMat);
  addGift(3.25, -0.08, -4.18, 0.64, 0.48, 0.6, redMat);
  addGift(4.45, 1.24, -5.7, 0.6, 0.44, 0.56, greenMat);
  addGift(6.18, 1.24, -5.8, 0.54, 0.58, 0.52, redMat);

  // Detailed carved wooden Nutcracker soldier (arms, boots, beard, gold buttons & shako hat!)
  const nc = new THREE.Group();
  nc.position.set(5.35, 1.24, -5.68);
  const plinth = new THREE.Mesh(track(new THREE.BoxGeometry(0.38, 0.12, 0.38)), darkWoodMat);
  plinth.position.y = 0.06;
  [-0.085, 0.085].forEach((nx) => {
    const leg = new THREE.Mesh(track(new THREE.CylinderGeometry(0.052, 0.052, 0.36, 8)), creamMat);
    leg.position.set(nx, 0.32, 0);
    const boot = new THREE.Mesh(track(new THREE.BoxGeometry(0.11, 0.14, 0.16)), ironMat);
    boot.position.set(nx, 0.18, 0.03);
    const arm = new THREE.Mesh(track(new THREE.CylinderGeometry(0.042, 0.042, 0.42, 8)), redMat);
    arm.position.set(nx * 2.2, 0.72, 0);
    arm.rotation.z = nx < 0 ? 0.14 : -0.14;
    nc.add(leg, boot, arm);
  });
  const torso = new THREE.Mesh(track(new THREE.CylinderGeometry(0.14, 0.16, 0.48, 10)), redMat);
  torso.position.y = 0.72;
  const belt = new THREE.Mesh(track(new THREE.CylinderGeometry(0.16, 0.16, 0.08, 10)), ironMat);
  belt.position.y = 0.58;
  const buckle = new THREE.Mesh(track(new THREE.BoxGeometry(0.08, 0.07, 0.04)), goldMat);
  buckle.position.set(0, 0.58, 0.16);
  const head = new THREE.Mesh(track(new THREE.SphereGeometry(0.14, 12, 10)), creamMat);
  head.position.y = 1.09;
  const beard = new THREE.Mesh(track(new THREE.ConeGeometry(0.09, 0.18, 8)), creamMat);
  beard.rotation.x = Math.PI;
  beard.position.set(0, 0.96, 0.1);
  const hat = new THREE.Mesh(track(new THREE.CylinderGeometry(0.145, 0.12, 0.34, 10)), ironMat);
  hat.position.y = 1.38;
  const hatBand = new THREE.Mesh(track(new THREE.CylinderGeometry(0.14, 0.14, 0.06, 10)), goldMat);
  hatBand.position.y = 1.24;
  nc.add(plinth, torso, belt, buckle, head, beard, hat, hatBand);
  group.add(nc);

  // Hanging swinging brass caged ceiling lantern
  const lantern = new THREE.Group();
  lantern.position.set(0, 9.0, -3.2);
  const chain = new THREE.Mesh(track(new THREE.CylinderGeometry(0.024, 0.024, 2.8, 6)), ironMat);
  chain.position.y = -1.4;
  const lCap = new THREE.Mesh(track(new THREE.ConeGeometry(0.34, 0.24, 6)), goldMat);
  lCap.position.y = -2.85;
  const lBulb = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.2, 10, 8)),
    track(new THREE.MeshBasicMaterial({ color: 0xffe29e }))
  );
  lBulb.position.y = -3.12;
  const lGlow = new THREE.Sprite(
    track(
      new THREE.SpriteMaterial({
        map: glowTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        opacity: 0.42,
      })
    )
  );
  lGlow.position.y = -3.12;
  lGlow.scale.set(2.2, 2.2, 1);
  lantern.add(chain, lCap, lBulb, lGlow);
  group.add(lantern);

  return { group, flames, sparks, lantern };
}

export interface AuroraBridgeHandle {
  group: THREE.Group;
  auroraMeshes: { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; phase: number }[];
  shootingStars: { mesh: THREE.Mesh; speed: number; phase: number; startY: number }[];
  waterMat: THREE.ShaderMaterial;
}

/** Studio-grade Frozen Starlit Mirror Lake & Arched Stone-and-Iron Bridge (ZERO floating gap!) */
export function buildAuroraBridgeSet(
  stonePbr: PbrTextureSet,
  snowPbr: PbrTextureSet,
  glowTex: THREE.CanvasTexture,
  track: <T extends { dispose: () => void }>(x: T) => T
): AuroraBridgeHandle {
  const group = new THREE.Group();

  // Animated rippling glacial lake reflecting moon, aurora & warm amber bridge lanterns!
  const waterMat = createAnimatedWaterMaterial(0.0, -10.5, 0xffb85c, 0x2ad4c8, track);
  const lake = new THREE.Mesh(track(new THREE.PlaneGeometry(92, 62)).rotateX(-Math.PI / 2), waterMat);
  lake.position.set(0, -0.1, -15);
  group.add(lake);

  const stoneMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x627391,
      map: stonePbr.map,
      normalMap: stonePbr.normalMap,
      roughness: 0.68,
      metalness: 0.14,
    })
  );
  const darkStoneMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x3b4860,
      map: stonePbr.map,
      normalMap: stonePbr.normalMap,
      roughness: 0.78,
    })
  );
  const snowMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xa4c2e6,
      map: snowPbr.map,
      normalMap: snowPbr.normalMap,
      roughness: 0.68,
    })
  );
  const ironMat = track(new THREE.MeshStandardMaterial({ color: 0x1a202c, roughness: 0.42, metalness: 0.82 }));
  const goldMat = track(new THREE.MeshStandardMaterial({ color: 0xe3b85b, roughness: 0.28, metalness: 0.85 }));
  const pineMat = track(new THREE.MeshStandardMaterial({ color: 0x0e2a1e, roughness: 0.9 }));

  // Properly grounded arched stone-and-ice footbridge centered at z = -10.5 (never scaled away!)
  const bridgeZ = -10.5;
  const archPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 24; i++) {
    const u = i / 24;
    const x = (u - 0.5) * 20.0;
    const y = 0.25 + Math.sin(u * Math.PI) * 3.15;
    archPts.push(new THREE.Vector3(x, y, bridgeZ));
  }
  const bridgeCurve = new THREE.CatmullRomCurve3(archPts);

  // Solid segmented arched stone walkway deck + carved stone voussoir underside arch!
  for (let i = 0; i < 24; i++) {
    const u0 = i / 24;
    const u1 = (i + 1) / 24;
    const p0 = bridgeCurve.getPointAt(u0);
    const p1 = bridgeCurve.getPointAt(u1);
    const mid = p0.clone().lerp(p1, 0.5);
    const angle = Math.atan2(p1.y - p0.y, p1.x - p0.x);
    const segLen = p0.distanceTo(p1) + 0.08;

    const slab = new THREE.Mesh(track(new THREE.BoxGeometry(segLen, 0.52, 2.85)), stoneMat);
    slab.position.set(mid.x, mid.y, bridgeZ);
    slab.rotation.z = angle;
    const trim = new THREE.Mesh(track(new THREE.BoxGeometry(segLen, 0.26, 3.05)), darkStoneMat);
    trim.position.set(mid.x, mid.y - 0.28, bridgeZ);
    trim.rotation.z = angle;
    const snowEdgeL = new THREE.Mesh(track(new THREE.BoxGeometry(segLen, 0.1, 0.34)), snowMat);
    snowEdgeL.position.set(mid.x, mid.y + 0.29, bridgeZ - 1.24);
    snowEdgeL.rotation.z = angle;
    const snowEdgeR = snowEdgeL.clone();
    snowEdgeR.position.z = bridgeZ + 1.24;
    group.add(slab, trim, snowEdgeL, snowEdgeR);

    // Wrought-iron balustrade vertical pickets along both edges
    if (i % 1 === 0) {
      [-1.32, 1.32].forEach((zo) => {
        const picket = new THREE.Mesh(track(new THREE.CylinderGeometry(0.032, 0.032, 1.05, 6)), ironMat);
        picket.position.set(mid.x, mid.y + 0.72, bridgeZ + zo);
        group.add(picket);
      });
    }
  }

  // Twin graceful masonry stone buttress piers grounded cleanly into the glacial lake bed
  [-5.2, 5.2].forEach((px) => {
    const pier = new THREE.Mesh(track(new THREE.BoxGeometry(1.45, 3.2, 3.25)), darkStoneMat);
    pier.position.set(px, 0.65, bridgeZ);
    const pierCap = new THREE.Mesh(track(new THREE.BoxGeometry(1.75, 0.28, 3.55)), stoneMat);
    pierCap.position.set(px, 2.22, bridgeZ);
    group.add(pier, pierCap);
  });

  // Curved iron & frosted-brass handrails along both parapets
  [-1.32, 1.32].forEach((zOff) => {
    const railCurve = new THREE.CatmullRomCurve3(
      archPts.map((p) => new THREE.Vector3(p.x, p.y + 1.22, p.z + zOff))
    );
    const rail = new THREE.Mesh(track(new THREE.TubeGeometry(railCurve, 28, 0.068, 6, false)), ironMat);
    const capSnow = new THREE.Mesh(track(new THREE.TubeGeometry(railCurve, 24, 0.048, 6, false)), snowMat);
    capSnow.position.y = 0.08;
    group.add(rail, capSnow);
  });

  // 6 carved stone bridge lantern pillars with forged 4-bar glass cages & glowing amber flames
  [0.14, 0.36, 0.64, 0.86].forEach((u) => {
    const pt = bridgeCurve.getPointAt(u);
    [-1.35, 1.35].forEach((zOff, sIdx) => {
      if (u === 0.36 || u === 0.64 || sIdx === 1) {
        const plinth = new THREE.Mesh(track(new THREE.BoxGeometry(0.48, 1.48, 0.48)), stoneMat);
        plinth.position.set(pt.x, pt.y + 0.82, pt.z + zOff);
        const capSlab = new THREE.Mesh(track(new THREE.BoxGeometry(0.58, 0.14, 0.58)), snowMat);
        capSlab.position.set(pt.x, pt.y + 1.6, pt.z + zOff);
        const cage = new THREE.Mesh(
          track(new THREE.CylinderGeometry(0.18, 0.14, 0.42, 6)),
          track(new THREE.MeshBasicMaterial({ color: 0xffe296 }))
        );
        cage.position.set(pt.x, pt.y + 1.94, pt.z + zOff);
        const roof = new THREE.Mesh(track(new THREE.ConeGeometry(0.28, 0.24, 6)), ironMat);
        roof.position.set(pt.x, pt.y + 2.26, pt.z + zOff);
        const finial = new THREE.Mesh(track(new THREE.SphereGeometry(0.055, 6, 6)), goldMat);
        finial.position.set(pt.x, pt.y + 2.4, pt.z + zOff);
        const halo = new THREE.Sprite(
          track(
            new THREE.SpriteMaterial({
              map: glowTex,
              transparent: true,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
              opacity: 0.64,
            })
          )
        );
        halo.position.set(pt.x, pt.y + 1.94, pt.z + zOff);
        halo.scale.set(1.75, 1.75, 1);
        group.add(plinth, capSlab, cage, roof, finial, halo);
      }
    });
  });

  // Flanking snow-banked rocky shores & evergreen silhouettes framing the bridge
  [-12.5, 12.5].forEach((sx, sideIdx) => {
    const bank = new THREE.Mesh(track(new THREE.SphereGeometry(5.5, 14, 10)), snowMat);
    bank.scale.set(1.3, 0.32, 1.2);
    bank.position.set(sx, -0.35, -10.5);
    group.add(bank);
    for (let t = 0; t < 4; t++) {
      const tx = sx + (sideIdx === 0 ? -1.8 + t * 0.95 : 1.8 - t * 0.95);
      const tz = -8.5 - t * 2.1;
      const pine = new THREE.Group();
      pine.position.set(tx, -0.1, tz);
      pine.scale.setScalar(0.95 + (t % 2) * 0.35);
      [
        { r: 1.5, h: 2.1, y: 1.5 },
        { r: 1.1, h: 1.8, y: 2.7 },
        { r: 0.72, h: 1.5, y: 3.7 },
      ].forEach((w, wi) => {
        pine.add(new THREE.Mesh(buildSculptedEvergreenWhorl(w.r, w.h, w.y, 6, t + wi, track), pineMat));
        pine.add(new THREE.Mesh(buildSculptedEvergreenWhorl(w.r * 0.76, w.h * 0.35, w.y + w.h * 0.35, 6, t + wi, track), snowMat));
      });
      group.add(pine);
    }
  });

  // Dramatic waving Northern Lights (aurora borealis) ribbon curtains arching overhead
  const auroraMeshes: { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; phase: number }[] = [];
  const aurConfigs = [
    { y: 10.6, z: -26, colA: 0x1ee6a8, colB: 0x6280ff, ph: 0 },
    { y: 12.2, z: -31, colA: 0x725ce6, colB: 0xf4c868, ph: 2.1 },
  ];
  aurConfigs.forEach((cfg) => {
    const mat = track(
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: 0 },
          uColA: { value: new THREE.Color(cfg.colA) },
          uColB: { value: new THREE.Color(cfg.colB) },
          uOpacity: { value: 0.55 },
        },
        vertexShader: `
          uniform float uTime;
          varying vec2 vUv;
          void main() {
            vUv = uv;
            vec3 p = position;
            p.z += sin(uv.x * 7.0 + uTime * 0.45) * 2.2;
            p.y += cos(uv.x * 5.2 - uTime * 0.32) * 0.9;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform vec3 uColA;
          uniform vec3 uColB;
          uniform float uOpacity;
          varying vec2 vUv;
          void main() {
            float fadeX = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x);
            float fadeY = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.18, vUv.y);
            float rays = 0.45 + 0.55 * sin(vUv.x * 26.0 + uTime * 0.8 + sin(vUv.y * 4.0));
            vec3 col = mix(uColA, uColB, vUv.y * 0.85 + 0.15 * sin(uTime * 0.3));
            gl_FragColor = vec4(col, fadeX * fadeY * rays * uOpacity);
          }
        `,
      })
    );
    const mesh = new THREE.Mesh(track(new THREE.PlaneGeometry(54, 7.6, 36, 4)), mat);
    mesh.position.set(0, cfg.y, cfg.z);
    group.add(mesh);
    auroraMeshes.push({ mesh, mat, phase: cfg.ph });
  });

  // 3 graceful animated shooting star streaks
  const shootingStars: { mesh: THREE.Mesh; speed: number; phase: number; startY: number }[] = [];
  for (let s = 0; s < 3; s++) {
    const streak = new THREE.Mesh(
      track(new THREE.PlaneGeometry(2.6, 0.08)),
      track(
        new THREE.MeshBasicMaterial({
          color: 0xeef5ff,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          opacity: 0.72,
        })
      )
    );
    streak.rotation.z = -0.35;
    group.add(streak);
    shootingStars.push({ mesh: streak, speed: 0.22 + s * 0.06, phase: s * 0.37, startY: 9.5 + s * 1.4 });
  }

  return { group, auroraMeshes, shootingStars, waterMat };
}

export interface PolarExpressHandle {
  group: THREE.Group;
  trainGroup: THREE.Group;
  wheels: THREE.Object3D[];
  couplingRods: THREE.Object3D[];
  steamPuffs: { sprite: THREE.Sprite; offset: number; phase: number }[];
}

/** Extremely detailed Midnight Polar Express: arched stone viaduct with rails/ties/bollards, 4-6-2 steamer w/ spinning spoked wheels & rods, coal tender & 3 Pullman carriages */
export function buildPolarExpressSet(
  stonePbr: PbrTextureSet,
  snowPbr: PbrTextureSet,
  glowTex: THREE.CanvasTexture,
  smokeTex: THREE.CanvasTexture,
  rayTex: THREE.CanvasTexture,
  track: <T extends { dispose: () => void }>(x: T) => T
): PolarExpressHandle {
  const group = new THREE.Group();

  const stoneMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x5f6e88,
      map: stonePbr.map,
      normalMap: stonePbr.normalMap,
      roughnessMap: stonePbr.roughnessMap,
      roughness: 0.88,
    })
  );
  const snowCapMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x8eaad4,
      map: snowPbr.map,
      normalMap: snowPbr.normalMap,
      roughness: 0.72,
    })
  );
  const steelMat = track(createRimSilhouetteMaterial(0x1f2630, 0xc2d4f0, 2.2, 0.68));
  const woodTieMat = track(new THREE.MeshStandardMaterial({ color: 0x24160e, roughness: 0.94 }));

  // ── 1. TOWERING STONE VIADUCT WITH PARAPETS, VOUSSOIR ARCHES, SLEEPERS, RAILS & BRIDGE LANTERNS ──
  const deck = new THREE.Mesh(track(new THREE.BoxGeometry(62, 0.92, 3.6)), stoneMat);
  deck.position.set(0, 3.6, -12.0);
  const railSnow = new THREE.Mesh(track(new THREE.BoxGeometry(62, 0.14, 3.7)), snowCapMat);
  railSnow.position.set(0, 4.1, -12.0);
  group.add(deck, railSnow);

  [-1.68, 1.68].forEach((pz) => {
    const parapet = new THREE.Mesh(track(new THREE.BoxGeometry(62, 0.42, 0.28)), stoneMat);
    parapet.position.set(0, 4.24, -12.0 + pz);
    const pSnow = new THREE.Mesh(track(new THREE.BoxGeometry(62, 0.1, 0.34)), snowCapMat);
    pSnow.position.set(0, 4.49, -12.0 + pz);
    group.add(parapet, pSnow);
  });

  // Twin gleaming steel rails + wooden railway sleepers across the viaduct
  [-0.58, 0.58].forEach((rz) => {
    const rail = new THREE.Mesh(track(new THREE.BoxGeometry(62, 0.12, 0.09)), steelMat);
    rail.position.set(0, 4.22, -12.0 + rz);
    group.add(rail);
  });
  const tieGeo = track(new THREE.BoxGeometry(0.22, 0.08, 1.68));
  for (let x = -30; x <= 30; x += 0.95) {
    const tie = new THREE.Mesh(tieGeo, woodTieMat);
    tie.position.set(x, 4.16, -12.0);
    group.add(tie);
  }

  const pierGeo = track(new THREE.BoxGeometry(1.85, 11.8, 3.1));
  const capGeo = track(new THREE.BoxGeometry(2.3, 0.38, 3.4));
  const archGeo = track(new THREE.TorusGeometry(3.2, 0.46, 10, 26, Math.PI));
  const lanternPostGeo = track(new THREE.CylinderGeometry(0.055, 0.07, 1.45, 7));
  for (let i = -3; i <= 3; i++) {
    const px = i * 8.4;
    const pier = new THREE.Mesh(pierGeo, stoneMat);
    pier.position.set(px, -2.2, -12.0);
    const pCap = new THREE.Mesh(capGeo, stoneMat);
    pCap.position.set(px, 3.2, -12.0);
    group.add(pier, pCap);

    // Warm brass viaduct lamp bollard above every pier!
    const lPost = new THREE.Mesh(lanternPostGeo, steelMat);
    lPost.position.set(px, 5.1, -10.35);
    const lGlow = new THREE.Sprite(
      track(
        new THREE.SpriteMaterial({
          map: glowTex,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          opacity: 0.56,
        })
      )
    );
    lGlow.position.set(px, 5.9, -10.35);
    lGlow.scale.set(1.15, 1.15, 1);
    group.add(lPost, lGlow);

    if (i < 3) {
      const arch = new THREE.Mesh(archGeo, stoneMat);
      arch.position.set(px + 4.2, 0.35, -12.0);
      group.add(arch);
    }
  }

  // ── 2. POLAR EXPRESS TRAIN (4-6-2 STEAM LOCOMOTIVE + COAL TENDER + 3 PULLMAN CARRIAGES) ──
  const trainGroup = new THREE.Group();
  trainGroup.position.set(0, 4.28, -12.0);

  const locoMat = track(createRimSilhouetteMaterial(0x101520, 0xb8d2fa, 2.4, 0.62, 0xffc058, 0.34));
  const boilerIronMat = track(createRimSilhouetteMaterial(0x181f2c, 0xc4d8fc, 2.3, 0.66, 0xffbe54, 0.32));
  const brassMat = track(createRimSilhouetteMaterial(0x7c5416, 0xffe49c, 2.0, 0.85));
  const crimsonMat = track(createRimSilhouetteMaterial(0x5c121e, 0xffb89c, 2.3, 0.56, 0xffc468, 0.22));
  const wheelRedMat = track(createRimSilhouetteMaterial(0x6e1822, 0xffa890, 2.5, 0.5));
  const coalMat = track(createRimSilhouetteMaterial(0x0c0e14, 0x64748e, 3.0, 0.36));
  const winMat = track(new THREE.MeshBasicMaterial({ color: 0xffdf94 }));
  const darkFrameMat = track(new THREE.MeshStandardMaterial({ color: 0x161210, roughness: 0.8 }));

  const wheels: THREE.Object3D[] = [];
  const couplingRods: THREE.Object3D[] = [];

  // Helper: spoked flanged steel-rimmed locomotive wheel
  const buildSpokedWheel = (radius: number, thick: number, rimColorMat: THREE.Material) => {
    const wg = new THREE.Group();
    const tire = new THREE.Mesh(track(new THREE.TorusGeometry(radius, thick, 8, 22)), steelMat);
    const hub = new THREE.Mesh(track(new THREE.CylinderGeometry(radius * 0.26, radius * 0.26, thick * 2.1, 10)).rotateX(Math.PI / 2), rimColorMat);
    wg.add(tire, hub);
    const spokeGeo = track(new THREE.BoxGeometry(radius * 1.85, thick * 0.52, thick * 0.9));
    for (let s = 0; s < 5; s++) {
      const sp = new THREE.Mesh(spokeGeo, rimColorMat);
      sp.rotation.z = (s / 5) * Math.PI;
      wg.add(sp);
    }
    return wg;
  };

  // Boiler barrel, raised smokebox, riveted front door & 5 gleaming brass boiler bands!
  const boiler = new THREE.Mesh(track(new THREE.CylinderGeometry(0.72, 0.74, 3.85, 22)).rotateZ(Math.PI / 2), boilerIronMat);
  boiler.position.set(2.35, 1.32, 0);
  const smokeboxDoor = new THREE.Mesh(track(new THREE.SphereGeometry(0.68, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55)).rotateZ(-Math.PI / 2), locoMat);
  smokeboxDoor.scale.set(0.32, 1.0, 1.0);
  smokeboxDoor.position.set(4.24, 1.32, 0);
  const doorWheel = new THREE.Mesh(track(new THREE.TorusGeometry(0.14, 0.022, 6, 12)).rotateY(Math.PI / 2), brassMat);
  doorWheel.position.set(4.46, 1.32, 0);
  trainGroup.add(boiler, smokeboxDoor, doorWheel);

  [0.7, 1.5, 2.3, 3.1, 3.85].forEach((bx) => {
    const band = new THREE.Mesh(track(new THREE.TorusGeometry(0.735, 0.026, 6, 24)).rotateY(Math.PI / 2), brassMat);
    band.position.set(bx, 1.32, 0);
    trainGroup.add(band);
  });

  // Boiler handrails & running-board walkways along both sides
  const handRailGeo = track(new THREE.CylinderGeometry(0.022, 0.022, 3.65, 6)).rotateZ(Math.PI / 2);
  const runBoardGeo = track(new THREE.BoxGeometry(4.1, 0.08, 0.34));
  [-0.78, 0.78].forEach((sz) => {
    const hr = new THREE.Mesh(handRailGeo, brassMat);
    hr.position.set(2.3, 1.58, sz);
    const rb = new THREE.Mesh(runBoardGeo, locoMat);
    rb.position.set(2.25, 0.9, sz * 1.12);
    trainGroup.add(hr, rb);
  });

  // Flared diamond smokestack, brass steam dome, sand dome, swiveling bell & whistle!
  const stackBase = new THREE.Mesh(track(new THREE.CylinderGeometry(0.24, 0.28, 0.85, 14)), locoMat);
  stackBase.position.set(3.55, 2.24, 0);
  const stackCrown = new THREE.Mesh(track(new THREE.CylinderGeometry(0.38, 0.24, 0.36, 14)), brassMat);
  stackCrown.position.set(3.55, 2.74, 0);
  const steamDome = new THREE.Mesh(track(new THREE.CylinderGeometry(0.3, 0.34, 0.56, 14)), brassMat);
  steamDome.position.set(2.25, 2.18, 0);
  const steamDomeCap = new THREE.Mesh(track(new THREE.SphereGeometry(0.3, 12, 8)), brassMat);
  steamDomeCap.position.set(2.25, 2.46, 0);
  const sandDome = new THREE.Mesh(track(new THREE.CylinderGeometry(0.24, 0.28, 0.44, 12)), locoMat);
  sandDome.position.set(1.22, 2.14, 0);
  const sandDomeCap = new THREE.Mesh(track(new THREE.SphereGeometry(0.24, 10, 8)), brassMat);
  sandDomeCap.position.set(1.22, 2.36, 0);
  const bell = new THREE.Mesh(track(new THREE.ConeGeometry(0.11, 0.22, 10)), brassMat);
  bell.position.set(2.88, 2.18, 0);
  const bellYoke = new THREE.Mesh(track(new THREE.TorusGeometry(0.15, 0.02, 6, 12, Math.PI)), brassMat);
  bellYoke.position.set(2.88, 2.08, 0);
  const whistle = new THREE.Mesh(track(new THREE.CylinderGeometry(0.036, 0.036, 0.32, 8)), brassMat);
  whistle.position.set(0.75, 2.18, 0.26);
  trainGroup.add(stackBase, stackCrown, steamDome, steamDomeCap, sandDome, sandDomeCap, bell, bellYoke, whistle);

  // Detailed engineer's cab with overhanging curved brass roof & glowing mullioned windows
  const cab = new THREE.Mesh(track(new THREE.BoxGeometry(2.05, 2.28, 1.88)), locoMat);
  cab.position.set(-0.35, 1.8, 0);
  const cabRoof = new THREE.Mesh(track(new THREE.BoxGeometry(2.38, 0.18, 2.12)), brassMat);
  cabRoof.position.set(-0.38, 2.98, 0);
  const cabWindowGeo = track(new THREE.PlaneGeometry(0.62, 0.68));
  [-0.95, 0.95].forEach((cz) => {
    const cWin = new THREE.Mesh(cabWindowGeo, winMat);
    cWin.position.set(-0.32, 2.12, cz);
    cWin.rotation.y = cz > 0 ? 0 : Math.PI;
    const cFrame = new THREE.Mesh(track(new THREE.BoxGeometry(0.72, 0.78, 0.05)), darkFrameMat);
    cFrame.position.set(-0.32, 2.12, cz * 0.985);
    trainGroup.add(cWin, cFrame);
  });
  trainGroup.add(cab, cabRoof);

  // Locomotive frame chassis, buffer beam, twin brass buffers & slatted cowcatcher pilot!
  const chassis = new THREE.Mesh(track(new THREE.BoxGeometry(5.65, 0.44, 1.48)), locoMat);
  chassis.position.set(1.62, 0.62, 0);
  const bufBeam = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 0.42, 1.86)), crimsonMat);
  bufBeam.position.set(4.52, 0.64, 0);
  [-0.64, 0.64].forEach((bz) => {
    const buf = new THREE.Mesh(track(new THREE.CylinderGeometry(0.11, 0.08, 0.28, 10)).rotateZ(Math.PI / 2), brassMat);
    buf.position.set(4.7, 0.64, bz);
    trainGroup.add(buf);
  });
  // Slatted angled cowcatcher grille
  const pilotBase = new THREE.Mesh(track(new THREE.ConeGeometry(0.84, 1.15, 4)).rotateZ(-Math.PI / 2), locoMat);
  pilotBase.position.set(4.85, 0.38, 0);
  for (let s = -3; s <= 3; s++) {
    const slat = new THREE.Mesh(track(new THREE.BoxGeometry(0.92, 0.045, 0.045)), brassMat);
    slat.position.set(4.86, 0.38, s * 0.2);
    slat.rotation.z = -0.35;
    trainGroup.add(slat);
  }
  trainGroup.add(chassis, bufBeam, pilotBase);

  // Steam cylinders + live animated horizontal side coupling rods!
  [-0.94, 0.94].forEach((cz) => {
    const cyl = new THREE.Mesh(track(new THREE.CylinderGeometry(0.28, 0.28, 0.92, 12)).rotateZ(Math.PI / 2), brassMat);
    cyl.position.set(3.55, 0.48, cz);
    const rod = new THREE.Mesh(track(new THREE.BoxGeometry(2.65, 0.085, 0.06)), steelMat);
    rod.position.set(1.78, 0.48, cz * 1.06);
    trainGroup.add(cyl, rod);
    couplingRods.push(rod);
  });

  // 6 huge spoked crimson driving wheels + 4 front pilot wheels + 2 rear trailing wheels!
  const addAxleWheels = (x: number, radius: number, y: number, rimMat: THREE.Material) => {
    [-0.78, 0.78].forEach((wz) => {
      const w = buildSpokedWheel(radius, 0.058, rimMat);
      w.position.set(x, y, wz);
      trainGroup.add(w);
      wheels.push(w);
    });
  };
  [0.72, 1.78, 2.84].forEach((wx) => addAxleWheels(wx, 0.48, 0.48, wheelRedMat));
  [3.92, 4.35].forEach((wx) => addAxleWheels(wx, 0.24, 0.26, steelMat));
  addAxleWheels(-0.48, 0.3, 0.32, wheelRedMat);

  // Iconic brass-rimmed headlamp housing + intense golden glow + volumetric light beam cone!
  const lampCasing = new THREE.Mesh(track(new THREE.CylinderGeometry(0.26, 0.28, 0.38, 14)).rotateZ(Math.PI / 2), brassMat);
  lampCasing.position.set(4.32, 1.66, 0);
  const headlamp = new THREE.Sprite(
    track(
      new THREE.SpriteMaterial({
        map: glowTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        opacity: 0.94,
      })
    )
  );
  headlamp.position.set(4.56, 1.66, 0);
  headlamp.scale.set(1.9, 1.9, 1);
  const beam = new THREE.Mesh(
    track(new THREE.ConeGeometry(2.6, 16.0, 18, 1, true)).rotateZ(Math.PI / 2),
    track(
      new THREE.MeshBasicMaterial({
        map: rayTex,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        opacity: 0.28,
      })
    )
  );
  beam.position.set(12.5, 1.66, 0);
  trainGroup.add(lampCasing, headlamp, beam);

  // ── 3. COAL TENDER (Piled faceted coal chunks, gold trim stripe & twin 4-wheel bogies) ──
  const tenderBody = new THREE.Mesh(track(new THREE.BoxGeometry(2.95, 1.48, 1.72)), locoMat);
  tenderBody.position.set(-2.98, 1.26, 0);
  const tenderStripe = new THREE.Mesh(track(new THREE.BoxGeometry(3.0, 0.12, 1.76)), brassMat);
  tenderStripe.position.set(-2.98, 1.38, 0);
  const tenderCoping = new THREE.Mesh(track(new THREE.BoxGeometry(3.12, 0.16, 1.88)), crimsonMat);
  tenderCoping.position.set(-2.98, 2.04, 0);
  const coalGeo = track(new THREE.DodecahedronGeometry(0.24, 0));
  for (let i = 0; i < 12; i++) {
    const ch = new THREE.Mesh(coalGeo, coalMat);
    ch.position.set(-3.9 + (i % 4) * 0.56, 2.12 + (i % 2) * 0.12, -0.45 + Math.floor(i / 4) * 0.42);
    ch.rotation.set(i * 0.7, i * 1.1, 0);
    trainGroup.add(ch);
  }
  [-3.82, -2.14].forEach((wx) => addAxleWheels(wx, 0.28, 0.28, steelMat));
  const couplerGeo = track(new THREE.BoxGeometry(0.65, 0.14, 0.34));
  const locoTenderCoupler = new THREE.Mesh(couplerGeo, steelMat);
  locoTenderCoupler.position.set(-1.38, 0.56, 0);
  trainGroup.add(tenderBody, tenderStripe, tenderCoping, locoTenderCoupler);

  // ── 4. 3 LUXURIOUS VICTORIAN PULLMAN PASSENGER CARRIAGES (Clerestory monitor roofs, arched windows, gold trim, bogies & ruby observation lamp!) ──
  const winPaneGeo = track(new THREE.PlaneGeometry(0.56, 0.68));
  const mullionGeo = track(new THREE.BoxGeometry(0.035, 0.72, 0.04));
  const winFrameGeo = track(new THREE.BoxGeometry(0.66, 0.78, 0.05));
  const ventGeo = track(new THREE.CylinderGeometry(0.08, 0.09, 0.22, 8));

  for (let c = 0; c < 3; c++) {
    const cx = -7.25 - c * 4.95;
    const car = new THREE.Mesh(track(new THREE.BoxGeometry(4.35, 1.88, 1.72)), crimsonMat);
    car.position.set(cx, 1.54, 0);
    const waistBand = new THREE.Mesh(track(new THREE.BoxGeometry(4.42, 0.1, 1.78)), brassMat);
    waistBand.position.set(cx, 1.06, 0);
    const roofBase = new THREE.Mesh(track(new THREE.BoxGeometry(4.58, 0.2, 1.92)), locoMat);
    roofBase.position.set(cx, 2.54, 0);
    const clerestory = new THREE.Mesh(track(new THREE.BoxGeometry(4.12, 0.3, 1.18)), snowCapMat);
    clerestory.position.set(cx, 2.78, 0);
    const underFrame = new THREE.Mesh(track(new THREE.BoxGeometry(4.2, 0.26, 1.38)), steelMat);
    underFrame.position.set(cx, 0.56, 0);

    // Enclosed vestibule couplers connecting carriages
    const gangway = new THREE.Mesh(track(new THREE.BoxGeometry(0.62, 1.65, 1.12)), darkFrameMat);
    gangway.position.set(cx + 2.45, 1.52, 0);

    trainGroup.add(car, waistBand, roofBase, clerestory, underFrame, gangway);

    // Roof brass ventilator chimneys
    [-1.2, 0, 1.2].forEach((vx) => {
      const vent = new THREE.Mesh(ventGeo, brassMat);
      vent.position.set(cx + vx, 3.0, 0);
      trainGroup.add(vent);
    });

    // Twin 4-wheel bogie trucks with rotating spoked wheels
    [-1.42, 1.42].forEach((bx) => addAxleWheels(cx + bx, 0.27, 0.27, steelMat));

    // 5 recessed mullioned golden windows on BOTH sides of every carriage!
    for (let w = 0; w < 5; w++) {
      const wx = cx - 1.56 + w * 0.78;
      [-1, 1].forEach((side) => {
        const frame = new THREE.Mesh(winFrameGeo, darkFrameMat);
        frame.position.set(wx, 1.68, side * 0.87);
        const pane = new THREE.Mesh(winPaneGeo, winMat);
        pane.position.set(wx, 1.68, side * 0.896);
        pane.rotation.y = side > 0 ? 0 : Math.PI;
        const mul = new THREE.Mesh(mullionGeo, darkFrameMat);
        mul.position.set(wx, 1.68, side * 0.9);
        trainGroup.add(frame, pane, mul);
      });
    }

    // Final carriage: rear observation deck railing + glowing ruby red tail-lantern!
    if (c === 2) {
      const railRear = new THREE.Mesh(track(new THREE.BoxGeometry(0.08, 0.65, 1.62)), brassMat);
      railRear.position.set(cx - 2.38, 1.0, 0);
      const tailLamp = new THREE.Sprite(
        track(
          new THREE.SpriteMaterial({
            map: glowTex,
            color: 0xff4248,
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            opacity: 0.85,
          })
        )
      );
      tailLamp.position.set(cx - 2.52, 1.38, 0);
      tailLamp.scale.set(0.75, 0.75, 1);
      trainGroup.add(railRear, tailLamp);
    }
  }

  // Dramatic billowing silver-lit locomotive steam plume!
  const steamPuffs: { sprite: THREE.Sprite; offset: number; phase: number }[] = [];
  for (let s = 0; s < 14; s++) {
    const sp = new THREE.Sprite(
      track(
        new THREE.SpriteMaterial({
          map: smokeTex,
          transparent: true,
          depthWrite: false,
          opacity: 0.3,
          color: 0xb8d0f2,
        })
      )
    );
    trainGroup.add(sp);
    steamPuffs.push({ sprite: sp, offset: s * 0.85, phase: s / 14 });
  }

  group.add(trainGroup);
  return { group, trainGroup, wheels, couplingRods, steamPuffs };
}

/** Procedural 256x256 Roman-numeral illuminated Victorian clock face */
function createClockFaceTexture(
  track: <T extends { dispose: () => void }>(x: T) => T
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    const cx = 128;
    const cy = 128;
    const g = ctx.createRadialGradient(cx, cy, 12, cx, cy, 120);
    g.addColorStop(0, '#fff7dc');
    g.addColorStop(0.75, '#f2d99b');
    g.addColorStop(1, '#b8893c');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, 118, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#2a1d10';
    ctx.lineWidth = 8;
    ctx.stroke();

    // Inner minute track ring
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 98, 0, Math.PI * 2);
    ctx.stroke();

    // 12 Roman numerals
    const numerals = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
    ctx.fillStyle = '#1c1208';
    ctx.font = 'bold 22px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    numerals.forEach((n, i) => {
      const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
      ctx.fillText(n, cx + Math.cos(a) * 78, cy + Math.sin(a) * 78);
    });
  }
  const tex = track(new THREE.CanvasTexture(c));
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface VictorianPlazaHandle {
  group: THREE.Group;
  skaters: { root: THREE.Group; rx: number; rz: number; speed: number; phase: number }[];
  hourHand: THREE.Mesh;
  minuteHand: THREE.Mesh;
}

/** Studio-grade Victorian Ice-Skating Plaza, Gothic Clocktower w/ arched oak doors & pinnacles, articulated skaters & festive market stalls */
export function buildVictorianPlazaSet(
  stonePbr: PbrTextureSet,
  cobblePbr: PbrTextureSet,
  timberPbr: PbrTextureSet,
  glowTex: THREE.CanvasTexture,
  track: <T extends { dispose: () => void }>(x: T) => T
): VictorianPlazaHandle {
  const group = new THREE.Group();

  const cobbleMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x8ea2c2,
      map: cobblePbr.map,
      normalMap: cobblePbr.normalMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: cobblePbr.roughnessMap,
      roughness: 0.68,
      metalness: 0.14,
    })
  );
  const iceMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xaad4ff,
      roughness: 0.08,
      metalness: 0.56,
    })
  );
  const stoneMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x627391,
      map: stonePbr.map,
      normalMap: stonePbr.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.72,
      metalness: 0.12,
    })
  );
  const trimStoneMat = track(new THREE.MeshStandardMaterial({ color: 0x8494ad, roughness: 0.64 }));
  const oakMat = track(new THREE.MeshStandardMaterial({ color: 0x4b2c1a, map: timberPbr.map, roughness: 0.8 }));
  const ironMat = track(new THREE.MeshStandardMaterial({ color: 0x1a202c, roughness: 0.42, metalness: 0.82 }));
  const spireMat = track(new THREE.MeshStandardMaterial({ color: 0x1d4a4f, roughness: 0.42, metalness: 0.45 }));
  const goldMat = track(new THREE.MeshStandardMaterial({ color: 0xd9a84a, roughness: 0.28, metalness: 0.85 }));
  const redMat = track(new THREE.MeshStandardMaterial({ color: 0x8f1a24, roughness: 0.7 }));
  const creamMat = track(new THREE.MeshStandardMaterial({ color: 0xf1e7d2, roughness: 0.76 }));
  const pineMat = track(new THREE.MeshStandardMaterial({ color: 0x113622, roughness: 0.86 }));
  const snowMat = track(new THREE.MeshStandardMaterial({ color: 0xb0cae8, roughness: 0.74 }));

  // Crisp granite cobblestone square floor + glossy oval frozen ice-skating rink
  const floor = new THREE.Mesh(track(new THREE.PlaneGeometry(54, 48)).rotateX(-Math.PI / 2), cobbleMat);
  floor.position.set(0, -0.1, -9);
  const rink = new THREE.Mesh(track(new THREE.CylinderGeometry(6.8, 6.8, 0.08, 48)), iceMat);
  rink.scale.set(1.22, 1, 0.72);
  rink.position.set(0, -0.06, -7.8);
  const curb = new THREE.Mesh(track(new THREE.TorusGeometry(6.88, 0.22, 8, 48)).rotateX(Math.PI / 2), trimStoneMat);
  curb.scale.set(1.22, 0.72, 1);
  curb.position.set(0, 0.14, -7.8);
  const curbGold = new THREE.Mesh(track(new THREE.TorusGeometry(6.88, 0.055, 6, 48)).rotateX(Math.PI / 2), goldMat);
  curbGold.scale.set(1.22, 0.72, 1);
  curbGold.position.set(0, 0.36, -7.8);
  group.add(floor, rink, curb, curbGold);

  // 8 ornate Victorian wrought-iron rink lamppost bollards with warm caged globes + festoon lights overhead
  const lampTops: THREE.Vector3[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.28;
    const lx = Math.cos(a) * 6.9 * 1.22;
    const lz = -7.8 + Math.sin(a) * 6.9 * 0.72;
    const base = new THREE.Mesh(track(new THREE.CylinderGeometry(0.14, 0.2, 0.45, 8)), ironMat);
    base.position.set(lx, 0.22, lz);
    const post = new THREE.Mesh(track(new THREE.CylinderGeometry(0.055, 0.085, 2.25, 8)), ironMat);
    post.position.set(lx, 1.5, lz);
    const collar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.12, 0.08, 0.12, 8)), goldMat);
    collar.position.set(lx, 2.62, lz);
    const orb = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.17, 10, 8)),
      track(new THREE.MeshBasicMaterial({ color: 0xffe4a0 }))
    );
    orb.position.set(lx, 2.8, lz);
    const cap = new THREE.Mesh(track(new THREE.ConeGeometry(0.22, 0.18, 6)), ironMat);
    cap.position.set(lx, 2.98, lz);
    const halo = new THREE.Sprite(
      track(new THREE.SpriteMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.5 }))
    );
    halo.position.set(lx, 2.8, lz);
    halo.scale.set(1.35, 1.35, 1);
    group.add(base, post, collar, orb, cap, halo);
    lampTops.push(new THREE.Vector3(lx, 2.62, lz));
  }
  // Overhead warm string-light festoons connecting rink lampposts
  const bulbGeo = track(new THREE.SphereGeometry(0.055, 6, 6));
  const bulbMat = track(new THREE.MeshBasicMaterial({ color: 0xffd982 }));
  for (let i = 0; i < lampTops.length; i++) {
    const a = lampTops[i];
    const b = lampTops[(i + 1) % lampTops.length];
    const mid = a.clone().lerp(b, 0.5);
    mid.y -= 0.42;
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
    for (let k = 1; k < 6; k++) {
      const pt = curve.getPoint(k / 6);
      const bulb = new THREE.Mesh(bulbGeo, bulbMat);
      bulb.position.copy(pt);
      group.add(bulb);
    }
  }

  // Monumental Gothic Victorian Clocktower (stepped plinth, corner buttresses, arched oak double doors, belfry louvers, 4 corner pinnacles & copper spire!)
  const clockTex = createClockFaceTexture(track);
  const tZ = -18.5;
  const plinth = new THREE.Mesh(track(new THREE.BoxGeometry(5.6, 0.65, 5.2)), trimStoneMat);
  plinth.position.set(0, 0.25, tZ);
  const towerBase = new THREE.Mesh(track(new THREE.BoxGeometry(4.9, 3.6, 4.4)), stoneMat);
  towerBase.position.set(0, 2.25, tZ);
  const baseCornice = new THREE.Mesh(track(new THREE.BoxGeometry(5.25, 0.28, 4.75)), trimStoneMat);
  baseCornice.position.set(0, 4.15, tZ);
  const towerShaft = new THREE.Mesh(track(new THREE.BoxGeometry(3.95, 6.4, 3.7)), stoneMat);
  towerShaft.position.set(0, 7.45, tZ);
  const belfryCornice = new THREE.Mesh(track(new THREE.BoxGeometry(4.55, 0.36, 4.3)), goldMat);
  belfryCornice.position.set(0, 10.75, tZ);
  const spire = new THREE.Mesh(track(new THREE.ConeGeometry(2.65, 5.4, 4)), spireMat);
  spire.rotation.y = Math.PI / 4;
  spire.position.set(0, 13.55, tZ);
  const finial = new THREE.Mesh(track(new THREE.SphereGeometry(0.26, 10, 8)), goldMat);
  finial.position.set(0, 16.35, tZ);
  group.add(plinth, towerBase, baseCornice, towerShaft, belfryCornice, spire, finial);

  // 4 carved stone corner buttresses & pinnacle turret spires
  [
    [-2.1, -1.9],
    [2.1, -1.9],
    [-2.1, 1.9],
    [2.1, 1.9],
  ].forEach(([bx, bz]) => {
    const buttress = new THREE.Mesh(track(new THREE.BoxGeometry(0.65, 10.8, 0.65)), trimStoneMat);
    buttress.position.set(bx, 5.45, tZ + bz);
    const turret = new THREE.Mesh(track(new THREE.ConeGeometry(0.46, 1.65, 4)), spireMat);
    turret.rotation.y = Math.PI / 4;
    turret.position.set(bx, 11.7, tZ + bz);
    group.add(buttress, turret);
  });

  // Recessed arched oak double doors with wrought-iron straps & warm stained-glass transom (NO flat white box!)
  const doorFrame = new THREE.Mesh(track(new THREE.BoxGeometry(2.15, 2.75, 0.32)), trimStoneMat);
  doorFrame.position.set(0, 1.85, tZ + 2.2);
  const doorOak = new THREE.Mesh(track(new THREE.BoxGeometry(1.65, 2.35, 0.24)), oakMat);
  doorOak.position.set(0, 1.68, tZ + 2.26);
  const doorSplit = new THREE.Mesh(track(new THREE.BoxGeometry(0.06, 2.36, 0.28)), ironMat);
  doorSplit.position.set(0, 1.68, tZ + 2.27);
  const transomArch = new THREE.Mesh(
    track(new THREE.CircleGeometry(0.82, 18, 0, Math.PI)),
    track(new THREE.MeshBasicMaterial({ color: 0xffd584 }))
  );
  transomArch.position.set(0, 2.86, tZ + 2.37);
  const archTrim = new THREE.Mesh(track(new THREE.TorusGeometry(0.86, 0.14, 8, 22, Math.PI)), trimStoneMat);
  archTrim.position.set(0, 2.86, tZ + 2.36);
  group.add(doorFrame, doorOak, doorSplit, transomArch, archTrim);

  // Illuminated Roman-numeral clock surround with ornate gilded bezel
  const clockRim = new THREE.Mesh(track(new THREE.TorusGeometry(1.22, 0.14, 10, 32)), goldMat);
  clockRim.position.set(0, 8.2, tZ + 1.9);
  const clockFace = new THREE.Mesh(
    track(new THREE.CircleGeometry(1.18, 32)),
    track(new THREE.MeshBasicMaterial({ map: clockTex }))
  );
  clockFace.position.set(0, 8.2, tZ + 1.89);
  const handMat = track(new THREE.MeshBasicMaterial({ color: 0x181008 }));
  const hourGeo = track(new THREE.BoxGeometry(0.085, 0.58, 0.04));
  hourGeo.translate(0, 0.24, 0);
  const hourHand = new THREE.Mesh(hourGeo, handMat);
  hourHand.position.set(0, 8.2, tZ + 1.94);
  const minGeo = track(new THREE.BoxGeometry(0.055, 0.84, 0.04));
  minGeo.translate(0, 0.36, 0);
  const minuteHand = new THREE.Mesh(minGeo, handMat);
  minuteHand.position.set(0, 8.2, tZ + 1.96);
  group.add(clockRim, clockFace, hourHand, minuteHand);

  //Twin glowing gothic arched lancet windows below the clock
  [-0.95, 0.95].forEach((wx) => {
    const wPane = new THREE.Mesh(
      track(new THREE.PlaneGeometry(0.56, 1.35)),
      track(new THREE.MeshBasicMaterial({ color: 0xffd27a }))
    );
    wPane.position.set(wx, 5.55, tZ + 1.88);
    const wFrame = new THREE.Mesh(track(new THREE.BoxGeometry(0.72, 1.5, 0.12)), trimStoneMat);
    wFrame.position.set(wx, 5.55, tZ + 1.84);
    group.add(wFrame, wPane);
  });

  // Richly stocked twin Christmas Market Stalls flanking the skating rink
  [-10.4, 10.4].forEach((sx, idx) => {
    const stall = new THREE.Group();
    stall.position.set(sx, -0.1, -10.8);
    stall.rotation.y = idx === 0 ? 0.52 : -0.52;
    const base = new THREE.Mesh(track(new THREE.BoxGeometry(3.6, 1.12, 1.85)), oakMat);
    base.position.y = 0.56;
    const counter = new THREE.Mesh(track(new THREE.BoxGeometry(3.8, 0.12, 2.05)), trimStoneMat);
    counter.position.y = 1.14;
    const back = new THREE.Mesh(track(new THREE.BoxGeometry(3.6, 2.85, 0.18)), oakMat);
    back.position.set(0, 1.42, -0.84);
    [-1.7, 1.7].forEach((px) => {
      const post = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 2.95, 0.14)), oakMat);
      post.position.set(px, 1.48, 0.84);
      stall.add(post);
    });
    for (let k = 0; k < 6; k++) {
      const slat = new THREE.Mesh(track(new THREE.BoxGeometry(0.62, 0.12, 2.45)), k % 2 === 0 ? redMat : creamMat);
      slat.position.set(-1.55 + k * 0.62, 2.94, 0.06);
      slat.rotation.x = 0.24;
      stall.add(slat);
    }
    const snowCap = new THREE.Mesh(track(new THREE.BoxGeometry(3.75, 0.1, 2.2)), snowMat);
    snowCap.position.set(0, 3.04, 0.04);
    snowCap.rotation.x = 0.24;
    const wreath = new THREE.Mesh(track(new THREE.TorusGeometry(0.32, 0.08, 6, 14)), pineMat);
    wreath.position.set(0, 2.15, -0.68);
    // Display wooden toy crates & cider barrels on the stall counter
    const barrel = new THREE.Mesh(track(new THREE.CylinderGeometry(0.28, 0.3, 0.68, 10)), oakMat);
    barrel.position.set(-1.05, 1.52, 0.35);
    const gift1 = new THREE.Mesh(track(new THREE.BoxGeometry(0.45, 0.38, 0.42)), redMat);
    gift1.position.set(0.6, 1.38, 0.28);
    const gift2 = new THREE.Mesh(track(new THREE.BoxGeometry(0.38, 0.32, 0.36)), goldMat);
    gift2.position.set(1.15, 1.35, 0.3);
    const bulb = new THREE.Sprite(
      track(new THREE.SpriteMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.6 }))
    );
    bulb.position.set(0, 2.42, 0.65);
    bulb.scale.set(1.5, 1.5, 1);
    stall.add(base, counter, back, snowCap, wreath, barrel, gift1, gift2, bulb);
    group.add(stall);
  });

  // 4 articulated multi-part 3D Ice Skaters (winter coats, fur trims, boots, skates, swinging arms, scarves & pom-pom hats!)
  const skaters: { root: THREE.Group; rx: number; rz: number; speed: number; phase: number }[] = [];
  const skaterColors = [0x9e1f2c, 0x1e4c8a, 0x1f6b47, 0xc7892e];
  skaterColors.forEach((col, i) => {
    const sk = new THREE.Group();
    const coatM = track(new THREE.MeshStandardMaterial({ color: col, roughness: 0.66 }));
    const skirt = new THREE.Mesh(track(new THREE.ConeGeometry(0.33, 0.78, 14)), coatM);
    skirt.position.y = 0.72;
    const hemTrim = new THREE.Mesh(track(new THREE.TorusGeometry(0.33, 0.042, 6, 14)).rotateX(Math.PI / 2), creamMat);
    hemTrim.position.y = 0.34;
    const torso = new THREE.Mesh(track(new THREE.CylinderGeometry(0.14, 0.19, 0.52, 12)), coatM);
    torso.position.y = 1.18;
    // Two legs + boots + shiny steel ice-skate blades
    [-0.09, 0.09].forEach((lx, li) => {
      const leg = new THREE.Mesh(track(new THREE.CylinderGeometry(0.052, 0.046, 0.34, 8)), ironMat);
      leg.position.set(lx, 0.24, li === 0 ? 0.05 : -0.04);
      const blade = new THREE.Mesh(track(new THREE.BoxGeometry(0.025, 0.04, 0.26)), creamMat);
      blade.position.set(lx, 0.02, li === 0 ? 0.08 : -0.02);
      sk.add(leg, blade);
    });
    // Outstretched graceful skating arms with white fur cuffs & mittens
    [-1, 1].forEach((side) => {
      const arm = new THREE.Mesh(track(new THREE.CylinderGeometry(0.045, 0.038, 0.42, 8)), coatM);
      arm.position.set(side * 0.28, 1.24, 0.04);
      arm.rotation.z = side * 0.95;
      arm.rotation.x = side * -0.25;
      const mitten = new THREE.Mesh(track(new THREE.SphereGeometry(0.055, 8, 6)), redMat);
      mitten.position.set(side * 0.46, 1.12, 0.1);
      sk.add(arm, mitten);
    });
    const head = new THREE.Mesh(track(new THREE.SphereGeometry(0.14, 14, 12)), creamMat);
    head.position.y = 1.58;
    const hat = new THREE.Mesh(track(new THREE.SphereGeometry(0.15, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58)), coatM);
    hat.position.y = 1.63;
    const pom = new THREE.Mesh(track(new THREE.SphereGeometry(0.048, 8, 6)), creamMat);
    pom.position.set(0, 1.8, -0.03);
    const scarf = new THREE.Mesh(track(new THREE.TorusGeometry(0.13, 0.042, 6, 14)).rotateX(Math.PI / 2), creamMat);
    scarf.position.y = 1.43;
    const scarfTail = new THREE.Mesh(track(new THREE.BoxGeometry(0.08, 0.36, 0.03)), creamMat);
    scarfTail.position.set(0.05, 1.32, -0.18);
    scarfTail.rotation.x = 0.55;
    sk.add(skirt, hemTrim, torso, head, hat, pom, scarf, scarfTail);
    group.add(sk);
    skaters.push({
      root: sk,
      rx: 3.1 + (i % 2) * 1.9,
      rz: 1.9 + ((i + 1) % 2) * 1.35,
      speed: (i % 2 === 0 ? 1 : -1) * (0.48 + i * 0.07),
      phase: i * 1.57,
    });
  });

  return { group, skaters, hourHand, minuteHand };
}

export interface LanternHarborHandle {
  group: THREE.Group;
  beaconGroup: THREE.Group;
  rowboat: THREE.Group;
  skyLanterns: { mesh: THREE.Group; baseX: number; baseZ: number; speed: number; phase: number; drift: number }[];
  waterMat: THREE.ShaderMaterial;
}

/** Studio-grade Starlit Sky-Lantern Harbor: animated rippling fjord water, timber-planked pier, proper double-sided wooden rowboat w/ oars, detailed striped lighthouse & 48 hexagonal paper sky lanterns */
export function buildLanternHarborSet(
  stonePbr: PbrTextureSet,
  snowPbr: PbrTextureSet,
  glowTex: THREE.CanvasTexture,
  rayTex: THREE.CanvasTexture,
  track: <T extends { dispose: () => void }>(x: T) => T
): LanternHarborHandle {
  const group = new THREE.Group();

  // Animated rippling midnight fjord water reflecting golden lighthouse & sky lanterns!
  const waterMat = createAnimatedWaterMaterial(6.5, -16.0, 0xffbe5c, 0x3ad4c2, track);
  const sea = new THREE.Mesh(track(new THREE.PlaneGeometry(96, 68)).rotateX(-Math.PI / 2), waterMat);
  sea.position.set(0, -0.1, -16);
  group.add(sea);

  const stoneMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x5c6b84,
      map: stonePbr.map,
      normalMap: stonePbr.normalMap,
      roughness: 0.78,
    })
  );
  const snowMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x9bbbe0,
      map: snowPbr.map,
      normalMap: snowPbr.normalMap,
      roughness: 0.7,
    })
  );
  const woodMat = track(new THREE.MeshStandardMaterial({ color: 0x452817, roughness: 0.85 }));
  const darkWoodMat = track(new THREE.MeshStandardMaterial({ color: 0x26170d, roughness: 0.9 }));
  const redMat = track(new THREE.MeshStandardMaterial({ color: 0x9b1f28, roughness: 0.62 }));
  const creamMat = track(new THREE.MeshStandardMaterial({ color: 0xeae0cb, roughness: 0.68 }));
  const goldMat = track(new THREE.MeshStandardMaterial({ color: 0xe3b85b, roughness: 0.3, metalness: 0.82 }));
  const ironMat = track(new THREE.MeshStandardMaterial({ color: 0x1a202c, roughness: 0.44, metalness: 0.82 }));
  const pineMat = track(new THREE.MeshStandardMaterial({ color: 0x0f2f1e, roughness: 0.9 }));

  // Timber-planked harbor pier with visible individual planks, pilings, rope bollards, crates & pier lamp!
  const pierSub = new THREE.Mesh(track(new THREE.BoxGeometry(5.8, 0.55, 11.4)), stoneMat);
  pierSub.position.set(-2.6, -0.12, -2.5);
  group.add(pierSub);
  for (let p = 0; p < 18; p++) {
    const plank = new THREE.Mesh(
      track(new THREE.BoxGeometry(5.65, 0.14, 0.54)),
      p % 2 === 0 ? woodMat : darkWoodMat
    );
    plank.position.set(-2.6, 0.24, 2.8 - p * 0.62);
    group.add(plank);
  }
  [-5.15, -0.05].forEach((bx) => {
    [-6.6, -3.4, -0.2, 2.6].forEach((bz) => {
      const piling = new THREE.Mesh(track(new THREE.CylinderGeometry(0.18, 0.21, 1.55, 10)), darkWoodMat);
      piling.position.set(bx, 0.45, bz);
      const rope = new THREE.Mesh(track(new THREE.TorusGeometry(0.195, 0.032, 6, 12)).rotateX(Math.PI / 2), creamMat);
      rope.position.set(bx, 0.78, bz);
      const snowCap = new THREE.Mesh(track(new THREE.CylinderGeometry(0.19, 0.19, 0.09, 10)), snowMat);
      snowCap.position.set(bx, 1.24, bz);
      group.add(piling, rope, snowCap);
    });
  });
  // Wooden shipping crate + harbor lantern post on pier edge
  const crate = new THREE.Mesh(track(new THREE.BoxGeometry(0.95, 0.72, 0.85)), woodMat);
  crate.position.set(-4.2, 0.65, -4.4);
  const pPost = new THREE.Mesh(track(new THREE.CylinderGeometry(0.055, 0.08, 2.55, 8)), ironMat);
  pPost.position.set(-0.35, 1.48, -5.8);
  const pLamp = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.18, 0.14, 0.36, 6)),
    track(new THREE.MeshBasicMaterial({ color: 0xffe49e }))
  );
  pLamp.position.set(-0.35, 2.88, -5.8);
  const pHalo = new THREE.Sprite(
    track(new THREE.SpriteMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.6 }))
  );
  pHalo.position.set(-0.35, 2.88, -5.8);
  pHalo.scale.set(1.6, 1.6, 1);
  group.add(crate, pPost, pLamp, pHalo);

  // TRUE double-sided sculpted wooden clinker Rowboat (gunwales, 3 bench thwarts, oars & brass bow lantern!)
  const rowboat = new THREE.Group();
  rowboat.position.set(2.4, 0.14, -5.2);
  rowboat.rotation.y = 0.25;
  const hullMat = track(new THREE.MeshStandardMaterial({ color: 0x5c341d, roughness: 0.78, side: THREE.DoubleSide }));
  const hullGeo = track(
    new THREE.CylinderGeometry(0.95, 0.56, 3.65, 14, 1, true, 0, Math.PI)
  );
  hullGeo.rotateZ(Math.PI / 2);
  hullGeo.rotateY(Math.PI / 2);
  const hull = new THREE.Mesh(hullGeo, hullMat);
  hull.scale.set(1.0, 0.62, 1.0);
  hull.rotation.x = Math.PI;
  hull.position.y = 0.42;
  // Boat bottom floor + gunwale trim rails + 3 wooden bench seats + bow/stern posts + resting wooden oars!
  const boatFloor = new THREE.Mesh(track(new THREE.BoxGeometry(1.12, 0.08, 3.0)), darkWoodMat);
  boatFloor.position.y = -0.05;
  [-0.92, 0, 0.92].forEach((sz) => {
    const thwart = new THREE.Mesh(track(new THREE.BoxGeometry(1.75 - Math.abs(sz) * 0.35, 0.08, 0.34)), creamMat);
    thwart.position.set(0, 0.32, sz);
    rowboat.add(thwart);
  });
  const oar1 = new THREE.Mesh(track(new THREE.CylinderGeometry(0.03, 0.03, 2.35, 6)).rotateX(Math.PI / 2), goldMat);
  oar1.position.set(-0.42, 0.39, -0.2);
  oar1.rotation.y = 0.12;
  const oar2 = oar1.clone();
  oar2.position.x = 0.42;
  oar2.rotation.y = -0.12;
  const bowPost = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.08, 0.62, 8)), darkWoodMat);
  bowPost.position.set(0, 0.55, 1.8);
  const bowBulb = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.11, 8, 6)),
    track(new THREE.MeshBasicMaterial({ color: 0xffe49c }))
  );
  bowBulb.position.set(0, 0.9, 1.8);
  const bowLamp = new THREE.Sprite(
    track(new THREE.SpriteMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.68 }))
  );
  bowLamp.position.set(0, 0.9, 1.8);
  bowLamp.scale.set(1.1, 1.1, 1);
  rowboat.add(hull, boatFloor, oar1, oar2, bowPost, bowBulb, bowLamp);
  group.add(rowboat);

  // Sculpted snow-capped granite headland + flanking coastal evergreens
  const lhX = 9.2;
  const lhZ = -18.5;
  const rock = new THREE.Mesh(track(new THREE.DodecahedronGeometry(4.4, 1)), stoneMat);
  rock.scale.set(1.45, 0.55, 1.25);
  rock.position.set(lhX, 0.35, lhZ);
  const rockSnow = new THREE.Mesh(track(new THREE.SphereGeometry(4.0, 12, 8)), snowMat);
  rockSnow.scale.set(1.25, 0.32, 1.05);
  rockSnow.position.set(lhX, 1.5, lhZ);
  group.add(rock, rockSnow);
  [
    [lhX - 3.6, lhZ + 1.1, 0.8],
    [lhX + 3.4, lhZ + 1.2, 0.72],
  ].forEach(([tx, tz, sc], i) => {
    const pine = new THREE.Group();
    pine.position.set(tx, 1.2, tz);
    pine.scale.setScalar(sc);
    pine.add(new THREE.Mesh(buildSculptedEvergreenWhorl(1.2, 1.8, 1.2, 6, i, track), pineMat));
    pine.add(new THREE.Mesh(buildSculptedEvergreenWhorl(0.95, 1.4, 2.2, 6, i, track), snowMat));
    group.add(pine);
  });

  // Detailed red-and-cream Coastal Lighthouse (plinth, door, glowing spiral windows, iron gallery railing, Fresnel core & copper dome!)
  const plinth = new THREE.Mesh(track(new THREE.CylinderGeometry(1.9, 2.15, 0.9, 10)), stoneMat);
  plinth.position.set(lhX, 1.65, lhZ);
  const door = new THREE.Mesh(track(new THREE.BoxGeometry(0.75, 1.35, 0.3)), ironMat);
  door.position.set(lhX - 0.1, 2.55, lhZ + 1.62);
  group.add(plinth, door);
  for (let s = 0; s < 5; s++) {
    const rBot = 1.65 - s * 0.14;
    const rTop = rBot - 0.13;
    const band = new THREE.Mesh(track(new THREE.CylinderGeometry(rTop, rBot, 1.72, 18)), s % 2 === 0 ? creamMat : redMat);
    band.position.set(lhX, 2.85 + s * 1.66, lhZ);
    group.add(band);
    if (s >= 1) {
      const win = new THREE.Mesh(
        track(new THREE.PlaneGeometry(0.42, 0.62)),
        track(new THREE.MeshBasicMaterial({ color: 0xffd982 }))
      );
      const wa = s * 0.45 - 0.25;
      win.position.set(lhX + Math.sin(wa) * (rBot - 0.04), 2.9 + s * 1.66, lhZ + Math.cos(wa) * (rBot - 0.04));
      win.rotation.y = wa;
      group.add(win);
    }
  }
  const gallery = new THREE.Mesh(track(new THREE.CylinderGeometry(1.48, 1.28, 0.34, 18)), ironMat);
  gallery.position.set(lhX, 10.6, lhZ);
  const railRing = new THREE.Mesh(track(new THREE.TorusGeometry(1.44, 0.045, 6, 20)).rotateX(Math.PI / 2), goldMat);
  railRing.position.set(lhX, 11.12, lhZ);
  const cupola = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.9, 0.9, 1.22, 14)),
    track(new THREE.MeshBasicMaterial({ color: 0xffecb0 }))
  );
  cupola.position.set(lhX, 11.35, lhZ);
  const roof = new THREE.Mesh(track(new THREE.ConeGeometry(1.22, 1.32, 14)), redMat);
  roof.position.set(lhX, 12.6, lhZ);
  const spireTip = new THREE.Mesh(track(new THREE.CylinderGeometry(0.03, 0.05, 0.85, 6)), goldMat);
  spireTip.position.set(lhX, 13.5, lhZ);
  group.add(gallery, railRing, cupola, roof, spireTip);

  // Sweeping dual volumetric lighthouse beams
  const beaconGroup = new THREE.Group();
  beaconGroup.position.set(lhX, 11.35, lhZ);
  [-1, 1].forEach((dir) => {
    const beam = new THREE.Mesh(
      track(new THREE.PlaneGeometry(18.5, 3.4)),
      track(
        new THREE.MeshBasicMaterial({
          map: rayTex,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
          opacity: 0.22,
        })
      )
    );
    beam.position.set(dir * 9.25, 0, 0);
    beam.rotation.z = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    beaconGroup.add(beam);
  });
  group.add(beaconGroup);

  // 48 sculpted hexagonal glowing paper Sky Lanterns w/ bamboo bottom rims & glowing inner flames!
  const skyLanterns: { mesh: THREE.Group; baseX: number; baseZ: number; speed: number; phase: number; drift: number }[] = [];
  const lanternBodyGeo = track(new THREE.CylinderGeometry(0.24, 0.16, 0.48, 6));
  const lanternRimGeo = track(new THREE.TorusGeometry(0.165, 0.018, 5, 6)).rotateX(Math.PI / 2);
  const lanternBodyMat = track(new THREE.MeshBasicMaterial({ color: 0xffd076 }));
  const rand = mulberry32(990042);
  for (let i = 0; i < 48; i++) {
    const lg = new THREE.Group();
    const body = new THREE.Mesh(lanternBodyGeo, lanternBodyMat);
    const rim = new THREE.Mesh(lanternRimGeo, darkWoodMat);
    rim.position.y = -0.24;
    const halo = new THREE.Sprite(
      track(
        new THREE.SpriteMaterial({
          map: glowTex,
          color: i % 3 === 0 ? 0xffa64a : 0xffe094,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          opacity: 0.56,
        })
      )
    );
    halo.scale.set(1.22, 1.32, 1);
    lg.add(body, rim, halo);
    const bx = (rand() - 0.5) * 32;
    const bz = -6 - rand() * 22;
    group.add(lg);
    skyLanterns.push({
      mesh: lg,
      baseX: bx,
      baseZ: bz,
      speed: 0.055 + rand() * 0.05,
      phase: rand(),
      drift: (rand() - 0.5) * 2.2,
    });
  }

  return { group, beaconGroup, rowboat, skyLanterns, waterMat };
}

export interface ObservatoryOrreryHandle {
  group: THREE.Group;
  orreryGroup: THREE.Group;
  rings: THREE.Mesh[];
  planets: { pivot: THREE.Group; speed: number }[];
}

/** Studio-grade Brass Starlight Observatory: inlaid compass-rose floor, riveted geodesic dome, engraved Armillary Orrery w/ Saturn rings, articulated equatorial telescope & real leather-bound walnut library */
export function buildObservatoryOrrerySet(
  stonePbr: PbrTextureSet,
  timberPbr: PbrTextureSet,
  glowTex: THREE.CanvasTexture,
  track: <T extends { dispose: () => void }>(x: T) => T
): ObservatoryOrreryHandle {
  const group = new THREE.Group();

  const chartTex = createStarChartFloorTexture(track);
  const floorMat = track(
    new THREE.MeshStandardMaterial({
      map: chartTex,
      roughness: 0.34,
      metalness: 0.36,
    })
  );
  const wallStoneMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x3b4860,
      map: stonePbr.map,
      normalMap: stonePbr.normalMap,
      roughness: 0.78,
    })
  );
  const brassMat = track(new THREE.MeshStandardMaterial({ color: 0xdfb156, roughness: 0.24, metalness: 0.88 }));
  const walnutMat = track(new THREE.MeshStandardMaterial({ color: 0x3c2214, map: timberPbr.map, roughness: 0.78 }));
  const ironMat = track(new THREE.MeshStandardMaterial({ color: 0x1a2232, roughness: 0.42, metalness: 0.76 }));

  // Inlaid dark-marble & brushed-brass astronomical compass-rose floor (NO noisy circuit tiles!)
  const floor = new THREE.Mesh(track(new THREE.CylinderGeometry(11.6, 11.6, 0.22, 48)), floorMat);
  floor.position.set(0, -0.1, -9);
  const baseCurb = new THREE.Mesh(track(new THREE.TorusGeometry(11.35, 0.32, 8, 48)).rotateX(Math.PI / 2), brassMat);
  baseCurb.position.set(0, 0.16, -9);
  group.add(floor, baseCurb);

  // Low circular stone gallery wainscoting wall curving behind the observatory floor
  const wainscot = new THREE.Mesh(
    track(new THREE.CylinderGeometry(11.3, 11.3, 2.2, 36, 1, true, Math.PI * 0.55, Math.PI * 1.9)),
    wallStoneMat
  );
  wainscot.position.set(0, 1.0, -9);
  const wainscotCap = new THREE.Mesh(track(new THREE.TorusGeometry(11.3, 0.18, 6, 48)).rotateX(Math.PI / 2), walnutMat);
  wainscotCap.position.set(0, 2.1, -9);
  group.add(wainscot, wainscotCap);

  // Riveted steel geodesic dome ribs + horizontal structural ring trusses
  for (let i = 0; i < 6; i++) {
    const rib = new THREE.Mesh(track(new THREE.TorusGeometry(11.2, 0.2, 8, 36, Math.PI)), ironMat);
    rib.position.set(0, 0.1, -9);
    rib.rotation.y = (i / 6) * Math.PI;
    group.add(rib);
  }
  [4.8, 8.6].forEach((hy) => {
    const rr = Math.sqrt(Math.max(1, 11.2 * 11.2 - hy * hy));
    const ring = new THREE.Mesh(track(new THREE.TorusGeometry(rr, 0.1, 6, 42)).rotateX(Math.PI / 2), brassMat);
    ring.position.set(0, hy, -9);
    group.add(ring);
  });

  // Monumental suspended brass Clockwork Armillary Orrery w/ hanging chain, corona & ringed Saturn!
  const orreryGroup = new THREE.Group();
  orreryGroup.position.set(0, 6.2, -9.8);
  const mountChain = new THREE.Mesh(track(new THREE.CylinderGeometry(0.045, 0.045, 4.6, 8)), brassMat);
  mountChain.position.y = 3.9;
  const sun = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.62, 20, 16)),
    track(new THREE.MeshBasicMaterial({ color: 0xffe49c }))
  );
  const sunHalo = new THREE.Sprite(
    track(new THREE.SpriteMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.56 }))
  );
  sunHalo.scale.set(3.4, 3.4, 1);
  orreryGroup.add(mountChain, sun, sunHalo);

  const rings: THREE.Mesh[] = [];
  [2.05, 2.75, 3.45].forEach((rad, i) => {
    const r = new THREE.Mesh(track(new THREE.TorusGeometry(rad, 0.068, 10, 52)), brassMat);
    r.rotation.x = 0.6 + i * 0.48;
    r.rotation.y = i * 0.72;
    orreryGroup.add(r);
    rings.push(r);
  });

  const planets: { pivot: THREE.Group; speed: number }[] = [];
  const planetSpecs = [
    { dist: 1.45, sz: 0.18, col: 0x8cc2ff, speed: 0.9, hasRing: false },
    { dist: 2.15, sz: 0.25, col: 0xe6be72, speed: 0.58, hasRing: true }, // Ringed Saturn!
    { dist: 2.9, sz: 0.28, col: 0xd46b7e, speed: 0.36, hasRing: false },
    { dist: 3.55, sz: 0.22, col: 0x7fe0cb, speed: 0.24, hasRing: false },
  ];
  planetSpecs.forEach((ps, i) => {
    const pivot = new THREE.Group();
    pivot.rotation.x = 0.18 + (i % 2) * 0.14;
    // Physical brass orbital rod connecting planet cleanly to central sun hub
    const strut = new THREE.Mesh(track(new THREE.CylinderGeometry(0.022, 0.022, ps.dist, 6)).rotateZ(Math.PI / 2), brassMat);
    strut.position.x = ps.dist * 0.5;
    const pMesh = new THREE.Mesh(
      track(new THREE.SphereGeometry(ps.sz, 14, 12)),
      track(new THREE.MeshStandardMaterial({ color: ps.col, roughness: 0.3, metalness: 0.45 }))
    );
    pMesh.position.x = ps.dist;
    pivot.add(strut, pMesh);
    if (ps.hasRing) {
      const satRing = new THREE.Mesh(
        track(new THREE.RingGeometry(ps.sz * 1.45, ps.sz * 2.35, 24)).rotateX(Math.PI / 2.2),
        track(new THREE.MeshStandardMaterial({ color: 0xf2d99d, roughness: 0.4, side: THREE.DoubleSide }))
      );
      satRing.position.x = ps.dist;
      pivot.add(satRing);
    }
    orreryGroup.add(pivot);
    planets.push({ pivot, speed: ps.speed });
  });
  group.add(orreryGroup);

  // Articulated antique brass refractor Telescope (equatorial mount, counterweight, finder scope & oak tripod!)
  const teleGrp = new THREE.Group();
  teleGrp.position.set(-4.6, 0, -7.2);
  const ped = new THREE.Mesh(track(new THREE.CylinderGeometry(0.95, 1.25, 0.48, 12)), walnutMat);
  ped.position.y = 0.24;
  const pedRing = new THREE.Mesh(track(new THREE.TorusGeometry(1.05, 0.07, 8, 24)).rotateX(Math.PI / 2), brassMat);
  pedRing.position.y = 0.5;
  const pillar = new THREE.Mesh(track(new THREE.CylinderGeometry(0.18, 0.26, 2.0, 12)), ironMat);
  pillar.position.y = 1.42;
  const yoke = new THREE.Group();
  yoke.position.set(0, 2.52, 0);
  yoke.rotation.y = 0.4;
  const tube = new THREE.Mesh(track(new THREE.CylinderGeometry(0.26, 0.34, 3.6, 16)).rotateZ(-0.62), brassMat);
  const dewShield = new THREE.Mesh(track(new THREE.CylinderGeometry(0.38, 0.34, 0.65, 16)).rotateZ(-0.62), walnutMat);
  dewShield.position.set(1.05, 1.38, 0);
  const finder = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.08, 1.5, 10)).rotateZ(-0.62), brassMat);
  finder.position.set(0.15, 0.48, 0.24);
  const counterWt = new THREE.Mesh(track(new THREE.CylinderGeometry(0.22, 0.22, 0.32, 12)), ironMat);
  counterWt.position.set(-0.55, -0.45, -0.35);
  yoke.add(tube, dewShield, finder, counterWt);
  teleGrp.add(ped, pedRing, pillar, yoke);
  group.add(teleGrp);

  // Twin richly detailed curved walnut bookcases w/ crown molding, individual varied leather tomes & gold spine bands!
  const bookColors = [0x6d1f2a, 0x1e4068, 0x205232, 0x8f6626, 0x4b2142];
  [5.8, -7.6].forEach((bx, sideIdx) => {
    const shelf = new THREE.Group();
    shelf.position.set(bx, -0.1, sideIdx === 0 ? -9.5 : -13.2);
    shelf.rotation.y = sideIdx === 0 ? -0.58 : 0.46;
    const frame = new THREE.Mesh(track(new THREE.BoxGeometry(3.0, 4.6, 0.66)), walnutMat);
    frame.position.y = 2.3;
    const crown = new THREE.Mesh(track(new THREE.BoxGeometry(3.26, 0.24, 0.82)), brassMat);
    crown.position.y = 4.68;
    shelf.add(frame, crown);
    for (let row = 0; row < 4; row++) {
      const plank = new THREE.Mesh(track(new THREE.BoxGeometry(2.82, 0.08, 0.68)), walnutMat);
      plank.position.set(0, 0.56 + row * 0.96, 0.08);
      shelf.add(plank);
      for (let b = 0; b < 9; b++) {
        const bh = 0.54 + ((row * 3 + b * 7) % 5) * 0.055;
        const bk = new THREE.Mesh(
          track(new THREE.BoxGeometry(0.24, bh, 0.42)),
          track(new THREE.MeshStandardMaterial({ color: bookColors[(row + b) % bookColors.length], roughness: 0.72 }))
        );
        bk.position.set(-1.12 + b * 0.28, 0.6 + row * 0.96 + bh * 0.5, 0.2);
        if (b === 7 && row % 2 === 0) bk.rotation.z = 0.14;
        const spine = new THREE.Mesh(track(new THREE.BoxGeometry(0.25, 0.04, 0.43)), brassMat);
        spine.position.set(bk.position.x, bk.position.y + bh * 0.22, 0.2);
        shelf.add(bk, spine);
      }
    }
    group.add(shelf);
  });

  // Antique astronomer's desk & warm brass banker lamp on right foreground
  const desk = new THREE.Mesh(track(new THREE.BoxGeometry(2.4, 0.14, 1.25)), walnutMat);
  desk.position.set(4.6, 1.05, -6.4);
  const dLegGeo = track(new THREE.BoxGeometry(0.14, 1.08, 0.14));
  [
    [3.55, -5.9],
    [5.65, -5.9],
    [3.55, -6.9],
    [5.65, -6.9],
  ].forEach(([dx, dz]) => {
    const dl = new THREE.Mesh(dLegGeo, walnutMat);
    dl.position.set(dx, 0.52, dz);
    group.add(dl);
  });
  const bankerStem = new THREE.Mesh(track(new THREE.CylinderGeometry(0.04, 0.08, 0.48, 8)), brassMat);
  bankerStem.position.set(5.05, 1.32, -6.25);
  const bankerShade = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.18, 0.22, 0.18, 12)),
    track(new THREE.MeshBasicMaterial({ color: 0xffe49c }))
  );
  bankerShade.position.set(5.05, 1.56, -6.25);
  const lampHalo = new THREE.Sprite(
    track(new THREE.SpriteMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.48 }))
  );
  lampHalo.position.set(5.05, 1.56, -6.25);
  lampHalo.scale.set(1.3, 1.3, 1);
  group.add(desk, bankerStem, bankerShade, lampHalo);

  return { group, orreryGroup, rings, planets };
}

export interface CastleCourtyardHandle {
  group: THREE.Group;
  brazierFlames: { sprite: THREE.Sprite; baseY: number; phase: number }[];
}

/** Brand-new setpiece: Royal Snow-Covered Alpine Castle Courtyard with twin turret spires, crenellated gatehouse, grand staircase, flaming braziers & spruce avenue */
export function buildCastleCourtyardSet(
  stonePbr: PbrTextureSet,
  snowPbr: PbrTextureSet,
  glowTex: THREE.CanvasTexture,
  track: <T extends { dispose: () => void }>(x: T) => T
): CastleCourtyardHandle {
  const group = new THREE.Group();

  const stoneMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x627391,
      map: stonePbr.map,
      normalMap: stonePbr.normalMap,
      roughness: 0.68,
      metalness: 0.12,
    })
  );
  const snowMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x9cbbe0,
      map: snowPbr.map,
      normalMap: snowPbr.normalMap,
      roughness: 0.7,
    })
  );
  const slateMat = track(new THREE.MeshStandardMaterial({ color: 0x1b2f52, roughness: 0.45, metalness: 0.36 }));
  const goldMat = track(new THREE.MeshStandardMaterial({ color: 0xe3b85b, roughness: 0.28, metalness: 0.85 }));
  const ironMat = track(new THREE.MeshStandardMaterial({ color: 0x1a1d26, roughness: 0.55, metalness: 0.78 }));
  const pineMat = track(new THREE.MeshStandardMaterial({ color: 0x103320, roughness: 0.88 }));
  const winGlowMat = track(new THREE.MeshBasicMaterial({ color: 0xffd98a }));

  // Snow-dusted grand cobblestone courtyard plane
  const floor = new THREE.Mesh(track(new THREE.PlaneGeometry(58, 48)).rotateX(-Math.PI / 2), snowMat);
  floor.position.set(0, -0.1, -12);
  const walkway = new THREE.Mesh(track(new THREE.BoxGeometry(5.8, 0.08, 22)), stoneMat);
  walkway.position.set(0, -0.06, -9);
  group.add(floor, walkway);

  // Sweeping stepped grand staircase rising toward the castle gatehouse
  for (let s = 0; s < 5; s++) {
    const step = new THREE.Mesh(track(new THREE.BoxGeometry(7.2 + (4 - s) * 0.4, 0.28, 1.3)), stoneMat);
    step.position.set(0, 0.05 + s * 0.26, -13.0 - s * 1.15);
    group.add(step);
  }

  // Monumental central fairy-tale Alpine Castle keep + gatehouse arch + twin conical turret towers
  const keep = new THREE.Mesh(track(new THREE.BoxGeometry(10.6, 8.2, 5.2)), stoneMat);
  keep.position.set(0, 5.1, -22.5);
  const gateGlow = new THREE.Mesh(track(new THREE.PlaneGeometry(3.2, 3.8)), winGlowMat);
  gateGlow.position.set(0, 3.1, -19.86);
  const gateArch = new THREE.Mesh(track(new THREE.TorusGeometry(1.6, 0.34, 8, 24, Math.PI)), goldMat);
  gateArch.position.set(0, 3.55, -19.8);
  group.add(keep, gateGlow, gateArch);

  // Glowing castle arched windows across keep upper wall
  [-3.4, -1.7, 0, 1.7, 3.4].forEach((wx) => {
    const w = new THREE.Mesh(track(new THREE.PlaneGeometry(0.95, 1.75)), winGlowMat);
    w.position.set(wx, 6.8, -19.86);
    group.add(w);
  });

  // Crenellated battlement merlons crowning keep roof
  for (let m = -4; m <= 4; m++) {
    const merlon = new THREE.Mesh(track(new THREE.BoxGeometry(0.75, 0.85, 0.55)), stoneMat);
    merlon.position.set(m * 1.18, 9.6, -20.1);
    group.add(merlon);
  }

  // Twin soaring flanking turret towers + tall central spire
  [
    { x: -6.2, r: 1.9, h: 11.4, roofH: 4.8 },
    { x: 6.2, r: 1.9, h: 11.4, roofH: 4.8 },
    { x: 0, r: 1.45, h: 13.8, roofH: 5.4, z: -23.5 },
  ].forEach((tw) => {
    const tz = tw.z ?? -21.6;
    const cyl = new THREE.Mesh(track(new THREE.CylinderGeometry(tw.r, tw.r * 1.08, tw.h, 16)), stoneMat);
    cyl.position.set(tw.x, tw.h * 0.5, tz);
    const cone = new THREE.Mesh(track(new THREE.ConeGeometry(tw.r * 1.24, tw.roofH, 16)), slateMat);
    cone.position.set(tw.x, tw.h + tw.roofH * 0.5 - 0.1, tz);
    const tip = new THREE.Mesh(track(new THREE.SphereGeometry(0.22, 8, 6)), goldMat);
    tip.position.set(tw.x, tw.h + tw.roofH, tz);
    const tWin = new THREE.Mesh(track(new THREE.PlaneGeometry(0.75, 1.4)), winGlowMat);
    tWin.position.set(tw.x, tw.h * 0.68, tz + tw.r + 0.04);
    group.add(cyl, cone, tip, tWin);
  });

  // 4 blazing wrought-iron courtyard fire braziers lining the grand approach
  const brazierFlames: { sprite: THREE.Sprite; baseY: number; phase: number }[] = [];
  [
    [-3.6, -6.2],
    [3.6, -6.2],
    [-4.2, -12.6],
    [4.2, -12.6],
  ].forEach(([bx, bz], i) => {
    const base = new THREE.Mesh(track(new THREE.CylinderGeometry(0.32, 0.48, 1.45, 8)), ironMat);
    base.position.set(bx, 0.68, bz);
    const bowl = new THREE.Mesh(track(new THREE.CylinderGeometry(0.68, 0.34, 0.48, 10)), goldMat);
    bowl.position.set(bx, 1.56, bz);
    const fl = new THREE.Sprite(
      track(
        new THREE.SpriteMaterial({
          map: glowTex,
          color: i % 2 === 0 ? 0xffa842 : 0xffdf82,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          opacity: 0.85,
        })
      )
    );
    fl.position.set(bx, 2.25, bz);
    fl.scale.set(1.35, 1.85, 1);
    group.add(base, bowl, fl);
    brazierFlames.push({ sprite: fl, baseY: 2.25, phase: i * 1.45 });
  });

  // Manicured snow-dusted evergreen spruce avenue flanking the courtyard
  [-7.8, 7.8].forEach((txBase, sideIdx) => {
    [-4.5, -9.2, -14.0].forEach((tz, ti) => {
      const pine = new THREE.Group();
      pine.position.set(txBase + (sideIdx === 0 ? -ti * 0.4 : ti * 0.4), -0.1, tz);
      pine.scale.setScalar(1.0 + ti * 0.14);
      [
        { r: 1.45, h: 2.0, y: 1.4 },
        { r: 1.05, h: 1.75, y: 2.55 },
        { r: 0.68, h: 1.4, y: 3.55 },
      ].forEach((w, wi) => {
        pine.add(new THREE.Mesh(buildSculptedEvergreenWhorl(w.r, w.h, w.y, 6, ti + wi, track), pineMat));
        pine.add(new THREE.Mesh(buildSculptedEvergreenWhorl(w.r * 0.74, w.h * 0.34, w.y + w.h * 0.34, 6, ti + wi, track), snowMat));
      });
      group.add(pine);
    });
  });

  return { group, brazierFlames };
}
