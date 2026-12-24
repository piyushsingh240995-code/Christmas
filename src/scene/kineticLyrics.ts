import { LYRIC_CUES, PHASE_LYRICS_START, PHASE_OUTRO_START, PHASE_WINTER_START, TOTAL_DURATION } from './timeline';
import type { WorldChapter } from './winter3DWorld';

export type KineticLayout =
  | 'duo-serif'
  | 'wave-ride'
  | 'split-flank'
  | 'cloud-stack'
  | 'finale-card';

export type LyricZone =
  | 'upper-center'
  | 'upper-left'
  | 'upper-right'
  | 'lower-third'
  | 'flank-center'
  | 'hero-center';

export interface TimedWord {
  text: string;
  start: number;
}

export interface ShotSpec {
  pos: [number, number, number];
  look: [number, number, number];
  fov: number;
  roll: number;
  driftX: number;
  driftY: number;
  driftZ: number;
  cutHard: boolean;
  damp: number;
  flash: number;
  flashColor: string;
  dollyZoom?: number; // subtle vertigo FOV-vs-distance push on emotional/climax hits!
}

export interface KineticCue {
  id: number;
  text: string;
  subtext?: string;
  start: number;
  end: number;
  chapter: WorldChapter;
  layout: KineticLayout;
  zone: LyricZone;
  palette: 'gold' | 'ice' | 'ivory' | 'roseGold';
  words: TimedWord[];
  shot: ShotSpec;
}

/** Syllable/character-weighted vocal timing with subtle comma pauses so lyrics land dead-on sung beats! */
function splitWordsWeighted(text: string, start: number, end: number): TimedWord[] {
  const cleanTokens = text
    .replace(/\n/g, ' ')
    .split(/\s+/)
    .map((w) => w.trim())
    .filter(Boolean);
  if (cleanTokens.length === 0) return [];
  if (cleanTokens.length === 1) return [{ text: cleanTokens[0], start }];

  const weights = cleanTokens.map((tok) => {
    const letters = tok.replace(/[^a-zA-Z0-9]/g, '').length;
    const hasPause = /[,!.;:]$/.test(tok) ? 0.55 : 0;
    return Math.max(0.75, Math.min(2.2, letters * 0.16 + 0.55)) + hasPause;
  });
  const totalW = weights.reduce((a, b) => a + b, 0);
  const spreadSpan = Math.max(0.32, (end - start) * 0.78);

  let cursor = start;
  return cleanTokens.map((tok, i) => {
    const t = cursor;
    cursor += (weights[i] / totalW) * spreadSpan;
    return { text: tok, start: t };
  });
}

interface StoryboardBeat {
  chapter: Exclude<WorldChapter, 'tree'>;
  layout: KineticLayout;
  zone: LyricZone;
  shot: ShotSpec;
}

const F_GOLD = '#ffe19e';
const F_ICE = '#cbe2ff';
const F_ROSE = '#f8c8d8';
const F_IVORY = '#fff2d8';

// World-class 45-cue Hollywood storyboard weaving ALL 12 distinct post-tree 3D Christmas chapters
// matched LITERALLY to every sung lyric phrase (plus the Act I–II Tree Sanctuary = 13 worlds!):
// - bells: "Gaily they ring" / "Hark! how the bells" / "Ding, dong" / "Oh, how they pound" / "With joyful ring"
// - village: "While people sing" / "All caroling"
// - workshop: "Songs of good cheer" / "Christmas is here" / "To young and old"
// - skyflight: "Merry, merry Christmas" (twin chorus peaks w/ Santa's sleigh!)
// - train: "On, on they send" / "On without end" (Polar Express steaming across viaduct!)
// - cathedral: "Sweet silver bells" / "That is their song" / "Their joyful tone"
// - bridge: "Throw cares away" / "O'er hill and dale" (aurora mirror lake & ice bridge!)
// - plaza: "Bringing good cheer" / "Christmas is here" (Victorian skating rink & clocktower!)
// - lanterns: "Filling the air" / "From everywhere" / "To every home" (48 rising sky lanterns & lighthouse!)
// - observatory: "All seem to say" / "One seems to hear" / "Words of good cheer" (brass telescope & orrery!)
// - overlook: "Meek and the bold" / "Raising the sound" / "Telling their tale" (royal castle & flaming braziers!)
// - valley: closing serene pullback & Finale Card!
const STORYBOARD: StoryboardBeat[] = [
  // 0–3: "Gaily they ring" -> "While people sing" -> "Songs of good cheer" -> "Christmas is here"
  { chapter: 'bells', layout: 'duo-serif', zone: 'lower-third', shot: { pos: [-1.4, 2.2, 6.2], look: [0.0, 5.4, -4.6], fov: 44, roll: -0.015, driftX: 1.5, driftY: 0.18, driftZ: -0.7, cutHard: false, damp: 2.6, flash: 0.12, flashColor: F_GOLD } },
  { chapter: 'village', layout: 'duo-serif', zone: 'upper-center', shot: { pos: [-5.4, 2.9, 4.6], look: [0.0, 2.2, -9.8], fov: 45, roll: -0.014, driftX: 2.1, driftY: -0.15, driftZ: -0.9, cutHard: true, damp: 3.2, flash: 0.14, flashColor: F_ICE } },
  { chapter: 'workshop', layout: 'duo-serif', zone: 'upper-center', shot: { pos: [-1.2, 2.7, 2.8], look: [0.2, 2.3, -6.2], fov: 48, roll: 0.0, driftX: 1.4, driftY: 0.12, driftZ: -1.1, cutHard: true, damp: 2.8, flash: 0.12, flashColor: F_GOLD } },
  { chapter: 'plaza', layout: 'split-flank', zone: 'flank-center', shot: { pos: [-3.2, 3.6, 5.8], look: [0.0, 3.2, -11.5], fov: 46, roll: -0.012, driftX: 3.6, driftY: 0.25, driftZ: -1.2, cutHard: true, damp: 3.0, flash: 0.14, flashColor: F_GOLD } },

  // 4–5: First Twin Chorus ("Merry, merry, merry, merry Christmas") -> Santa's sleigh skyflight!
  { chapter: 'skyflight', layout: 'cloud-stack', zone: 'upper-left', shot: { pos: [-1.8, 5.4, 14.2], look: [0.6, 6.4, -9.0], fov: 48, roll: -0.032, driftX: 2.2, driftY: 0.4, driftZ: -1.2, cutHard: true, damp: 3.6, flash: 0.18, flashColor: F_ICE, dollyZoom: 3.5 } },
  { chapter: 'skyflight', layout: 'cloud-stack', zone: 'upper-right', shot: { pos: [2.4, 4.6, 12.6], look: [-0.6, 6.6, -9.0], fov: 46, roll: 0.034, driftX: -2.0, driftY: 0.5, driftZ: -0.8, cutHard: true, damp: 3.8, flash: 0.18, flashColor: F_ROSE, dollyZoom: -3.2 } },

  // 6–9: "On, on they send" / "On without end" / "Their joyful tone" / "To every home"
  { chapter: 'train', layout: 'duo-serif', zone: 'upper-center', shot: { pos: [-8.5, 4.8, 8.2], look: [0.0, 5.2, -12.0], fov: 46, roll: -0.018, driftX: 4.5, driftY: 0.25, driftZ: -1.0, cutHard: true, damp: 2.8, flash: 0.14, flashColor: F_ICE } },
  { chapter: 'train', layout: 'wave-ride', zone: 'upper-center', shot: { pos: [6.4, 6.8, 6.4], look: [-1.5, 4.8, -12.0], fov: 44, roll: 0.015, driftX: -3.2, driftY: -0.35, driftZ: -0.6, cutHard: false, damp: 2.4, flash: 0.06, flashColor: F_IVORY } },
  { chapter: 'cathedral', layout: 'split-flank', zone: 'flank-center', shot: { pos: [0.0, 3.2, 6.4], look: [0.0, 5.6, -20.0], fov: 48, roll: 0.0, driftX: 0.8, driftY: 0.2, driftZ: -2.0, cutHard: true, damp: 2.6, flash: 0.12, flashColor: F_GOLD } },
  { chapter: 'village', layout: 'duo-serif', zone: 'upper-right', shot: { pos: [-4.6, 2.8, 5.4], look: [-0.8, 2.4, -10.8], fov: 46, roll: 0.008, driftX: 2.2, driftY: 0.16, driftZ: -0.9, cutHard: true, damp: 2.6, flash: 0.12, flashColor: F_GOLD } },

  // 10–17: Second Verse — literal scene match for every single line!
  // 10: Hark! how the bells -> Gothic belfry establishing
  { chapter: 'bells', layout: 'duo-serif', zone: 'lower-third', shot: { pos: [-2.8, 2.4, 6.6], look: [0.0, 5.4, -4.6], fov: 45, roll: -0.012, driftX: 2.2, driftY: 0.16, driftZ: -0.8, cutHard: true, damp: 2.8, flash: 0.12, flashColor: F_IVORY } },
  // 11: Sweet silver bells -> candlelit Gothic cathedral nave
  { chapter: 'cathedral', layout: 'wave-ride', zone: 'upper-center', shot: { pos: [-1.8, 3.0, 5.4], look: [0.0, 5.8, -22.0], fov: 48, roll: -0.01, driftX: 1.6, driftY: 0.22, driftZ: -2.4, cutHard: true, damp: 2.8, flash: 0.12, flashColor: F_ICE } },
  // 12: All seem to say -> brass observatory & rotating celestial orrery!
  { chapter: 'observatory', layout: 'duo-serif', zone: 'upper-center', shot: { pos: [-2.4, 3.2, 4.2], look: [0.0, 5.4, -9.8], fov: 48, roll: -0.012, driftX: 2.6, driftY: 0.25, driftZ: -1.0, cutHard: true, damp: 2.6, flash: 0.12, flashColor: F_GOLD } },
  // 13: Throw cares away -> serene glowing aurora mirror lake & ice bridge!
  { chapter: 'bridge', layout: 'wave-ride', zone: 'upper-center', shot: { pos: [4.0, 3.4, 2.6], look: [-0.4, 4.2, -13.0], fov: 46, roll: 0.01, driftX: -2.2, driftY: 0.24, driftZ: -0.8, cutHard: true, damp: 2.4, flash: 0.1, flashColor: F_ICE } },
  // 14: Christmas is here -> warm crackling fireplace workshop hearth
  { chapter: 'workshop', layout: 'split-flank', zone: 'flank-center', shot: { pos: [-0.6, 2.3, 1.8], look: [0.2, 2.2, -6.2], fov: 46, roll: -0.012, driftX: 1.2, driftY: 0.15, driftZ: -1.0, cutHard: true, damp: 3.0, flash: 0.14, flashColor: F_GOLD } },
  // 15: Bringing good cheer -> Victorian ice-skating plaza & illuminated clocktower!
  { chapter: 'plaza', layout: 'duo-serif', zone: 'upper-left', shot: { pos: [3.8, 3.2, 4.6], look: [-0.2, 3.4, -12.0], fov: 46, roll: 0.012, driftX: -3.2, driftY: 0.22, driftZ: -1.0, cutHard: true, damp: 3.0, flash: 0.12, flashColor: F_GOLD } },
  // 16: To young and old -> workshop toy workbench & Nutcracker soldier!
  { chapter: 'workshop', layout: 'duo-serif', zone: 'upper-left', shot: { pos: [1.8, 2.6, 0.8], look: [3.2, 1.8, -5.8], fov: 46, roll: -0.01, driftX: -1.2, driftY: 0.12, driftZ: -0.8, cutHard: true, damp: 2.6, flash: 0.1, flashColor: F_IVORY } },
  // 17: Meek and the bold -> royal snow-covered Alpine castle courtyard & braziers!
  { chapter: 'overlook', layout: 'duo-serif', zone: 'upper-center', shot: { pos: [-2.4, 3.0, 2.4], look: [0.0, 5.2, -21.0], fov: 48, roll: -0.008, driftX: 2.4, driftY: 0.35, driftZ: -1.4, cutHard: true, damp: 2.8, flash: 0.14, flashColor: F_ROSE } },

  // 18: "Ding, dong, ding, dong" -> punchy worm's-eye pendulum inside Gothic Stone Belfry!
  { chapter: 'bells', layout: 'split-flank', zone: 'flank-center', shot: { pos: [-4.2, 1.8, 5.6], look: [0.4, 5.5, -4.6], fov: 44, roll: -0.044, driftX: 1.6, driftY: 0.2, driftZ: -1.0, cutHard: true, damp: 4.5, flash: 0.16, flashColor: F_GOLD, dollyZoom: 3.0 } },
  // 19–25: literal 1-to-1 lyric matches!
  // 19: "That is their song" -> candlelit Gothic cathedral nave
  { chapter: 'cathedral', layout: 'wave-ride', zone: 'upper-center', shot: { pos: [0.0, 2.8, 2.4], look: [0.0, 5.8, -22.0], fov: 46, roll: -0.012, driftX: 0.8, driftY: 0.35, driftZ: -2.4, cutHard: true, damp: 3.1, flash: 0.12, flashColor: F_IVORY } },
  // 20: "With joyful ring" -> swinging bronze cathedral bells
  { chapter: 'bells', layout: 'wave-ride', zone: 'lower-third', shot: { pos: [2.4, 2.5, 5.8], look: [0.0, 5.4, -4.6], fov: 45, roll: 0.014, driftX: -1.6, driftY: 0.18, driftZ: -0.7, cutHard: true, damp: 3.0, flash: 0.12, flashColor: F_GOLD } },
  // 21: "All caroling" -> village carolers swaying beneath streetlamps
  { chapter: 'village', layout: 'duo-serif', zone: 'upper-center', shot: { pos: [-2.8, 2.2, 4.4], look: [0.4, 2.5, -10.5], fov: 45, roll: 0.012, driftX: 2.0, driftY: 0.14, driftZ: -0.8, cutHard: true, damp: 2.8, flash: 0.1, flashColor: F_GOLD } },
  // 22: "One seems to hear" -> brass starlight observatory listening beneath stars
  { chapter: 'observatory', layout: 'duo-serif', zone: 'upper-left', shot: { pos: [3.2, 3.6, 3.4], look: [-0.8, 5.2, -9.8], fov: 47, roll: 0.01, driftX: -2.8, driftY: 0.18, driftZ: -0.9, cutHard: true, damp: 2.8, flash: 0.12, flashColor: F_IVORY } },
  // 23: "Words of good cheer" -> rotating celestial orrery & astronomer's study
  { chapter: 'observatory', layout: 'wave-ride', zone: 'upper-right', shot: { pos: [-3.8, 2.8, 2.8], look: [0.6, 5.0, -9.8], fov: 46, roll: -0.012, driftX: 2.4, driftY: 0.22, driftZ: -0.8, cutHard: false, damp: 2.6, flash: 0.08, flashColor: F_ICE } },
  // 24: "From everywhere" -> 48 paper sky lanterns rising across the fjord
  { chapter: 'lanterns', layout: 'duo-serif', zone: 'upper-left', shot: { pos: [-3.2, 3.0, 6.4], look: [1.6, 5.4, -14.5], fov: 48, roll: 0.008, driftX: 2.6, driftY: 0.42, driftZ: -1.1, cutHard: true, damp: 3.0, flash: 0.12, flashColor: F_GOLD } },
  // 25: "Filling the air" -> sweeping wide shot of lanterns filling the night sky!
  { chapter: 'lanterns', layout: 'duo-serif', zone: 'upper-center', shot: { pos: [2.8, 3.2, 6.2], look: [0.8, 5.8, -15.0], fov: 49, roll: -0.01, driftX: -3.0, driftY: 0.55, driftZ: -1.4, cutHard: false, damp: 3.2, flash: 0.1, flashColor: F_GOLD } },

  // 26–29: GRAND CLIMAX ("Oh, how they pound" / "Raising the sound" / "O'er hill and dale" / "Telling their tale")
  { chapter: 'bells', layout: 'cloud-stack', zone: 'upper-left', shot: { pos: [-3.4, 2.0, 4.8], look: [0.4, 5.6, -4.6], fov: 42, roll: -0.048, driftX: 1.5, driftY: 0.35, driftZ: -1.1, cutHard: true, damp: 4.8, flash: 0.18, flashColor: F_GOLD, dollyZoom: 5.0 } },
  { chapter: 'overlook', layout: 'cloud-stack', zone: 'upper-right', shot: { pos: [2.8, 3.4, 2.6], look: [0.0, 6.2, -21.5], fov: 47, roll: 0.025, driftX: -2.4, driftY: 0.45, driftZ: -2.2, cutHard: true, damp: 4.4, flash: 0.16, flashColor: F_ROSE, dollyZoom: -4.0 } },
  { chapter: 'bridge', layout: 'cloud-stack', zone: 'upper-left', shot: { pos: [-3.6, 3.6, 4.0], look: [0.4, 4.2, -11.5], fov: 48, roll: -0.03, driftX: 3.2, driftY: 0.45, driftZ: -1.2, cutHard: true, damp: 4.4, flash: 0.18, flashColor: F_ICE, dollyZoom: 4.2 } },
  { chapter: 'overlook', layout: 'cloud-stack', zone: 'upper-right', shot: { pos: [-3.0, 2.8, 0.8], look: [0.2, 5.8, -21.5], fov: 45, roll: -0.036, driftX: 2.8, driftY: 0.4, driftZ: -1.8, cutHard: true, damp: 4.6, flash: 0.16, flashColor: F_IVORY, dollyZoom: -4.0 } },

  // 30–33: "Gaily they ring" / "While people sing" / "Songs of good cheer" / "Christmas is here"
  { chapter: 'bells', layout: 'duo-serif', zone: 'lower-third', shot: { pos: [0.0, 2.6, 5.6], look: [0.0, 5.4, -4.6], fov: 44, roll: -0.015, driftX: 0.8, driftY: 0.2, driftZ: -0.8, cutHard: true, damp: 3.2, flash: 0.14, flashColor: F_GOLD } },
  { chapter: 'village', layout: 'wave-ride', zone: 'upper-center', shot: { pos: [2.2, 2.6, 4.8], look: [-0.2, 2.3, -9.8], fov: 45, roll: 0.01, driftX: -1.2, driftY: 0.1, driftZ: -0.3, cutHard: true, damp: 2.6, flash: 0.1, flashColor: F_IVORY } },
  { chapter: 'workshop', layout: 'duo-serif', zone: 'upper-left', shot: { pos: [-1.4, 2.5, 2.2], look: [0.2, 2.2, -6.2], fov: 46, roll: 0.008, driftX: 1.5, driftY: 0.12, driftZ: -0.9, cutHard: true, damp: 2.8, flash: 0.12, flashColor: F_GOLD } },
  { chapter: 'plaza', layout: 'split-flank', zone: 'flank-center', shot: { pos: [0.0, 3.8, 6.4], look: [0.0, 3.6, -12.5], fov: 46, roll: -0.01, driftX: 1.8, driftY: 0.24, driftZ: -1.4, cutHard: true, damp: 3.4, flash: 0.14, flashColor: F_GOLD } },

  // 34–35: Final Twin Chorus Peak ("Merry, merry, merry, merry Christmas") -> Santa's sleigh skyflight!
  { chapter: 'skyflight', layout: 'cloud-stack', zone: 'upper-right', shot: { pos: [2.2, 4.9, 13.8], look: [-0.5, 6.6, -9.0], fov: 48, roll: 0.036, driftX: -2.4, driftY: 0.45, driftZ: -1.3, cutHard: true, damp: 4.2, flash: 0.18, flashColor: F_GOLD, dollyZoom: 4.5 } },
  { chapter: 'skyflight', layout: 'cloud-stack', zone: 'upper-left', shot: { pos: [-2.4, 5.6, 12.6], look: [0.5, 6.5, -9.0], fov: 46, roll: -0.038, driftX: 2.5, driftY: 0.35, driftZ: -1.1, cutHard: true, damp: 4.2, flash: 0.18, flashColor: F_ROSE, dollyZoom: -4.2 } },

  // 36–43: Double Choral Resolution — grand farewell tour through train, bridge, cathedral, lanterns, observatory, overlook, village & valley!
  { chapter: 'train', layout: 'duo-serif', zone: 'upper-center', shot: { pos: [0.0, 5.2, 9.2], look: [0.0, 4.8, -12.0], fov: 46, roll: -0.008, driftX: 2.2, driftY: -0.2, driftZ: 0.6, cutHard: true, damp: 2.0, flash: 0.1, flashColor: F_ICE } },
  { chapter: 'bridge', layout: 'duo-serif', zone: 'upper-center', shot: { pos: [-2.0, 3.0, 3.2], look: [0.0, 4.0, -12.0], fov: 48, roll: 0.0, driftX: 1.8, driftY: 0.1, driftZ: 0.4, cutHard: true, damp: 2.0, flash: 0.08, flashColor: F_IVORY } },
  { chapter: 'cathedral', layout: 'duo-serif', zone: 'upper-center', shot: { pos: [0.0, 3.6, 6.2], look: [0.0, 5.6, -22.0], fov: 47, roll: 0.0, driftX: 0.5, driftY: -0.15, driftZ: 0.8, cutHard: true, damp: 1.8, flash: 0.08, flashColor: F_GOLD } },
  // 39: "To every home" -> glowing village chalet homes & square
  { chapter: 'village', layout: 'duo-serif', zone: 'upper-center', shot: { pos: [-1.8, 3.0, 5.4], look: [0.0, 2.4, -10.5], fov: 46, roll: 0.0, driftX: 1.4, driftY: 0.15, driftZ: 0.5, cutHard: true, damp: 1.8, flash: 0.08, flashColor: F_GOLD } },
  // 40: "On, on they send" -> Polar Express gliding onward
  { chapter: 'train', layout: 'split-flank', zone: 'flank-center', shot: { pos: [2.2, 5.0, 8.6], look: [0.0, 4.8, -12.0], fov: 47, roll: 0.0, driftX: -2.0, driftY: 0.12, driftZ: 0.5, cutHard: true, damp: 1.8, flash: 0.06, flashColor: F_ICE } },
  // 41: "On without end" -> endless floating sky lanterns drifting over harbor
  { chapter: 'lanterns', layout: 'duo-serif', zone: 'upper-center', shot: { pos: [0.0, 3.4, 6.4], look: [0.8, 5.6, -15.0], fov: 48, roll: 0.0, driftX: -1.0, driftY: 0.25, driftZ: 0.6, cutHard: true, damp: 1.6, flash: 0.06, flashColor: F_GOLD } },
  // 42: "Their joyful tone" -> golden candlelit cathedral rose window
  { chapter: 'cathedral', layout: 'duo-serif', zone: 'upper-center', shot: { pos: [1.4, 3.4, 5.4], look: [0.0, 5.8, -22.0], fov: 46, roll: 0.0, driftX: -1.0, driftY: -0.1, driftZ: 0.5, cutHard: true, damp: 1.5, flash: 0.05, flashColor: F_GOLD } },
  { chapter: 'valley', layout: 'duo-serif', zone: 'upper-center', shot: { pos: [0.0, 3.1, 13.0], look: [0.0, 2.75, -5.6], fov: 46, roll: 0.0, driftX: 0.0, driftY: 0.12, driftZ: 0.6, cutHard: true, damp: 1.2, flash: 0.02, flashColor: F_IVORY } },

  // 44: Finale Card — serene closing pullback over the glowing snowy valley, traveler & aurora!
  { chapter: 'valley', layout: 'finale-card', zone: 'hero-center', shot: { pos: [0.0, 3.4, 14.8], look: [0.0, 2.85, -6.2], fov: 47, roll: 0.0, driftX: 0.35, driftY: 0.22, driftZ: 1.2, cutHard: false, damp: 1.0, flash: 0.06, flashColor: F_GOLD } },
];

export const KINETIC_CUES: KineticCue[] = LYRIC_CUES.map((cue, idx) => {
  const beat = STORYBOARD[Math.min(idx, STORYBOARD.length - 1)];
  return {
    id: cue.id,
    text: cue.text,
    subtext: cue.subtext,
    start: cue.start,
    end: cue.end,
    chapter: beat.chapter,
    layout: beat.layout,
    zone: beat.zone,
    palette: cue.palette,
    words: splitWordsWeighted(cue.text, cue.start, cue.end),
    shot: beat.shot,
  };
});

export function getWorldChapterForTime(songTime: number): WorldChapter {
  if (songTime < PHASE_WINTER_START) return 'tree';
  if (songTime < PHASE_LYRICS_START) return 'bells';
  if (songTime >= PHASE_OUTRO_START) return 'valley';
  for (let i = KINETIC_CUES.length - 1; i >= 0; i--) {
    if (songTime >= KINETIC_CUES[i].start) {
      return KINETIC_CUES[i].chapter;
    }
  }
  return 'valley';
}

export function getKineticCueForTime(songTime: number): { cue: KineticCue; index: number } | null {
  if (songTime < PHASE_LYRICS_START - 0.08 || songTime > TOTAL_DURATION) return null;
  for (let i = 0; i < KINETIC_CUES.length; i++) {
    const cue = KINETIC_CUES[i];
    if (songTime >= cue.start && songTime < cue.end) {
      return { cue, index: i };
    }
  }
  return { cue: KINETIC_CUES[KINETIC_CUES.length - 1], index: KINETIC_CUES.length - 1 };
}

export function getRibbonYNorm(xNorm: number, elapsed: number, energyAmp: number): number {
  const x = (xNorm - 0.5) * 6.2831853;
  const amp = Math.min(1.6, Math.max(0, energyAmp));
  return (
    0.405 +
    Math.sin(x * 0.92 + elapsed * 1.12) * (0.04 + amp * 0.024) +
    Math.cos(x * 0.48 - elapsed * 0.64) * 0.016
  );
}

export function getRibbonSlopeDeg(xNorm: number, elapsed: number, energyAmp: number): number {
  const eps = 0.012;
  const y1 = getRibbonYNorm(Math.max(0, xNorm - eps), elapsed, energyAmp);
  const y2 = getRibbonYNorm(Math.min(1, xNorm + eps), elapsed, energyAmp);
  const dyFromTop = -(y2 - y1);
  const dx = eps * 2.0 * 1.35;
  return Math.max(-18, Math.min(18, (Math.atan2(dyFromTop, dx) * 180) / Math.PI));
}
