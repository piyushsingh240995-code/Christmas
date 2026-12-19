import { LYRIC_CUES, LyricCue } from './timeline';

export const PARTICLE_COUNT = 15500;

export interface LyricTargetSet {
  positions: Float32Array;
  colors: Float32Array;
}

const PALETTES: Record<LyricCue['palette'], [number, number, number][]> = {
  ivory: [
    [1.0, 0.96, 0.89],
    [0.95, 0.9, 0.78],
    [0.84, 0.92, 1.0],
  ],
  ice: [
    [0.86, 0.95, 1.0],
    [0.66, 0.84, 1.0],
    [0.98, 0.99, 1.0],
  ],
  gold: [
    [1.0, 0.89, 0.58],
    [0.96, 0.76, 0.36],
    [1.0, 0.96, 0.84],
  ],
  roseGold: [
    [1.0, 0.86, 0.74],
    [0.95, 0.7, 0.58],
    [1.0, 0.94, 0.86],
  ],
};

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

export function buildAllLyricTargets(): LyricTargetSet[] {
  const canvas = document.createElement('canvas');
  const width = 1024;
  const height = 340;
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  return LYRIC_CUES.map((cue, cueIndex) => {
    const positions = new Float32Array(PARTICLE_COUNT * 3);
    const colors = new Float32Array(PARTICLE_COUNT * 3);
    const rand = mulberry32(9001 + cueIndex * 1337);
    const palette = PALETTES[cue.palette];

    if (!ctx) return { positions, colors };

    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const lines = cue.text.split('\n');
    const isMulti = lines.length > 1;
    const isFinale = Boolean(cue.subtext);
    const longestLen = lines.reduce((m, l) => Math.max(m, l.length), 0);
    const mainSize = isFinale ? 136 : isMulti ? 94 : longestLen > 18 ? 96 : 112;

    ctx.font = `600 ${mainSize}px "Cormorant Garamond", Georgia, serif`;
    ctx.lineWidth = isFinale ? 2.4 : 1.8;
    ctx.strokeStyle = 'rgba(255,255,255,0.78)';

    if (isMulti) {
      const lineGap = mainSize * 1.06;
      const startY = height * 0.5 - ((lines.length - 1) * lineGap) / 2;
      lines.forEach((line, idx) => {
        const y = startY + idx * lineGap;
        ctx.fillText(line, width / 2, y);
        ctx.strokeText(line, width / 2, y);
      });
    } else {
      const y = isFinale ? height * 0.39 : height * 0.5;
      ctx.fillText(cue.text, width / 2, y);
      ctx.strokeText(cue.text, width / 2, y);
    }

    if (cue.subtext) {
      ctx.font = `italic 500 50px "Cormorant Garamond", Georgia, serif`;
      ctx.lineWidth = 1.1;
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.fillText(cue.subtext, width / 2, height * 0.76);
      ctx.strokeText(cue.subtext, width / 2, height * 0.76);
    }

    const img = ctx.getImageData(0, 0, width, height).data;
    const glyphCoords: number[] = [];

    for (let y = 0; y < height; y += 2) {
      for (let x = 0; x < width; x += 2) {
        const idx = (y * width + x) * 4;
        const alpha = img[idx + 3];
        if (alpha > 82) {
          glyphCoords.push(x, y, alpha / 255);
        }
      }
    }

    const totalPixels = glyphCoords.length / 3;
    const glyphParticleCount = Math.floor(PARTICLE_COUNT * 0.82);
    const worldWidth = 22.4;
    const worldHeight = worldWidth * (height / width);
    const yCenter = 4.9;

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const i3 = i * 3;
      const col = palette[Math.floor(rand() * palette.length)];

      if (i < glyphParticleCount && totalPixels > 0) {
        const p = Math.floor(rand() * totalPixels) * 3;
        const px = glyphCoords[p];
        const py = glyphCoords[p + 1];
        const pa = glyphCoords[p + 2];

        const u = px / width - 0.5;
        const v = 0.5 - py / height;

        const curveZ = -Math.pow(u * 2.0, 2) * 1.1;
        const depthJitter = (rand() - 0.5) * 0.2;

        positions[i3] = u * worldWidth + (rand() - 0.5) * 0.04;
        positions[i3 + 1] = yCenter + v * worldHeight + (rand() - 0.5) * 0.04;
        positions[i3 + 2] = curveZ + depthJitter;

        const bright = 0.94 + pa * 0.28;
        colors[i3] = Math.min(1, col[0] * bright);
        colors[i3 + 1] = Math.min(1, col[1] * bright);
        colors[i3 + 2] = Math.min(1, col[2] * bright);
      } else {
        const isGround = i >= PARTICLE_COUNT * 0.91;
        if (isGround) {
          const angle = rand() * Math.PI * 2;
          const dist = 3.0 + Math.pow(rand(), 0.7) * 34.0;
          const gx = Math.cos(angle) * dist;
          const gz = Math.sin(angle) * dist - 4.0;
          const drift =
            Math.sin(gx * 0.14) * Math.cos(gz * 0.12) * 0.9 +
            Math.sin((gx + gz) * 0.06) * 0.6;
          positions[i3] = gx;
          positions[i3 + 1] = -2.2 + drift;
          positions[i3 + 2] = gz;
          colors[i3] = 0.58;
          colors[i3 + 1] = 0.72;
          colors[i3 + 2] = 0.92;
        } else {
          const t = (rand() - 0.5) * 2.0;
          const spreadY = (rand() - 0.5) * 5.0;
          positions[i3] = t * 14.5;
          positions[i3 + 1] = yCenter + spreadY + Math.sin(t * 3.14) * 1.1;
          positions[i3 + 2] = -2.4 + (rand() - 0.5) * 5.5;
          colors[i3] = col[0] * 0.5 + 0.24;
          colors[i3 + 1] = col[1] * 0.5 + 0.3;
          colors[i3 + 2] = col[2] * 0.5 + 0.38;
        }
      }
    }

    return { positions, colors };
  });
}
