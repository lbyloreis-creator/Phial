import React, { useEffect, useRef, useState } from 'react';
import { PotionOrb, type PourEvent } from './PotionOrb';
import { TimerCard, type TimerStatus } from './TimerCard';
import type { PotionPalette } from '../lib/potions';

interface DesktopFloatingOrbProps {
  fillLevel: number;
  palette: PotionPalette;
  pourEvent: PourEvent | null;
  status: TimerStatus;
  remainingSeconds: number;
  durationMinutes: number;
  progress: number;
  breakText: string;
  onChangeDuration: (mins: number) => void;
  onStart: (customSeconds?: number) => void;
  onPauseToggle: () => void;
  onReset: () => void;
  onMixColor: () => void;
}

/**
 * Pure transparent frameless floating circular glass orb rendered inside Electron.
 * Dragging moves the actual OS window across your desktop while sloshing the liquid inside.
 */
export const DesktopFloatingOrb: React.FC<DesktopFloatingOrbProps> = ({
  fillLevel,
  palette,
  pourEvent,
  status,
  remainingSeconds,
  durationMinutes,
  progress,
  breakText,
  onChangeDuration,
  onStart,
  onPauseToggle,
  onReset,
  onMixColor,
}) => {
  const [expanded, setExpanded] = useState(false);
  const [alwaysOnTop, setAlwaysOnTop] = useState(true);
  const impulseRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    startScreenX: number;
    startScreenY: number;
    lastScreenX: number;
    lastScreenY: number;
  }>({
    active: false,
    moved: false,
    startScreenX: 0,
    startScreenY: 0,
    lastScreenX: 0,
    lastScreenY: 0,
  });

  const setOpenState = (next: boolean) => {
    setExpanded(next);
    window.electronOrb?.setExpanded(next);
  };

  useEffect(() => {
    const bridge = window.electronOrb;
    if (!bridge) return;
    const unsubPin = bridge.onPinChanged((pinned) => setAlwaysOnTop(pinned));
    const unsubCmd = bridge.onCommand((cmd) => {
      if (cmd === 'toggle-popover') {
        setExpanded((prev) => {
          const next = !prev;
          bridge.setExpanded(next);
          return next;
        });
      } else if (cmd === 'start-pause') {
        if (status === 'idle' || status === 'completed') onStart();
        else onPauseToggle();
      } else if (cmd === 'demo-5s') {
        onStart(5);
      } else if (cmd === 'mix-color') {
        onMixColor();
      }
    });
    return () => {
      unsubPin();
      unsubCmd();
    };
  }, [status, onStart, onPauseToggle, onMixColor]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      moved: false,
      startScreenX: e.screenX,
      startScreenY: e.screenY,
      lastScreenX: e.screenX,
      lastScreenY: e.screenY,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d.active) return;
    const totalDx = e.screenX - d.startScreenX;
    const totalDy = e.screenY - d.startScreenY;
    if (Math.hypot(totalDx, totalDy) > 4) {
      d.moved = true;
    }
    const dx = e.screenX - d.lastScreenX;
    const dy = e.screenY - d.lastScreenY;
    d.lastScreenX = e.screenX;
    d.lastScreenY = e.screenY;

    if (dx !== 0 || dy !== 0) {
      window.electronOrb?.moveBy(dx, dy);
      impulseRef.current.x += dx * 2.1;
      impulseRef.current.y += dy * 1.4;
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const d = dragRef.current;
    if (!d.active) return;
    d.active = false;
    if (!d.moved) {
      setOpenState(!expanded);
    }
  };

  const handleContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    window.electronOrb?.showContextMenu();
  };

  return (
    <div
      className="w-screen h-screen flex flex-col items-end justify-end bg-transparent select-none overflow-hidden"
      style={{ padding: expanded ? 12 : 12 }}
    >
      {expanded && (
        <div className="popover-in mb-3 flex flex-col items-end">
          <TimerCard
            compact
            status={status}
            durationMinutes={durationMinutes}
            remainingSeconds={remainingSeconds}
            onChangeDuration={onChangeDuration}
            onStart={() => {
              onStart();
              setOpenState(false);
            }}
            onPauseToggle={onPauseToggle}
            onReset={onReset}
            onPinToggle={() => window.electronOrb?.togglePin()}
            onCloseOrShrink={() => setOpenState(false)}
            isPinned={alwaysOnTop}
            breakText={breakText}
            fillPercent={progress * 100}
          />
          <div className="mt-2 pr-1 flex items-center gap-2.5 text-[12px] text-zinc-400 drop-shadow-[0_1px_4px_rgba(0,0,0,0.85)]">
            <button
              type="button"
              onClick={() => {
                onStart(5);
                setOpenState(false);
              }}
              className="hover:text-white transition-colors cursor-pointer"
            >
              Run 5s fill
            </button>
            <span className="text-zinc-600">·</span>
            <button
              type="button"
              onClick={onMixColor}
              className="hover:text-white transition-colors cursor-pointer"
            >
              Color
            </button>
            <span className="text-zinc-600">·</span>
            <button
              type="button"
              onClick={() => window.electronOrb?.quit()}
              className="hover:text-[#ee8c91] transition-colors cursor-pointer"
            >
              Quit
            </button>
          </div>
        </div>
      )}

      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onContextMenu={handleContextMenu}
        role="button"
        tabIndex={0}
        aria-label="Floating glass potion orb"
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setOpenState(!expanded);
          }
        }}
        className="flex items-center justify-center rounded-full cursor-grab active:cursor-grabbing shrink-0"
        style={{ width: 68, height: 68 }}
      >
        <PotionOrb
          size={68}
          fillLevel={fillLevel}
          palette={palette}
          pourEvent={pourEvent}
          isActive={status === 'running'}
          showProgressRing
          progress={progress}
          impulseRef={impulseRef}
        />
      </div>
    </div>
  );
};
