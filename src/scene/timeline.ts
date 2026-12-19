export const AUDIO_DURATION = 88.61; // exact duration of attached Watermelon Music MP3
export const TOTAL_DURATION = 93.2;  // natural choral fade melts into "Merry Christmas / by Senpai Ronzai"
export const BPM = 158;
export const BEAT_DURATION = 60 / BPM;
export const MEASURE_DURATION = BEAT_DURATION * 3; // ~1.14s

export const AUDIO_TRACK_URL = '/audio/carol.mp3';

// Choreography key timestamps locked to exact MP3 envelope & ear-verified vocal entries
export const PHASE_GATHER_END = 6.2;       // particles finish swirling inward during the intro & first lines
export const PHASE_TREE_COMPLETE = 7.4;    // crown star fully illuminates
export const PHASE_STAR_LOCK_START = 22.0; // brass enters on "Oh, how they pound" -> smooth crown lock
export const PHASE_STARBURST_TIME = 25.0;  // literal #1 loudest peak of the entire MP3 (rms=0.241)
export const PHASE_WINTER_START = 25.45;   // shockwave dissolves into moonlit winter plain
export const PHASE_LYRICS_START = 27.3;    // exact "Gaily they ring" downbeat as 3D particle lyrics emerge
export const PHASE_OUTRO_SWELL = 81.65;    // final long slowing choral hold ("To every home...")
export const PHASE_AUDIO_FADE_START = 85.4; // very gentle tail polish after choir's own natural decay
export const PHASE_OUTRO_START = 83.2;     // seamlessly crystallize into "Merry Christmas / by Senpai Ronzai"

export interface ActMarker {
  id: 'gather' | 'ascend' | 'starburst' | 'winter' | 'finale';
  label: string;
  start: number;
  end: number;
}

export const ACT_MARKERS: ActMarker[] = [
  { id: 'gather', label: 'Gather', start: 0, end: PHASE_GATHER_END },
  { id: 'ascend', label: 'Ascend', start: PHASE_GATHER_END, end: PHASE_STARBURST_TIME },
  { id: 'starburst', label: 'Starburst', start: PHASE_STARBURST_TIME, end: PHASE_LYRICS_START },
  { id: 'winter', label: 'Winter Lyrics', start: PHASE_LYRICS_START, end: PHASE_OUTRO_START },
  { id: 'finale', label: 'Finale', start: PHASE_OUTRO_START, end: TOTAL_DURATION },
];

export interface LyricCue {
  id: number;
  text: string;
  subtext?: string;
  start: number;
  end: number;
  palette: 'gold' | 'ice' | 'ivory' | 'roseGold';
}

// Ear-verified & onset-snapped lyrics during the pure-particle Christmas tree act (3.42s -> 27.3s)
// Note: 0.00s - 3.42s is the pure instrumental/hushed gathering prelude!
export const TREE_LYRIC_CUES: LyricCue[] = [
  { id: 100, text: 'Hark! how the bells', start: 3.42, end: 4.62, palette: 'ivory' },
  { id: 101, text: 'Sweet silver bells', start: 4.62, end: 5.84, palette: 'ice' },
  { id: 102, text: 'All seem to say', start: 5.84, end: 7.04, palette: 'gold' },
  { id: 103, text: 'Throw cares away', start: 7.04, end: 8.24, palette: 'ivory' },
  { id: 104, text: 'Christmas is here', start: 8.24, end: 9.44, palette: 'gold' },
  { id: 105, text: 'Bringing good cheer', start: 9.44, end: 10.68, palette: 'ice' },
  { id: 106, text: 'To young and old', start: 10.68, end: 11.88, palette: 'ivory' },
  { id: 107, text: 'Meek and the bold', start: 11.88, end: 13.06, palette: 'roseGold' },
  { id: 108, text: 'Ding, dong, ding, dong', start: 13.06, end: 14.24, palette: 'gold' },
  { id: 109, text: 'That is their song', start: 14.24, end: 15.46, palette: 'ice' },
  { id: 110, text: 'With joyful ring', start: 15.46, end: 16.68, palette: 'ivory' },
  { id: 111, text: 'All caroling', start: 16.68, end: 17.88, palette: 'gold' },
  { id: 112, text: 'One seems to hear', start: 17.88, end: 19.06, palette: 'ivory' },
  { id: 113, text: 'Words of good cheer', start: 19.06, end: 20.24, palette: 'ice' },
  { id: 114, text: 'From everywhere', start: 20.24, end: 21.42, palette: 'gold' },
  { id: 115, text: 'Filling the air', start: 21.42, end: 22.6, palette: 'ivory' },
  { id: 116, text: 'Oh, how they pound', start: 22.6, end: 23.8, palette: 'gold' },
  { id: 117, text: 'Raising the sound', start: 23.8, end: 25.0, palette: 'roseGold' },
  { id: 118, text: "O'er hill and dale", start: 25.0, end: 26.14, palette: 'ice' },
  { id: 119, text: 'Telling their tale', start: 26.14, end: 27.3, palette: 'ivory' },
];

// Ear-verified & onset-snapped 3D floating particle-morph lyrics + breathtaking finale card!
export const LYRIC_CUES: LyricCue[] = [
  { id: 0, text: 'Gaily they ring', start: 27.3, end: 28.5, palette: 'gold' },
  { id: 1, text: 'While people sing', start: 28.5, end: 29.7, palette: 'ivory' },
  { id: 2, text: 'Songs of good cheer', start: 29.7, end: 30.9, palette: 'ice' },
  { id: 3, text: 'Christmas is here', start: 30.9, end: 32.1, palette: 'gold' },
  { id: 4, text: 'Merry, merry, merry,\nmerry Christmas', start: 32.1, end: 34.45, palette: 'gold' },
  { id: 5, text: 'Merry, merry, merry,\nmerry Christmas', start: 34.45, end: 36.85, palette: 'roseGold' },
  { id: 6, text: 'On, on they send', start: 36.85, end: 38.0, palette: 'ice' },
  { id: 7, text: 'On without end', start: 38.0, end: 39.15, palette: 'ivory' },
  { id: 8, text: 'Their joyful tone', start: 39.15, end: 40.3, palette: 'gold' },
  { id: 9, text: 'To every home', start: 40.3, end: 41.48, palette: 'ice' },
  // Second verse cycle (41.48s -> 59.86s, 16 bars at ~1.149s/bar)
  { id: 10, text: 'Hark! how the bells', start: 41.48, end: 42.66, palette: 'ivory' },
  { id: 11, text: 'Sweet silver bells', start: 42.66, end: 43.82, palette: 'ice' },
  { id: 12, text: 'All seem to say', start: 43.82, end: 44.96, palette: 'gold' },
  { id: 13, text: 'Throw cares away', start: 44.96, end: 46.12, palette: 'ivory' },
  { id: 14, text: 'Christmas is here', start: 46.12, end: 47.26, palette: 'gold' },
  { id: 15, text: 'Bringing good cheer', start: 47.26, end: 48.4, palette: 'ice' },
  { id: 16, text: 'To young and old', start: 48.4, end: 49.55, palette: 'ivory' },
  { id: 17, text: 'Meek and the bold', start: 49.55, end: 50.68, palette: 'roseGold' },
  { id: 18, text: 'Ding, dong, ding, dong', start: 50.68, end: 51.82, palette: 'gold' },
  { id: 19, text: 'That is their song', start: 51.82, end: 52.96, palette: 'ice' },
  { id: 20, text: 'With joyful ring', start: 52.96, end: 54.1, palette: 'ivory' },
  { id: 21, text: 'All caroling', start: 54.1, end: 55.25, palette: 'gold' },
  { id: 22, text: 'One seems to hear', start: 55.25, end: 56.4, palette: 'ivory' },
  { id: 23, text: 'Words of good cheer', start: 56.4, end: 57.55, palette: 'ice' },
  { id: 24, text: 'From everywhere', start: 57.55, end: 58.7, palette: 'gold' },
  { id: 25, text: 'Filling the air', start: 58.7, end: 59.86, palette: 'ivory' },
  // Second grand climax (59.86s -> 73.75s)
  { id: 26, text: 'Oh, how they pound', start: 59.86, end: 61.0, palette: 'gold' },
  { id: 27, text: 'Raising the sound', start: 61.0, end: 62.15, palette: 'roseGold' },
  { id: 28, text: "O'er hill and dale", start: 62.15, end: 63.3, palette: 'ice' },
  { id: 29, text: 'Telling their tale', start: 63.3, end: 64.45, palette: 'ivory' },
  { id: 30, text: 'Gaily they ring', start: 64.45, end: 65.6, palette: 'gold' },
  { id: 31, text: 'While people sing', start: 65.6, end: 66.75, palette: 'ivory' },
  { id: 32, text: 'Songs of good cheer', start: 66.75, end: 67.9, palette: 'ice' },
  { id: 33, text: 'Christmas is here', start: 67.9, end: 69.05, palette: 'gold' },
  { id: 34, text: 'Merry, merry, merry,\nmerry Christmas', start: 69.05, end: 71.4, palette: 'gold' },
  { id: 35, text: 'Merry, merry, merry,\nmerry Christmas', start: 71.4, end: 73.75, palette: 'roseGold' },
  // Full double choral resolution (73.75s -> 83.2s)
  { id: 36, text: 'On, on they send', start: 73.75, end: 74.9, palette: 'ice' },
  { id: 37, text: 'On without end', start: 74.9, end: 76.0, palette: 'ivory' },
  { id: 38, text: 'Their joyful tone', start: 76.0, end: 77.1, palette: 'gold' },
  { id: 39, text: 'To every home', start: 77.1, end: 78.2, palette: 'ice' },
  { id: 40, text: 'On, on they send', start: 78.2, end: 79.35, palette: 'ivory' },
  { id: 41, text: 'On without end', start: 79.35, end: 80.5, palette: 'ice' },
  { id: 42, text: 'Their joyful tone', start: 80.5, end: 81.65, palette: 'gold' },
  { id: 43, text: 'To every home...', start: 81.65, end: PHASE_OUTRO_START, palette: 'ivory' },
  // Unforgettable "nailed it" ending card shimmering over the natural choral decay!
  {
    id: 44,
    text: 'Merry Christmas',
    subtext: 'by Senpai Ronzai',
    start: PHASE_OUTRO_START,
    end: TOTAL_DURATION,
    palette: 'gold',
  },
];

export function getActForTime(t: number): ActMarker {
  for (let i = ACT_MARKERS.length - 1; i >= 0; i--) {
    if (t >= ACT_MARKERS[i].start) return ACT_MARKERS[i];
  }
  return ACT_MARKERS[0];
}

export function getLyricForTime(t: number): LyricCue | null {
  if (t >= PHASE_LYRICS_START) {
    for (let i = 0; i < LYRIC_CUES.length; i++) {
      const cue = LYRIC_CUES[i];
      if (t >= cue.start && t < cue.end) return cue;
    }
    return LYRIC_CUES[LYRIC_CUES.length - 1];
  }
  for (let i = 0; i < TREE_LYRIC_CUES.length; i++) {
    const cue = TREE_LYRIC_CUES[i];
    if (t >= cue.start && t < cue.end) return cue;
  }
  return null;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const k = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return k * k * (3 - 2 * k);
}

export function formatTime(seconds: number, maxDuration = TOTAL_DURATION): string {
  const clamped = Math.max(0, Math.min(maxDuration, seconds));
  const m = Math.floor(clamped / 60);
  const s = Math.floor(clamped % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}
