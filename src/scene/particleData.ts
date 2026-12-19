export const STAR_POSITION_Y = 12.25;
export const TREE_BASE_Y = -1.85;
export const TREE_HEIGHT = 13.55;
export const TREE_BASE_RADIUS = 5.65;

// 220,000 PURE SCULPTED LIVING PARTICLES (refined density for crisp depth & effortless 60 FPS!)
export const NEEDLE_COUNT = 178000;        // NormalBlending: lush 20-tier feathered spruce boughs + velvety dark core + bark trunk + snow halo
export const ORNAMENT_COUNT = 34000;       // AdditiveBlending: triple gold garlands + 148 jewel-particle orbs + orbiting helices + rising embers
export const STAR_PARTICLE_COUNT = 8000;   // AdditiveBlending: razor-sharp 8-point faceted Bethlehem Crown Star + double armillary ring
export const STAR_BURST_DEBRIS_COUNT = 3200;
export const SNOW_COUNT = 2800;
export const OUTRO_HALO_COUNT = 800;

export interface ParticleLayerData {
  scatterPos: Float32Array;
  targetPos: Float32Array;
  winterPos: Float32Array;
  burstDir: Float32Array;
  burstSpeed: Float32Array;
  color: Float32Array;
  winterColor: Float32Array;
  size: Float32Array;
  phase: Float32Array;
  kind: Float32Array; // 0 = foliage/frost, 1 = garland, 2 = jewel orb, 3 = aura dust, 4 = orbiting helix, 5 = rising ember
}

export interface StarParticleData {
  targetPos: Float32Array;
  burstDir: Float32Array;
  burstSpeed: Float32Array;
  color: Float32Array;
  size: Float32Array;
  phase: Float32Array;
}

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

interface HorizonTree {
  x: number;
  z: number;
  h: number;
  r: number;
}

function makeHorizonTrees(rand: () => number): HorizonTree[] {
  const trees: HorizonTree[] = [];
  for (let i = 0; i < 26; i++) {
    const frac = i / 25;
    const angle = Math.PI * 0.04 + frac * Math.PI * 0.92 + (rand() - 0.5) * 0.04;
    const dist = 22 + rand() * 14;
    trees.push({
      x: Math.cos(angle) * dist * 1.44,
      z: -Math.sin(angle) * dist - 4.0,
      h: 4.8 + rand() * 7.2,
      r: 1.7 + rand() * 1.5,
    });
  }
  return trees;
}

/** Graceful majestic Nordmann spruce contour tapering into a crisp spire. */
export function getTreeOuterRadius(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return Math.pow(1 - clamped, 0.88) * TREE_BASE_RADIUS + 0.07;
}

/** Draped scalloped spiral garland curve for glowing pure-particle champagne ribbons. */
export function sampleGarlandPoint(
  t: number,
  phaseOffset: number,
  turns: number,
  sagFreq: number,
  sagAmp: number,
  radialPad = 0.22
): [number, number, number] {
  const angle = t * turns * Math.PI * 2 + phaseOffset;
  const sag = Math.sin(t * turns * Math.PI * sagFreq) * sagAmp * (1 - t * 0.58);
  const r = getTreeOuterRadius(t) + radialPad * (1 - t * 0.42);
  const y = TREE_BASE_Y + 0.42 + t * (TREE_HEIGHT - 0.82) + sag;
  return [Math.cos(angle) * r, y, Math.sin(angle) * r];
}

export function buildNeedleLayerData(): ParticleLayerData {
  const rand = mulberry32(20261225);
  const scatterPos = new Float32Array(NEEDLE_COUNT * 3);
  const targetPos = new Float32Array(NEEDLE_COUNT * 3);
  const winterPos = new Float32Array(NEEDLE_COUNT * 3);
  const burstDir = new Float32Array(NEEDLE_COUNT * 3);
  const burstSpeed = new Float32Array(NEEDLE_COUNT);
  const color = new Float32Array(NEEDLE_COUNT * 3);
  const winterColor = new Float32Array(NEEDLE_COUNT * 3);
  const size = new Float32Array(NEEDLE_COUNT);
  const phase = new Float32Array(NEEDLE_COUNT);
  const kind = new Float32Array(NEEDLE_COUNT);

  const horizonTrees = makeHorizonTrees(rand);
  const tierCount = 20;

  // Build dense overlapping branch-arm skeletons across 20 full Nordmann spruce tiers
  interface BranchArm {
    tierNorm: number;
    baseY: number;
    ca: number;
    sa: number;
    len: number;
    droop: number;
  }
  const branches: BranchArm[] = [];
  for (let ti = 0; ti < tierCount; ti++) {
    const tierNorm = ti / (tierCount - 1);
    const hNorm = tierNorm * 0.948;
    const armCount = Math.max(6, Math.round(18 - tierNorm * 10));
    const baseY = TREE_BASE_Y + 0.48 + hNorm * (TREE_HEIGHT - 0.62);
    const maxLen = getTreeOuterRadius(hNorm) * (0.97 + (ti % 2 === 0 ? 0.08 : -0.02));
    const rotOffset = ti * 1.19 + (rand() - 0.5) * 0.1;
    for (let ai = 0; ai < armCount; ai++) {
      const a = rotOffset + (ai / armCount) * Math.PI * 2 + (rand() - 0.5) * 0.11;
      branches.push({
        tierNorm,
        baseY: baseY + (rand() - 0.5) * 0.08,
        ca: Math.cos(a),
        sa: Math.sin(a),
        len: maxLen * (0.9 + rand() * 0.16),
        droop: (0.84 + rand() * 0.34) * (1 - tierNorm * 0.56),
      });
    }
  }
  const branchCount = branches.length;
  const hTreeCount = horizonTrees.length;

  const branchParticleEnd = Math.floor(NEEDLE_COUNT * 0.74); // 159,840 razor-lush boughs & frost tips
  const coreShadowEnd = Math.floor(NEEDLE_COUNT * 0.885);    //  31,320 velvety dark-emerald shadow core
  const trunkEnd = Math.floor(NEEDLE_COUNT * 0.92);          //   7,560 cedar-bronze bark trunk particles
  const TWO_PI = Math.PI * 2;

  for (let i = 0; i < NEEDLE_COUNT; i++) {
    const i3 = i * 3;
    const p = rand() * TWO_PI;
    phase[i] = p;
    kind[i] = 0;

    // 1. Wide swirling nebula starting state
    const sTheta = rand() * TWO_PI;
    const sPhi = Math.acos(2 * rand() - 1);
    const sSinP = Math.sin(sPhi);
    const sR = 9 + Math.sqrt(rand()) * 20;
    scatterPos[i3] = sR * sSinP * Math.cos(sTheta);
    scatterPos[i3 + 1] = 4.6 + sR * Math.cos(sPhi) * 0.58;
    scatterPos[i3 + 2] = sR * sSinP * Math.sin(sTheta);

    if (i < branchParticleEnd) {
      // Thick feathered spruce boughs with lush lateral sub-twigs & snow-laden upper ridges
      const rB = rand();
      const b = branches[Math.floor(rB * Math.sqrt(rB) * branchCount)];
      const u = Math.sqrt(rand());
      const sideSign = rand() < 0.5 ? -1 : 1;
      const rTw = rand();
      const twigSpread = rTw * (1.0 - u * 0.3) * (1 - b.tierNorm * 0.42);
      const twigForward = twigSpread * 0.5;
      const sideOffset = sideSign * twigSpread * (0.64 + (1 - b.tierNorm) * 0.28);

      const radialDist = Math.max(0.04, u * b.len + twigForward);
      const archY = Math.sin(u * 2.76) * 0.28 * (1 - b.tierNorm * 0.45);
      const droopY = -u * u * b.droop - Math.abs(sideOffset) * 0.25;
      const thickness = (rand() - 0.5) * (0.28 * (1 - u * 0.28));

      targetPos[i3] = radialDist * b.ca - sideOffset * b.sa + (rand() - 0.5) * 0.045;
      targetPos[i3 + 1] = b.baseY + archY + droopY + thickness;
      targetPos[i3 + 2] = radialDist * b.sa + sideOffset * b.ca + (rand() - 0.5) * 0.045;

      // Rich layered alpine lighting purely from particle density & tone:
      const isTopFrost = thickness > 0.028 && u > 0.5 && rand() < 0.34;
      const isOuterTip = u > 0.84 && rand() < 0.42;
      if (isTopFrost || isOuterTip) {
        const sTone = 0.82 + rand() * 0.18;
        color[i3] = 0.78 * sTone;
        color[i3 + 1] = 0.89 * sTone;
        color[i3 + 2] = 1.0 * sTone;
        size[i] = 1.35 + rand() * 1.05;
      } else {
        const lum = Math.min(1, u * 0.78 + (thickness + 0.15) * 1.35);
        const emerald = rand() * 0.09;
        color[i3] = 0.015 + lum * (0.09 + emerald * 0.4);
        color[i3 + 1] = 0.085 + lum * (0.42 + emerald);
        color[i3 + 2] = 0.042 + lum * (0.2 + emerald * 0.55);
        size[i] = 1.75 + rand() * 1.35;
      }
    } else if (i < coreShadowEnd) {
      // Dense velvety shadow core eliminating ALL hollow gaps cleanly!
      const h = rand() * 0.935;
      const maxR = getTreeOuterRadius(h) * 0.72;
      const rrNorm = 0.08 + 0.92 * Math.sqrt(rand());
      const r = maxR * rrNorm;
      const a = rand() * TWO_PI;
      targetPos[i3] = Math.cos(a) * r;
      targetPos[i3 + 1] = TREE_BASE_Y + 0.48 + h * (TREE_HEIGHT - 0.78);
      targetPos[i3 + 2] = Math.sin(a) * r;
      const shade = 0.32 + 0.68 * rrNorm;
      color[i3] = 0.01 * shade;
      color[i3 + 1] = 0.085 * shade;
      color[i3 + 2] = 0.046 * shade;
      size[i] = 2.45 + rand() * 1.25;
    } else if (i < trunkEnd) {
      // Sculpted bronze-cedar bark trunk anchoring tree into snow pool
      const h = rand();
      const trunkR = 0.39 - h * 0.15 + (rand() - 0.5) * 0.04;
      const a = rand() * TWO_PI;
      targetPos[i3] = Math.cos(a) * trunkR;
      targetPos[i3 + 1] = TREE_BASE_Y - 0.24 + h * 1.95;
      targetPos[i3 + 2] = Math.sin(a) * trunkR;
      const bark = 0.55 + rand() * 0.45;
      color[i3] = 0.3 * bark;
      color[i3 + 1] = 0.18 * bark;
      color[i3 + 2] = 0.09 * bark;
      size[i] = 1.65 + rand() * 0.85;
    } else {
      // Radiant concentric golden mirror-frost ground halo pool beneath the tree
      const a = rand() * TWO_PI;
      const isRing = rand() < 0.34;
      const rr = isRing
        ? (rand() < 0.5 ? 5.8 : 7.15) + (rand() - 0.5) * 0.16
        : 0.55 + Math.sqrt(rand()) * 9.4;
      targetPos[i3] = Math.cos(a) * rr;
      targetPos[i3 + 1] = TREE_BASE_Y - 0.18 + Math.exp(-rr * 0.26) * 0.2 + (rand() - 0.5) * 0.035;
      targetPos[i3 + 2] = Math.sin(a) * rr;
      if (isRing) {
        color[i3] = 0.96;
        color[i3 + 1] = 0.8;
        color[i3 + 2] = 0.44;
        size[i] = 1.3 + rand() * 0.7;
      } else {
        const tone = 0.38 + (1 - Math.min(1, rr / 9.5)) * 0.48;
        color[i3] = 0.44 * tone;
        color[i3 + 1] = 0.64 * tone;
        color[i3 + 2] = 0.88 * tone;
        size[i] = 1.25 + rand() * 0.8;
      }
    }

    // 3. Starburst outward explosion vectors
    const bTheta = rand() * TWO_PI;
    const isRing = rand() < 0.24;
    const bPhi = isRing ? Math.PI * 0.5 + (rand() - 0.5) * 0.22 : Math.acos(2 * rand() - 1);
    const bSinP = Math.sin(bPhi);
    burstDir[i3] = bSinP * Math.cos(bTheta);
    burstDir[i3 + 1] = Math.cos(bPhi);
    burstDir[i3 + 2] = bSinP * Math.sin(bTheta);
    burstSpeed[i] = isRing ? 14 + rand() * 15 : 6 + rand() * 22;

    // 4. Winter scene targets: rolling moonlit snowfield + frosted horizon evergreen forest
    if (rand() < 0.56) {
      const a = rand() * TWO_PI;
      const d = Math.sqrt(rand()) * 41.0;
      const wx = Math.cos(a) * d * 1.32;
      const wz = Math.sin(a) * d - 7.0;
      const hill =
        Math.sin(wx * 0.12) * Math.cos(wz * 0.1) * 0.95 +
        Math.sin((wx - wz) * 0.06) * 0.5;
      winterPos[i3] = wx;
      winterPos[i3 + 1] = -2.2 + hill + (rand() - 0.5) * 0.1;
      winterPos[i3 + 2] = wz;
      const tone = 0.42 + rand() * 0.36;
      winterColor[i3] = 0.46 * tone;
      winterColor[i3 + 1] = 0.62 * tone;
      winterColor[i3 + 2] = 0.82 * tone;
    } else {
      const ht = horizonTrees[Math.floor(rand() * hTreeCount)];
      const h = rand() * 0.99;
      const rad = (1 - h) * ht.r * (0.45 + 0.55 * Math.sqrt(rand()));
      const a = rand() * TWO_PI;
      winterPos[i3] = ht.x + Math.cos(a) * rad;
      winterPos[i3 + 1] = -2.1 + h * ht.h;
      winterPos[i3 + 2] = ht.z + Math.sin(a) * rad;
      const snowCap = 0.3 + h * 0.58;
      winterColor[i3] = 0.24 + snowCap * 0.46;
      winterColor[i3 + 1] = 0.38 + snowCap * 0.46;
      winterColor[i3 + 2] = 0.56 + snowCap * 0.38;
    }
  }

  return {
    scatterPos,
    targetPos,
    winterPos,
    burstDir,
    burstSpeed,
    color,
    winterColor,
    size,
    phase,
    kind,
  };
}

export function buildOrnamentLayerData(): ParticleLayerData {
  const rand = mulberry32(9992026);
  const scatterPos = new Float32Array(ORNAMENT_COUNT * 3);
  const targetPos = new Float32Array(ORNAMENT_COUNT * 3);
  const winterPos = new Float32Array(ORNAMENT_COUNT * 3);
  const burstDir = new Float32Array(ORNAMENT_COUNT * 3);
  const burstSpeed = new Float32Array(ORNAMENT_COUNT);
  const color = new Float32Array(ORNAMENT_COUNT * 3);
  const winterColor = new Float32Array(ORNAMENT_COUNT * 3);
  const size = new Float32Array(ORNAMENT_COUNT);
  const phase = new Float32Array(ORNAMENT_COUNT);
  const kind = new Float32Array(ORNAMENT_COUNT);

  const baublePalette: [number, number, number][] = [
    [1.0, 0.14, 0.16],  // jewel ruby crimson
    [1.0, 0.82, 0.3],   // warm champagne gold
    [0.24, 0.72, 1.0],  // alpine sapphire ice
    [1.0, 0.96, 0.86],  // diamond pearl ivory
    [1.0, 0.5, 0.16],   // glowing amber copper
  ];
  const baubleAnchors: { x: number; y: number; z: number; r: number; col: [number, number, number] }[] = [];
  const goldenAngle = 2.399963229728653;
  const baubleCount = 148;
  for (let i = 0; i < baubleCount; i++) {
    const h = 0.04 + Math.pow(i / baubleCount, 0.86) * 0.85;
    const ang = i * goldenAngle + (rand() - 0.5) * 0.15;
    const outerR = getTreeOuterRadius(h) * (0.91 + rand() * 0.11);
    baubleAnchors.push({
      x: Math.cos(ang) * outerR,
      y: TREE_BASE_Y + 0.5 + h * (TREE_HEIGHT - 0.84) + (rand() - 0.5) * 0.12,
      z: Math.sin(ang) * outerR,
      r: (0.155 + rand() * 0.08) * (1 - h * 0.3),
      col: baublePalette[i % baublePalette.length],
    });
  }

  const garlandEnd = Math.floor(ORNAMENT_COUNT * 0.36);  // 16,560 dense cascading gold ribbon garlands
  const baubleEnd = Math.floor(ORNAMENT_COUNT * 0.79);   // 19,780 crisp spherical jewel-particle baubles
  const helixEnd = Math.floor(ORNAMENT_COUNT * 0.93);    //  6,440 live orbiting twin stardust helices
  const TWO_PI = Math.PI * 2;

  for (let i = 0; i < ORNAMENT_COUNT; i++) {
    const i3 = i * 3;
    phase[i] = rand() * TWO_PI;

    const sTheta = rand() * TWO_PI;
    const sPhi = Math.acos(2 * rand() - 1);
    const sSinP = Math.sin(sPhi);
    const sR = 11 + rand() * 20;
    scatterPos[i3] = sR * sSinP * Math.cos(sTheta);
    scatterPos[i3 + 1] = 4.6 + sR * Math.cos(sPhi) * 0.58;
    scatterPos[i3 + 2] = sR * sSinP * Math.sin(sTheta);

    if (i < garlandEnd) {
      kind[i] = 1;
      const gIdx = i % 3;
      const phaseOffset = (gIdx * TWO_PI) / 3;
      const turns = gIdx === 1 ? 5.2 : 6.0;
      const t = Math.pow(rand(), 0.9);
      const [gx, gy, gz] = sampleGarlandPoint(t, phaseOffset, turns, 5.0, 0.24, 0.24);
      const spread = 0.068;
      targetPos[i3] = gx + (rand() - 0.5) * spread;
      targetPos[i3 + 1] = gy + (rand() - 0.5) * spread;
      targetPos[i3 + 2] = gz + (rand() - 0.5) * spread;

      if (rand() < 0.16) {
        color[i3] = 1.0;
        color[i3 + 1] = 0.96;
        color[i3 + 2] = 0.84;
        size[i] = 1.9 + rand() * 0.95;
      } else {
        const warm = rand();
        color[i3] = 1.0;
        color[i3 + 1] = 0.8 + warm * 0.15;
        color[i3 + 2] = 0.36 + warm * 0.22;
        size[i] = 1.15 + rand() * 0.72;
      }
    } else if (i < baubleEnd) {
      kind[i] = 2;
      const anchor = baubleAnchors[i % baubleCount];
      const oTh = rand() * TWO_PI;
      const oPh = Math.acos(2 * rand() - 1);
      const shellR = anchor.r * (0.72 + 0.28 * Math.sqrt(rand()));
      const sinP = Math.sin(oPh);
      targetPos[i3] = anchor.x + shellR * sinP * Math.cos(oTh);
      targetPos[i3 + 1] = anchor.y + shellR * Math.cos(oPh);
      targetPos[i3 + 2] = anchor.z + shellR * sinP * Math.sin(oTh);

      const spec = Math.max(0, Math.cos(oPh) * 0.55 + sinP * Math.cos(oTh) * 0.45);
      const mixWhite = spec * spec * spec * 0.68;
      color[i3] = anchor.col[0] + (1 - anchor.col[0]) * mixWhite;
      color[i3 + 1] = anchor.col[1] + (1 - anchor.col[1]) * mixWhite;
      color[i3 + 2] = anchor.col[2] + (1 - anchor.col[2]) * mixWhite;
      size[i] = 1.0 + rand() * 0.65 + mixWhite * 0.65;
    } else if (i < helixEnd) {
      kind[i] = 4;
      const arm = i % 2;
      const t = rand();
      const ang = t * Math.PI * 7.5 + arm * Math.PI;
      const r = getTreeOuterRadius(t) + 0.98 + Math.sin(t * 16.0) * 0.3 + (rand() - 0.5) * 0.28;
      targetPos[i3] = Math.cos(ang) * r;
      targetPos[i3 + 1] = TREE_BASE_Y + 0.35 + t * (TREE_HEIGHT + 0.9) + (rand() - 0.5) * 0.22;
      targetPos[i3 + 2] = Math.sin(ang) * r;
      const ice = arm === 1 && rand() < 0.55;
      color[i3] = ice ? 0.82 : 1.0;
      color[i3 + 1] = ice ? 0.92 : 0.86;
      color[i3 + 2] = ice ? 1.0 : 0.56;
      size[i] = 1.0 + rand() * 0.7;
    } else {
      kind[i] = 5;
      const a = rand() * TWO_PI;
      const h = rand();
      const rr = getTreeOuterRadius(h) + 0.3 + rand() * 3.8;
      targetPos[i3] = Math.cos(a) * rr;
      targetPos[i3 + 1] = TREE_BASE_Y + h * (TREE_HEIGHT + 2.5);
      targetPos[i3 + 2] = Math.sin(a) * rr;
      color[i3] = 1.0;
      color[i3 + 1] = 0.88;
      color[i3 + 2] = 0.62;
      size[i] = 0.95 + rand() * 0.75;
    }

    const bTheta = rand() * TWO_PI;
    const isRing = rand() < 0.38;
    const bPhi = isRing ? Math.PI * 0.5 + (rand() - 0.5) * 0.18 : Math.acos(2 * rand() - 1);
    const bSinP = Math.sin(bPhi);
    burstDir[i3] = bSinP * Math.cos(bTheta);
    burstDir[i3 + 1] = Math.cos(bPhi);
    burstDir[i3 + 2] = bSinP * Math.sin(bTheta);
    burstSpeed[i] = isRing ? 15 + rand() * 18 : 8 + rand() * 20;

    // Winter night starfield
    const u = (rand() - 0.5) * 2.0;
    winterPos[i3] = u * 38.0;
    winterPos[i3 + 1] = 6.5 + rand() * 16.0;
    winterPos[i3 + 2] = -14.0 - rand() * 24.0;
    winterColor[i3] = rand() < 0.42 ? 0.98 : 0.78;
    winterColor[i3 + 1] = rand() < 0.42 ? 0.88 : 0.88;
    winterColor[i3 + 2] = rand() < 0.42 ? 0.64 : 1.0;
  }

  return {
    scatterPos,
    targetPos,
    winterPos,
    burstDir,
    burstSpeed,
    color,
    winterColor,
    size,
    phase,
    kind,
  };
}

/** 10,000-particle razor-sharp 8-point faceted Bethlehem Crown Star + double armillary rings! */
export function buildStarParticleData(): StarParticleData {
  const rand = mulberry32(31415926);
  const targetPos = new Float32Array(STAR_PARTICLE_COUNT * 3);
  const burstDir = new Float32Array(STAR_PARTICLE_COUNT * 3);
  const burstSpeed = new Float32Array(STAR_PARTICLE_COUNT);
  const color = new Float32Array(STAR_PARTICLE_COUNT * 3);
  const size = new Float32Array(STAR_PARTICLE_COUNT);
  const phase = new Float32Array(STAR_PARTICLE_COUNT);

  const rayCount = 8;
  const ring1Start = Math.floor(STAR_PARTICLE_COUNT * 0.72);
  const ring2Start = Math.floor(STAR_PARTICLE_COUNT * 0.84);
  const coreStart = Math.floor(STAR_PARTICLE_COUNT * 0.92);
  const TWO_PI = Math.PI * 2;

  for (let i = 0; i < STAR_PARTICLE_COUNT; i++) {
    const i3 = i * 3;
    phase[i] = rand() * TWO_PI;

    if (i < ring1Start) {
      const rayIdx = i % rayCount;
      const isMajor = rayIdx % 2 === 0;
      const ang = (rayIdx / rayCount) * TWO_PI + Math.PI / 2;
      const len = isMajor ? 1.56 : 0.92;
      const t = Math.pow(rand(), 0.76);
      const widthAtT = (1 - t) * (isMajor ? 0.25 : 0.16);
      const side = (rand() - 0.5) * 2 * widthAtT;
      const depth = (rand() - 0.5) * 2 * (1 - t) * (isMajor ? 0.22 : 0.14);

      const dx = Math.cos(ang);
      const dy = Math.sin(ang);
      targetPos[i3] = dx * t * len - dy * side;
      targetPos[i3 + 1] = STAR_POSITION_Y + dy * t * len + dx * side;
      targetPos[i3 + 2] = depth;

      const hot = 1 - t * 0.45;
      color[i3] = 1.0;
      color[i3 + 1] = 0.82 + hot * 0.18;
      color[i3 + 2] = 0.42 + hot * 0.5;
      size[i] = 1.05 + hot * 0.95;
    } else if (i < ring2Start) {
      const a = rand() * TWO_PI;
      const r = 1.14 + (rand() - 0.5) * 0.055;
      const tilt = 0.36;
      targetPos[i3] = Math.cos(a) * r;
      targetPos[i3 + 1] = STAR_POSITION_Y + Math.sin(a) * r * Math.cos(tilt);
      targetPos[i3 + 2] = Math.sin(a) * r * Math.sin(tilt);
      color[i3] = 1.0;
      color[i3 + 1] = 0.88;
      color[i3 + 2] = 0.54;
      size[i] = 0.9 + rand() * 0.5;
    } else if (i < coreStart) {
      const a = rand() * TWO_PI;
      const r = 1.38 + (rand() - 0.5) * 0.048;
      const tilt = -0.52;
      targetPos[i3] = Math.cos(a) * r;
      targetPos[i3 + 1] = STAR_POSITION_Y + Math.sin(a) * r * Math.cos(tilt);
      targetPos[i3 + 2] = Math.sin(a) * r * Math.sin(tilt);
      color[i3] = 0.86;
      color[i3 + 1] = 0.94;
      color[i3 + 2] = 1.0;
      size[i] = 0.85 + rand() * 0.45;
    } else {
      const th = rand() * TWO_PI;
      const ph = Math.acos(2 * rand() - 1);
      const rr = Math.sqrt(rand()) * 0.32;
      targetPos[i3] = rr * Math.sin(ph) * Math.cos(th);
      targetPos[i3 + 1] = STAR_POSITION_Y + rr * Math.cos(ph);
      targetPos[i3 + 2] = rr * Math.sin(ph) * Math.sin(th);
      color[i3] = 1.0;
      color[i3 + 1] = 0.97;
      color[i3 + 2] = 0.9;
      size[i] = 1.45 + rand() * 0.95;
    }

    const bTheta = rand() * TWO_PI;
    const isHalo = rand() < 0.36;
    const bPhi = isHalo ? Math.PI * 0.5 + (rand() - 0.5) * 0.2 : Math.acos(2 * rand() - 1);
    const bSinP = Math.sin(bPhi);
    burstDir[i3] = bSinP * Math.cos(bTheta);
    burstDir[i3 + 1] = Math.cos(bPhi);
    burstDir[i3 + 2] = bSinP * Math.sin(bTheta);
    burstSpeed[i] = isHalo ? 16 + rand() * 20 : 8 + rand() * 24;
  }

  return { targetPos, burstDir, burstSpeed, color, size, phase };
}
