export const STAR_POSITION_Y = 11.75;
export const TREE_BASE_Y = -1.9;
export const TREE_HEIGHT = 13.15;
export const TREE_BASE_RADIUS = 5.3;

// 214,000 ARCHITECTURALLY SCULPTED PURE PARTICLES — Zero ugly stick gaps, pure luxury Cartier/Paris holiday magic!
export const NEEDLE_COUNT = 166000;      // NormalBlending: flawless 13-tier scalloped evergreen skirt surface + deep shadow undercuts + mirror frost pool
export const ORNAMENT_COUNT = 44000;     // Organic catenary gold garlands + 96 varied jewel baubles + hanging gold icicles + inner/outer warm fairy lights
export const STAR_PARTICLE_COUNT = 8000; // Faceted razor-sharp 8-point Bethlehem Crown Star seated dead-flush on top spire
export const STAR_BURST_DEBRIS_COUNT = 3000;
export const SNOW_COUNT = 1600;
export const OUTRO_HALO_COUNT = 700;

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
  kind: Float32Array; // 0 = emerald/gold pine, 1 = catenary gold garland, 2 = jewel bauble/icicle, 3 = warm fairy light, 4 = soft aura, 5 = floating ember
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

/**
 * Organic multi-octave Nordmann pine radius at normalized height h (0..1) and angle theta.
 * Layered asymmetric boughs with natural sag and feathered silhouettes from every 360° angle!
 */
export function getSculptedTreeRadius(
  h: number,
  theta: number
): { r: number; tierPhase: number; lobe: number } {
  const clamped = Math.max(0, Math.min(1, h));
  const baseEnvelope = Math.pow(1 - clamped, 0.9) * TREE_BASE_RADIUS + 0.05;

  // Gently organic non-linear whorl spacing (slightly taller gaps near bottom, tighter near crown)
  const warpedH = Math.pow(clamped, 0.88);
  const tiers = 15.0;
  const swirlOffset = Math.sin(theta * 3.0 + clamped * 5.0) * 0.14;
  const tierPos = (((warpedH * tiers + swirlOffset) % 1.0) + 1.0) % 1.0;
  const tierPhase = tierPos; // 0 = flared outer bough lip, 1 = tucked shadow pocket beneath next whorl
  const skirtCurve = Math.pow(1 - tierPos, 0.58);

  // Multi-octave organic botanical branch lobes (no stiff repeating polygon symmetry!)
  const lobeMain = Math.cos(theta * Math.max(5, Math.round(11 - clamped * 5)) + clamped * 11.4);
  const lobeSub = Math.sin(theta * 7.0 - clamped * 17.8) * 0.45;
  const lobeMicro = Math.cos(theta * 19.0 + clamped * 27.0) * 0.18;
  const lobe = lobeMain * 0.65 + lobeSub + lobeMicro;

  const flareAmt = (0.74 + skirtCurve * 0.36) * (1 + lobe * 0.095 * (1 - clamped * 0.32));
  return { r: baseEnvelope * flareAmt, tierPhase, lobe };
}

/** Clean smooth outer cone envelope for catenary garlands & baubles. */
export function getTreeOuterRadius(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return Math.pow(1 - clamped, 0.9) * TREE_BASE_RADIUS * 1.06 + 0.08;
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

  const TWO_PI = Math.PI * 2;
  const shellEnd = Math.floor(NEEDLE_COUNT * 0.8);
  const coreEnd = Math.floor(NEEDLE_COUNT * 0.9);
  const trunkEnd = Math.floor(NEEDLE_COUNT * 0.93);

  for (let i = 0; i < NEEDLE_COUNT; i++) {
    const i3 = i * 3;
    phase[i] = rand() * TWO_PI;
    kind[i] = 0;

    // Gathering prelude swirl state
    const sTheta = rand() * TWO_PI;
    const sPhi = Math.acos(2 * rand() - 1);
    const sSinP = Math.sin(sPhi);
    const sR = 7 + Math.sqrt(rand()) * 16;
    scatterPos[i3] = sR * sSinP * Math.cos(sTheta);
    scatterPos[i3 + 1] = 4.6 + sR * Math.cos(sPhi) * 0.52;
    scatterPos[i3 + 2] = sR * sSinP * Math.sin(sTheta);

    if (i < shellEnd) {
      const h = 1 - Math.sqrt(rand());
      const hClamped = Math.max(0.0, Math.min(0.985, h));
      const theta = rand() * TWO_PI;
      const { r: surfaceR, tierPhase, lobe } = getSculptedTreeRadius(hClamped, theta);

      // Feathered organic depth: 74% crisp outer needles, 26% lush layered interior boughs
      const depth = rand() < 0.74 ? 0.93 + rand() * 0.085 : 0.72 + rand() * 0.21;
      const r = surfaceR * depth;
      const px = Math.cos(theta) * r;
      const pz = Math.sin(theta) * r;
      // Organic bough tip droop weighted by branch fullness
      const lipDroop =
        -Math.pow(1 - tierPhase, 1.9) * 0.18 * (1 - hClamped * 0.52) * Math.max(0, 0.35 + lobe);
      const py = TREE_BASE_Y + 0.58 + hClamped * (TREE_HEIGHT - 0.58) + lipDroop;

      targetPos[i3] = px;
      targetPos[i3 + 1] = py;
      targetPos[i3 + 2] = pz;

      // 360° SYMMETRIC LUXURY GOLD & EMERALD PINE LAYERING — ZERO direction glitches!
      const isOuterTip = tierPhase < 0.22 && depth > 0.92;
      const isShadowUnder = tierPhase > 0.72;
      const tipRoll = rand();
      // Organic gold-leaf kissed pine tips interwoven gracefully across every bough whorl
      const isGoldTip = isOuterTip && lobe > -0.15 && tipRoll < 0.28;
      const isFrostTip = isOuterTip && !isGoldTip && tipRoll < 0.44;

      if (isGoldTip) {
        const g = 0.76 + rand() * 0.24;
        color[i3] = 0.98 * g;
        color[i3 + 1] = 0.78 * g;
        color[i3 + 2] = 0.36 * g;
        size[i] = 1.25 + rand() * 0.65;
      } else if (isFrostTip) {
        const s = 0.68 + rand() * 0.22;
        color[i3] = 0.76 * s;
        color[i3 + 1] = 0.85 * s;
        color[i3 + 2] = 0.78 * s;
        size[i] = 1.2 + rand() * 0.6;
      } else {
        // Multi-tone emerald + warm moss-pine layering (deep velvet shadows -> vibrant emerald highlights!)
        const tierShade = isShadowUnder ? 0.32 : 0.5 + (1 - tierPhase) * 0.5;
        const outerBoost = 0.56 + (depth - 0.7) * 1.22;
        const lobeLift = Math.max(-0.08, lobe * 0.18);
        const lum = Math.min(1.0, Math.max(0.18, tierShade * outerBoost + lobeLift));
        const warmShift = (1 - tierPhase) * 0.085 * (0.5 + 0.5 * Math.sin(theta * 5.0 + hClamped * 9.0));
        color[i3] = 0.02 + lum * 0.09 + warmShift * 0.8;
        color[i3 + 1] = 0.1 + lum * 0.44 + warmShift * 0.3;
        color[i3 + 2] = 0.065 + lum * 0.21;
        size[i] = depth > 0.92 ? 1.62 + rand() * 0.88 : 2.18 + rand() * 1.0;
      }
    } else if (i < coreEnd) {
      const h = 1 - Math.sqrt(rand());
      const maxR = getTreeOuterRadius(h) * 0.68;
      const r = maxR * (0.12 + 0.88 * Math.sqrt(rand()));
      const a = rand() * TWO_PI;
      targetPos[i3] = Math.cos(a) * r;
      targetPos[i3 + 1] = TREE_BASE_Y + 0.5 + h * (TREE_HEIGHT - 0.65);
      targetPos[i3 + 2] = Math.sin(a) * r;
      const shade = 0.42 + 0.58 * (r / Math.max(0.1, maxR));
      color[i3] = 0.015 * shade;
      color[i3 + 1] = 0.072 * shade;
      color[i3 + 2] = 0.042 * shade;
      size[i] = 2.6 + rand() * 1.1;
    } else if (i < trunkEnd) {
      const h = rand();
      const trunkR = 0.44 - h * 0.14 + (rand() - 0.5) * 0.03;
      const a = rand() * TWO_PI;
      targetPos[i3] = Math.cos(a) * trunkR;
      targetPos[i3 + 1] = TREE_BASE_Y - 0.25 + h * 1.65;
      targetPos[i3 + 2] = Math.sin(a) * trunkR;
      const bark = 0.52 + rand() * 0.4;
      color[i3] = 0.3 * bark;
      color[i3 + 1] = 0.17 * bark;
      color[i3 + 2] = 0.085 * bark;
      size[i] = 1.7 + rand() * 0.7;
    } else {
      // Sleek obsidian-mirror ground frost pool with two crisp concentric champagne rings
      const a = rand() * TWO_PI;
      const ringRoll = rand();
      const isRing1 = ringRoll < 0.18;
      const isRing2 = ringRoll >= 0.18 && ringRoll < 0.28;
      const rr = isRing1
        ? 5.85 + (rand() - 0.5) * 0.09
        : isRing2
        ? 7.2 + (rand() - 0.5) * 0.08
        : 0.4 + Math.sqrt(rand()) * 8.2;
      targetPos[i3] = Math.cos(a) * rr;
      targetPos[i3 + 1] = TREE_BASE_Y - 0.22 + (isRing1 || isRing2 ? 0.02 : (rand() - 0.5) * 0.02);
      targetPos[i3 + 2] = Math.sin(a) * rr;
      if (isRing1 || isRing2) {
        const b = isRing1 ? 0.92 : 0.68;
        color[i3] = 0.96 * b;
        color[i3 + 1] = 0.78 * b;
        color[i3 + 2] = 0.42 * b;
        size[i] = 1.35 + rand() * 0.5;
      } else {
        const glowPool = Math.exp(-rr * 0.24) * 0.35;
        color[i3] = 0.09 + glowPool * 0.55;
        color[i3 + 1] = 0.14 + glowPool * 0.42;
        color[i3 + 2] = 0.22 + glowPool * 0.24;
        size[i] = 1.3 + rand() * 0.6;
      }
    }

    const bTheta = rand() * TWO_PI;
    const isRing = rand() < 0.24;
    const bPhi = isRing ? Math.PI * 0.5 + (rand() - 0.5) * 0.2 : Math.acos(2 * rand() - 1);
    const bSinP = Math.sin(bPhi);
    burstDir[i3] = bSinP * Math.cos(bTheta);
    burstDir[i3 + 1] = Math.cos(bPhi);
    burstDir[i3 + 2] = bSinP * Math.sin(bTheta);
    burstSpeed[i] = isRing ? 14 + rand() * 14 : 6 + rand() * 20;

    // Clean, quiet, velvety snow floor — ZERO noisy particles blocking the lyrics!
    const a = rand() * TWO_PI;
    const d = Math.sqrt(rand()) * 42.0;
    const wx = Math.cos(a) * d * 1.25;
    const wz = Math.sin(a) * d - 10.0;
    const hill = Math.sin(wx * 0.11) * Math.cos(wz * 0.09) * 0.42;
    winterPos[i3] = wx;
    winterPos[i3 + 1] = -2.35 + hill;
    winterPos[i3 + 2] = wz;
    const depthFade = Math.max(0.1, 1 - d / 44);
    winterColor[i3] = 0.08 * depthFade;
    winterColor[i3 + 1] = 0.13 * depthFade;
    winterColor[i3 + 2] = 0.22 * depthFade;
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

  // Refined luxury jewel palette: champagne gold, Cartier ruby, warm pearl, sapphire blue, emerald glass & delicate rose-gold
  const baublePalette: [number, number, number][] = [
    [0.98, 0.78, 0.3],  // champagne burnished gold
    [0.92, 0.16, 0.22], // satin Cartier ruby
    [0.96, 0.88, 0.68], // warm antique pearl
    [0.2, 0.42, 0.9],   // royal sapphire glass
    [0.18, 0.68, 0.46], // jewel emerald glass
    [0.92, 0.56, 0.62], // delicate rose-gold
  ];
  const baubleAnchors: { x: number; y: number; z: number; r: number; col: [number, number, number] }[] = [];
  const goldenAngle = 2.399963229728653;
  const baubleCount = 96;
  for (let i = 0; i < baubleCount; i++) {
    const h = Math.min(0.9, 0.05 + Math.pow(i / baubleCount, 0.88) * 0.83 + (rand() - 0.5) * 0.025);
    const ang = i * goldenAngle + (rand() - 0.5) * 0.24;
    const { r: surfR } = getSculptedTreeRadius(h, ang);
    const depthOffset = 0.96 + rand() * 0.09; // some nestled inside boughs, some poised on outer tips!
    const outerR = surfR * depthOffset;
    // Larger statement globes on lower tiers, delicate jewels near spire
    const sizeTier = rand() < 0.25 ? 1.24 : 0.85 + rand() * 0.3;
    baubleAnchors.push({
      x: Math.cos(ang) * outerR,
      y: TREE_BASE_Y + 0.56 + h * (TREE_HEIGHT - 0.62),
      z: Math.sin(ang) * outerR,
      r: (0.2 + rand() * 0.06) * sizeTier * (1 - h * 0.4),
      col: baublePalette[Math.floor(rand() * baublePalette.length)],
    });
  }

  // 24 hanging golden teardrop icicles draped gracefully from lower outer branch tips
  const icicleAnchors: { x: number; y: number; z: number; len: number }[] = [];
  for (let i = 0; i < 24; i++) {
    const h = 0.08 + rand() * 0.52;
    const ang = (i / 24) * Math.PI * 2 + (rand() - 0.5) * 0.16;
    const { r: surfR } = getSculptedTreeRadius(h, ang);
    const r = surfR * 1.03;
    icicleAnchors.push({
      x: Math.cos(ang) * r,
      y: TREE_BASE_Y + 0.56 + h * (TREE_HEIGHT - 0.6),
      z: Math.sin(ang) * r,
      len: 0.48 + rand() * 0.34,
    });
  }

  const garlandEnd = Math.floor(ORNAMENT_COUNT * 0.36);  // 15,840 organic catenary-draped gold bead garlands!
  const fairyEnd = Math.floor(ORNAMENT_COUNT * 0.6);     // 10,560 warm amber fairy lights nestled inner & outer
  const baubleEnd = Math.floor(ORNAMENT_COUNT * 0.89);   // 12,760 varied organic satin jewel baubles
  const icicleEnd = Math.floor(ORNAMENT_COUNT * 0.945);  //  2,420 hanging golden crystal icicles
  const helixEnd = Math.floor(ORNAMENT_COUNT * 0.975);   //  1,320 delicate outer stardust whisper
  const TWO_PI = Math.PI * 2;

  for (let i = 0; i < ORNAMENT_COUNT; i++) {
    const i3 = i * 3;
    phase[i] = rand() * TWO_PI;

    const sTheta = rand() * TWO_PI;
    const sPhi = Math.acos(2 * rand() - 1);
    const sSinP = Math.sin(sPhi);
    const sR = 9 + rand() * 17;
    scatterPos[i3] = sR * sSinP * Math.cos(sTheta);
    scatterPos[i3 + 1] = 4.6 + sR * Math.cos(sPhi) * 0.52;
    scatterPos[i3 + 2] = sR * sSinP * Math.sin(sTheta);

    if (i < garlandEnd) {
      // Natural catenary-draped gold & pearl garlands sagging organically from bough to bough!
      kind[i] = 1;
      const isMain = i % 3 !== 2;
      const turns = isMain ? 4.8 : 3.9;
      const pOff = isMain ? 0.0 : Math.PI * 0.95;
      const t = Math.pow(rand(), 0.92);
      const ang = t * turns * TWO_PI + pOff;
      const swagCount = isMain ? 19.0 : 14.0;
      const swagPhase = (t * swagCount) % 1.0;
      const sag = -Math.sin(swagPhase * Math.PI) * 0.34 * (1 - t * 0.45);
      const { r: surfR } = getSculptedTreeRadius(t, ang);
      const r = surfR + (isMain ? 0.16 : 0.22) * (1 - t * 0.35) + Math.sin(swagPhase * Math.PI) * 0.06;
      const thick = (rand() - 0.5) * (isMain ? 0.095 : 0.065);
      targetPos[i3] = Math.cos(ang) * (r + thick);
      targetPos[i3 + 1] = TREE_BASE_Y + 0.62 + t * (TREE_HEIGHT - 0.68) + sag + thick * 0.6;
      targetPos[i3 + 2] = Math.sin(ang) * (r + thick);

      if (isMain) {
        const warm = rand();
        color[i3] = 1.0;
        color[i3 + 1] = 0.78 + warm * 0.16;
        color[i3 + 2] = 0.36 + warm * 0.22;
        size[i] = 1.2 + rand() * 0.55;
      } else {
        color[i3] = 0.96;
        color[i3 + 1] = 0.92;
        color[i3 + 2] = 0.78;
        size[i] = 0.95 + rand() * 0.45;
      }
    } else if (i < fairyEnd) {
      // Organic warm tungsten fairy lights nestled BOTH deep inside emerald pockets AND on outer rims
      kind[i] = 3;
      const h = Math.pow(rand(), 0.9) * 0.94;
      const theta = rand() * TWO_PI;
      const { r: surfR } = getSculptedTreeRadius(h, theta);
      const isInner = rand() < 0.35;
      const r = surfR * (isInner ? 0.78 + rand() * 0.12 : 0.96 + rand() * 0.05);
      targetPos[i3] = Math.cos(theta) * r;
      targetPos[i3 + 1] = TREE_BASE_Y + 0.56 + h * (TREE_HEIGHT - 0.58) + (rand() - 0.5) * 0.08;
      targetPos[i3 + 2] = Math.sin(theta) * r;
      const warmth = rand();
      const tintRoll = rand();
      if (!isInner && tintRoll < 0.08) {
        // Subtle ruby-crimson fairy bulb
        color[i3] = 0.98;
        color[i3 + 1] = 0.28 + warmth * 0.12;
        color[i3 + 2] = 0.3 + warmth * 0.1;
      } else if (!isInner && tintRoll < 0.15) {
        // Subtle ice-sapphire fairy bulb
        color[i3] = 0.42 + warmth * 0.16;
        color[i3 + 1] = 0.66 + warmth * 0.14;
        color[i3 + 2] = 1.0;
      } else if (!isInner && tintRoll < 0.21) {
        // Subtle emerald-mint fairy bulb
        color[i3] = 0.36;
        color[i3 + 1] = 0.9 + warmth * 0.08;
        color[i3 + 2] = 0.6 + warmth * 0.14;
      } else {
        // Classic warm tungsten champagne glow
        color[i3] = 1.0;
        color[i3 + 1] = 0.8 + warmth * 0.16;
        color[i3 + 2] = 0.42 + warmth * 0.3;
      }
      size[i] = isInner ? 1.55 + rand() * 0.7 : 1.28 + rand() * 0.55;
    } else if (i < baubleEnd) {
      // 96 satin jewel spheres with symmetric glossy upper-dome glint (consistent from all 360°!)
      kind[i] = 2;
      const anchor = baubleAnchors[i % baubleCount];
      const oTh = rand() * TWO_PI;
      const oPh = Math.acos(2 * rand() - 1);
      const sinP = Math.sin(oPh);
      const shellR = anchor.r * (0.94 + 0.06 * rand());
      targetPos[i3] = anchor.x + shellR * sinP * Math.cos(oTh);
      targetPos[i3 + 1] = anchor.y + shellR * Math.cos(oPh);
      targetPos[i3 + 2] = anchor.z + shellR * sinP * Math.sin(oTh);

      // 360° symmetric upper-crown specular gloss so baubles sparkle cleanly from EVERY camera angle!
      const ny = Math.cos(oPh);
      const specHighlight = Math.pow(Math.max(0, ny), 5.0) * 0.68;
      const diffuse = 0.52 + Math.max(0, ny) * 0.44;
      color[i3] = Math.min(1, anchor.col[0] * diffuse + specHighlight);
      color[i3 + 1] = Math.min(1, anchor.col[1] * diffuse + specHighlight);
      color[i3 + 2] = Math.min(1, anchor.col[2] * diffuse + specHighlight);
      size[i] = 1.15 + rand() * 0.4 + specHighlight * 0.35;
    } else if (i < icicleEnd) {
      // Hanging golden teardrop icicles dangling vertically off outer pine tips
      kind[i] = 2;
      const ic = icicleAnchors[i % icicleAnchors.length];
      const t = rand(); // 0 top, 1 tip
      const rad = (1 - t) * 0.06 * (0.5 + 0.5 * Math.sin(t * Math.PI));
      const a = rand() * TWO_PI;
      targetPos[i3] = ic.x + Math.cos(a) * rad;
      targetPos[i3 + 1] = ic.y - t * ic.len;
      targetPos[i3 + 2] = ic.z + Math.sin(a) * rad;
      const glint = 0.72 + (1 - t) * 0.28;
      color[i3] = 1.0 * glint;
      color[i3 + 1] = 0.88 * glint;
      color[i3 + 2] = 0.56 * glint;
      size[i] = 1.05 + (1 - t) * 0.4;
    } else if (i < helixEnd) {
      kind[i] = 4;
      const t = rand();
      const ang = t * Math.PI * 5.0;
      const r = getTreeOuterRadius(t) + 1.15 + Math.sin(t * 10.0) * 0.2;
      targetPos[i3] = Math.cos(ang) * r;
      targetPos[i3 + 1] = TREE_BASE_Y + 0.45 + t * (TREE_HEIGHT + 0.5);
      targetPos[i3 + 2] = Math.sin(ang) * r;
      color[i3] = 0.96;
      color[i3 + 1] = 0.84;
      color[i3 + 2] = 0.54;
      size[i] = 0.88 + rand() * 0.4;
    } else {
      kind[i] = 5;
      const a = rand() * TWO_PI;
      const h = rand();
      const rr = getTreeOuterRadius(h) + 0.4 + rand() * 3.0;
      targetPos[i3] = Math.cos(a) * rr;
      targetPos[i3 + 1] = TREE_BASE_Y + h * (TREE_HEIGHT + 2.0);
      targetPos[i3 + 2] = Math.sin(a) * rr;
      color[i3] = 1.0;
      color[i3 + 1] = 0.84;
      color[i3 + 2] = 0.54;
      size[i] = 0.85 + rand() * 0.55;
    }

    const bTheta = rand() * TWO_PI;
    const isRing = rand() < 0.38;
    const bPhi = isRing ? Math.PI * 0.5 + (rand() - 0.5) * 0.18 : Math.acos(2 * rand() - 1);
    const bSinP = Math.sin(bPhi);
    burstDir[i3] = bSinP * Math.cos(bTheta);
    burstDir[i3 + 1] = Math.cos(bPhi);
    burstDir[i3 + 2] = bSinP * Math.sin(bTheta);
    burstSpeed[i] = isRing ? 15 + rand() * 18 : 8 + rand() * 20;

    // Quiet distant upper-sky constellations only — clean midnight canvas behind floating 3D lyrics!
    const u = (rand() - 0.5) * 2.0;
    winterPos[i3] = u * 54.0;
    winterPos[i3 + 1] = 15.0 + rand() * 18.0;
    winterPos[i3 + 2] = -34.0 - rand() * 24.0;
    const isBrightStar = rand() < 0.04;
    winterColor[i3] = isBrightStar ? 0.72 : 0.14;
    winterColor[i3 + 1] = isBrightStar ? 0.74 : 0.17;
    winterColor[i3 + 2] = isBrightStar ? 0.82 : 0.24;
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

/** 8,000-particle razor-sharp 8-point faceted Bethlehem Crown Star seated dead-flush on top spire! */
export function buildStarParticleData(): StarParticleData {
  const rand = mulberry32(31415926);
  const targetPos = new Float32Array(STAR_PARTICLE_COUNT * 3);
  const burstDir = new Float32Array(STAR_PARTICLE_COUNT * 3);
  const burstSpeed = new Float32Array(STAR_PARTICLE_COUNT);
  const color = new Float32Array(STAR_PARTICLE_COUNT * 3);
  const size = new Float32Array(STAR_PARTICLE_COUNT);
  const phase = new Float32Array(STAR_PARTICLE_COUNT);

  const rayCount = 8;
  const ring1Start = Math.floor(STAR_PARTICLE_COUNT * 0.74);
  const ring2Start = Math.floor(STAR_PARTICLE_COUNT * 0.85);
  const coreStart = Math.floor(STAR_PARTICLE_COUNT * 0.92);
  const TWO_PI = Math.PI * 2;

  for (let i = 0; i < STAR_PARTICLE_COUNT; i++) {
    const i3 = i * 3;
    phase[i] = rand() * TWO_PI;

    if (i < ring1Start) {
      const rayIdx = i % rayCount;
      const isMajor = rayIdx % 2 === 0;
      const ang = (rayIdx / rayCount) * TWO_PI + Math.PI / 2;
      const len = isMajor ? 1.48 : 0.84;
      const t = Math.pow(rand(), 0.78);
      const widthAtT = (1 - t) * (isMajor ? 0.22 : 0.14);
      const side = (rand() - 0.5) * 2 * widthAtT;
      const depth = (rand() - 0.5) * 2 * (1 - t) * (isMajor ? 0.18 : 0.11);

      const dx = Math.cos(ang);
      const dy = Math.sin(ang);
      targetPos[i3] = dx * t * len - dy * side;
      targetPos[i3 + 1] = STAR_POSITION_Y + dy * t * len + dx * side;
      targetPos[i3 + 2] = depth;

      const hot = 1 - t * 0.45;
      color[i3] = 1.0;
      color[i3 + 1] = 0.82 + hot * 0.16;
      color[i3 + 2] = 0.44 + hot * 0.42;
      size[i] = 0.95 + hot * 0.75;
    } else if (i < ring2Start) {
      const a = rand() * TWO_PI;
      const r = 1.08 + (rand() - 0.5) * 0.04;
      const tilt = 0.36;
      targetPos[i3] = Math.cos(a) * r;
      targetPos[i3 + 1] = STAR_POSITION_Y + Math.sin(a) * r * Math.cos(tilt);
      targetPos[i3 + 2] = Math.sin(a) * r * Math.sin(tilt);
      color[i3] = 1.0;
      color[i3 + 1] = 0.88;
      color[i3 + 2] = 0.54;
      size[i] = 0.82 + rand() * 0.4;
    } else if (i < coreStart) {
      const a = rand() * TWO_PI;
      const r = 1.3 + (rand() - 0.5) * 0.04;
      const tilt = -0.52;
      targetPos[i3] = Math.cos(a) * r;
      targetPos[i3 + 1] = STAR_POSITION_Y + Math.sin(a) * r * Math.cos(tilt);
      targetPos[i3 + 2] = Math.sin(a) * r * Math.sin(tilt);
      color[i3] = 0.86;
      color[i3 + 1] = 0.94;
      color[i3 + 2] = 1.0;
      size[i] = 0.78 + rand() * 0.38;
    } else {
      const th = rand() * TWO_PI;
      const ph = Math.acos(2 * rand() - 1);
      const rr = Math.sqrt(rand()) * 0.28;
      targetPos[i3] = rr * Math.sin(ph) * Math.cos(th);
      targetPos[i3 + 1] = STAR_POSITION_Y + rr * Math.cos(ph);
      targetPos[i3 + 2] = rr * Math.sin(ph) * Math.sin(th);
      color[i3] = 1.0;
      color[i3 + 1] = 0.96;
      color[i3 + 2] = 0.86;
      size[i] = 1.2 + rand() * 0.65;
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
