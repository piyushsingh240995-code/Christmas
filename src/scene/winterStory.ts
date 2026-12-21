import * as THREE from 'three';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface PtBuf {
  pos: number[];
  col: number[];
  size: number[];
}

function push(b: PtBuf, x: number, y: number, z: number, r: number, g: number, bl: number, sz: number) {
  b.pos.push(x, y, z);
  b.col.push(r, g, bl);
  b.size.push(sz);
}

function addSphere(
  b: PtBuf,
  rand: () => number,
  cx: number,
  cy: number,
  cz: number,
  rad: number,
  count: number,
  r: number,
  g: number,
  bl: number,
  sz: number,
  scaleY = 1
) {
  for (let i = 0; i < count; i++) {
    const u = rand() * Math.PI * 2;
    const v = Math.acos(2 * rand() - 1);
    const rr = rad * (0.82 + 0.18 * rand());
    push(
      b,
      cx + rr * Math.sin(v) * Math.cos(u),
      cy + rr * Math.cos(v) * scaleY,
      cz + rr * Math.sin(v) * Math.sin(u),
      r,
      g,
      bl,
      sz
    );
  }
}

function addCylinder(
  b: PtBuf,
  rand: () => number,
  cx: number,
  y0: number,
  y1: number,
  cz: number,
  r0: number,
  r1: number,
  count: number,
  r: number,
  g: number,
  bl: number,
  sz: number
) {
  for (let i = 0; i < count; i++) {
    const t = rand();
    const ang = rand() * Math.PI * 2;
    const rad = (r0 + (r1 - r0) * t) * (0.88 + 0.12 * rand());
    push(b, cx + Math.cos(ang) * rad, y0 + (y1 - y0) * t, cz + Math.sin(ang) * rad, r, g, bl, sz);
  }
}

function addBox(
  b: PtBuf,
  rand: () => number,
  cx: number,
  y0: number,
  cz: number,
  w: number,
  h: number,
  d: number,
  count: number,
  r: number,
  g: number,
  bl: number,
  sz: number
) {
  for (let i = 0; i < count; i++) {
    const face = Math.floor(rand() * 5);
    let x = cx + (rand() - 0.5) * w;
    let y = y0 + rand() * h;
    let z = cz + (rand() - 0.5) * d;
    if (face === 0) z = cz + d * 0.5;
    else if (face === 1) z = cz - d * 0.5;
    else if (face === 2) x = cx - w * 0.5;
    else if (face === 3) x = cx + w * 0.5;
    else y = y0 + h;
    push(b, x, y, z, r, g, bl, sz);
  }
}

function addLine(
  b: PtBuf,
  rand: () => number,
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  count: number,
  r: number,
  g: number,
  bl: number,
  sz: number,
  thick = 0.04
) {
  for (let i = 0; i < count; i++) {
    const t = rand();
    push(
      b,
      x0 + (x1 - x0) * t + (rand() - 0.5) * thick,
      y0 + (y1 - y0) * t + (rand() - 0.5) * thick,
      z0 + (z1 - z0) * t + (rand() - 0.5) * thick,
      r,
      g,
      bl,
      sz
    );
  }
}

function buildPointsObject(b: PtBuf, pixelRatio: number, additive = false): {
  points: THREE.Points;
  geo: THREE.BufferGeometry;
  mat: THREE.ShaderMaterial;
} {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
  geo.setAttribute('aColor', new THREE.Float32BufferAttribute(b.col, 3));
  geo.setAttribute('aSize', new THREE.Float32BufferAttribute(b.size, 1));

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: {
      uOpacity: { value: 0 },
      uPixelRatio: { value: pixelRatio },
      uPulse: { value: 0 },
    },
    vertexShader: `
      attribute vec3 aColor;
      attribute float aSize;
      uniform float uPixelRatio;
      uniform float uPulse;
      varying vec3 vColor;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        vColor = aColor * (1.0 + uPulse * 0.22);
        gl_PointSize = clamp(aSize * uPixelRatio * (108.0 / max(4.0, -mv.z)), 1.2, 6.2);
      }
    `,
    fragmentShader: `
      uniform float uOpacity;
      varying vec3 vColor;
      void main() {
        if (uOpacity <= 0.004) discard;
        vec2 c = gl_PointCoord - vec2(0.5);
        float d2 = dot(c, c);
        if (d2 > 0.25) discard;
        float edge = smoothstep(0.25, 0.05, d2);
        gl_FragColor = vec4(vColor, edge * uOpacity);
      }
    `,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  return { points, geo, mat };
}

function buildBell(rand: () => number, pixelRatio: number) {
  const b: PtBuf = { pos: [], col: [], size: [] };
  // Pivot is at (0, 0, 0) — bell hangs down to y = -2.2
  // Crown / yoke cap
  addSphere(b, rand, 0, -0.1, 0, 0.28, 70, 0.96, 0.78, 0.38, 1.5, 0.7);
  // Sculpted flared brass bell body
  for (let i = 0; i < 620; i++) {
    const t = rand(); // 0 top, 1 rim
    const ang = rand() * Math.PI * 2;
    const rad = 0.28 + Math.pow(t, 1.45) * 0.92 + (t > 0.88 ? (t - 0.88) * 1.4 : 0);
    const y = -0.25 - t * 1.7;
    const sheen = 0.82 + 0.18 * Math.sin(t * Math.PI);
    push(b, Math.cos(ang) * rad, y, Math.sin(ang) * rad, 0.98 * sheen, 0.78 * sheen, 0.36 * sheen, 1.55);
  }
  // Ornate bottom rim highlight ring
  for (let i = 0; i < 160; i++) {
    const ang = (i / 160) * Math.PI * 2;
    push(b, Math.cos(ang) * 1.24, -1.96, Math.sin(ang) * 1.24, 1.0, 0.9, 0.62, 1.75);
  }
  // Clapper sphere hanging inside
  addSphere(b, rand, 0, -2.08, 0, 0.2, 60, 1.0, 0.92, 0.7, 1.7);
  return buildPointsObject(b, pixelRatio, false);
}

function buildCaroler(
  rand: () => number,
  x: number,
  z: number,
  coatCol: [number, number, number],
  hasLantern: boolean,
  heightScale = 1
): { group: THREE.Group; mat: THREE.ShaderMaterial; geo: THREE.BufferGeometry; lantern?: THREE.Points } {
  const b: PtBuf = { pos: [], col: [], size: [] };
  const s = heightScale;
  // Flared winter cloak
  addCylinder(b, rand, 0, 0, 1.45 * s, 0, 0.56 * s, 0.24 * s, 420, coatCol[0], coatCol[1], coatCol[2], 1.55);
  // Warm wool scarf wrap around neck
  addSphere(b, rand, 0, 1.48 * s, 0, 0.25 * s, 70, 0.96, 0.84, 0.56, 1.45, 0.48);
  // Head
  addSphere(b, rand, 0, 1.78 * s, 0, 0.23 * s, 120, 0.94, 0.86, 0.76, 1.45);
  // Winter hat / hood brim
  addCylinder(b, rand, 0, 1.88 * s, 2.15 * s, 0, 0.28 * s, 0.1 * s, 95, coatCol[0] * 0.82, coatCol[1] * 0.82, coatCol[2] * 0.9, 1.4);
  addSphere(b, rand, 0, 2.2 * s, 0, 0.09 * s, 25, 0.98, 0.94, 0.86, 1.5);
  // Arms holding lantern or songbook
  addLine(b, rand, -0.26 * s, 1.25 * s, 0.04, -0.44 * s, 0.98 * s, 0.32 * s, 50, coatCol[0], coatCol[1], coatCol[2], 1.35);
  addLine(b, rand, 0.26 * s, 1.25 * s, 0.04, 0.46 * s, 0.98 * s, 0.32 * s, 50, coatCol[0], coatCol[1], coatCol[2], 1.35);

  // Open songbook or glowing lantern
  if (hasLantern) {
    addBox(b, rand, 0.48 * s, 0.7 * s, 0.42 * s, 0.26 * s, 0.34 * s, 0.26 * s, 75, 1.0, 0.82, 0.38, 1.75);
  } else {
    addBox(b, rand, 0, 0.92 * s, 0.38 * s, 0.48 * s, 0.28 * s, 0.06 * s, 60, 0.96, 0.91, 0.78, 1.35);
  }

  const built = buildPointsObject(b, Math.min(window.devicePixelRatio || 1, 1.5), false);
  const group = new THREE.Group();
  group.position.set(x, -2.15, z);
  group.add(built.points);
  return { group, mat: built.mat, geo: built.geo };
}

function buildSnowman(rand: () => number, pixelRatio: number) {
  const b: PtBuf = { pos: [], col: [], size: [] };
  // 3 stacked snowballs
  addSphere(b, rand, 0, 0.58, 0, 0.64, 340, 0.88, 0.93, 0.99, 1.6);
  addSphere(b, rand, 0, 1.48, 0, 0.48, 250, 0.9, 0.95, 1.0, 1.55);
  addSphere(b, rand, 0, 2.18, 0, 0.33, 180, 0.92, 0.96, 1.0, 1.5);
  // Crimson-gold scarf + hanging tail
  addCylinder(b, rand, 0, 1.84, 1.98, 0, 0.36, 0.36, 75, 0.92, 0.2, 0.24, 1.55);
  addLine(b, rand, 0.26, 1.86, 0.22, 0.38, 1.36, 0.34, 45, 0.92, 0.2, 0.24, 1.5, 0.06);
  // Carrot nose
  addLine(b, rand, 0, 2.18, 0.3, 0, 2.15, 0.66, 30, 0.98, 0.5, 0.14, 1.65, 0.04);
  // Top hat
  addCylinder(b, rand, 0, 2.45, 2.5, 0, 0.46, 0.46, 55, 0.18, 0.2, 0.26, 1.5);
  addCylinder(b, rand, 0, 2.5, 2.98, 0, 0.28, 0.3, 85, 0.2, 0.22, 0.28, 1.5);
  addCylinder(b, rand, 0, 2.52, 2.6, 0, 0.295, 0.295, 30, 0.92, 0.2, 0.22, 1.5);
  // Coal buttons
  addSphere(b, rand, 0, 1.58, 0.46, 0.06, 16, 0.2, 0.24, 0.3, 1.65);
  addSphere(b, rand, 0, 1.34, 0.47, 0.06, 16, 0.2, 0.24, 0.3, 1.65);
  // Twig arms (right arm lifted waving!)
  addLine(b, rand, -0.44, 1.52, 0, -1.08, 1.24, 0.1, 45, 0.58, 0.42, 0.26, 1.45, 0.04);
  addLine(b, rand, 0.44, 1.52, 0, 1.05, 2.08, 0.15, 45, 0.58, 0.42, 0.26, 1.45, 0.04);
  return buildPointsObject(b, pixelRatio, false);
}

function buildSleighAndReindeer(rand: () => number, pixelRatio: number) {
  const b: PtBuf = { pos: [], col: [], size: [] };
  // Curved golden sleigh runners
  for (let i = 0; i < 120; i++) {
    const t = i / 119;
    const x = -2.2 + t * 2.5;
    const curl = t > 0.78 ? Math.pow((t - 0.78) / 0.22, 2) * 0.55 : 0;
    push(b, x, -0.45 + curl, -0.35, 0.98, 0.8, 0.38, 1.65);
    push(b, x, -0.45 + curl, 0.35, 0.98, 0.8, 0.38, 1.65);
  }
  // Crimson sleigh body
  addBox(b, rand, -1.15, -0.25, 0, 1.95, 0.75, 0.85, 340, 0.88, 0.18, 0.22, 1.55);
  addBox(b, rand, -1.9, 0.2, 0, 0.55, 0.72, 0.85, 110, 0.95, 0.76, 0.34, 1.5);
  // Santa silhouette inside sleigh
  addSphere(b, rand, -1.25, 0.72, 0, 0.32, 110, 0.9, 0.16, 0.2, 1.6);
  addSphere(b, rand, -1.2, 1.15, 0, 0.2, 75, 0.98, 0.9, 0.82, 1.5);
  addLine(b, rand, -1.2, 1.32, 0, -1.58, 1.48, 0, 35, 0.92, 0.18, 0.2, 1.5, 0.08);
  // Toy sack behind Santa
  addSphere(b, rand, -1.78, 0.75, 0, 0.36, 95, 0.68, 0.5, 0.28, 1.5);

  // 3 leaping reindeer in formation + golden reins
  const deerOffsets = [
    { x: 1.9, y: 0.25, z: -0.22, redNose: false },
    { x: 3.6, y: 0.55, z: 0.18, redNose: false },
    { x: 5.3, y: 0.82, z: 0.0, redNose: true },
  ];
  deerOffsets.forEach((d, idx) => {
    // Reins
    const prevX = idx === 0 ? -0.2 : deerOffsets[idx - 1].x;
    const prevY = idx === 0 ? 0.35 : deerOffsets[idx - 1].y + 0.12;
    addLine(b, rand, prevX, prevY, 0, d.x - 0.35, d.y + 0.12, d.z, 35, 0.96, 0.82, 0.45, 1.1, 0.02);
    // Body
    addSphere(b, rand, d.x, d.y, d.z, 0.36, 110, 0.84, 0.68, 0.46, 1.55, 0.62);
    // Neck + head
    addLine(b, rand, d.x + 0.28, d.y + 0.12, d.z, d.x + 0.62, d.y + 0.56, d.z, 40, 0.86, 0.7, 0.48, 1.45, 0.14);
    addSphere(b, rand, d.x + 0.7, d.y + 0.6, d.z, 0.18, 45, 0.88, 0.72, 0.5, 1.45, 0.72);
    // Graceful antlers
    addLine(b, rand, d.x + 0.64, d.y + 0.74, d.z, d.x + 0.44, d.y + 1.15, d.z - 0.16, 28, 0.98, 0.88, 0.64, 1.25, 0.03);
    addLine(b, rand, d.x + 0.64, d.y + 0.74, d.z, d.x + 0.44, d.y + 1.15, d.z + 0.16, 28, 0.98, 0.88, 0.64, 1.25, 0.03);
    // Galloping legs
    addLine(b, rand, d.x + 0.24, d.y - 0.12, d.z, d.x + 0.65, d.y - 0.48, d.z, 24, 0.78, 0.62, 0.42, 1.3, 0.05);
    addLine(b, rand, d.x - 0.26, d.y - 0.12, d.z, d.x - 0.68, d.y - 0.46, d.z, 24, 0.78, 0.62, 0.42, 1.3, 0.05);
    // Rudolph glowing red nose!
    if (d.redNose) {
      addSphere(b, rand, d.x + 0.92, d.y + 0.58, d.z, 0.11, 40, 1.0, 0.2, 0.22, 2.2);
    }
  });
  return buildPointsObject(b, pixelRatio, false);
}

function buildVillageAndProps(rand: () => number, pixelRatio: number) {
  const b: PtBuf = { pos: [], col: [], size: [] };
  const cottages = [
    { x: -11.5, z: -13.5, w: 3.1, h: 1.95, d: 2.4 },
    { x: -8.2, z: -15.5, w: 2.4, h: 1.6, d: 2.0 },
    { x: 8.6, z: -14.8, w: 2.7, h: 1.8, d: 2.2 },
    { x: 12.2, z: -13.2, w: 3.2, h: 2.1, d: 2.5 },
  ];
  cottages.forEach((c) => {
    const baseY = -2.2;
    // Cozy warm dark-timber walls
    addBox(b, rand, c.x, baseY, c.z, c.w, c.h, c.d, 260, 0.26, 0.3, 0.4, 1.5);
    // Snow-blanketed pitched roof
    for (let i = 0; i < 240; i++) {
      const side = rand() < 0.5 ? -1 : 1;
      const t = rand(); // 0 ridge, 1 eaves
      const px = c.x + (rand() - 0.5) * (c.w + 0.35);
      const pz = c.z + side * t * (c.d * 0.62);
      const py = baseY + c.h + (1 - t) * (c.h * 0.56);
      push(b, px, py, pz, 0.84, 0.9, 0.98, 1.55);
    }
    // Glowing golden warm windows on front face
    [-c.w * 0.24, c.w * 0.24].forEach((wx) => {
      addBox(b, rand, c.x + wx, baseY + c.h * 0.34, c.z + c.d * 0.52, 0.56, 0.56, 0.04, 48, 1.0, 0.8, 0.36, 1.9);
    });
    // Tiny chimney
    addBox(b, rand, c.x + c.w * 0.28, baseY + c.h + 0.45, c.z - 0.2, 0.38, 0.85, 0.38, 40, 0.45, 0.34, 0.32, 1.4);
  });

  // Mini decorated pine tree on the left meadow (x = -5.6, z = -8.2)
  const tx = -5.6;
  const tz = -8.2;
  for (let i = 0; i < 520; i++) {
    const h = 1 - Math.sqrt(rand());
    const rad = (1 - h) * 1.65 * (0.85 + 0.15 * rand());
    const ang = rand() * Math.PI * 2;
    const isLight = rand() < 0.11;
    push(
      b,
      tx + Math.cos(ang) * rad,
      -2.1 + h * 3.85,
      tz + Math.sin(ang) * rad,
      isLight ? 1.0 : 0.08,
      isLight ? 0.84 : 0.38 + h * 0.12,
      isLight ? 0.42 : 0.24 + h * 0.08,
      isLight ? 1.95 : 1.5
    );
  }
  addSphere(b, rand, tx, 1.85, tz, 0.16, 40, 1.0, 0.88, 0.52, 1.9);

  // Vintage streetlamp beside carolers (x = -3.8, z = -7.0)
  addCylinder(b, rand, -3.8, -2.15, 1.65, -7.0, 0.07, 0.05, 90, 0.42, 0.45, 0.52, 1.4);
  addSphere(b, rand, -3.8, 1.8, -7.0, 0.22, 90, 1.0, 0.84, 0.44, 2.2);

  return buildPointsObject(b, pixelRatio, false);
}

function buildMoon(rand: () => number, pixelRatio: number) {
  const b: PtBuf = { pos: [], col: [], size: [] };
  // Crisp luminous moon tucked high upper-left away from center lyrics
  addSphere(b, rand, -10.5, 10.6, -24.0, 1.75, 420, 0.94, 0.96, 1.0, 2.0);
  // Delicate thin silver ring halo
  for (let i = 0; i < 120; i++) {
    const a = (i / 120) * Math.PI * 2;
    push(b, -10.5 + Math.cos(a) * 2.55, 10.6 + Math.sin(a) * 2.55, -24.2, 0.72, 0.82, 0.96, 1.25);
  }
  return buildPointsObject(b, pixelRatio, true);
}

export interface WinterStoryController {
  root: THREE.Group;
  update: (
    songTime: number,
    elapsed: number,
    winterMix: number,
    outroMix: number,
    beatPulse: number,
    lyricText: string,
    sceneId: number
  ) => void;
  setPixelRatio: (pr: number) => void;
  dispose: () => void;
}

export function createWinterStory(pixelRatio: number): WinterStoryController {
  const rand = mulberry32(778899);
  const root = new THREE.Group();
  root.visible = false;

  const moon = buildMoon(rand, pixelRatio);
  root.add(moon.points);

  const village = buildVillageAndProps(rand, pixelRatio);
  root.add(village.points);

  // Twin swinging cathedral bells framing upper left & right sky
  const bellLeft = buildBell(rand, pixelRatio);
  const bellLeftPivot = new THREE.Group();
  bellLeftPivot.position.set(-10.4, 8.8, -8.5);
  bellLeftPivot.add(bellLeft.points);
  root.add(bellLeftPivot);

  const bellRight = buildBell(rand, pixelRatio);
  const bellRightPivot = new THREE.Group();
  bellRightPivot.position.set(10.4, 8.8, -8.5);
  bellRightPivot.add(bellRight.points);
  root.add(bellRightPivot);

  // Three singing choir carolers centered peacefully beneath the floating 3D lyrics
  const caroler1 = buildCaroler(rand, -1.9, -7.8, [0.78, 0.2, 0.26], false, 0.94);
  const caroler2 = buildCaroler(rand, 0.0, -7.2, [0.22, 0.42, 0.68], true, 1.02);
  const caroler3 = buildCaroler(rand, 1.9, -7.8, [0.68, 0.52, 0.22], true, 0.92);
  root.add(caroler1.group, caroler2.group, caroler3.group);

  // Jolly waving snowman on the right meadow
  const snowman = buildSnowman(rand, pixelRatio);
  const snowmanGroup = new THREE.Group();
  snowmanGroup.position.set(5.4, -2.18, -7.6);
  snowmanGroup.add(snowman.points);
  root.add(snowmanGroup);

  // Santa's sleigh + 3 leaping reindeer gliding across the upper sky + golden comet trail!
  const sleigh = buildSleighAndReindeer(rand, pixelRatio);
  const sleighGroup = new THREE.Group();
  sleighGroup.position.set(-18, 9.2, -13.5);
  sleighGroup.add(sleigh.points);
  const trailBuf: PtBuf = { pos: [], col: [], size: [] };
  for (let i = 0; i < 180; i++) {
    const t = i / 179;
    push(
      trailBuf,
      -2.2 - t * 9.5,
      -0.2 - Math.sin(t * 2.2) * 0.45 + (rand() - 0.5) * (0.2 + t * 0.9),
      (rand() - 0.5) * (0.18 + t * 0.6),
      1.0,
      0.86 - t * 0.16,
      0.48,
      1.4 * (1 - t * 0.6)
    );
  }
  const sleighTrail = buildPointsObject(trailBuf, pixelRatio, true);
  sleighGroup.add(sleighTrail.points);
  root.add(sleighGroup);

  // Activity Layer A: Golden spark showers cascading from swinging bell rims on "bell / ding / ring / pound"
  const bellSparkCount = 240;
  const bsPos = new Float32Array(bellSparkCount * 3);
  const bsSeed = new Float32Array(bellSparkCount * 3);
  for (let i = 0; i < bellSparkCount; i++) {
    const side = i < bellSparkCount / 2 ? -10.4 : 10.4;
    bsPos[i * 3] = side + (rand() - 0.5) * 1.4;
    bsPos[i * 3 + 1] = 6.9;
    bsPos[i * 3 + 2] = -8.5 + (rand() - 0.5) * 0.9;
    bsSeed[i * 3] = rand();
    bsSeed[i * 3 + 1] = (rand() - 0.5) * 3.4;
    bsSeed[i * 3 + 2] = 0.6 + rand() * 1.4;
  }
  const bsGeo = new THREE.BufferGeometry();
  bsGeo.setAttribute('position', new THREE.BufferAttribute(bsPos, 3));
  bsGeo.setAttribute('aSeed', new THREE.BufferAttribute(bsSeed, 3));
  const bsMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uActive: { value: 0 },
      uPixelRatio: { value: pixelRatio },
    },
    vertexShader: `
      attribute vec3 aSeed;
      uniform float uTime;
      uniform float uActive;
      uniform float uPixelRatio;
      varying float vLife;
      void main() {
        float age = fract(uTime * (0.45 + aSeed.z * 0.25) + aSeed.x);
        vec3 p = position;
        p.x += aSeed.y * age * 1.15;
        p.y -= age * age * 5.8 + age * 1.1;
        vLife = (1.0 - age) * smoothstep(0.0, 0.08, age) * uActive;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp((1.5 + aSeed.z * 1.1) * uPixelRatio * (100.0 / max(4.0, -mv.z)), 1.2, 5.2);
      }
    `,
    fragmentShader: `
      varying float vLife;
      void main() {
        if (vLife <= 0.01) discard;
        vec2 c = gl_PointCoord - vec2(0.5);
        float d2 = dot(c, c);
        if (d2 > 0.25) discard;
        float k = 1.0 - d2 * 4.0;
        gl_FragColor = vec4(1.0, 0.84, 0.44, k * k * vLife * 0.85);
      }
    `,
  });
  const bellSparks = new THREE.Points(bsGeo, bsMat);
  bellSparks.frustumCulled = false;
  root.add(bellSparks);

  // Activity Layer B: Warm amber choir motes rising upward from the singing carolers on "sing / carol / cheer"
  const noteCount = 120;
  const nPos = new Float32Array(noteCount * 3);
  const nSeed = new Float32Array(noteCount * 3);
  for (let i = 0; i < noteCount; i++) {
    nPos[i * 3] = (rand() - 0.5) * 5.2;
    nPos[i * 3 + 1] = -0.3 + rand() * 0.4;
    nPos[i * 3 + 2] = -7.5 + (rand() - 0.5) * 0.8;
    nSeed[i * 3] = rand();
    nSeed[i * 3 + 1] = rand() * Math.PI * 2;
    nSeed[i * 3 + 2] = 0.7 + rand() * 1.0;
  }
  const nGeo = new THREE.BufferGeometry();
  nGeo.setAttribute('position', new THREE.BufferAttribute(nPos, 3));
  nGeo.setAttribute('aSeed', new THREE.BufferAttribute(nSeed, 3));
  const nMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uActive: { value: 0 },
      uPixelRatio: { value: pixelRatio },
    },
    vertexShader: `
      attribute vec3 aSeed;
      uniform float uTime;
      uniform float uActive;
      uniform float uPixelRatio;
      varying float vLife;
      void main() {
        float age = fract(uTime * (0.28 + aSeed.z * 0.14) + aSeed.x);
        vec3 p = position;
        p.y += age * 3.1; // stays below lyric plane!
        p.x += sin(uTime * 1.8 + aSeed.y) * 0.42;
        vLife = sin(age * 3.14159) * uActive;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp((1.5 + aSeed.z * 0.9) * uPixelRatio * (100.0 / max(4.0, -mv.z)), 1.2, 4.8);
      }
    `,
    fragmentShader: `
      varying float vLife;
      void main() {
        if (vLife <= 0.01) discard;
        vec2 c = gl_PointCoord - vec2(0.5);
        float d2 = dot(c, c);
        if (d2 > 0.25) discard;
        float k = 1.0 - d2 * 4.0;
        gl_FragColor = vec4(1.0, 0.88, 0.56, k * k * vLife * 0.72);
      }
    `,
  });
  const choirMotes = new THREE.Points(nGeo, nMat);
  choirMotes.frustumCulled = false;
  root.add(choirMotes);

  // Activity Layer C: Delicate silver frost glints flanking left & right on "silver / sweet / snow"
  const frostCount = 140;
  const fPos = new Float32Array(frostCount * 3);
  const fSeed = new Float32Array(frostCount * 3);
  for (let i = 0; i < frostCount; i++) {
    const flank = i < frostCount / 2 ? -1 : 1;
    fPos[i * 3] = flank * (8.5 + rand() * 8.0);
    fPos[i * 3 + 1] = 1.0 + rand() * 11.0;
    fPos[i * 3 + 2] = -6.0 - rand() * 10.0;
    fSeed[i * 3] = rand() * Math.PI * 2;
    fSeed[i * 3 + 1] = 0.5 + rand() * 1.1;
    fSeed[i * 3 + 2] = 0.8 + rand() * 1.3;
  }
  const fGeo = new THREE.BufferGeometry();
  fGeo.setAttribute('position', new THREE.BufferAttribute(fPos, 3));
  fGeo.setAttribute('aSeed', new THREE.BufferAttribute(fSeed, 3));
  const fMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uActive: { value: 0 },
      uPixelRatio: { value: pixelRatio },
    },
    vertexShader: `
      attribute vec3 aSeed;
      uniform float uTime;
      uniform float uActive;
      uniform float uPixelRatio;
      varying float vLife;
      void main() {
        vec3 p = position;
        p.y = mod(position.y - uTime * aSeed.y * 1.4, 12.0);
        p.x += sin(uTime * 1.2 + aSeed.x) * 0.55;
        vLife = (0.45 + 0.55 * sin(uTime * 3.8 + aSeed.x * 4.0)) * uActive;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = clamp(aSeed.z * uPixelRatio * (104.0 / max(4.0, -mv.z)), 1.2, 4.6);
      }
    `,
    fragmentShader: `
      varying float vLife;
      void main() {
        if (vLife <= 0.01) discard;
        vec2 c = gl_PointCoord - vec2(0.5);
        float d2 = dot(c, c);
        if (d2 > 0.25) discard;
        float k = 1.0 - d2 * 4.0;
        gl_FragColor = vec4(0.84, 0.93, 1.0, k * k * vLife * 0.65);
      }
    `,
  });
  const silverFrost = new THREE.Points(fGeo, fMat);
  silverFrost.frustumCulled = false;
  root.add(silverFrost);

  const allMats = [
    moon.mat,
    village.mat,
    bellLeft.mat,
    bellRight.mat,
    caroler1.mat,
    caroler2.mat,
    caroler3.mat,
    snowman.mat,
    sleigh.mat,
    sleighTrail.mat,
    bsMat,
    nMat,
    fMat,
  ];
  const allGeos = [
    moon.geo,
    village.geo,
    bellLeft.geo,
    bellRight.geo,
    caroler1.geo,
    caroler2.geo,
    caroler3.geo,
    snowman.geo,
    sleigh.geo,
    sleighTrail.geo,
    bsGeo,
    nGeo,
    fGeo,
  ];

  // Smooth stateful story intensities reacting organically to each lyric line!
  let bellGlow = 0.5;
  let choirGlow = 0.55;
  let villageGlow = 0.6;
  let sleighGlow = 0.0;
  let snowmanGlow = 0.5;
  let bellSparkMix = 0.0;
  let choirMoteMix = 0.0;
  let frostMix = 0.0;

  let moonGlow = 0.52;

  const update = (
    songTime: number,
    elapsed: number,
    winterMix: number,
    outroMix: number,
    beatPulse: number,
    lyricText: string,
    sceneId: number
  ) => {
    root.visible = winterMix > 0.01;
    if (!root.visible) return;

    const isFinale = sceneId === 4 || outroMix > 0.15;
    const isBell =
      sceneId === 0 || isFinale || /bell|ding|ring|pound|sound|tone/i.test(lyricText);
    const isChoir =
      sceneId === 1 || isFinale || /sing|carol|song|young|bold|merry/i.test(lyricText);
    const isSleigh =
      sceneId === 2 || isFinale || /christmas|cheer|care|hill|tale|merry/i.test(lyricText);
    const isHome = sceneId === 3 || isFinale;
    const isSilver = sceneId === 2 || /silver|sweet|snow|bell/i.test(lyricText);

    // High-contrast per-scene hero spotlighting so EVERY cut visibly transforms the 3D world!
    const targetBellGlow = sceneId === 0 || isFinale ? 1.0 : isBell ? 0.58 : 0.14;
    const targetBellSpark = sceneId === 0 || /bell|ding|ring|pound|sound|tone/i.test(lyricText)
      ? 1.0
      : isFinale
        ? 0.35
        : 0.0;
    const targetChoirGlow = sceneId === 1 || isFinale ? 1.0 : isChoir ? 0.58 : 0.16;
    const targetChoirMotes = sceneId === 1 || isFinale ? 1.0 : 0.0;
    const targetSleighGlow = sceneId === 2 || isFinale ? 1.0 : 0.03;
    const targetFrost = isSilver ? 1.0 : 0.04;
    const targetVillageGlow = isHome ? 1.0 : 0.18;
    const targetSnowmanGlow = isHome ? 1.0 : 0.18;
    const targetMoonGlow = sceneId === 1 || sceneId === 2 || isFinale ? 0.92 : 0.24;

    bellGlow += (targetBellGlow - bellGlow) * 0.14;
    bellSparkMix += (targetBellSpark - bellSparkMix) * 0.14;
    choirGlow += (targetChoirGlow - choirGlow) * 0.14;
    choirMoteMix += (targetChoirMotes - choirMoteMix) * 0.13;
    sleighGlow += (targetSleighGlow - sleighGlow) * 0.11;
    frostMix += (targetFrost - frostMix) * 0.12;
    villageGlow += (targetVillageGlow - villageGlow) * 0.13;
    snowmanGlow += (targetSnowmanGlow - snowmanGlow) * 0.13;
    moonGlow += (targetMoonGlow - moonGlow) * 0.11;

    moon.mat.uniforms.uOpacity.value = winterMix * moonGlow;
    moon.mat.uniforms.uPulse.value = beatPulse * (sceneId === 1 || sceneId === 2 ? 0.48 : 0.16);

    // Big bold swinging twin golden bells on beat + spark bursts!
    const swingAmp = 0.24 + (sceneId === 0 ? 0.52 : isBell ? 0.32 : 0.04) + beatPulse * 0.22;
    bellLeftPivot.rotation.z = Math.sin(elapsed * 3.4) * swingAmp;
    bellRightPivot.rotation.z = Math.sin(elapsed * 3.4 + Math.PI) * swingAmp;
    bellLeft.mat.uniforms.uOpacity.value = winterMix * bellGlow * (1 - outroMix * 0.1);
    bellRight.mat.uniforms.uOpacity.value = winterMix * bellGlow * (1 - outroMix * 0.1);
    bellLeft.mat.uniforms.uPulse.value = sceneId === 0 || isBell ? beatPulse * 1.4 : beatPulse * 0.14;
    bellRight.mat.uniforms.uPulse.value = sceneId === 0 || isBell ? beatPulse * 1.4 : beatPulse * 0.14;

    bsMat.uniforms.uTime.value = elapsed;
    bsMat.uniforms.uActive.value = winterMix * bellSparkMix;

    // Village cottages, mini tree & vintage lamp blaze warmly in Snow Valley & Finale
    village.mat.uniforms.uOpacity.value = winterMix * villageGlow;
    village.mat.uniforms.uPulse.value = isHome
      ? 0.34 + Math.sin(elapsed * 4.4) * 0.22 + beatPulse * 0.46
      : beatPulse * 0.08;

    // Singing carolers swaying & bouncing energetically with musical motes!
    [caroler1, caroler2, caroler3].forEach((c, idx) => {
      c.group.rotation.z = Math.sin(elapsed * 2.6 + idx * 0.7) * (sceneId === 1 ? 0.15 : isChoir ? 0.1 : 0.03);
      c.group.position.y = -2.15 + Math.abs(Math.sin(elapsed * 5.0 + idx)) * (sceneId === 1 ? 0.16 : isChoir ? 0.08 : 0.015);
      c.mat.uniforms.uOpacity.value = winterMix * choirGlow;
      c.mat.uniforms.uPulse.value = sceneId === 1 || isChoir ? beatPulse * 0.95 : beatPulse * 0.12;
    });
    nMat.uniforms.uTime.value = elapsed;
    nMat.uniforms.uActive.value = winterMix * choirMoteMix;

    // Snowman gently bouncing happily
    snowmanGroup.rotation.z = Math.sin(elapsed * 2.3) * (isHome ? 0.11 : 0.045);
    snowman.mat.uniforms.uOpacity.value = winterMix * snowmanGlow;
    snowman.mat.uniforms.uPulse.value = isHome ? beatPulse * 0.55 : beatPulse * 0.12;

    // Santa's sleigh + golden stardust comet trail sweeping dynamically across upper moonlit sky arch!
    const glide = ((songTime - 24.0) * 0.085) % 1.0;
    const xPath = -22 + Math.max(0, glide) * 44;
    sleighGroup.position.set(xPath, 9.2 + Math.sin(elapsed * 2.2) * 0.55 + Math.sin(glide * Math.PI) * 1.4, -13.0);
    sleighGroup.rotation.z = Math.cos(glide * Math.PI) * 0.12;
    sleigh.mat.uniforms.uOpacity.value = winterMix * sleighGlow;
    sleigh.mat.uniforms.uPulse.value = isSleigh ? beatPulse * 0.68 : beatPulse * 0.1;
    sleighTrail.mat.uniforms.uOpacity.value = winterMix * sleighGlow * 0.8;
    sleighTrail.mat.uniforms.uPulse.value = isSleigh ? beatPulse * 0.85 : beatPulse * 0.1;

    // Flanking silver frost sparkle rain
    fMat.uniforms.uTime.value = elapsed;
    fMat.uniforms.uActive.value = winterMix * frostMix;
  };

  const setPixelRatio = (pr: number) => {
    allMats.forEach((m) => {
      m.uniforms.uPixelRatio.value = pr;
    });
  };

  const dispose = () => {
    allGeos.forEach((g) => g.dispose());
    allMats.forEach((m) => m.dispose());
  };

  return { root, update, setPixelRatio, dispose };
}
