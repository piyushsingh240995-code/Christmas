import { LYRIC_CUES, LyricCue } from './timeline';

export const PARTICLE_COUNT = 16000;
export const LYRIC_WORLD_WIDTH = 20.0;

export interface LyricTargetSet {
  positions: Float32Array;
  colors: Float32Array;
}

const PALETTES: Record<LyricCue['palette'], [number, number, number][]> = {
  ivory: [
    [0.98, 0.94, 0.87],
    [0.92, 0.86, 0.74],
    [0.88, 0.92, 0.98],
  ],
  ice: [
    [0.84, 0.92, 1.0],
    [0.7, 0.84, 0.98],
    [0.96, 0.98, 1.0],
  ],
  gold: [
    [0.98, 0.85, 0.54],
    [0.92, 0.74, 0.36],
    [1.0, 0.93, 0.78],
  ],
  roseGold: [
    [0.98, 0.84, 0.72],
    [0.92, 0.72, 0.58],
    [1.0, 0.92, 0.84],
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

/** Shrinks font size cleanly until every line fits inside safeWidth with generous margins. */
function fitFontSize(
  ctx: CanvasRenderingContext2D,
  lines: string[],
  startSize: number,
  safeWidth: number,
  fontSpec: string
): number {
  let sz = startSize;
  while (sz > 38) {
    ctx.font = fontSpec.replace('{sz}', String(sz));
    let widest = 0;
    for (let i = 0; i < lines.length; i++) {
      widest = Math.max(widest, ctx.measureText(lines[i]).width);
    }
    if (widest <= safeWidth) return sz;
    sz -= 4;
  }
  return sz;
}

export function buildAllLyricTargets(): LyricTargetSet[] {
  const canvas = document.createElement('canvas');
  const width = 1024;
  const height = 340;
  const safeTextWidth = 860;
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
    const fontTemplate = isFinale
      ? '{sz}px "Great Vibes", "Cormorant Garamond", cursive, serif'
      : '{sz}px "Berkshire Swash", "Cormorant Garamond", Georgia, serif';
    const desiredSize = isFinale ? 156 : isMulti ? 88 : 104;
    const mainSize = fitFontSize(ctx, lines, desiredSize, safeTextWidth, fontTemplate);

    ctx.font = fontTemplate.replace('{sz}', String(mainSize));
    ctx.lineWidth = isFinale ? 2.6 : 1.4;
    ctx.strokeStyle = 'rgba(255,255,255,0.78)';

    if (isMulti) {
      const lineGap = mainSize * 1.18;
      const startY = height * 0.5 - ((lines.length - 1) * lineGap) / 2;
      lines.forEach((line, idx) => {
        const y = startY + idx * lineGap;
        ctx.fillText(line, width / 2, y);
        ctx.strokeText(line, width / 2, y);
      });
    } else {
      const y = isFinale ? height * 0.4 : height * 0.5;
      ctx.fillText(cue.text, width / 2, y);
      ctx.strokeText(cue.text, width / 2, y);
    }

    if (cue.subtext) {
      const subTemplate = 'italic 500 {sz}px "Cormorant Garamond", Georgia, serif';
      const subSize = fitFontSize(ctx, [cue.subtext], 46, safeTextWidth * 0.8, subTemplate);
      ctx.font = subTemplate.replace('{sz}', String(subSize));
      ctx.lineWidth = 0.9;
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.fillText(cue.subtext, width / 2, height * 0.77);
      ctx.strokeText(cue.subtext, width / 2, height * 0.77);
    }

    const img = ctx.getImageData(0, 0, width, height).data;
    const glyphCoords: number[] = [];

    for (let y = 0; y < height; y += 2) {
      for (let x = 0; x < width; x += 2) {
        const idx = (y * width + x) * 4;
        const alpha = img[idx + 3];
        if (alpha > 85) {
          glyphCoords.push(x, y, alpha / 255);
        }
      }
    }

    const totalPixels = glyphCoords.length / 3;
    const worldHeight = LYRIC_WORLD_WIDTH * (height / width);
    const yCenter = 0.0;

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const i3 = i * 3;
      const col = palette[Math.floor(rand() * palette.length)];

      if (totalPixels > 0) {
        const p = Math.floor(rand() * totalPixels) * 3;
        const px = glyphCoords[p];
        const py = glyphCoords[p + 1];
        const pa = glyphCoords[p + 2];

        const u = px / width - 0.5;
        const v = 0.5 - py / height;

        // True architectural 3D concave arc — noticeable depth & parallax as the camera drifts!
        const curveZ = -Math.pow(u * 1.9, 2) * 1.35;
        const depthJitter = (rand() - 0.5) * 0.14;

        positions[i3] = u * LYRIC_WORLD_WIDTH + (rand() - 0.5) * 0.022;
        positions[i3 + 1] = yCenter + v * worldHeight + (rand() - 0.5) * 0.022;
        positions[i3 + 2] = curveZ + depthJitter;

        const bright = 0.88 + pa * 0.12;
        colors[i3] = Math.min(1, col[0] * bright);
        colors[i3 + 1] = Math.min(1, col[1] * bright);
        colors[i3 + 2] = Math.min(1, col[2] * bright);
      }
    }

    return { positions, colors };
  });
}
