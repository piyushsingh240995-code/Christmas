import { forwardRef, useImperativeHandle, useRef } from 'react';
import {
  getKineticCueForTime,
  getRibbonSlopeDeg,
  getRibbonYNorm,
  KineticCue,
  LyricZone,
} from '../scene/kineticLyrics';
import { PHASE_LYRICS_START } from '../scene/timeline';

export interface KineticTypographyHandle {
  update: (
    songTime: number,
    elapsed: number,
    beatPulse: number,
    energyAmp: number,
    kickPulse: number,
    vocalCrescendo: number
  ) => void;
  reset: () => void;
}

const FONT_SERIF = "'Cormorant Garamond', Georgia, serif";
const FONT_CONDENSED = "'Barlow Condensed', Impact, sans-serif";
const FONT_SCRIPT = "'Great Vibes', cursive";

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function isWarmWord(text: string): boolean {
  return /merry|christmas|cheer|gold|bell|ring|dong|ding|joyful|song/i.test(text);
}

/**
 * Responsive safe-frame kinetic typography overlay:
 *  - Every layout lives inside a single centered aspect-safe box (identical proportions across phone, tablet, laptop & ultrawide!)
 *  - Subtle, classy beat-synced luminance glow (warm champagne-gold on festive words, crisp frost on winter words) matching the tree's beat pulse!
 */
function getZoneStyle(zone: LyricZone): string {
  switch (zone) {
    case 'upper-left':
      return 'align-items:flex-start;justify-content:flex-start;padding:8% 0 0 6%;text-align:left;';
    case 'upper-right':
      return 'align-items:flex-end;justify-content:flex-start;padding:8% 6% 0 0;text-align:right;';
    case 'lower-third':
      return 'align-items:center;justify-content:flex-end;padding:0 0 11% 0;text-align:center;';
    case 'hero-center':
      return 'align-items:center;justify-content:center;padding-bottom:20%;text-align:center;';
    case 'flank-center':
      return 'align-items:center;justify-content:center;padding-bottom:10%;text-align:center;';
    default:
      return 'align-items:center;justify-content:flex-start;padding-top:10%;text-align:center;';
  }
}

function getScrimGradient(zone: LyricZone): string {
  switch (zone) {
    case 'upper-left':
      return 'radial-gradient(ellipse 56% 44% at 24% 26%, rgba(2,5,14,0.62) 0%, rgba(2,5,14,0.26) 60%, rgba(2,5,14,0) 100%)';
    case 'upper-right':
      return 'radial-gradient(ellipse 56% 44% at 76% 26%, rgba(2,5,14,0.62) 0%, rgba(2,5,14,0.26) 60%, rgba(2,5,14,0) 100%)';
    case 'lower-third':
      return 'radial-gradient(ellipse 70% 38% at 50% 82%, rgba(2,5,14,0.68) 0%, rgba(2,5,14,0.28) 58%, rgba(2,5,14,0) 100%)';
    default:
      return 'radial-gradient(ellipse 72% 48% at 50% 26%, rgba(2,5,14,0.58) 0%, rgba(2,5,14,0.24) 58%, rgba(2,5,14,0) 100%)';
  }
}

function buildCueMarkup(cue: KineticCue): string {
  if (cue.layout === 'finale-card') {
    return `
      <div class="kinetic-inner" style="display:flex;flex-direction:column;${getZoneStyle('hero-center')}width:100%;height:100%;">
        <div data-kword="0" data-warm="1" style="font-family:${FONT_SCRIPT};font-size:clamp(2.8rem, 11vmin, 7.6rem);line-height:1.05;color:#fff9ec;letter-spacing:0.01em;opacity:0;will-change:transform,opacity;">
          Merry Christmas
        </div>
        <div data-kword="1" data-warm="1" style="margin-top:0.55rem;font-family:${FONT_SERIF};font-style:italic;font-weight:500;font-size:clamp(1.05rem, 2.8vmin, 1.9rem);letter-spacing:0.18em;color:rgba(245,218,154,0.95);opacity:0;will-change:transform,opacity;">
          ${escapeHtml(cue.subtext || 'by Senpai Ronzai')}
        </div>
      </div>
    `;
  }

  if (cue.layout === 'cloud-stack') {
    const alignItems = cue.zone === 'upper-right' ? 'flex-end' : 'flex-start';
    const items = cue.words
      .map((w, idx) => {
        const warm = isWarmWord(w.text) ? '1' : '0';
        const col = warm === '1' ? '#ffe5a3' : '#f7fbff';
        return `
          <div
            data-kword="${idx}"
            data-warm="${warm}"
            style="font-family:${FONT_CONDENSED};font-weight:900;font-style:italic;text-transform:uppercase;font-size:clamp(2.25rem, 9.4vmin, 6.1rem);line-height:0.86;letter-spacing:0.015em;color:${col};opacity:0;white-space:nowrap;will-change:transform,opacity;"
          >
            ${escapeHtml(w.text)}
          </div>
        `;
      })
      .join('');
    return `
      <div class="kinetic-inner kinetic-cloud-stack" style="display:flex;flex-direction:column;align-items:${alignItems};justify-content:flex-start;width:100%;height:100%;padding:9% 6% 0 6%;transform-style:preserve-3d;will-change:transform;">
        ${items}
      </div>
    `;
  }

  if (cue.layout === 'split-flank') {
    const mid = Math.ceil(cue.words.length / 2);
    const leftHtml = cue.words
      .slice(0, mid)
      .map((w, i) => {
        const warm = isWarmWord(w.text) ? '1' : '0';
        return `
          <span data-kword="${i}" data-warm="${warm}" style="display:inline-block;font-family:${FONT_SERIF};font-weight:400;text-transform:uppercase;font-size:clamp(1.35rem, 5.2vmin, 3.85rem);letter-spacing:0.15em;color:#ffffff;opacity:0;will-change:transform,opacity;">
            ${escapeHtml(w.text)}
          </span>
        `;
      })
      .join('');
    const rightHtml = cue.words
      .slice(mid)
      .map((w, i) => {
        const warm = isWarmWord(w.text) ? '1' : '0';
        return `
          <span data-kword="${mid + i}" data-warm="${warm}" style="display:inline-block;font-family:${FONT_SERIF};font-weight:400;text-transform:uppercase;font-size:clamp(1.35rem, 5.2vmin, 3.85rem);letter-spacing:0.15em;color:#ffffff;opacity:0;will-change:transform,opacity;">
            ${escapeHtml(w.text)}
          </span>
        `;
      })
      .join('');
    return `
      <div class="kinetic-inner" style="width:100%;display:grid;grid-template-columns:1fr minmax(12%, 18%) 1fr;align-items:center;padding-bottom:10%;gap:0.5rem;">
        <div style="display:flex;flex-wrap:wrap;justify-content:flex-end;gap:0.35em 0.6em;text-align:right;">${leftHtml}</div>
        <div></div>
        <div style="display:flex;flex-wrap:wrap;justify-content:flex-start;gap:0.35em 0.6em;text-align:left;">${rightHtml}</div>
      </div>
    `;
  }

  if (cue.layout === 'wave-ride') {
    const n = cue.words.length;
    const spans = cue.words
      .map((w, i) => {
        const xNorm = n === 1 ? 0.5 : 0.2 + (i / (n - 1)) * 0.6;
        const isCenter = Math.abs(xNorm - 0.5) < 0.14;
        const warm = isWarmWord(w.text) ? '1' : '0';
        const fontSize = isCenter ? 'clamp(1.7rem, 6.2vmin, 4.3rem)' : 'clamp(1.4rem, 4.8vmin, 3.3rem)';
        return `
          <span
            data-kword="${i}"
            data-xnorm="${xNorm.toFixed(3)}"
            data-center="${isCenter ? '1' : '0'}"
            data-warm="${warm}"
            style="position:absolute;left:${(xNorm * 100).toFixed(1)}%;top:${isCenter ? '26' : '60'}%;font-family:${FONT_SERIF};font-weight:${isCenter ? '500' : '600'};font-style:${isCenter ? 'normal' : 'italic'};font-size:${fontSize};letter-spacing:${isCenter ? '0.09em' : '0.03em'};color:#ffffff;opacity:0;white-space:nowrap;will-change:transform,opacity;"
          >
            ${escapeHtml(w.text)}
          </span>
        `;
      })
      .join('');
    return `<div class="kinetic-inner" style="position:relative;width:100%;height:100%;">${spans}</div>`;
  }

  // Default: 'duo-serif' — positioned cleanly inside the cue's open negative-space zone
  const spans = cue.words
    .map((w, i) => {
      const warm = isWarmWord(w.text) ? '1' : '0';
      return `
        <span data-kword="${i}" data-warm="${warm}" style="display:inline-block;font-family:${FONT_SERIF};font-weight:400;text-transform:uppercase;font-size:clamp(1.65rem, 6.2vmin, 4.65rem);letter-spacing:0.15em;color:#ffffff;opacity:0;will-change:transform,opacity;white-space:nowrap;">
          ${escapeHtml(w.text)}
        </span>
      `;
    })
    .join('');
  const justifyRow =
    cue.zone === 'upper-left'
      ? 'flex-start'
      : cue.zone === 'upper-right'
        ? 'flex-end'
        : 'center';
  return `
    <div class="kinetic-inner" style="width:100%;height:100%;display:flex;flex-direction:column;${getZoneStyle(cue.zone)}">
      <div style="display:flex;flex-wrap:wrap;justify-content:${justifyRow};gap:0.18em 0.55em;max-width:84%;">
        ${spans}
      </div>
    </div>
  `;
}

export const KineticTypographyLayer = forwardRef<KineticTypographyHandle>(
  function KineticTypographyLayer(_, ref) {
    const scrimRef = useRef<HTMLDivElement | null>(null);
    const containerRef = useRef<HTMLDivElement | null>(null);
    const activeCueIdRef = useRef<number>(-999);
    const wordElsRef = useRef<HTMLElement[]>([]);
    const innerRef = useRef<HTMLElement | null>(null);

    const reset = () => {
      activeCueIdRef.current = -999;
      wordElsRef.current = [];
      innerRef.current = null;
      if (scrimRef.current) scrimRef.current.style.opacity = '0';
      if (containerRef.current) {
        containerRef.current.innerHTML = '';
        containerRef.current.style.opacity = '0';
      }
    };

    useImperativeHandle(ref, () => ({
      reset,
      update: (songTime, elapsed, beatPulse, energyAmp, kickPulse, vocalCrescendo) => {
        const host = containerRef.current;
        if (!host) return;

        if (songTime < PHASE_LYRICS_START - 0.08) {
          if (activeCueIdRef.current !== -999) reset();
          return;
        }

        const found = getKineticCueForTime(songTime);
        if (!found) {
          if (scrimRef.current) scrimRef.current.style.opacity = '0';
          host.style.opacity = '0';
          return;
        }
        const { cue, index } = found;

        if (cue.id !== activeCueIdRef.current) {
          activeCueIdRef.current = cue.id;
          if (scrimRef.current) {
            scrimRef.current.style.background = getScrimGradient(cue.zone);
            scrimRef.current.style.opacity = cue.layout === 'finale-card' ? '0.65' : '1';
          }
          host.innerHTML = buildCueMarkup(cue);
          innerRef.current = host.querySelector('.kinetic-inner');
          wordElsRef.current = Array.from(host.querySelectorAll<HTMLElement>('[data-kword]'));
        }

        const cueAge = Math.max(0, songTime - cue.start);
        const timeLeft = Math.max(0, cue.end - songTime);
        const isFinale = cue.layout === 'finale-card';
        const exitAlpha = isFinale ? 1 : Math.min(1, timeLeft / 0.18);
        host.style.opacity = exitAlpha.toFixed(3);

        // Warm champagne-gold audio-reactive glow locked tightly to every kick drum beat & vocal crescendo
        const goldGlow = Math.min(1.0, kickPulse * 0.92 + vocalCrescendo * 0.72);
        const pulseScale = kickPulse * 0.032 + vocalCrescendo * 0.018;
        const glowRadiusOuter = (10 + goldGlow * 22).toFixed(1);
        const glowRadiusInner = (4 + goldGlow * 10).toFixed(1);
        const baseShadowWarm = (0.14 + goldGlow * 0.44).toFixed(2);
        const outerShadowWarm = (0.08 + goldGlow * 0.34).toFixed(2);

        const inner = innerRef.current;
        if (inner && cue.layout === 'cloud-stack') {
          const sideSign = index % 2 === 0 ? -1 : 1;
          const swayX = 11 + Math.sin(elapsed * 1.15) * 2.2;
          const swayY = sideSign * (18 + Math.cos(elapsed * 0.92) * 3.0);
          const swayZ = sideSign * 4.5 + Math.sin(elapsed * 1.25) * 1.4;
          const zoom = 0.96 + Math.min(0.1, cueAge * 0.04) + beatPulse * 0.016 + kickPulse * 0.018;
          inner.style.transform = `perspective(900px) rotateX(${swayX.toFixed(2)}deg) rotateY(${swayY.toFixed(2)}deg) rotateZ(${swayZ.toFixed(2)}deg) scale(${zoom.toFixed(3)})`;
        }

        const wordEls = wordElsRef.current;
        for (let i = 0; i < wordEls.length; i++) {
          const el = wordEls[i];
          const warm = el.dataset.warm === '1';

          // Razor-sharp legibility drop shadows + dynamic warm golden kick/vocal pulse (zero CSS blur thrash!)
          const innerAlpha = warm ? Math.min(0.72, parseFloat(baseShadowWarm) * 1.25).toFixed(2) : baseShadowWarm;
          const outerAlpha = warm ? Math.min(0.56, parseFloat(outerShadowWarm) * 1.2).toFixed(2) : outerShadowWarm;
          el.style.textShadow =
            `0 2px 5px rgba(2,4,10,0.98), 0 4px 16px rgba(2,4,10,0.95), 0 8px 30px rgba(2,4,10,0.85), ` +
            `0 0 ${glowRadiusInner}px rgba(255,208,108,${innerAlpha}), ` +
            `0 0 ${glowRadiusOuter}px rgba(255,208,108,${outerAlpha})`;

          if (cue.layout === 'finale-card') {
            if (i === 0) {
              const p = Math.min(1, cueAge / 1.15);
              const e = 1 - Math.pow(1 - p, 3);
              el.style.opacity = e.toFixed(3);
              el.style.transform = `translate3d(0, ${((1 - e) * 18).toFixed(1)}px, 0) scale(${(0.95 + e * 0.05 + pulseScale * 0.5).toFixed(3)})`;
            } else {
              const p = Math.max(0, Math.min(1, (cueAge - 0.55) / 1.05));
              const e = 1 - Math.pow(1 - p, 3);
              el.style.opacity = e.toFixed(3);
              el.style.transform = `translate3d(0, ${((1 - e) * 12).toFixed(1)}px, 0)`;
            }
            continue;
          }

          const wordMeta = cue.words[i];
          if (!wordMeta) continue;
          const wAge = songTime - wordMeta.start;
          if (wAge < -0.02) {
            el.style.opacity = '0';
            continue;
          }

          if (cue.layout === 'cloud-stack') {
            const p = Math.max(0, Math.min(1, wAge / 0.16));
            const e = 1 - Math.pow(1 - p, 4);
            const zPush = (1 - e) * 115;
            const sc = 1.22 - e * 0.22 + pulseScale;
            el.style.opacity = e.toFixed(3);
            el.style.transform = `translate3d(0, ${((1 - e) * -10).toFixed(1)}px, ${zPush.toFixed(1)}px) scale(${sc.toFixed(3)})`;
          } else if (cue.layout === 'wave-ride') {
            const p = Math.max(0, Math.min(1, wAge / 0.15));
            const e = 1 - Math.pow(1 - p, 3);
            const xNorm = parseFloat(el.dataset.xnorm || '0.5');
            const isCenter = el.dataset.center === '1';
            el.style.opacity = e.toFixed(3);
            if (isCenter) {
              const floatY = Math.sin(elapsed * 1.15) * 0.7;
              el.style.top = '26%';
              el.style.transform = `translate(-50%, calc(-50% + ${(floatY + (1 - e) * 1.2).toFixed(2)}%)) scale(${(0.94 + e * 0.06 + pulseScale * 0.85).toFixed(3)})`;
            } else {
              const yNormFromBottom = getRibbonYNorm(xNorm, elapsed, energyAmp);
              const topPct = (1 - yNormFromBottom) * 100 - 6.0;
              const slopeDeg = getRibbonSlopeDeg(xNorm, elapsed, energyAmp);
              el.style.top = `${topPct.toFixed(2)}%`;
              el.style.transform = `translate(-50%, -50%) rotate(${slopeDeg.toFixed(1)}deg) scale(${(0.92 + e * 0.08 + pulseScale * 0.8).toFixed(3)})`;
            }
          } else if (cue.layout === 'split-flank') {
            const p = Math.max(0, Math.min(1, wAge / 0.16));
            const e = 1 - Math.pow(1 - p, 3);
            const isLeft = i < Math.ceil(wordEls.length / 2);
            const xSlide = (1 - e) * (isLeft ? -22 : 22);
            el.style.opacity = e.toFixed(3);
            el.style.transform = `translate3d(${xSlide.toFixed(1)}px, 0, 0) scale(${(0.96 + e * 0.04 + pulseScale * 0.85).toFixed(3)})`;
          } else {
            const p = Math.max(0, Math.min(1, wAge / 0.18));
            const e = 1 - Math.pow(1 - p, 3);
            el.style.opacity = e.toFixed(3);
            el.style.transform = `translate3d(0, ${((1 - e) * 10).toFixed(1)}px, 0) scale(${(0.97 + e * 0.03 + pulseScale * 0.8).toFixed(3)})`;
          }
        }
      },
    }));

    return (
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[10] flex items-center justify-center overflow-hidden"
      >
        {/* Subtle feathered backing scrim — activates ONLY during lyric chapters so Act I–II tree stays pure */}
        <div
          ref={scrimRef}
          className="absolute inset-0 pointer-events-none transition-opacity duration-300"
          style={{
            opacity: 0,
            background:
              'radial-gradient(ellipse 68% 46% at 50% 42%, rgba(2,5,14,0.42) 0%, rgba(2,5,14,0.18) 56%, rgba(2,5,14,0) 100%)',
          }}
        />
        {/* Single centered aspect-safe stage keeps identical framing on mobile, laptop & ultrawide */}
        <div
          ref={containerRef}
          className="relative flex items-center justify-center"
          style={{ width: 'min(92vw, 1340px)', height: 'min(86vh, 860px)', opacity: 0 }}
        />
      </div>
    );
  }
);
