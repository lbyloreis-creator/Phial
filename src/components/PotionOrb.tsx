import React, { useEffect, useRef } from 'react';
import {
  hexToRgb,
  lerpRgb,
  rgba,
  type PotionPalette,
  type RGB,
} from '../lib/potions';

export interface PourEvent {
  id: number;
  palette: PotionPalette;
  fromPalette: PotionPalette;
  kind: 'mix' | 'complete' | 'preview';
}

interface WaveNode {
  h: number;
  v: number;
}

interface Bubble {
  x: number; // normalized -1..1
  y: number; // normalized 0..1 (0 = bottom, 1 = top of sphere)
  r: number; // normalized radius
  speed: number;
  wobblePhase: number;
  wobbleAmp: number;
  alpha: number;
  isNew: boolean;
}

interface MicaParticle {
  angle: number;
  dist: number; // 0..0.92
  size: number;
  speed: number;
  phase: number;
  tint: 'old' | 'new' | 'pearl';
}

interface SplashDrop {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  maxLife: number;
}

interface SurfaceRing {
  x: number;
  y: number;
  r: number;
  alpha: number;
}

export interface PotionOrbProps {
  /** Logical display size in CSS pixels */
  size: number;
  /** Target liquid fill level between 0 and 1 */
  fillLevel: number;
  /** Currently settled / active palette */
  palette: PotionPalette;
  /** Incremented trigger object when a new pour & swirl mixing animation should fire */
  pourEvent?: PourEvent | null;
  /** Whether a focus session is actively running (adds gentle simmering bubbles & swirl) */
  isActive?: boolean;
  /** Progress arc 0..1 drawn cleanly around outer rim when enabled (great for tiny floating orb) */
  showProgressRing?: boolean;
  progress?: number;
  /** Optional external slosh impulse queue from dragging */
  impulseRef?: React.MutableRefObject<{ x: number; y: number }>;
  /** Expose internal canvas ref for Video Picture-in-Picture streaming fallback */
  externalCanvasRef?: React.MutableRefObject<HTMLCanvasElement | null>;
  /** Interactive click handler */
  onClick?: () => void;
  /** Optional accessible label */
  ariaLabel?: string;
  /** Optional subtle dark background fill (used when streaming to Video PiP) */
  opaqueBackground?: string;
  /** Optional centered crisp timer string drawn inside canvas (used for Video PiP) */
  canvasOverlayText?: string;
  className?: string;
}

const WAVE_COUNT = 44;

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

function easeOutCubic(t: number) {
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutSine(t: number) {
  return -(Math.cos(Math.PI * t) - 1) / 2;
}

function paletteToRgb(p: PotionPalette) {
  return {
    deep: hexToRgb(p.deep),
    mid: hexToRgb(p.mid),
    bright: hexToRgb(p.bright),
    shimmer: hexToRgb(p.shimmer),
  };
}

export const PotionOrb: React.FC<PotionOrbProps> = ({
  size,
  fillLevel,
  palette,
  pourEvent,
  isActive = false,
  showProgressRing = false,
  progress = 0,
  impulseRef,
  externalCanvasRef,
  onClick,
  ariaLabel = 'Glass potion focus orb',
  opaqueBackground,
  canvasOverlayText,
  className = '',
}) => {
  const localCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Sync latest reactive props into a ref so the 60fps loop stays completely silky
  const propsRef = useRef({
    size,
    fillLevel,
    palette,
    isActive,
    showProgressRing,
    progress,
    opaqueBackground,
    canvasOverlayText,
  });

  useEffect(() => {
    propsRef.current = {
      size,
      fillLevel,
      palette,
      isActive,
      showProgressRing,
      progress,
      opaqueBackground,
      canvasOverlayText,
    };
  }, [size, fillLevel, palette, isActive, showProgressRing, progress, opaqueBackground, canvasOverlayText]);

  // Persistent physics state
  const stateRef = useRef<{
    time: number;
    currentFill: number;
    fillVel: number;
    waves: WaveNode[];
    tilt: number;
    tiltVel: number;
    bubbles: Bubble[];
    mica: MicaParticle[];
    splashes: SplashDrop[];
    rings: SurfaceRing[];
    lastPourId: number;
    pourElapsed: number;
    pourActive: boolean;
    pourDuration: number;
    mixProgress: number; // 0 = old palette, 1 = fully harmonized new palette
    swirlEnergy: number; // extra rotational turbulence during pour/mix
    oldPalette: ReturnType<typeof paletteToRgb>;
    newPalette: ReturnType<typeof paletteToRgb>;
    lastOverlayHoverX: number | null;
    splashCooldown: number;
    isHovered: boolean;
    ringOpacity: number;
  } | null>(null);

  if (!stateRef.current) {
    const initialRgb = paletteToRgb(palette);
    const mica: MicaParticle[] = Array.from({ length: 34 }, (_, i) => ({
      angle: (i / 34) * Math.PI * 2 + Math.random() * 0.4,
      dist: 0.12 + Math.random() * 0.78,
      size: 0.008 + Math.random() * 0.015,
      speed: (0.25 + Math.random() * 0.45) * (Math.random() > 0.5 ? 1 : -1),
      phase: Math.random() * Math.PI * 2,
      tint: i % 3 === 0 ? 'pearl' : i % 2 === 0 ? 'new' : 'old',
    }));
    const bubbles: Bubble[] = Array.from({ length: 14 }, () => ({
      x: (Math.random() - 0.5) * 1.35,
      y: Math.random() * 0.85,
      r: 0.016 + Math.random() * 0.032,
      speed: 0.08 + Math.random() * 0.14,
      wobblePhase: Math.random() * Math.PI * 2,
      wobbleAmp: 0.02 + Math.random() * 0.045,
      alpha: 0.35 + Math.random() * 0.45,
      isNew: false,
    }));

    stateRef.current = {
      time: Math.random() * 100,
      currentFill: fillLevel,
      fillVel: 0,
      waves: Array.from({ length: WAVE_COUNT }, () => ({ h: 0, v: 0 })),
      tilt: 0,
      tiltVel: 0,
      bubbles,
      mica,
      splashes: [],
      rings: [],
      lastPourId: -1,
      pourElapsed: 0,
      pourActive: false,
      pourDuration: 3.6,
      mixProgress: 1,
      swirlEnergy: 0.12,
      oldPalette: initialRgb,
      newPalette: initialRgb,
      lastOverlayHoverX: null,
      splashCooldown: 0,
      isHovered: false,
      ringOpacity: 0,
    };
  }

  // Trigger dramatic potion pour & swirl mixing when pourEvent changes
  useEffect(() => {
    const s = stateRef.current;
    if (!s || !pourEvent || pourEvent.id === s.lastPourId) return;

    s.lastPourId = pourEvent.id;
    s.oldPalette = paletteToRgb(pourEvent.fromPalette);
    s.newPalette = paletteToRgb(pourEvent.palette);
    s.pourElapsed = 0;
    s.pourActive = true;
    s.pourDuration = pourEvent.kind === 'complete' ? 4.1 : 3.4;
    s.mixProgress = 0;
    s.swirlEnergy = 1.0;

    // Gentle upward impulse so the liquid swells excitedly on arrival
    s.fillVel += 0.38;

    // Burst fresh luminous bubbles infused with the newly poured potion
    for (let i = 0; i < 24; i++) {
      s.bubbles.push({
        x: (Math.random() - 0.5) * 0.9,
        y: 0.15 + Math.random() * 0.55,
        r: 0.014 + Math.random() * 0.036,
        speed: 0.12 + Math.random() * 0.24,
        wobblePhase: Math.random() * Math.PI * 2,
        wobbleAmp: 0.03 + Math.random() * 0.06,
        alpha: 0.48 + Math.random() * 0.42,
        isNew: true,
      });
    }
    if (s.bubbles.length > 52) {
      s.bubbles.splice(0, s.bubbles.length - 52);
    }
  }, [pourEvent]);

  // Smoothly detect standalone palette swaps (when no pourEvent fired)
  useEffect(() => {
    const s = stateRef.current;
    if (!s || s.pourActive) return;
    s.oldPalette = s.newPalette;
    s.newPalette = paletteToRgb(palette);
    s.mixProgress = 0.25;
    s.swirlEnergy = Math.max(s.swirlEnergy, 0.35);
  }, [palette]);

  useEffect(() => {
    const canvas = localCanvasRef.current;
    if (!canvas) return;
    if (externalCanvasRef) {
      externalCanvasRef.current = canvas;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let lastTs = performance.now();

    const addWaveSplash = (
      s: NonNullable<typeof stateRef.current>,
      normX: number,
      strength: number,
      width = 3
    ) => {
      const centerIdx = Math.round(clamp((normX * 0.5 + 0.5) * (WAVE_COUNT - 1), 0, WAVE_COUNT - 1));
      for (let i = -width; i <= width; i++) {
        const idx = centerIdx + i;
        if (idx >= 0 && idx < WAVE_COUNT) {
          const falloff = Math.cos((i / (width + 1)) * (Math.PI / 2));
          s.waves[idx].v += strength * falloff;
        }
      }
    };

    const renderFrame = (ts: number) => {
      const dt = Math.min(0.04, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;

      const {
        size: cssSize,
        fillLevel: targetFill,
        isActive: active,
        showProgressRing: showRing,
        progress: prog,
        opaqueBackground: bgFill,
        canvasOverlayText: overlayText,
      } = propsRef.current;

      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      const pixelSize = Math.max(64, Math.round(cssSize * dpr));
      if (canvas.width !== pixelSize || canvas.height !== pixelSize) {
        canvas.width = pixelSize;
        canvas.height = pixelSize;
      }

      const s = stateRef.current!;
      s.time += dt * (prefersReduced ? 0.25 : 1);
      s.splashCooldown = Math.max(0, s.splashCooldown - dt);

      // Consume any external drag slosh impulses
      if (impulseRef && (Math.abs(impulseRef.current.x) > 0.01 || Math.abs(impulseRef.current.y) > 0.01)) {
        const ix = impulseRef.current.x;
        const iy = impulseRef.current.y;
        s.tiltVel += clamp(ix * 0.06, -4.5, 4.5);
        addWaveSplash(s, clamp(ix * 0.02, -0.7, 0.7), clamp(-iy * 0.04, -1.6, 1.6), 5);
        s.swirlEnergy = Math.min(1, s.swirlEnergy + Math.hypot(ix, iy) * 0.008);
        impulseRef.current.x *= 0.2;
        impulseRef.current.y *= 0.2;
      }

      // 1. Update spring-damped liquid fill level
      const fillForce = (targetFill - s.currentFill) * 9.5;
      s.fillVel += fillForce * dt;
      s.fillVel *= Math.pow(0.06, dt);
      s.currentFill = clamp(s.currentFill + s.fillVel * dt, 0.0, 1.03);

      // 2. Update internal bottom-up swirling pigment mixing choreography (no stream from top)
      if (s.pourActive) {
        s.pourElapsed += dt;
        const p = clamp(s.pourElapsed / s.pourDuration, 0, 1);

        // Gentle upward boiling/churning swells from within the mixing liquid
        const surge = Math.sin(clamp(p / 0.5, 0, 1) * Math.PI);
        if (surge > 0.05) {
          const crestX = 0.45 * Math.sin(s.time * 2.8);
          addWaveSplash(s, crestX, 0.36 * surge * (dt * 60) * 0.14, 5);
        }

        // Color mixes gradually as ribbons curl together (never rigid instant cut!)
        s.mixProgress = easeInOutSine(clamp((p - 0.04) / 0.78, 0, 1));
        s.swirlEnergy = clamp(1 - easeOutCubic(clamp((p - 0.12) / 0.88, 0, 1)), active ? 0.32 : 0.09, 1);

        if (p >= 1) {
          s.pourActive = false;
          s.oldPalette = s.newPalette;
          s.mixProgress = 1;
        }
      } else {
        // Gentle idle or active rising swirl from within the glass orb
        const restSwirl = active ? 0.34 : 0.09;
        s.swirlEnergy += (restSwirl - s.swirlEnergy) * dt * 1.8;
        s.mixProgress = Math.min(1, s.mixProgress + dt * 1.4);
      }

      // 3. Spring-damped tilt for realistic sloshing inertia
      const ambientTilt = prefersReduced ? 0 : Math.sin(s.time * 0.9) * (active ? 0.045 : 0.022);
      s.tiltVel += (ambientTilt - s.tilt) * 14 * dt;
      s.tiltVel *= Math.pow(0.18, dt);
      s.tilt = clamp(s.tilt + s.tiltVel * dt, -0.45, 0.45);

      // 4. 1D shallow-water spring wave chain
      const tension = 165;
      const damping = 3.2;
      const spread = 0.26;
      const waves = s.waves;

      for (let i = 0; i < WAVE_COUNT; i++) {
        const u = i / (WAVE_COUNT - 1);
        const ambientWave = prefersReduced
          ? 0
          : (Math.sin(u * 6.5 + s.time * 2.15) * 0.011 +
              Math.cos(u * 10.5 - s.time * 1.55) * 0.0065) *
            (active ? 1.35 : 0.85);
        const target = (u - 0.5) * s.tilt * 0.34 + ambientWave;
        const accel = (target - waves[i].h) * tension - waves[i].v * damping;
        waves[i].v += accel * dt;
        waves[i].h += waves[i].v * dt;
      }

      for (let pass = 0; pass < 3; pass++) {
        for (let i = 0; i < WAVE_COUNT; i++) {
          if (i > 0) {
            const dL = spread * (waves[i].h - waves[i - 1].h);
            waves[i - 1].v += dL * (dt * 60) * 0.14;
          }
          if (i < WAVE_COUNT - 1) {
            const dR = spread * (waves[i].h - waves[i + 1].h);
            waves[i + 1].v += dR * (dt * 60) * 0.14;
          }
        }
      }

      // Compute smoothly harmonized current pigments
      const mixT = s.mixProgress;
      const curDeep: RGB = lerpRgb(s.oldPalette.deep, s.newPalette.deep, mixT);
      const curMid: RGB = lerpRgb(s.oldPalette.mid, s.newPalette.mid, mixT);
      const curBright: RGB = lerpRgb(s.oldPalette.bright, s.newPalette.bright, mixT);
      const curShimmer: RGB = lerpRgb(s.oldPalette.shimmer, s.newPalette.shimmer, mixT);

      // Update rising buoyant bubbles
      const bubbleSpawnRate = s.pourActive ? 0.45 : active ? 0.16 : 0.05;
      if (Math.random() < bubbleSpawnRate && s.bubbles.length < 44 && s.currentFill > 0.06) {
        s.bubbles.push({
          x: (Math.random() - 0.5) * 1.4,
          y: Math.random() * 0.25,
          r: 0.012 + Math.random() * 0.026,
          speed: 0.08 + Math.random() * 0.16,
          wobblePhase: Math.random() * Math.PI * 2,
          wobbleAmp: 0.018 + Math.random() * 0.04,
          alpha: 0.35 + Math.random() * 0.45,
          isNew: s.pourActive,
        });
      }

      for (let i = s.bubbles.length - 1; i >= 0; i--) {
        const b = s.bubbles[i];
        b.y += b.speed * dt * (1 + s.swirlEnergy * 0.75);
        b.x += Math.sin(s.time * 3.1 + b.wobblePhase) * b.wobbleAmp * dt * 2.2;
        if (b.y > s.currentFill - 0.015) {
          s.rings.push({ x: b.x, y: s.currentFill, r: b.r * 0.7, alpha: 0.45 });
          s.bubbles.splice(i, 1);
        }
      }

      // Update splashes
      for (let i = s.splashes.length - 1; i >= 0; i--) {
        const d = s.splashes[i];
        d.life += dt;
        d.vy -= 2.3 * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        if (d.life >= d.maxLife || d.y < s.currentFill - 0.08) {
          s.splashes.splice(i, 1);
        }
      }

      // Update surface rings
      for (let i = s.rings.length - 1; i >= 0; i--) {
        const ring = s.rings[i];
        ring.r += dt * 0.36;
        ring.alpha -= dt * 1.15;
        if (ring.alpha <= 0) s.rings.splice(i, 1);
      }

      // Update suspended mica shimmer particles
      for (const m of s.mica) {
        m.angle += m.speed * dt * (0.55 + s.swirlEnergy * 3.2);
      }

      // ---- BEGIN DRAWING ----
      ctx.clearRect(0, 0, pixelSize, pixelSize);
      if (bgFill) {
        ctx.fillStyle = bgFill;
        ctx.fillRect(0, 0, pixelSize, pixelSize);
      }

      const cx = pixelSize / 2;
      const cy = pixelSize / 2;
      // Reserve clean breathing room for glow shadow & optional progress ring
      const orbRadius = pixelSize * (showRing ? 0.39 : 0.415);
      const isTiny = cssSize <= 96;

      // Ambient colored caustic glow behind/below the glass sphere
      const glowAlpha = (0.28 + s.currentFill * 0.34) * (s.pourActive ? 1.28 : 1.0);
      const backGlow = ctx.createRadialGradient(
        cx,
        cy + orbRadius * 0.42,
        orbRadius * 0.1,
        cx,
        cy + orbRadius * 0.42,
        orbRadius * 1.18
      );
      backGlow.addColorStop(0, rgba(curBright, Math.min(0.65, glowAlpha * 0.72)));
      backGlow.addColorStop(0.5, rgba(curMid, Math.min(0.32, glowAlpha * 0.34)));
      backGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = backGlow;
      ctx.beginPath();
      ctx.arc(cx, cy + orbRadius * 0.25, orbRadius * 1.2, 0, Math.PI * 2);
      ctx.fill();

      // Smoothly reveal the outer circumference progress ring only on hover
      const targetRingOpacity = showRing && s.isHovered ? 1 : 0;
      s.ringOpacity += (targetRingOpacity - s.ringOpacity) * Math.min(1, dt * 11);

      if (showRing && s.ringOpacity > 0.01) {
        const ringR = orbRadius + Math.max(4 * dpr, pixelSize * 0.048);
        const lineW = Math.max(2 * dpr, pixelSize * 0.024);

        ctx.strokeStyle = `rgba(255, 255, 255, ${(0.14 * s.ringOpacity).toFixed(3)})`;
        ctx.lineWidth = lineW;
        ctx.beginPath();
        ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
        ctx.stroke();

        if (prog > 0.002) {
          const startAng = -Math.PI / 2;
          const endAng = startAng + clamp(prog, 0, 1) * Math.PI * 2;
          ctx.strokeStyle = rgba(curBright, 0.92 * s.ringOpacity);
          ctx.lineCap = 'round';
          ctx.lineWidth = lineW * 1.15;
          ctx.beginPath();
          ctx.arc(cx, cy, ringR, startAng, endAng);
          ctx.stroke();
        }
      }

      // ---- CLIP TO GLASS SPHERE CAVITY ----
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, orbRadius, 0, Math.PI * 2);
      ctx.clip();

      // Truly transparent blown-glass interior so desktop/content shows right through
      const glassBg = ctx.createRadialGradient(
        cx - orbRadius * 0.28,
        cy - orbRadius * 0.32,
        orbRadius * 0.06,
        cx,
        cy,
        orbRadius * 1.02
      );
      glassBg.addColorStop(0, 'rgba(255, 255, 255, 0.09)');
      glassBg.addColorStop(0.55, 'rgba(220, 232, 255, 0.02)');
      glassBg.addColorStop(0.86, 'rgba(20, 24, 34, 0.09)');
      glassBg.addColorStop(1, 'rgba(255, 255, 255, 0.22)');
      ctx.fillStyle = glassBg;
      ctx.fillRect(cx - orbRadius, cy - orbRadius, orbRadius * 2, orbRadius * 2);

      // Subtle internal empty-orb glass bounce glow when partially filled
      const innerAirGlow = ctx.createRadialGradient(
        cx,
        cy + orbRadius * (0.8 - s.currentFill * 1.1),
        orbRadius * 0.05,
        cx,
        cy + orbRadius * 0.3,
        orbRadius * 1.05
      );
      innerAirGlow.addColorStop(0, rgba(curBright, 0.14 * s.currentFill));
      innerAirGlow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = innerAirGlow;
      ctx.fillRect(cx - orbRadius, cy - orbRadius, orbRadius * 2, orbRadius * 2);

      // Compute baseline Y of the liquid surface (smooth mapping inside sphere height)
      const visualFill = clamp(s.currentFill, 0, 1.04);
      const baseSurfaceY = cy + orbRadius - visualFill * orbRadius * 2.02;

      const getWaveY = (u: number, phaseOffset = 0) => {
        const clampedU = clamp(u, 0, 1);
        const fIdx = clampedU * (WAVE_COUNT - 1);
        const i0 = Math.floor(fIdx);
        const i1 = Math.min(WAVE_COUNT - 1, i0 + 1);
        const frac = fIdx - i0;
        const h = waves[i0].h * (1 - frac) + waves[i1].h * frac;
        const backOffset = phaseOffset ? Math.sin(clampedU * 5 + s.time * 1.9 + phaseOffset) * 0.025 : 0;
        return baseSurfaceY + (h + backOffset) * orbRadius;
      };

      // ---- LIQUID BACK LAYER (creates genuine 3D spherical meniscus depth) ----
      if (visualFill > 0.008) {
        ctx.beginPath();
        ctx.moveTo(cx - orbRadius - 2, cy + orbRadius + 4);
        for (let i = 0; i <= WAVE_COUNT; i++) {
          const u = i / WAVE_COUNT;
          const x = cx - orbRadius + u * orbRadius * 2;
          const y = getWaveY(u, 2.2) - orbRadius * 0.042 * Math.sin(u * Math.PI);
          ctx.lineTo(x, y);
        }
        ctx.lineTo(cx + orbRadius + 2, cy + orbRadius + 4);
        ctx.closePath();

        const backGrad = ctx.createLinearGradient(cx, baseSurfaceY - orbRadius * 0.12, cx, cy + orbRadius);
        backGrad.addColorStop(0, rgba(curBright, 0.42));
        backGrad.addColorStop(0.38, rgba(curMid, 0.5));
        backGrad.addColorStop(1, rgba(curDeep, 0.72));
        ctx.fillStyle = backGrad;
        ctx.fill();
      }

      // ---- LIQUID FRONT BODY & SWIRLING POTION MIXING ----
      if (visualFill > 0.004) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(cx - orbRadius - 2, cy + orbRadius + 4);
        for (let i = 0; i <= WAVE_COUNT; i++) {
          const u = i / WAVE_COUNT;
          const x = cx - orbRadius + u * orbRadius * 2;
          const y = getWaveY(u, 0);
          ctx.lineTo(x, y);
        }
        ctx.lineTo(cx + orbRadius + 2, cy + orbRadius + 4);
        ctx.closePath();
        ctx.clip();

        // Luminous translucent jewel-toned liquid gradient
        const liquidGrad = ctx.createLinearGradient(
          cx - orbRadius * 0.25,
          Math.min(baseSurfaceY, cy - orbRadius * 0.2),
          cx + orbRadius * 0.25,
          cy + orbRadius
        );
        liquidGrad.addColorStop(0, rgba(curBright, 0.76));
        liquidGrad.addColorStop(0.4, rgba(curMid, 0.84));
        liquidGrad.addColorStop(1, rgba(curDeep, 0.9));
        ctx.fillStyle = liquidGrad;
        ctx.fillRect(cx - orbRadius, cy - orbRadius, orbRadius * 2, orbRadius * 2);

        // Swirling volumetric pigment plumes (screen blend keeps colors luminous while mixing!)
        ctx.globalCompositeOperation = 'screen';
        const swirlSpeed = 0.65 + s.swirlEnergy * 2.55;
        const plumeCount = 7;
        for (let i = 0; i < plumeCount; i++) {
          const isIncoming = i % 2 === 0;
          const a = s.time * swirlSpeed * (0.55 + i * 0.09) * (isIncoming ? 1 : -0.78) + i * 1.15;
          const rad = orbRadius * (0.24 + 0.28 * Math.sin(s.time * 0.7 + i * 1.9));
          const px = cx + Math.cos(a) * rad * (1.05 + s.swirlEnergy * 0.28);
          const py =
            clamp(
              baseSurfaceY + orbRadius * 0.38 + Math.sin(a * 1.3 + i) * orbRadius * 0.42,
              baseSurfaceY - orbRadius * 0.1,
              cy + orbRadius * 0.92
            );
          const blobR = orbRadius * (0.48 + 0.18 * Math.sin(s.time * 1.2 + i));
          const sourceColor = isIncoming
            ? i === 0
              ? s.newPalette.shimmer
              : s.newPalette.bright
            : lerpRgb(s.oldPalette.bright, s.newPalette.mid, mixT);
          const alpha = isIncoming
            ? 0.28 + s.swirlEnergy * 0.32
            : 0.2 + (1 - mixT) * 0.36;

          const pGrad = ctx.createRadialGradient(px, py, blobR * 0.05, px, py, blobR);
          pGrad.addColorStop(0, rgba(sourceColor, alpha));
          pGrad.addColorStop(0.55, rgba(sourceColor, alpha * 0.38));
          pGrad.addColorStop(1, rgba(sourceColor, 0));
          ctx.fillStyle = pGrad;
          ctx.beginPath();
          ctx.arc(px, py, blobR, 0, Math.PI * 2);
          ctx.fill();
        }

        // Silky marbled mixing ribbons that curl around the center during active swirl
        const ribbonCount = 4;
        const ribbonAlpha = 0.22 + s.swirlEnergy * 0.52;
        for (let r = 0; r < ribbonCount; r++) {
          ctx.save();
          ctx.beginPath();
          const ribbonCol =
            r % 2 === 0
              ? lerpRgb(s.newPalette.shimmer, s.newPalette.bright, 0.4)
              : lerpRgb(s.oldPalette.bright, s.newPalette.mid, mixT * 0.7);
          const startAng = s.time * (1.2 + r * 0.25) * (r % 2 === 0 ? 1 : -1) + r * 1.6;
          const centerY = Math.max(baseSurfaceY + orbRadius * 0.26, cy + orbRadius * 0.18);
          const steps = 22;
          for (let k = 0; k <= steps; k++) {
            const kt = k / steps;
            const spiralAng = startAng + kt * Math.PI * (1.3 + s.swirlEnergy * 1.15);
            const spiralR = orbRadius * (0.14 + kt * 0.68);
            const rx = cx + Math.cos(spiralAng) * spiralR * 0.95;
            const ry = centerY + Math.sin(spiralAng) * spiralR * 0.58;
            if (k === 0) ctx.moveTo(rx, ry);
            else ctx.lineTo(rx, ry);
          }
          ctx.strokeStyle = rgba(ribbonCol, ribbonAlpha * (r === 0 ? 0.8 : 0.52));
          ctx.lineWidth = orbRadius * (0.085 - r * 0.012);
          ctx.lineCap = 'round';
          ctx.stroke();
          ctx.restore();
        }

        ctx.globalCompositeOperation = 'source-over';

        // Suspended pearlescent mica shimmer flecks
        for (const m of s.mica) {
          const mx = cx + Math.cos(m.angle) * orbRadius * m.dist;
          const my = cy + Math.sin(m.angle) * orbRadius * m.dist * 0.88 + orbRadius * 0.08;
          if (my < baseSurfaceY + 2) continue;
          const twinkle = 0.3 + 0.7 * Math.pow((Math.sin(s.time * 3.4 + m.phase) + 1) * 0.5, 2);
          const col =
            m.tint === 'pearl'
              ? curShimmer
              : m.tint === 'new'
                ? s.newPalette.shimmer
                : lerpRgb(s.oldPalette.shimmer, s.newPalette.bright, mixT);
          ctx.fillStyle = rgba(col, twinkle * (0.55 + s.swirlEnergy * 0.35));
          ctx.beginPath();
          ctx.arc(mx, my, Math.max(0.8, orbRadius * m.size), 0, Math.PI * 2);
          ctx.fill();
        }

        // Translucent rising bubbles
        for (const b of s.bubbles) {
          const bx = cx + b.x * orbRadius;
          const by = cy + orbRadius - b.y * orbRadius * 2;
          const br = Math.max(1.2, b.r * orbRadius);
          if (by < baseSurfaceY - br * 0.2) continue;

          const bColor = b.isNew ? s.newPalette.shimmer : curShimmer;
          ctx.fillStyle = rgba(bColor, b.alpha * 0.24);
          ctx.beginPath();
          ctx.arc(bx, by, br, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = rgba(bColor, b.alpha * 0.72);
          ctx.lineWidth = Math.max(0.7, br * 0.24);
          ctx.stroke();

          // Tiny crisp glint dot on each bubble
          ctx.fillStyle = `rgba(255, 255, 255, ${(b.alpha * 0.85).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(bx - br * 0.32, by - br * 0.32, br * 0.26, 0, Math.PI * 2);
          ctx.fill();
        }

        // Bottom caustic refraction glow inside the glass ball
        const caustic = ctx.createRadialGradient(
          cx,
          cy + orbRadius * 0.82,
          orbRadius * 0.05,
          cx,
          cy + orbRadius * 0.78,
          orbRadius * 0.72
        );
        caustic.addColorStop(0, rgba(curShimmer, 0.32));
        caustic.addColorStop(0.45, rgba(curBright, 0.16));
        caustic.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = caustic;
        ctx.beginPath();
        ctx.arc(cx, cy + orbRadius * 0.72, orbRadius * 0.75, 0, Math.PI * 2);
        ctx.fill();

        // Deep inner curvature vignette along liquid edge
        const edgeShadow = ctx.createRadialGradient(
          cx,
          cy,
          orbRadius * 0.56,
          cx,
          cy,
          orbRadius * 1.02
        );
        edgeShadow.addColorStop(0, 'rgba(0,0,0,0)');
        edgeShadow.addColorStop(0.84, rgba(curDeep, 0.24));
        edgeShadow.addColorStop(1, 'rgba(4, 5, 10, 0.58)');
        ctx.fillStyle = edgeShadow;
        ctx.fillRect(cx - orbRadius, cy - orbRadius, orbRadius * 2, orbRadius * 2);

        ctx.restore();

        // Glowing surface meniscus crest line
        ctx.save();
        ctx.beginPath();
        for (let i = 0; i <= WAVE_COUNT; i++) {
          const u = i / WAVE_COUNT;
          const x = cx - orbRadius + u * orbRadius * 2;
          const y = getWaveY(u, 0);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = rgba(curShimmer, 0.82);
        ctx.lineWidth = Math.max(1.2, orbRadius * 0.026);
        ctx.lineCap = 'round';
        ctx.stroke();

        // Soft glowing surface ripple rings
        for (const ring of s.rings) {
          const rx = cx + ring.x * orbRadius;
          const ry = getWaveY(ring.x * 0.5 + 0.5, 0);
          ctx.strokeStyle = rgba(curShimmer, ring.alpha * 0.75);
          ctx.lineWidth = Math.max(0.8, orbRadius * 0.015);
          ctx.beginPath();
          ctx.ellipse(rx, ry, ring.r * orbRadius, ring.r * orbRadius * 0.26, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }

      // ---- AIRBORNE SPLASH DROPLETS (from vigorous sloshing/mixing only) ----
      for (const d of s.splashes) {
        const dx = cx + d.x * orbRadius;
        const dy = cy + orbRadius - d.y * orbRadius * 2;
        const alpha = 1 - d.life / d.maxLife;
        ctx.fillStyle = rgba(s.newPalette.shimmer, alpha * 0.9);
        ctx.beginPath();
        ctx.arc(dx, dy, Math.max(1.1, d.r * orbRadius), 0, Math.PI * 2);
        ctx.fill();
      }

      // ---- BLOWN-GLASS OPTICAL SHELL & REFLECTIONS ----
      // Chromatic Fresnel inner rim tinted by active potion
      const fresnel = ctx.createRadialGradient(
        cx,
        cy,
        orbRadius * 0.72,
        cx,
        cy,
        orbRadius
      );
      fresnel.addColorStop(0, 'rgba(255,255,255,0)');
      fresnel.addColorStop(0.7, rgba(curBright, 0.08 * Math.max(0.25, s.currentFill)));
      fresnel.addColorStop(0.92, 'rgba(255,255,255,0.24)');
      fresnel.addColorStop(1, 'rgba(255,255,255,0.58)');
      ctx.fillStyle = fresnel;
      ctx.beginPath();
      ctx.arc(cx, cy, orbRadius, 0, Math.PI * 2);
      ctx.fill();

      // Primary curved top-left studio window specular highlight
      ctx.save();
      ctx.translate(cx - orbRadius * 0.36, cy - orbRadius * 0.38);
      ctx.rotate(-0.68);
      const specGrad = ctx.createLinearGradient(0, -orbRadius * 0.14, 0, orbRadius * 0.16);
      specGrad.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
      specGrad.addColorStop(0.55, 'rgba(255, 255, 255, 0.28)');
      specGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = specGrad;
      ctx.beginPath();
      ctx.ellipse(0, 0, orbRadius * 0.3, orbRadius * 0.125, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Crisp secondary top-left glint dot
      ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
      ctx.beginPath();
      ctx.arc(cx - orbRadius * 0.56, cy - orbRadius * 0.12, Math.max(1.2, orbRadius * 0.045), 0, Math.PI * 2);
      ctx.fill();

      // Delicate bottom-right warm bounce arc
      ctx.strokeStyle = rgba(curShimmer, 0.52);
      ctx.lineWidth = Math.max(1, orbRadius * 0.032);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(cx, cy, orbRadius * 0.87, 0.22 * Math.PI, 0.44 * Math.PI);
      ctx.stroke();

      // Subtle inner upper glass rim sheen
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
      ctx.lineWidth = Math.max(0.8, orbRadius * 0.02);
      ctx.beginPath();
      ctx.arc(cx, cy, orbRadius * 0.955, -0.82 * Math.PI, -0.22 * Math.PI);
      ctx.stroke();

      ctx.restore(); // End sphere clip

      // Subtle dark outer refraction line (keeps clear glass visible over white backgrounds too)
      ctx.strokeStyle = 'rgba(10, 14, 24, 0.28)';
      ctx.lineWidth = Math.max(1.5, dpr * (isTiny ? 1.8 : 2.1));
      ctx.beginPath();
      ctx.arc(cx, cy, orbRadius + dpr * 0.6, 0, Math.PI * 2);
      ctx.stroke();

      // Crisp outer crystal glass rim contour
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
      ctx.lineWidth = Math.max(1, dpr * (isTiny ? 1.05 : 1.15));
      ctx.beginPath();
      ctx.arc(cx, cy, orbRadius, 0, Math.PI * 2);
      ctx.stroke();

      // Optional crisp centered timer overlay (used for OS Video PiP window!)
      if (overlayText) {
        ctx.save();
        ctx.font = `600 ${Math.round(orbRadius * 0.42)}px "Outfit", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
        ctx.shadowBlur = 10 * dpr;
        ctx.fillStyle = '#ffffff';
        ctx.fillText(overlayText, cx, cy);
        ctx.restore();
      }

      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(rafId);
  }, [externalCanvasRef, impulseRef]);

  const handlePointerEnter = () => {
    if (stateRef.current) {
      stateRef.current.isHovered = true;
    }
  };

  // Tactile hover wake ripple across the liquid surface
  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const s = stateRef.current;
    if (!s) return;
    s.isHovered = true;
    if (s.currentFill < 0.05) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const normX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    if (s.lastOverlayHoverX !== null) {
      const dx = normX - s.lastOverlayHoverX;
      if (Math.abs(dx) > 0.015) {
        const idx = Math.round(clamp((normX * 0.5 + 0.5) * (WAVE_COUNT - 1), 0, WAVE_COUNT - 1));
        s.waves[idx].v += clamp(-dx * 8.5, -1.2, 1.2);
        s.tiltVel += clamp(dx * 1.4, -0.45, 0.45);
      }
    }
    s.lastOverlayHoverX = normX;
  };

  const handlePointerLeave = () => {
    if (stateRef.current) {
      stateRef.current.isHovered = false;
      stateRef.current.lastOverlayHoverX = null;
    }
  };

  return (
    <canvas
      ref={localCanvasRef}
      width={Math.round(size * 2)}
      height={Math.round(size * 2)}
      style={{ width: size, height: size }}
      onPointerEnter={handlePointerEnter}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onClick={onClick}
      role={onClick ? 'button' : 'img'}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      aria-label={ariaLabel}
      className={`select-none touch-none ${onClick ? 'cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ee8c91]/70 rounded-full' : ''} ${className}`}
    />
  );
};
