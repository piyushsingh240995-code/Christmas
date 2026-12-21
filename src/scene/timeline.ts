export const AUDIO_DURATION = 85.37; // trimmed carol.mp3 (3.22s leading silence removed — music starts immediately!)
export const TOTAL_DURATION = 90.0;  // natural choral decay melts into "Merry Christmas / by Senpai Ronzai"
export const BPM = 158;
export const BEAT_DURATION = 60 / BPM;
export const MEASURE_DURATION = BEAT_DURATION * 3; // ~1.14s

export const AUDIO_TRACK_URL = '/audio/carol.mp3';

// Choreography key timestamps locked to trimmed carol.mp3 (old - 3.22s)
export const PHASE_GATHER_END = 3.8;        // rapid sculpted assembly right as opening bells sing
export const PHASE_TREE_COMPLETE = 4.6;     // full crown star illuminated cleanly
export const PHASE_STAR_LOCK_START = 18.8;  // brass enters ("Oh, how they pound") -> crown lock
export const PHASE_STARBURST_TIME = 21.78;  // literal #1 loudest peak of the track
export const PHASE_WINTER_START = 22.18;    // shockwave clears into moonlit winter valley
export const PHASE_LYRICS_START = 23.88;    // exact "Gaily they ring" downbeat (predictive -0.20s lead)
export const PHASE_OUTRO_SWELL = 78.25;     // final slowing choral hold ("To every home...")
export const PHASE_AUDIO_FADE_START = 82.15;// gentle polish on choir's own natural decay
export const PHASE_OUTRO_START = 79.95;     // crystallizes into "Merry Christmas / by Senpai Ronzai"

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

// Trimmed (-3.22s) + predictive (-0.20s) lead so words lock DEAD-ON with every vocal consonant!
export const TREE_LYRIC_CUES: LyricCue[] = [
  { id: 100, text: 'Hark! how the bells', start: 0.0, end: 1.2, palette: 'ivory' },
  { id: 101, text: 'Sweet silver bells', start: 1.2, end: 2.42, palette: 'ice' },
  { id: 102, text: 'All seem to say', start: 2.42, end: 3.62, palette: 'gold' },
  { id: 103, text: 'Throw cares away', start: 3.62, end: 4.82, palette: 'ivory' },
  { id: 104, text: 'Christmas is here', start: 4.82, end: 6.02, palette: 'gold' },
  { id: 105, text: 'Bringing good cheer', start: 6.02, end: 7.26, palette: 'ice' },
  { id: 106, text: 'To young and old', start: 7.26, end: 8.46, palette: 'ivory' },
  { id: 107, text: 'Meek and the bold', start: 8.46, end: 9.64, palette: 'roseGold' },
  { id: 108, text: 'Ding, dong, ding, dong', start: 9.64, end: 10.82, palette: 'gold' },
  { id: 109, text: 'That is their song', start: 10.82, end: 12.04, palette: 'ice' },
  { id: 110, text: 'With joyful ring', start: 12.04, end: 13.26, palette: 'ivory' },
  { id: 111, text: 'All caroling', start: 13.26, end: 14.46, palette: 'gold' },
  { id: 112, text: 'One seems to hear', start: 14.46, end: 15.64, palette: 'ivory' },
  { id: 113, text: 'Words of good cheer', start: 15.64, end: 16.82, palette: 'ice' },
  { id: 114, text: 'From everywhere', start: 16.82, end: 18.0, palette: 'gold' },
  { id: 115, text: 'Filling the air', start: 18.0, end: 19.18, palette: 'ivory' },
  { id: 116, text: 'Oh, how they pound', start: 19.18, end: 20.38, palette: 'gold' },
  { id: 117, text: 'Raising the sound', start: 20.38, end: 21.58, palette: 'roseGold' },
  { id: 118, text: "O'er hill and dale", start: 21.58, end: 22.72, palette: 'ice' },
  { id: 119, text: 'Telling their tale', start: 22.72, end: 23.88, palette: 'ivory' },
];

// Predictive-lead 3D floating particle-morph lyrics + serene closing card
export const LYRIC_CUES: LyricCue[] = [
  { id: 0, text: 'Gaily they ring', start: 23.88, end: 25.08, palette: 'gold' },
  { id: 1, text: 'While people sing', start: 25.08, end: 26.28, palette: 'ivory' },
  { id: 2, text: 'Songs of good cheer', start: 26.28, end: 27.48, palette: 'ice' },
  { id: 3, text: 'Christmas is here', start: 27.48, end: 28.68, palette: 'gold' },
  { id: 4, text: 'Merry, merry, merry,\nmerry Christmas', start: 28.68, end: 31.03, palette: 'gold' },
  { id: 5, text: 'Merry, merry, merry,\nmerry Christmas', start: 31.03, end: 33.43, palette: 'roseGold' },
  { id: 6, text: 'On, on they send', start: 33.43, end: 34.58, palette: 'ice' },
  { id: 7, text: 'On without end', start: 34.58, end: 35.73, palette: 'ivory' },
  { id: 8, text: 'Their joyful tone', start: 35.73, end: 36.88, palette: 'gold' },
  { id: 9, text: 'To every home', start: 36.88, end: 38.06, palette: 'ice' },
  // Second verse cycle
  { id: 10, text: 'Hark! how the bells', start: 38.06, end: 39.24, palette: 'ivory' },
  { id: 11, text: 'Sweet silver bells', start: 39.24, end: 40.4, palette: 'ice' },
  { id: 12, text: 'All seem to say', start: 40.4, end: 41.54, palette: 'gold' },
  { id: 13, text: 'Throw cares away', start: 41.54, end: 42.7, palette: 'ivory' },
  { id: 14, text: 'Christmas is here', start: 42.7, end: 43.84, palette: 'gold' },
  { id: 15, text: 'Bringing good cheer', start: 43.84, end: 44.98, palette: 'ice' },
  { id: 16, text: 'To young and old', start: 44.98, end: 46.13, palette: 'ivory' },
  { id: 17, text: 'Meek and the bold', start: 46.13, end: 47.26, palette: 'roseGold' },
  { id: 18, text: 'Ding, dong, ding, dong', start: 47.26, end: 48.4, palette: 'gold' },
  { id: 19, text: 'That is their song', start: 48.4, end: 49.54, palette: 'ice' },
  { id: 20, text: 'With joyful ring', start: 49.54, end: 50.68, palette: 'ivory' },
  { id: 21, text: 'All caroling', start: 50.68, end: 51.83, palette: 'gold' },
  { id: 22, text: 'One seems to hear', start: 51.83, end: 52.98, palette: 'ivory' },
  { id: 23, text: 'Words of good cheer', start: 52.98, end: 54.13, palette: 'ice' },
  { id: 24, text: 'From everywhere', start: 54.13, end: 55.28, palette: 'gold' },
  { id: 25, text: 'Filling the air', start: 55.28, end: 56.44, palette: 'ivory' },
  // Second grand climax
  { id: 26, text: 'Oh, how they pound', start: 56.44, end: 57.58, palette: 'gold' },
  { id: 27, text: 'Raising the sound', start: 57.58, end: 58.73, palette: 'roseGold' },
  { id: 28, text: "O'er hill and dale", start: 58.73, end: 59.88, palette: 'ice' },
  { id: 29, text: 'Telling their tale', start: 59.88, end: 61.03, palette: 'ivory' },
  { id: 30, text: 'Gaily they ring', start: 61.03, end: 62.18, palette: 'gold' },
  { id: 31, text: 'While people sing', start: 62.18, end: 63.33, palette: 'ivory' },
  { id: 32, text: 'Songs of good cheer', start: 63.33, end: 64.48, palette: 'ice' },
  { id: 33, text: 'Christmas is here', start: 64.48, end: 65.63, palette: 'gold' },
  { id: 34, text: 'Merry, merry, merry,\nmerry Christmas', start: 65.63, end: 67.98, palette: 'gold' },
  { id: 35, text: 'Merry, merry, merry,\nmerry Christmas', start: 67.98, end: 70.33, palette: 'roseGold' },
  // Double choral resolution
  { id: 36, text: 'On, on they send', start: 70.33, end: 71.48, palette: 'ice' },
  { id: 37, text: 'On without end', start: 71.48, end: 72.58, palette: 'ivory' },
  { id: 38, text: 'Their joyful tone', start: 72.58, end: 73.68, palette: 'gold' },
  { id: 39, text: 'To every home', start: 73.68, end: 74.78, palette: 'ice' },
  { id: 40, text: 'On, on they send', start: 74.78, end: 75.93, palette: 'ivory' },
  { id: 41, text: 'On without end', start: 75.93, end: 77.08, palette: 'ice' },
  { id: 42, text: 'Their joyful tone', start: 77.08, end: 78.23, palette: 'gold' },
  { id: 43, text: 'To every home...', start: 78.23, end: PHASE_OUTRO_START, palette: 'ivory' },
  // Serene closing card over natural choral decay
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
