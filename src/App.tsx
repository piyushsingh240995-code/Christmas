import { useCallback, useEffect, useRef, useState } from 'react';
import { Play, RotateCcw } from 'lucide-react';
import { CarolAudioEngine } from './audio/carolAudio';
import { ProgressLine } from './components/ProgressLine';
import { createCarolScene, SceneController } from './scene/carolScene';
import {
  getActForTime,
  getLyricForTime,
  PHASE_LYRICS_START,
  PHASE_OUTRO_START,
  TOTAL_DURATION,
} from './scene/timeline';

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const flashOverlayRef = useRef<HTMLDivElement | null>(null);
  const audioRef = useRef<CarolAudioEngine | null>(null);
  const sceneRef = useRef<SceneController | null>(null);

  const [hasStarted, setHasStarted] = useState(false);
  const [hasEnded, setHasEnded] = useState(false);
  const [isManualCamera, setIsManualCamera] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(TOTAL_DURATION);
  const [activeActLabel, setActiveActLabel] = useState('Gather');
  const [activeLyricText, setActiveLyricText] = useState<string | null>(null);

  const startedRef = useRef(false);
  const lastUiSyncRef = useRef(0);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const audio = new CarolAudioEngine((dur) => {
      setDuration(dur);
    });
    const controller = createCarolScene(mount);
    audioRef.current = audio;
    sceneRef.current = controller;

    controller.setManualCameraCallback((manual) => {
      setIsManualCamera(manual);
    });
    controller.setFlashCallback((intensity) => {
      if (flashOverlayRef.current) {
        flashOverlayRef.current.style.opacity = intensity.toFixed(3);
      }
    });

    let fontCancelled = false;
    if (document.fonts && typeof document.fonts.ready?.then === 'function') {
      document.fonts.ready.then(() => {
        if (!fontCancelled) controller.refreshLyrics();
      });
    }

    const onResize = () => {
      if (!canvasMountRef.current) return;
      controller.resize(
        canvasMountRef.current.clientWidth || window.innerWidth,
        canvasMountRef.current.clientHeight || window.innerHeight
      );
    };
    window.addEventListener('resize', onResize);

    let lastNow = performance.now();
    let elapsed = 0;

    const tick = () => {
      const now = performance.now();
      const dt = Math.min(0.08, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;
      elapsed += dt;

      const songTime = startedRef.current ? audio.getTime() : 0.2;
      const analysis = audio.sampleAnalysis(startedRef.current ? songTime : elapsed, dt);

      controller.update(songTime, dt, analysis, elapsed);

      if (now - lastUiSyncRef.current > 45) {
        lastUiSyncRef.current = now;
        setCurrentTime(songTime);
        setActiveActLabel(getActForTime(songTime).label);
        const cue = getLyricForTime(songTime);
        setActiveLyricText(cue ? cue.text.replace(/\n/g, ' ') : null);
        setHasEnded(startedRef.current && (audio.getIsEnded() || songTime >= PHASE_OUTRO_START + 2.2));
      }

      controller.scheduleNextFrame(tick);
    };

    controller.scheduleNextFrame(tick);

    return () => {
      fontCancelled = true;
      window.removeEventListener('resize', onResize);
      controller.dispose();
      audio.dispose();
      sceneRef.current = null;
      audioRef.current = null;
    };
  }, []);

  const handleStartExperience = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    startedRef.current = true;
    setHasStarted(true);
    setHasEnded(false);
    sceneRef.current?.resetCameraChoreography();
    audio.play(0);
    setCurrentTime(0);
  }, []);

  const handleTogglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (!startedRef.current) {
      handleStartExperience();
      return;
    }
    if (audio.getIsPlaying()) {
      audio.pause();
    } else {
      const t = audio.getTime();
      if (t >= audio.getDuration() - 0.15) {
        sceneRef.current?.resetCameraChoreography();
        audio.play(0);
      } else {
        audio.play();
      }
    }
  }, [handleStartExperience]);

  const handleReplay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    startedRef.current = true;
    setHasStarted(true);
    setHasEnded(false);
    sceneRef.current?.resetCameraChoreography();
    audio.play(0);
    setCurrentTime(0);
  }, []);

  const handleSeek = useCallback((targetTime: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    const maxDur = audio.getDuration();
    const clamped = Math.max(0, Math.min(maxDur, targetTime));
    if (!startedRef.current) {
      startedRef.current = true;
      setHasStarted(true);
      audio.play(clamped);
    } else {
      audio.seek(clamped);
    }
    setCurrentTime(clamped);
    setActiveActLabel(getActForTime(clamped).label);
    const cue = getLyricForTime(clamped);
    setActiveLyricText(cue ? cue.text.replace(/\n/g, ' ') : null);
  }, []);

  const handleResumeCamera = useCallback(() => {
    sceneRef.current?.resetCameraChoreography();
  }, []);

  // Quiet keyboard shortcuts: Space (play/pause), R (replay), M (mute)
  useEffect(() => {
    let muted = false;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === 'm' || e.key === 'M') {
        muted = !muted;
        audioRef.current?.setMuted(muted);
      } else if (e.key === 'r' || e.key === 'R') {
        handleReplay();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleReplay, handleTogglePlay]);

  return (
    <main className="relative w-full h-full overflow-hidden bg-[#020306] text-[#f5f2eb]">
      {/* Isolated Full-Viewport WebGL Canvas */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 w-full h-full"
        aria-label="3D audio-reactive particle visualization for Carol of the Bells"
      />

      {/* Barely-there 70mm optical edge vignette (pure CSS radial gradient, zero backdrop-filter) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[5]"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(1,2,5,0) 56%, rgba(1,2,5,0.48) 100%)',
        }}
      />

      {/* Subtle golden Insta-edit lens-kiss flash overlay driven at 60fps via ref */}
      <div
        ref={flashOverlayRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[6]"
        style={{
          opacity: 0,
          background:
            'radial-gradient(circle at 50% 44%, rgba(255,228,158,0.68) 0%, rgba(232,194,107,0.2) 48%, rgba(232,194,107,0) 78%)',
        }}
      />

      {/* Screen-reader live region for active floating lyric phrase */}
      <div className="sr-only" aria-live="polite">
        {activeLyricText ?? ''}
      </div>

      {/* Minimal Top Corner Title & post-finale Replay button */}
      {hasStarted && (
        <header className="pointer-events-none fixed top-0 left-0 right-0 z-20 flex items-center justify-between px-6 py-5 sm:px-10">
          <span className="font-xmas text-lg sm:text-xl tracking-[0.02em] text-[#f5f2eb]/80 whitespace-nowrap shrink-0">
            Carol of the Bells
          </span>

          {hasEnded && (
            <button
              type="button"
              onClick={handleReplay}
              className="pointer-events-auto inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md border border-[#e8c26b]/45 bg-[#080a10]/65 text-[12px] font-medium tracking-[0.06em] text-[#f5d98e] hover:border-[#f5d98e] hover:text-[#fff6dc] transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#e8c26b]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Replay</span>
            </button>
          )}
        </header>
      )}

      {/* Initial Start Invitation over Black Canvas */}
      {!hasStarted && (
        <section className="fixed inset-0 z-30 flex flex-col items-center justify-center px-6 text-center pointer-events-none">
          <div className="pointer-events-auto flex flex-col items-center max-w-xl">
            <h1
              className="font-script text-[#f5f2eb] tracking-[0.015em] leading-[1.08]"
              style={{ fontSize: 'clamp(3.3rem, 7.2vw, 5.6rem)', textWrap: 'balance' }}
            >
              Carol of the Bells
            </h1>
            <p className="mt-3 text-[15px] sm:text-base text-[#f5f2eb]/65 leading-relaxed max-w-md">
              Turn on sound to watch particles form a sculpted evergreen, burst at the crescendo, and weave winter lyrics to the beat.
            </p>
            <button
              type="button"
              onClick={handleStartExperience}
              className="mt-8 inline-flex items-center gap-2.5 px-7 py-3.5 rounded-md bg-[#e8c26b] text-[#05060a] text-[14px] font-semibold tracking-[0.02em] hover:bg-[#f2d385] transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#f5f2eb]"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>Play Experience</span>
            </button>
          </div>
        </section>
      )}

      {/* Quiet synced festive Christmas caption line during the tree act before 3D particle lyrics emerge */}
      {hasStarted && currentTime < PHASE_LYRICS_START && activeLyricText && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed bottom-16 left-0 right-0 z-10 flex justify-center px-6 text-center"
        >
          <p className="font-xmas text-xl sm:text-2xl tracking-[0.03em] text-[#f5e7c2]/85 transition-opacity duration-300">
            {activeLyricText}
          </p>
        </div>
      )}

      {/* Ultra-minimal Interactive Hairline Progression Line */}
      {hasStarted && (
        <ProgressLine
          currentTime={currentTime}
          duration={duration}
          activeActLabel={activeActLabel}
          isManualCamera={isManualCamera}
          onSeek={handleSeek}
          onResumeCamera={handleResumeCamera}
        />
      )}
    </main>
  );
}
