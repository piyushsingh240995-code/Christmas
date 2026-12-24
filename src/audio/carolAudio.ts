import {
  AUDIO_DURATION,
  AUDIO_TRACK_URL,
  PHASE_AUDIO_FADE_START,
  PHASE_OUTRO_START,
  PHASE_STARBURST_TIME,
  TOTAL_DURATION,
} from '../scene/timeline';

export interface AudioAnalysis {
  waveform: Float32Array;
  frequency: Uint8Array;
  bass: number;
  mid: number;
  treble: number;
  energy: number;
  beatPulse: number;
  kickPulse: number;
  vocalCrescendo: number;
  waveformPeak: number;
  climaxEnergy: number;
}

export class CarolAudioEngine {
  private audioEl: HTMLAudioElement;
  private ctx: AudioContext | null = null;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private analyser: AnalyserNode | null = null;
  private trackGain: GainNode | null = null;
  private masterGain: GainNode | null = null;
  private exportDest: MediaStreamAudioDestinationNode | null = null;

  private isPlaying = false;
  private isMuted = false;
  private isEnded = false;
  private volume = 0.92;
  private audioDuration = AUDIO_DURATION;
  private virtualTime = 0;
  private inOutroTail = false;
  private outroChimeFired = false;
  private lastClockMs = 0;
  private onDurationChange?: (dur: number) => void;

  // Pre-allocated analysis buffers (zero GC)
  public readonly waveform = new Float32Array(256);
  public readonly frequency = new Uint8Array(256);
  private smoothBass = 0;
  private smoothMid = 0;
  private smoothTreble = 0;
  private smoothEnergy = 0;
  private smoothPeak = 0;

  // Real-time adaptive onset/kick/vocal-crescendo detector state
  private avgEnergy = 0.04;
  private avgKick = 0.05;
  private avgVocal = 0.05;
  private beatPulse = 0;
  private kickPulse = 0;
  private vocalCrescendo = 0;
  private lastBeatTime = -1;
  private lastKickTime = -1;

  constructor(onDurationChange?: (dur: number) => void) {
    this.onDurationChange = onDurationChange;
    const el = new Audio(AUDIO_TRACK_URL);
    el.preload = 'auto';
    el.crossOrigin = 'anonymous';
    el.volume = 1.0;

    el.addEventListener('loadedmetadata', () => {
      if (Number.isFinite(el.duration) && el.duration > 1) {
        this.audioDuration = el.duration;
        this.onDurationChange?.(TOTAL_DURATION);
      }
    });
    el.addEventListener('ended', () => {
      // Smoothly roll into the soft visual/chime outro instead of cutting off abruptly!
      if (!this.inOutroTail) {
        this.inOutroTail = true;
        this.virtualTime = Math.max(this.audioDuration, PHASE_OUTRO_START);
        this.lastClockMs = performance.now();
        this.triggerOutroChime();
      }
    });

    this.audioEl = el;
  }

  private ensureGraph(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const source = ctx.createMediaElementSource(this.audioEl);
    const trackGain = ctx.createGain();
    trackGain.gain.value = 1.0;

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    analyser.smoothingTimeConstant = 0.68;

    const masterGain = ctx.createGain();
    masterGain.gain.value = this.isMuted ? 0 : this.volume;

    source.connect(trackGain);
    trackGain.connect(analyser);
    analyser.connect(masterGain);
    masterGain.connect(ctx.destination);

    this.ctx = ctx;
    this.sourceNode = source;
    this.trackGain = trackGain;
    this.analyser = analyser;
    this.masterGain = masterGain;
  }

  /** Returns a live MediaStream carrying the decoded track + outro chime for video recording. */
  public getExportAudioStream(): MediaStream | null {
    this.ensureGraph();
    if (!this.ctx || !this.masterGain) return null;
    if (!this.exportDest && typeof this.ctx.createMediaStreamDestination === 'function') {
      this.exportDest = this.ctx.createMediaStreamDestination();
      // Tap off trackGain? Tap off analyser so master mute doesn't silence exported video audio!
      if (this.analyser) {
        this.analyser.connect(this.exportDest);
      } else {
        this.masterGain.connect(this.exportDest);
      }
    }
    return this.exportDest ? this.exportDest.stream : null;
  }

  /** Whisper-soft crystalline bell shimmer blooming beneath the choir's natural final resolution. */
  private triggerOutroChime(): void {
    if (this.outroChimeFired || !this.ctx || !this.masterGain) return;
    this.outroChimeFired = true;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    // Delicate airy holiday resolution harmonics timed gently behind the decaying choir
    const freqs = [293.66, 392.0, 587.33, 783.99, 1174.66];
    freqs.forEach((hz, idx) => {
      const start = now + idx * 0.14;
      const osc = ctx.createOscillator();
      const overtone = ctx.createOscillator();
      const g = ctx.createGain();
      const gOver = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(hz, start);
      overtone.type = 'triangle';
      overtone.frequency.setValueAtTime(hz * 2.0, start);

      const amp = idx < 2 ? 0.045 : 0.032;
      const tail = 5.6 - idx * 0.35;
      g.gain.setValueAtTime(0.0001, start);
      g.gain.linearRampToValueAtTime(amp, start + 0.12);
      g.gain.exponentialRampToValueAtTime(0.0001, start + tail);

      gOver.gain.setValueAtTime(0.14, start);
      gOver.gain.exponentialRampToValueAtTime(0.0001, start + tail * 0.38);

      osc.connect(g);
      overtone.connect(gOver);
      gOver.connect(g);
      g.connect(this.masterGain!);

      osc.start(start);
      overtone.start(start);
      osc.stop(start + tail + 0.08);
      overtone.stop(start + tail + 0.08);
      osc.onended = () => {
        osc.disconnect();
        overtone.disconnect();
        g.disconnect();
        gOver.disconnect();
      };
    });
  }

  public getDuration(): number {
    return TOTAL_DURATION;
  }

  public play(fromTime?: number): void {
    this.ensureGraph();
    const target =
      fromTime !== undefined
        ? Math.max(0, Math.min(TOTAL_DURATION, fromTime))
        : this.isEnded || this.virtualTime >= TOTAL_DURATION - 0.1
        ? 0
        : this.virtualTime;

    this.isEnded = false;
    this.isPlaying = true;
    this.virtualTime = target;
    this.lastClockMs = performance.now();

    if (target < this.audioDuration - 0.12) {
      this.inOutroTail = false;
      this.outroChimeFired = false;
      if (this.trackGain && this.ctx) {
        this.trackGain.gain.cancelScheduledValues(this.ctx.currentTime);
        this.trackGain.gain.setValueAtTime(this.computeFadeGain(target), this.ctx.currentTime);
      }
      try {
        this.audioEl.currentTime = Math.min(this.audioDuration - 0.05, target);
      } catch {
        // Ignore seek before metadata ready
      }
      this.audioEl.play().catch(() => {});
    } else {
      this.inOutroTail = true;
      this.audioEl.pause();
      if (target < this.audioDuration + 1.2) {
        this.triggerOutroChime();
      }
    }
  }

  public pause(): void {
    this.audioEl.pause();
    this.isPlaying = false;
  }

  public seek(songTime: number): void {
    const clamped = Math.max(0, Math.min(TOTAL_DURATION, songTime));
    this.virtualTime = clamped;
    this.lastClockMs = performance.now();
    this.isEnded = clamped >= TOTAL_DURATION - 0.05;

    if (clamped < this.audioDuration - 0.12) {
      this.inOutroTail = false;
      this.outroChimeFired = false;
      if (this.trackGain && this.ctx) {
        this.trackGain.gain.setTargetAtTime(this.computeFadeGain(clamped), this.ctx.currentTime, 0.03);
      }
      try {
        this.audioEl.currentTime = Math.min(this.audioDuration - 0.05, clamped);
      } catch {
        // Ignore
      }
      if (this.isPlaying) {
        this.audioEl.play().catch(() => {});
      }
    } else {
      this.inOutroTail = true;
      this.audioEl.pause();
      if (this.isPlaying && clamped < this.audioDuration + 1.2) {
        this.outroChimeFired = false;
        this.triggerOutroChime();
      }
    }
  }

  public setMuted(muted: boolean): void {
    this.isMuted = muted;
    this.audioEl.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : this.volume, this.ctx.currentTime, 0.03);
    }
  }

  public setVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx && !this.isMuted) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.03);
    }
  }

  private computeFadeGain(t: number): number {
    if (t <= PHASE_AUDIO_FADE_START) return 1.0;
    const span = Math.max(0.5, this.audioDuration - PHASE_AUDIO_FADE_START);
    const p = Math.max(0, Math.min(1, (t - PHASE_AUDIO_FADE_START) / span));
    // Gentle cosine polish on the final decaying tail only — keeps choir's real ending intact!
    return Math.pow(Math.cos(p * Math.PI * 0.5), 1.15);
  }

  public getTime(): number {
    if (!this.isPlaying) return this.virtualTime;

    if (!this.inOutroTail && !this.audioEl.paused) {
      const t = Number.isFinite(this.audioEl.currentTime) ? this.audioEl.currentTime : 0;
      this.virtualTime = t;
      this.lastClockMs = performance.now();

      const fade = this.computeFadeGain(t);
      if (this.trackGain && this.ctx) {
        this.trackGain.gain.setTargetAtTime(fade, this.ctx.currentTime, 0.04);
      }
      // Bloom delicate crystalline shimmer just after the choir dissolves (~85.8s)
      if (t >= PHASE_AUDIO_FADE_START + 0.4 && !this.outroChimeFired) {
        this.triggerOutroChime();
      }
      if (t >= this.audioDuration - 0.08) {
        this.inOutroTail = true;
        this.audioEl.pause();
      }
      return this.virtualTime;
    }

    if (this.inOutroTail) {
      const now = performance.now();
      const delta = Math.min(0.1, Math.max(0, (now - this.lastClockMs) / 1000));
      this.lastClockMs = now;
      this.virtualTime = Math.min(TOTAL_DURATION, this.virtualTime + delta);
      if (this.virtualTime >= TOTAL_DURATION) {
        this.isPlaying = false;
        this.isEnded = true;
      }
    }
    return this.virtualTime;
  }

  public getIsPlaying(): boolean {
    return this.isPlaying;
  }

  public getIsEnded(): boolean {
    return this.isEnded;
  }

  public sampleAnalysis(songTime: number, dt: number): AudioAnalysis {
    const safeDt = Math.min(0.1, Math.max(0.001, dt));
    const smoothK = 1 - Math.exp(-safeDt * 15);
    const climaxEnergy =
      songTime >= PHASE_STARBURST_TIME - 4.5 && songTime < PHASE_STARBURST_TIME + 2.2
        ? Math.exp(-Math.pow((songTime - PHASE_STARBURST_TIME) / 1.9, 2))
        : 0;

    if (this.analyser && this.isPlaying && !this.inOutroTail && !this.audioEl.paused) {
      this.analyser.getByteFrequencyData(this.frequency);
      this.analyser.getFloatTimeDomainData(this.waveform);

      let kickSum = 0;
      for (let i = 0; i < 4; i++) kickSum += this.frequency[i]; // ~40–170 Hz sub/kick punch
      let bassSum = 0;
      for (let i = 0; i < 6; i++) bassSum += this.frequency[i];
      let vocalSum = 0;
      for (let i = 8; i < 44; i++) vocalSum += this.frequency[i]; // ~340–1900 Hz choir/bells crescendo!
      let midSum = 0;
      for (let i = 6; i < 32; i++) midSum += this.frequency[i];
      let trebSum = 0;
      for (let i = 32; i < 120; i++) trebSum += this.frequency[i];

      let peak = 0;
      for (let i = 0; i < this.waveform.length; i++) {
        const a = Math.abs(this.waveform[i]);
        if (a > peak) peak = a;
      }

      const fadeScale = this.computeFadeGain(songTime);
      const kickRaw = Math.min(1, (kickSum / (4 * 255)) * 1.85) * (0.35 + 0.65 * fadeScale);
      const vocalRaw = Math.min(1, (vocalSum / (36 * 255)) * 2.25) * (0.35 + 0.65 * fadeScale);
      const b = Math.min(1, (bassSum / (6 * 255)) * 1.65) * (0.35 + 0.65 * fadeScale);
      const m = Math.min(1, (midSum / (26 * 255)) * 1.95) * (0.35 + 0.65 * fadeScale);
      const tr = Math.min(1, (trebSum / (88 * 255)) * 2.65) * (0.35 + 0.65 * fadeScale);
      const e = Math.min(1, b * 0.4 + m * 0.36 + tr * 0.24);

      // Dedicated snappy kick-drum transient detector
      this.avgKick += (kickRaw - this.avgKick) * (1 - Math.exp(-safeDt * 3.0));
      const kickDelta = kickRaw - this.avgKick;
      if (kickDelta > 0.068 && songTime - this.lastKickTime > 0.23) {
        this.kickPulse = Math.min(1, 0.62 + kickDelta * 4.8);
        this.lastKickTime = songTime;
      } else {
        this.kickPulse *= Math.exp(-safeDt * 8.2);
      }

      // Dedicated smooth vocal/choral crescendo envelope (swells warmly as voices soar!)
      this.avgVocal += (vocalRaw - this.avgVocal) * (1 - Math.exp(-safeDt * 1.1));
      const vocalTarget = Math.min(1, Math.max(0, (vocalRaw - this.avgVocal * 0.72) * 2.4 + Math.max(0, vocalRaw - 0.38) * 0.9));
      const vRate = vocalTarget > this.vocalCrescendo ? 8.5 : 3.2;
      this.vocalCrescendo += (vocalTarget - this.vocalCrescendo) * (1 - Math.exp(-safeDt * vRate));

      this.avgEnergy += (e - this.avgEnergy) * (1 - Math.exp(-safeDt * 2.6));
      const onsetDelta = e - this.avgEnergy;
      if (onsetDelta > 0.058 && songTime - this.lastBeatTime > 0.25) {
        this.beatPulse = Math.min(1, 0.62 + onsetDelta * 4.6);
        this.lastBeatTime = songTime;
      } else {
        this.beatPulse *= Math.exp(-safeDt * 6.8);
      }
      this.beatPulse = Math.max(this.beatPulse, this.kickPulse * 0.95);

      this.smoothBass += (b - this.smoothBass) * smoothK;
      this.smoothMid += (m - this.smoothMid) * smoothK;
      this.smoothTreble += (tr - this.smoothTreble) * smoothK;
      this.smoothEnergy += (e - this.smoothEnergy) * smoothK;
      this.smoothPeak += (peak - this.smoothPeak) * (peak > this.smoothPeak ? 0.55 : smoothK * 0.7);
    } else {
      const shimmer = this.inOutroTail
        ? 0.06 * Math.exp(-Math.max(0, songTime - PHASE_OUTRO_START) * 0.25)
        : 0.075 + Math.sin(songTime * 1.35) * 0.025;
      this.smoothBass += (shimmer - this.smoothBass) * 0.07;
      this.smoothMid += (shimmer * 0.8 - this.smoothMid) * 0.07;
      this.smoothTreble += (shimmer * 0.9 - this.smoothTreble) * 0.07;
      this.smoothEnergy += (shimmer - this.smoothEnergy) * 0.07;
      this.smoothPeak += (shimmer * 0.4 - this.smoothPeak) * 0.07;
      this.beatPulse *= 0.92;
      this.kickPulse *= 0.9;
      this.vocalCrescendo *= 0.94;
      for (let i = 0; i < this.frequency.length; i++) {
        this.frequency[i] = Math.round(
          Math.max(0, 12 + Math.sin(songTime * 1.8 + i * 0.1) * 7) * Math.exp(-i / 75)
        );
      }
      for (let i = 0; i < this.waveform.length; i++) {
        this.waveform[i] = Math.sin(songTime * 2.8 + i * 0.12) * 0.03;
      }
    }

    return {
      waveform: this.waveform,
      frequency: this.frequency,
      bass: this.smoothBass,
      mid: this.smoothMid,
      treble: this.smoothTreble,
      energy: this.smoothEnergy,
      beatPulse: this.beatPulse,
      kickPulse: this.kickPulse,
      vocalCrescendo: this.vocalCrescendo,
      waveformPeak: this.smoothPeak,
      climaxEnergy,
    };
  }

  public dispose(): void {
    this.audioEl.pause();
    this.audioEl.src = '';
    if (this.sourceNode) {
      this.sourceNode.disconnect();
      this.sourceNode = null;
    }
    if (this.trackGain) {
      this.trackGain.disconnect();
      this.trackGain = null;
    }
    if (this.analyser) {
      this.analyser.disconnect();
      this.analyser = null;
    }
    if (this.masterGain) {
      this.masterGain.disconnect();
      this.masterGain = null;
    }
    this.exportDest = null;
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
