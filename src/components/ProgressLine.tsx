import React, { useRef, useState } from 'react';
import {
  ACT_MARKERS,
  formatTime,
  PHASE_STARBURST_TIME,
  TOTAL_DURATION,
} from '../scene/timeline';

interface ProgressLineProps {
  currentTime: number;
  duration?: number;
  activeActLabel: string;
  isManualCamera: boolean;
  onSeek: (time: number) => void;
  onResumeCamera: () => void;
}

export const ProgressLine: React.FC<ProgressLineProps> = ({
  currentTime,
  duration = TOTAL_DURATION,
  activeActLabel,
  isManualCamera,
  onSeek,
  onResumeCamera,
}) => {
  const barRef = useRef<HTMLDivElement | null>(null);
  const [isHovered, setIsHovered] = useState(false);

  const progressPct = Math.max(0, Math.min(100, (currentTime / duration) * 100));
  const burstPct = (PHASE_STARBURST_TIME / duration) * 100;

  const seekFromClientX = (clientX: number) => {
    const el = barRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    onSeek(ratio * duration);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    seekFromClientX(e.clientX);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.buttons !== 1) return;
    seekFromClientX(e.clientX);
  };

  return (
    <div
      className="fixed bottom-0 left-0 right-0 z-20 px-4 pb-4 pt-5 sm:px-10 sm:pb-5 sm:pt-6 select-none"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {/* Whisper-quiet single-line metadata row floating cleanly above the line */}
      <div
        className={`flex items-baseline justify-between mb-2 transition-opacity duration-300 ${
          isHovered || isManualCamera ? 'opacity-90' : 'opacity-45'
        }`}
      >
        <div className="flex items-baseline gap-2.5 text-[11px] tracking-[0.06em] text-[#f5f2eb]/80 whitespace-nowrap">
          <span>{activeActLabel}</span>
          <span aria-hidden="true" className="text-[#f5f2eb]/30">
            ·
          </span>
          <span className="tabular-nums text-[#f5f2eb]/60">
            {formatTime(currentTime, duration)}
          </span>
        </div>

        <div className="flex items-baseline gap-4">
          {isManualCamera && (
            <button
              type="button"
              onClick={onResumeCamera}
              className="text-[11px] tracking-[0.06em] text-[#e8c26b] hover:text-[#f5dca0] transition-colors cursor-pointer whitespace-nowrap"
            >
              Return to camera path
            </button>
          )}
          <span
            className={`hidden sm:inline text-[11px] tracking-[0.06em] text-[#f5f2eb]/55 transition-opacity duration-200 tabular-nums whitespace-nowrap ${
              isHovered ? 'opacity-100' : 'opacity-0'
            }`}
          >
            {formatTime(duration, duration)}
          </span>
        </div>
      </div>

      {/* Ultra-minimal interactive hairline progression rail */}
      <div
        ref={barRef}
        role="slider"
        aria-label="Playback progression"
        aria-valuemin={0}
        aria-valuemax={duration}
        aria-valuenow={Math.round(currentTime)}
        tabIndex={0}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') onSeek(currentTime + 2);
          if (e.key === 'ArrowLeft') onSeek(currentTime - 2);
        }}
        className="relative h-5 -my-2 flex items-center cursor-pointer group focus-visible:outline-none"
      >
        {/* Base track */}
        <div className="w-full h-[1px] bg-[#f5f2eb]/20 relative transition-all duration-200 group-hover:h-[2px]">
          {/* Champagne gold active fill */}
          <div
            className="h-full bg-[#e8c26b]"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Subtle chapter ticks along the hairline */}
        {ACT_MARKERS.slice(1).map((act) => {
          const pct = (act.start / duration) * 100;
          const isBurst = act.id === 'starburst';
          return (
            <span
              key={act.id}
              aria-hidden="true"
              className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 ${
                isBurst
                  ? 'w-[5px] h-[5px] rotate-45 bg-[#e8c26b]/85'
                  : 'w-[1px] h-[5px] bg-[#f5f2eb]/30'
              }`}
              style={{ left: `${pct}%` }}
            />
          );
        })}

        {/* Quiet glowing lead point */}
        <span
          aria-hidden="true"
          className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 rounded-full bg-[#fff9eb] transition-all duration-150 ${
            isHovered ? 'w-2.5 h-2.5' : 'w-1.5 h-1.5'
          }`}
          style={{
            left: `${progressPct}%`,
            boxShadow: '0 0 4px rgba(232,194,107,0.45)',
          }}
        />
        {/* Starburst indicator pulse highlight only when near peak */}
        {Math.abs(progressPct - burstPct) < 1.2 && (
          <span
            aria-hidden="true"
            className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-4 h-4 rounded-full border border-[#e8c26b]/60 pointer-events-none"
            style={{ left: `${burstPct}%` }}
          />
        )}
      </div>
    </div>
  );
};
