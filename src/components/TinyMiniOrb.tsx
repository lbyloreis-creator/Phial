import React, { useRef, useState } from 'react';
import { PotionOrb, type PourEvent } from './PotionOrb';
import { formatTime, TimerCard, type TimerStatus } from './TimerCard';
import type { PotionPalette } from '../lib/potions';

interface TinyMiniOrbProps {
  fillLevel: number;
  palette: PotionPalette;
  pourEvent: PourEvent | null;
  status: TimerStatus;
  remainingSeconds: number;
  durationMinutes: number;
  progress: number;
  breakText: string;
  isPinned: boolean;
  onChangeDuration: (mins: number) => void;
  onStart: () => void;
  onPauseToggle: () => void;
  onReset: () => void;
  onPinToggle: () => void;
  onExpandFull: () => void;
  orbSize?: number;
}

/**
 * Tiny floating always-on-top glass orb widget — roughly the size of a chat send button (68px).
 * Draggable anywhere inside the viewport; dragging sloshes the liquid inside realistically.
 */
export const TinyMiniOrb: React.FC<TinyMiniOrbProps> = ({
  fillLevel,
  palette,
  pourEvent,
  status,
  remainingSeconds,
  durationMinutes,
  progress,
  breakText,
  isPinned,
  onChangeDuration,
  onStart,
  onPauseToggle,
  onReset,
  onPinToggle,
  onExpandFull,
  orbSize = 68,
}) => {
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [pos, setPos] = useState<{ right: number; bottom: number }>({
    right: 28,
    bottom: 28,
  });
  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    startRight: number;
    startBottom: number;
  }>({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    startRight: 28,
    startBottom: 28,
  });
  const impulseRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      startRight: pos.right,
      startBottom: pos.bottom,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d.active) return;

    const totalDx = e.clientX - d.startX;
    const totalDy = e.clientY - d.startY;
    if (Math.hypot(totalDx, totalDy) > 5) {
      d.moved = true;
    }

    const vx = e.clientX - d.lastX;
    const vy = e.clientY - d.lastY;
    d.lastX = e.clientX;
    d.lastY = e.clientY;

    // Feed real drag inertia into the liquid surface physics!
    impulseRef.current.x += vx * 2.1;
    impulseRef.current.y += vy * 1.4;

    const maxRight = Math.max(12, window.innerWidth - orbSize - 12);
    const maxBottom = Math.max(12, window.innerHeight - orbSize - 12);
    setPos({
      right: Math.max(12, Math.min(maxRight, d.startRight - totalDx)),
      bottom: Math.max(12, Math.min(maxBottom, d.startBottom - totalDy)),
    });
  };

  const handlePointerUp = () => {
    const d = dragRef.current;
    if (!d.active) return;
    d.active = false;
    if (!d.moved) {
      setPopoverOpen((prev) => !prev);
    }
  };

  const isRunning = status === 'running';
  const showLeftOfOrb = pos.right < 260;

  return (
    <div
      className="fixed z-50 flex flex-col items-end"
      style={{ right: pos.right, bottom: pos.bottom }}
    >
      {/* Compact timer popover tucked cleanly above the tiny orb */}
      {popoverOpen && (
        <div
          className={`popover-in mb-3 ${showLeftOfOrb ? 'self-end' : 'self-start'}`}
        >
          <TimerCard
            compact
            status={status}
            durationMinutes={durationMinutes}
            remainingSeconds={remainingSeconds}
            onChangeDuration={onChangeDuration}
            onStart={() => {
              onStart();
              setPopoverOpen(false);
            }}
            onPauseToggle={onPauseToggle}
            onReset={onReset}
            onPinToggle={onPinToggle}
            onCloseOrShrink={() => {
              setPopoverOpen(false);
              onExpandFull();
            }}
            isPinned={isPinned}
            breakText={breakText}
            fillPercent={progress * 100}
          />
        </div>
      )}

      {/* Draggable Send-Button-Sized Floating Glass Orb */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        role="button"
        tabIndex={0}
        aria-label={`Floating potion timer orb. ${
          isRunning ? `${formatTime(remainingSeconds)} remaining` : 'Click to open timer'
        }`}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setPopoverOpen((prev) => !prev);
          }
        }}
        className="group relative flex items-center justify-center rounded-full cursor-grab active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ee8c91]"
        style={{ width: orbSize, height: orbSize }}
      >
        <PotionOrb
          size={orbSize}
          fillLevel={fillLevel}
          palette={palette}
          pourEvent={pourEvent}
          isActive={isRunning}
          showProgressRing
          progress={progress}
          impulseRef={impulseRef}
        />
      </div>
    </div>
  );
};
