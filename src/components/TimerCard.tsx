import React from 'react';
import {
  ChevronDown,
  ChevronUp,
  Pause,
  PictureInPicture2,
  Play,
  RotateCcw,
  X,
} from 'lucide-react';

export type TimerStatus = 'idle' | 'running' | 'paused' | 'completed';

export interface TimerCardProps {
  status: TimerStatus;
  durationMinutes: number;
  remainingSeconds: number;
  onChangeDuration: (mins: number) => void;
  onStart: () => void;
  onPauseToggle: () => void;
  onReset: () => void;
  onPinToggle: () => void;
  onCloseOrShrink: () => void;
  isPinned: boolean;
  breakText: string;
  fillPercent?: number;
  compact?: boolean;
  className?: string;
}

export function formatTime(totalSeconds: number): string {
  const safe = Math.max(0, Math.ceil(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export const DURATION_PRESETS = [1, 5, 10, 15, 20, 25, 30, 45, 60, 90, 120];

export function getBreakSummary(durationMinutes: number): string {
  if (durationMinutes <= 30) return "You'll have no breaks";
  if (durationMinutes < 60) return "You'll have 1 break";
  if (durationMinutes < 90) return "You'll have 2 breaks";
  return "You'll have 3 breaks";
}

export const TimerCard: React.FC<TimerCardProps> = ({
  status,
  durationMinutes,
  remainingSeconds,
  onChangeDuration,
  onStart,
  onPauseToggle,
  onReset,
  onPinToggle,
  onCloseOrShrink,
  isPinned,
  breakText,
  fillPercent,
  compact = false,
  className = '',
}) => {
  const stepDuration = (dir: 1 | -1) => {
    const idx = DURATION_PRESETS.indexOf(durationMinutes);
    if (idx !== -1) {
      const nextIdx = Math.max(0, Math.min(DURATION_PRESETS.length - 1, idx + dir));
      onChangeDuration(DURATION_PRESETS[nextIdx]);
    } else {
      const next = Math.max(1, Math.min(180, durationMinutes + dir * 5));
      onChangeDuration(next);
    }
  };

  const handleKeyStep = (e: React.KeyboardEvent) => {
    if (status !== 'idle' && status !== 'completed') return;
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      stepDuration(1);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      stepDuration(-1);
    }
  };

  const isRunningOrPaused = status === 'running' || status === 'paused';

  return (
    <div
      className={`timer-card rounded-[20px] ${
        compact ? 'w-[244px] p-4' : 'w-[264px] p-5'
      } text-[#f4f4f6] select-none ${className}`}
    >
      {/* Header matching the compact Windows Clock always-on-top popover */}
      <div className="flex items-center justify-between mb-4 -mx-1 -mt-1">
        <button
          type="button"
          onClick={onPinToggle}
          title={isPinned ? 'Exit always-on-top window' : 'Keep always on top'}
          aria-label={isPinned ? 'Exit always-on-top window' : 'Keep always on top'}
          className={`flex items-center justify-center w-9 h-9 rounded-lg transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ee8c91] ${
            isPinned
              ? 'text-[#ee8c91] bg-[#ee8c91]/12'
              : 'text-zinc-300 hover:text-white hover:bg-white/[0.08]'
          }`}
        >
          <PictureInPicture2 className="w-[18px] h-[18px]" strokeWidth={1.9} />
        </button>

        <button
          type="button"
          onClick={onCloseOrShrink}
          title="Shrink to tiny orb"
          aria-label="Shrink to tiny orb"
          className="flex items-center justify-center w-9 h-9 rounded-lg text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.08] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ee8c91]"
        >
          <X className="w-[17px] h-[17px]" strokeWidth={1.9} />
        </button>
      </div>

      {/* Main duration stepper (idle/completed) or crisp live countdown */}
      {isRunningOrPaused ? (
        <div className="py-2 text-center">
          <div className="font-display text-[42px] font-semibold tracking-tight leading-none tabular-nums text-white">
            {formatTime(remainingSeconds)}
          </div>
          <p className="mt-2.5 text-[13px] text-zinc-400 tabular-nums">
            {status === 'paused' ? 'Paused' : `${durationMinutes} min focus`}
            {typeof fillPercent === 'number' && (
              <>
                <span className="mx-1.5 text-zinc-600">·</span>
                <span>{Math.round(fillPercent)}% filled</span>
              </>
            )}
          </p>
        </div>
      ) : (
        <>
          <div
            tabIndex={0}
            onKeyDown={handleKeyStep}
            aria-label="Session duration in minutes"
            className="stepper-field rounded-[12px] h-[52px] px-4 flex items-center justify-between focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ee8c91]/70"
          >
            <div className="flex items-baseline gap-1.5 min-w-0">
              <span className="font-display text-[20px] font-medium tabular-nums text-white">
                {durationMinutes}
              </span>
              <span className="text-[16px] text-zinc-400">
                {durationMinutes === 1 ? 'min' : 'mins'}
              </span>
            </div>

            <div className="flex flex-col -mr-1.5">
              <button
                type="button"
                onClick={() => stepDuration(1)}
                disabled={durationMinutes >= DURATION_PRESETS[DURATION_PRESETS.length - 1]}
                aria-label="Increase duration"
                className="flex items-center justify-center w-7 h-5 text-zinc-400 hover:text-white disabled:opacity-30 cursor-pointer transition-colors"
              >
                <ChevronUp className="w-4 h-4" strokeWidth={2.2} />
              </button>
              <button
                type="button"
                onClick={() => stepDuration(-1)}
                disabled={durationMinutes <= DURATION_PRESETS[0]}
                aria-label="Decrease duration"
                className="flex items-center justify-center w-7 h-5 text-zinc-400 hover:text-white disabled:opacity-30 cursor-pointer transition-colors"
              >
                <ChevronDown className="w-4 h-4" strokeWidth={2.2} />
              </button>
            </div>
          </div>

          <p className="mt-3.5 mb-5 text-center text-[15px] font-normal text-zinc-100/95 tracking-[0.005em]">
            {status === 'completed' ? 'Potion filled and saved' : breakText}
          </p>
        </>
      )}

      {/* Primary action row */}
      {isRunningOrPaused ? (
        <div className="mt-5 flex items-center gap-2">
          <button
            type="button"
            onClick={onPauseToggle}
            className="coral-cta flex-1 h-[44px] rounded-[11px] px-4 flex items-center justify-center gap-2 text-[15px] font-medium cursor-pointer whitespace-nowrap"
          >
            {status === 'running' ? (
              <>
                <Pause className="w-4 h-4 fill-current" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4 fill-current" />
                <span>Resume</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={onReset}
            aria-label="Reset session"
            title="Reset session"
            className="flex items-center justify-center w-[44px] h-[44px] rounded-[11px] bg-white/[0.06] hover:bg-white/[0.11] text-zinc-300 hover:text-white transition-colors cursor-pointer shrink-0"
          >
            <RotateCcw className="w-[17px] h-[17px]" strokeWidth={2} />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={onStart}
          className="coral-cta w-full h-[46px] rounded-[11px] px-5 flex items-center justify-center gap-2 text-[16px] font-medium cursor-pointer whitespace-nowrap"
        >
          <Play className="w-4 h-4 fill-current" />
          <span>{status === 'completed' ? 'Start again' : 'Start session'}</span>
        </button>
      )}
    </div>
  );
};
