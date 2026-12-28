import React, { useEffect, useRef, useState } from 'react';
import { Compass, Flame, MapPin, X } from 'lucide-react';
import {
  HEX_DIRS,
  coordKey,
  loadIslandState,
  revealNewTile,
  saveIslandState,
  type DiscoveryRarity,
  type IslandState,
  type IslandTile,
} from '../lib/island';
import { soundEngine } from '../lib/sound';

interface LanternIslandProps {
  muted: boolean;
}

interface FloatingParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  r: number;
  color: string;
}

interface RevealRipple {
  x: number;
  y: number;
  elapsed: number;
  duration: number;
  color: string;
}

const HEX_R = 54;
const SQRT3 = Math.sqrt(3);

function axialToPixel(q: number, r: number): { x: number; y: number } {
  return {
    x: HEX_R * (SQRT3 * q + (SQRT3 / 2) * r),
    y: HEX_R * (1.5 * r),
  };
}

function drawHexPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, radius: number) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const angle = (Math.PI / 180) * (60 * i - 30);
    const px = cx + radius * Math.cos(angle);
    const py = cy + radius * Math.sin(angle);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function getRarityColor(rarity: DiscoveryRarity): string {
  switch (rarity) {
    case 'mythic':
      return '#a5f3fc';
    case 'rare':
      return '#93c5fd';
    case 'uncommon':
      return '#fcd34d';
    default:
      return '#fdba74';
  }
}

function drawTileArt(
  ctx: CanvasRenderingContext2D,
  tile: IslandTile,
  cx: number,
  cy: number,
  t: number,
  isCampfireReturn: boolean
) {
  // Base organic terrain tone
  const baseGrad = ctx.createRadialGradient(cx - 8, cy - 10, 4, cx, cy, HEX_R * 0.96);
  if (tile.kind === 'tidepool' || tile.kind === 'crystal_spring' || tile.kind === 'aurora_pool') {
    baseGrad.addColorStop(0, tile.kind === 'aurora_pool' ? '#1f4f5c' : '#184452');
    baseGrad.addColorStop(1, '#0e2530');
  } else if (tile.kind === 'seaglass' || tile.kind === 'rowboat' || tile.kind === 'driftwood') {
    baseGrad.addColorStop(0, '#3a4042');
    baseGrad.addColorStop(1, '#1c242b');
  } else if (tile.rarity === 'mythic') {
    baseGrad.addColorStop(0, '#273842');
    baseGrad.addColorStop(1, '#141f27');
  } else {
    baseGrad.addColorStop(0, '#263830');
    baseGrad.addColorStop(1, '#15201e');
  }

  drawHexPath(ctx, cx, cy, HEX_R - 1.5);
  ctx.fillStyle = baseGrad;
  ctx.fill();

  // Subtle shoreline rim on every discovered tile
  ctx.strokeStyle =
    tile.rarity === 'mythic'
      ? 'rgba(165, 243, 252, 0.32)'
      : tile.rarity === 'rare'
        ? 'rgba(147, 197, 253, 0.25)'
        : 'rgba(255, 224, 178, 0.12)';
  ctx.lineWidth = tile.rarity === 'common' ? 1 : 1.4;
  ctx.stroke();

  // Clip inner detail cleanly to hex
  ctx.save();
  drawHexPath(ctx, cx, cy, HEX_R - 3);
  ctx.clip();

  const sway = Math.sin(t * 1.4 + tile.seed * 12) * 1.8;

  switch (tile.kind) {
    case 'campfire_home': {
      // Cozy ring of stones + animated campfire flame
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        ctx.fillStyle = '#4f5759';
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * 13, cy + Math.sin(a) * 8 + 4, 4.2, 0, Math.PI * 2);
        ctx.fill();
      }
      const flicker = 1 + Math.sin(t * 9) * 0.12;
      const fireGlow = ctx.createRadialGradient(cx, cy, 1, cx, cy, 26 * flicker);
      fireGlow.addColorStop(0, 'rgba(255, 196, 102, 0.52)');
      fireGlow.addColorStop(1, 'rgba(255, 120, 48, 0)');
      ctx.fillStyle = fireGlow;
      ctx.beginPath();
      ctx.arc(cx, cy, 28, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#fb923c';
      ctx.beginPath();
      ctx.moveTo(cx - 8, cy + 5);
      ctx.quadraticCurveTo(cx - 4, cy - 11 * flicker, cx + sway * 0.6, cy - 14 * flicker);
      ctx.quadraticCurveTo(cx + 6, cy - 9 * flicker, cx + 8, cy + 5);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.moveTo(cx - 4, cy + 5);
      ctx.quadraticCurveTo(cx, cy - 6 * flicker, cx + sway * 0.4, cy - 8 * flicker);
      ctx.quadraticCurveTo(cx + 4, cy - 4 * flicker, cx + 4, cy + 5);
      ctx.closePath();
      ctx.fill();
      break;
    }

    case 'pines':
    case 'birch': {
      const trees = [
        { ox: -15, oy: -4, s: 0.85 },
        { ox: 13, oy: -2, s: 0.92 },
        { ox: -1, oy: 10, s: 1.08 },
      ];
      for (const tr of trees) {
        const tx = cx + tr.ox;
        const ty = cy + tr.oy;
        if (tile.kind === 'birch') {
          ctx.fillStyle = '#d4d8d8';
          ctx.fillRect(tx - 1.5, ty - 6, 3, 12);
          ctx.fillStyle = 'rgba(220, 238, 224, 0.72)';
          ctx.beginPath();
          ctx.arc(tx + sway * 0.5, ty - 11, 8.5 * tr.s, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = '#2d1f18';
          ctx.fillRect(tx - 1.6, ty + 2, 3.2, 6);
          ctx.fillStyle = '#335c4a';
          ctx.beginPath();
          ctx.moveTo(tx + sway * 0.5, ty - 16 * tr.s);
          ctx.lineTo(tx - 9 * tr.s, ty + 3);
          ctx.lineTo(tx + 9 * tr.s, ty + 3);
          ctx.closePath();
          ctx.fill();
        }
      }
      break;
    }

    case 'mushrooms': {
      const caps = [
        { ox: -12, oy: 6, r: 7 },
        { ox: 8, oy: -4, r: 9 },
        { ox: 12, oy: 10, r: 5.5 },
      ];
      for (const c of caps) {
        const pulse = 0.55 + 0.3 * Math.sin(t * 2.2 + c.ox);
        const mg = ctx.createRadialGradient(cx + c.ox, cy + c.oy - 4, 1, cx + c.ox, cy + c.oy - 4, c.r * 2.2);
        mg.addColorStop(0, `rgba(94, 234, 212, ${pulse})`);
        mg.addColorStop(1, 'rgba(94, 234, 212, 0)');
        ctx.fillStyle = mg;
        ctx.beginPath();
        ctx.arc(cx + c.ox, cy + c.oy - 4, c.r * 2.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#d6d3d1';
        ctx.fillRect(cx + c.ox - 1.8, cy + c.oy - 3, 3.6, 8);
        ctx.fillStyle = '#5eead4';
        ctx.beginPath();
        ctx.arc(cx + c.ox, cy + c.oy - 3, c.r, Math.PI, 0);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }

    case 'fireflies': {
      for (let i = 0; i < 8; i++) {
        const a = t * (0.7 + (i % 3) * 0.28) + i * 1.1;
        const fx = cx + Math.cos(a) * (10 + (i % 3) * 7);
        const fy = cy + Math.sin(a * 1.3) * 12;
        const glow = 0.4 + 0.6 * Math.sin(t * 3.5 + i);
        ctx.fillStyle = `rgba(254, 240, 138, ${glow})`;
        ctx.beginPath();
        ctx.arc(fx, fy, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'tidepool':
    case 'crystal_spring':
    case 'aurora_pool': {
      const ripple = 14 + Math.sin(t * 1.7 + tile.seed * 6) * 4;
      ctx.strokeStyle =
        tile.kind === 'aurora_pool'
          ? 'rgba(167, 139, 250, 0.55)'
          : tile.kind === 'crystal_spring'
            ? 'rgba(125, 211, 252, 0.58)'
            : 'rgba(186, 230, 253, 0.28)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(cx, cy, ripple, ripple * 0.62, 0, 0, Math.PI * 2);
      ctx.stroke();

      if (tile.kind === 'aurora_pool') {
        const aGrad = ctx.createRadialGradient(cx, cy, 2, cx, cy, 28);
        aGrad.addColorStop(0, 'rgba(94, 234, 212, 0.48)');
        aGrad.addColorStop(0.5, 'rgba(192, 132, 252, 0.28)');
        aGrad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = aGrad;
        ctx.beginPath();
        ctx.arc(cx, cy, 28, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'observatory': {
      ctx.fillStyle = '#334155';
      ctx.fillRect(cx - 14, cy + 2, 28, 12);
      const domeGlow = ctx.createRadialGradient(cx, cy - 2, 2, cx, cy - 2, 24);
      domeGlow.addColorStop(0, 'rgba(253, 230, 138, 0.65)');
      domeGlow.addColorStop(0.6, 'rgba(147, 197, 253, 0.25)');
      domeGlow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = domeGlow;
      ctx.beginPath();
      ctx.arc(cx, cy - 2, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(224, 242, 254, 0.78)';
      ctx.beginPath();
      ctx.arc(cx, cy + 2, 14, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 12);
      ctx.lineTo(cx, cy + 2);
      ctx.stroke();
      break;
    }

    case 'lantern_tree': {
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(cx - 2, cy - 2, 4, 18);
      ctx.fillStyle = 'rgba(56, 86, 78, 0.85)';
      ctx.beginPath();
      ctx.arc(cx, cy - 10, 16, 0, Math.PI * 2);
      ctx.fill();
      for (let i = 0; i < 6; i++) {
        const lx = cx + Math.cos(i * 1.15) * 11;
        const ly = cy - 9 + Math.sin(i * 1.4) * 7 + Math.sin(t * 2 + i) * 1.5;
        ctx.fillStyle = '#fde68a';
        ctx.beginPath();
        ctx.arc(lx, ly, 2.7, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'archway':
    case 'bell_shrine': {
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(cx, cy + 4, 13, Math.PI, 0);
      ctx.stroke();
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(cx - 14.5, cy + 4, 3.2, 10);
      ctx.fillRect(cx + 11.3, cy + 4, 3.2, 10);
      if (tile.kind === 'bell_shrine') {
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(cx + sway * 0.5, cy + 1, 3.8, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }

    case 'lantern_post': {
      ctx.fillStyle = '#6b5344';
      ctx.fillRect(cx - 1.5, cy - 10, 3, 24);
      const lg = ctx.createRadialGradient(cx, cy - 10, 1, cx, cy - 10, 18);
      lg.addColorStop(0, 'rgba(255, 214, 128, 0.72)');
      lg.addColorStop(1, 'rgba(255, 180, 72, 0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.arc(cx, cy - 10, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(cx - 3.5, cy - 13, 7, 6);
      break;
    }

    case 'turtle_shell': {
      const breathe = Math.sin(t * 0.85) * 1.2;
      ctx.fillStyle = '#3f6250';
      ctx.beginPath();
      ctx.ellipse(cx, cy + 2, 18 + breathe * 0.5, 13 + breathe * 0.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(187, 247, 208, 0.45)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(cx, cy + 2, 10, 7, 0, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }

    case 'well':
    case 'compass':
    case 'seaglass':
    case 'telescope':
    case 'bridge':
    case 'rowboat':
    case 'stones':
    case 'meadow':
    case 'ferns':
    case 'driftwood':
    default: {
      if (tile.kind === 'compass' || tile.kind === 'seaglass') {
        ctx.fillStyle = tile.kind === 'compass' ? '#fbbf24' : '#5eead4';
        ctx.beginPath();
        ctx.arc(cx, cy, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.arc(cx, cy, 5.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fde68a';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(cx, cy - 4);
        ctx.lineTo(cx + Math.cos(t * 0.8) * 3.5, cy + Math.sin(t * 0.8) * 3.5);
        ctx.stroke();
      } else if (tile.kind === 'rowboat') {
        ctx.fillStyle = '#8b5e3c';
        ctx.beginPath();
        ctx.ellipse(cx, cy + 3, 15, 6.5, -0.25, 0, Math.PI * 2);
        ctx.fill();
      } else if (tile.kind === 'bridge') {
        ctx.fillStyle = '#7c5c43';
        ctx.fillRect(cx - 17, cy - 4, 34, 8);
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.lineWidth = 1;
        for (let i = -12; i <= 12; i += 6) {
          ctx.beginPath();
          ctx.moveTo(cx + i, cy - 4);
          ctx.lineTo(cx + i, cy + 4);
          ctx.stroke();
        }
      } else {
        // Gentle stones / petals / ferns
        const dotCol =
          tile.kind === 'meadow'
            ? '#f5d0fe'
            : tile.kind === 'ferns'
              ? '#6ee7b7'
              : '#94a3b8';
        for (let i = 0; i < 5; i++) {
          const ox = Math.cos(i * 1.4 + tile.seed * 8) * 14;
          const oy = Math.sin(i * 1.7 + tile.seed * 8) * 10;
          ctx.fillStyle = dotCol;
          ctx.globalAlpha = 0.72;
          ctx.beginPath();
          ctx.arc(cx + ox, cy + oy, i % 2 === 0 ? 4.2 : 2.8, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
      break;
    }
  }

  // Return-after-break cozy crackling campfire overlay
  if (isCampfireReturn && tile.kind !== 'campfire_home') {
    const f = 1 + Math.sin(t * 10) * 0.14;
    ctx.fillStyle = '#fb923c';
    ctx.beginPath();
    ctx.arc(cx + 15, cy + 12, 5.5 * f, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(cx + 15, cy + 12, 2.8 * f, 0, Math.PI * 2);
    ctx.fill();
  }

  // Small subtle mist dot if the user parked a confusing concept here
  if (tile.isStuckNote) {
    ctx.fillStyle = '#c4b5fd';
    ctx.beginPath();
    ctx.arc(cx - 18, cy - 16, 3.6, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

export const LanternIsland: React.FC<LanternIslandProps> = ({ muted }) => {
  const [island, setIsland] = useState<IslandState>(() => loadIslandState());
  const [taskInput, setTaskInput] = useState<string>(() => loadIslandState().currentTask);
  const [stepInput, setStepInput] = useState('');
  const [lastBanner, setLastBanner] = useState<{
    title: string;
    note: string;
    rarity: DiscoveryRarity;
    bonus?: boolean;
  } | null>(null);
  const [selectedTile, setSelectedTile] = useState<IslandTile | null>(null);
  const [showParked, setShowParked] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stepRef = useRef<HTMLInputElement | null>(null);
  const islandRef = useRef(island);
  islandRef.current = island;

  // Camera & smooth lantern animation refs
  const camRef = useRef<{ x: number; y: number; zoom: number }>({ x: 0, y: 20, zoom: 1 });
  const lanternPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const particlesRef = useRef<FloatingParticle[]>([]);
  const ripplesRef = useRef<RevealRipple[]>([]);
  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    camX: number;
    camY: number;
  }>({ active: false, moved: false, startX: 0, startY: 0, camX: 0, camY: 0 });

  // Persist every island update immediately
  useEffect(() => {
    saveIslandState(island);
  }, [island]);

  // Spawn initial lantern coordinates smoothly at saved tile
  useEffect(() => {
    const startTile = island.tiles[island.lanternKey];
    if (startTile) {
      const p = axialToPixel(startTile.q, startTile.r);
      lanternPosRef.current = { x: p.x, y: p.y };
      camRef.current.x = p.x;
      camRef.current.y = p.y + 30;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const spawnRevealFx = (tile: IslandTile) => {
    const p = axialToPixel(tile.q, tile.r);
    const col = getRarityColor(tile.rarity);
    ripplesRef.current.push({
      x: p.x,
      y: p.y,
      elapsed: 0,
      duration: tile.rarity === 'mythic' ? 1.8 : 1.15,
      color: col,
    });
    const count = tile.rarity === 'mythic' ? 28 : tile.rarity === 'rare' ? 20 : 12;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 22 + Math.random() * 58;
      particlesRef.current.push({
        x: p.x,
        y: p.y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 18,
        life: 0,
        maxLife: 0.9 + Math.random() * 0.85,
        r: 1.8 + Math.random() * 2.8,
        color: col,
      });
    }
  };

  const handleDone = (isStuckNote = false) => {
    const cleanStep = stepInput.trim();
    const cleanTask = taskInput.trim();
    const hadBonus = island.bonusReady && !isStuckNote;

    const first = revealNewTile(island, {
      stepText: cleanStep || undefined,
      taskText: cleanTask || undefined,
      isStuckNote,
    });

    let nextState = {
      ...first.nextState,
      currentTask: cleanTask,
      bonusReady: hadBonus ? false : island.bonusReady,
      campfireKey: hadBonus ? null : island.campfireKey,
      parkedNotes: isStuckNote
        ? [
            {
              id: `${Date.now()}`,
              text: cleanStep || 'Come back to this part later',
              task: cleanTask || 'Study',
              tileKey: first.revealedTile.key,
              createdAt: Date.now(),
            },
            ...island.parkedNotes,
          ]
        : island.parkedNotes,
    };

    setIsland(nextState);
    setStepInput('');
    setSelectedTile(null);
    spawnRevealFx(first.revealedTile);
    soundEngine.playFogReveal(muted, first.revealedTile.rarity);

    setLastBanner({
      title: isStuckNote ? `Parked · ${first.revealedTile.title}` : first.revealedTile.title,
      note: isStuckNote
        ? 'Left a quiet marker in the mist so you can return after a rest.'
        : first.revealedTile.note,
      rarity: first.revealedTile.rarity,
      bonus: hadBonus,
    });

    // If returning after a break, gift a second surprise fog reveal ~520ms later!
    if (hadBonus) {
      window.setTimeout(() => {
        setIsland((prev) => {
          const second = revealNewTile(prev, {
            stepText: 'Campfire welcome-back reveal',
            taskText: cleanTask || undefined,
          });
          spawnRevealFx(second.revealedTile);
          soundEngine.playFogReveal(muted, second.revealedTile.rarity);
          setLastBanner({
            title: `${second.revealedTile.title}`,
            note: `Campfire bonus: ${second.revealedTile.note}`,
            rarity: second.revealedTile.rarity,
            bonus: true,
          });
          return second.nextState;
        });
      }, 540);
    }

    stepRef.current?.focus();
  };

  // Main 60fps moonlit fog & lantern Canvas loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTs = performance.now();

    const loop = (ts: number) => {
      const dt = Math.min(0.04, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;
      const t = ts / 1000;

      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cw = Math.max(300, Math.round(rect.width * dpr));
      const ch = Math.max(300, Math.round(rect.height * dpr));
      if (canvas.width !== cw || canvas.height !== ch) {
        canvas.width = cw;
        canvas.height = ch;
      }

      const st = islandRef.current;
      const targetTile = st.tiles[st.lanternKey];
      if (targetTile) {
        const tp = axialToPixel(targetTile.q, targetTile.r);
        lanternPosRef.current.x += (tp.x - lanternPosRef.current.x) * Math.min(1, dt * 4.2);
        lanternPosRef.current.y += (tp.y - lanternPosRef.current.y) * Math.min(1, dt * 4.2);
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      const vw = rect.width;
      const vh = rect.height;

      // Deep night sea background
      const seaGrad = ctx.createRadialGradient(vw * 0.5, vh * 0.44, 40, vw * 0.5, vh * 0.5, Math.max(vw, vh) * 0.72);
      seaGrad.addColorStop(0, '#101d28');
      seaGrad.addColorStop(0.55, '#091118');
      seaGrad.addColorStop(1, '#04070b');
      ctx.fillStyle = seaGrad;
      ctx.fillRect(0, 0, vw, vh);

      // Camera transform
      ctx.translate(vw / 2, vh / 2);
      ctx.scale(camRef.current.zoom, camRef.current.zoom);
      ctx.translate(-camRef.current.x, -camRef.current.y);

      // 1. Draw hidden fog rings subtly around frontier (zero spoilers of what's inside!)
      const fogCoords = new Set<string>();
      for (const tile of Object.values(st.tiles)) {
        for (const [dq, dr] of HEX_DIRS) {
          const nq = tile.q + dq;
          const nr = tile.r + dr;
          const k = coordKey(nq, nr);
          if (!st.tiles[k]) fogCoords.add(k);
        }
      }

      for (const k of fogCoords) {
        const [q, r] = k.split(',').map(Number);
        const fp = axialToPixel(q, r);
        const driftX = Math.sin(t * 0.35 + q * 1.3 + r) * 5;
        const driftY = Math.cos(t * 0.28 + r * 1.7 + q) * 4;
        const fg = ctx.createRadialGradient(
          fp.x + driftX,
          fp.y + driftY,
          8,
          fp.x + driftX,
          fp.y + driftY,
          HEX_R * 1.18
        );
        fg.addColorStop(0, 'rgba(18, 29, 40, 0.72)');
        fg.addColorStop(0.65, 'rgba(12, 20, 29, 0.48)');
        fg.addColorStop(1, 'rgba(8, 13, 19, 0)');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.arc(fp.x + driftX, fp.y + driftY, HEX_R * 1.18, 0, Math.PI * 2);
        ctx.fill();
      }

      // 2. Draw discovered tiles with gentle fog-clearing reveal fade
      const now = Date.now();
      for (const tile of Object.values(st.tiles)) {
        const p = axialToPixel(tile.q, tile.r);
        const age = Math.max(0, (now - tile.revealedAt) / 1000);
        const revealAlpha = Math.min(1, age / 0.85);
        const revealScale = 0.86 + 0.14 * (1 - Math.pow(1 - revealAlpha, 3));

        ctx.save();
        ctx.globalAlpha = revealAlpha;
        ctx.translate(p.x, p.y);
        ctx.scale(revealScale, revealScale);
        ctx.translate(-p.x, -p.y);
        drawTileArt(ctx, tile, p.x, p.y, t, st.campfireKey === tile.key);
        ctx.restore();
      }

      // 3. Draw warm drifting amber halo of the glowing lantern
      const lx = lanternPosRef.current.x;
      const ly = lanternPosRef.current.y;
      const pulse = 1 + Math.sin(t * 2.6) * 0.06;
      const lanternHalo = ctx.createRadialGradient(lx, ly, 4, lx, ly, 165 * pulse);
      lanternHalo.addColorStop(0, 'rgba(255, 204, 128, 0.36)');
      lanternHalo.addColorStop(0.38, 'rgba(255, 168, 88, 0.14)');
      lanternHalo.addColorStop(1, 'rgba(255, 150, 72, 0)');
      ctx.fillStyle = lanternHalo;
      ctx.beginPath();
      ctx.arc(lx, ly, 165 * pulse, 0, Math.PI * 2);
      ctx.fill();

      // Physical tiny glowing lantern hovering gently above the active tile
      const bob = Math.sin(t * 2.8) * 2.5;
      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      ctx.arc(lx, ly - 18 + bob, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.8)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(lx, ly - 18 + bob, 8.5, 0, Math.PI * 2);
      ctx.stroke();

      // 4. Radial fog-clearing ripples
      for (let i = ripplesRef.current.length - 1; i >= 0; i--) {
        const rp = ripplesRef.current[i];
        rp.elapsed += dt;
        const k = rp.elapsed / rp.duration;
        if (k >= 1) {
          ripplesRef.current.splice(i, 1);
          continue;
        }
        const ease = 1 - Math.pow(1 - k, 3);
        ctx.strokeStyle = rp.color;
        ctx.globalAlpha = (1 - k) * 0.72;
        ctx.lineWidth = 2.6 * (1 - k * 0.6);
        ctx.beginPath();
        ctx.arc(rp.x, rp.y, 16 + ease * 112, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // 5. Drifting golden/starlight reveal motes
      for (let i = particlesRef.current.length - 1; i >= 0; i--) {
        const pt = particlesRef.current[i];
        pt.life += dt;
        if (pt.life >= pt.maxLife) {
          particlesRef.current.splice(i, 1);
          continue;
        }
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vx *= 0.96;
        pt.vy *= 0.96;
        const alpha = 1 - pt.life / pt.maxLife;
        ctx.fillStyle = pt.color;
        ctx.globalAlpha = alpha * 0.88;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      ctx.restore();
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // Panning + tile click selection
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      camX: camRef.current.x,
      camY: camRef.current.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = dragRef.current;
    if (!d.active) return;
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    if (Math.hypot(dx, dy) > 5) d.moved = true;
    camRef.current.x = d.camX - dx / camRef.current.zoom;
    camRef.current.y = d.camY - dy / camRef.current.zoom;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const d = dragRef.current;
    if (!d.active) return;
    d.active = false;
    if (d.moved) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const wx = (e.clientX - rect.left - rect.width / 2) / camRef.current.zoom + camRef.current.x;
    const wy = (e.clientY - rect.top - rect.height / 2) / camRef.current.zoom + camRef.current.y;

    let closest: IslandTile | null = null;
    let bestDist = HEX_R * 0.92;
    for (const tile of Object.values(island.tiles)) {
      const p = axialToPixel(tile.q, tile.r);
      const dist = Math.hypot(wx - p.x, wy - p.y);
      if (dist < bestDist) {
        bestDist = dist;
        closest = tile;
      }
    }
    setSelectedTile(closest);
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    const factor = e.deltaY > 0 ? 0.9 : 1.1;
    camRef.current.zoom = Math.max(0.55, Math.min(1.85, camRef.current.zoom * factor));
  };

  const recenterLantern = () => {
    camRef.current.x = lanternPosRef.current.x;
    camRef.current.y = lanternPosRef.current.y + 30;
  };

  return (
    <div className="relative flex-1 w-full min-h-[calc(100vh-4rem)] overflow-hidden bg-[#060b11]">
      {/* Full-canvas interactive moonlit fog island */}
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
        className="absolute inset-0 w-full h-full cursor-grab active:cursor-grabbing touch-none"
      />

      {/* Quiet top-right utility buttons (no spoilers, no counters of remaining tiles!) */}
      <div className="absolute top-4 right-5 z-20 flex items-center gap-2">
        {island.parkedNotes.length > 0 && (
          <button
            type="button"
            onClick={() => setShowParked((v) => !v)}
            className="flex items-center gap-1.5 h-9 px-3 rounded-[10px] bg-[#101a24]/82 border border-white/10 text-[13px] text-zinc-200 hover:bg-[#192735] transition-colors cursor-pointer backdrop-blur-md"
          >
            <MapPin className="w-3.5 h-3.5 text-violet-300" />
            <span>Parked ({island.parkedNotes.length})</span>
          </button>
        )}
        <button
          type="button"
          onClick={recenterLantern}
          title="Center on lantern"
          aria-label="Center on lantern"
          className="flex items-center justify-center w-9 h-9 rounded-[10px] bg-[#101a24]/82 border border-white/10 text-amber-200 hover:bg-[#192735] transition-colors cursor-pointer backdrop-blur-md"
        >
          <Compass className="w-4 h-4" />
        </button>
      </div>

      {/* Welcome-back campfire bonus whisper */}
      {island.bonusReady && (
        <div className="popover-in absolute top-4 left-5 z-20 flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#201914]/88 border border-amber-300/20 text-[13px] text-amber-100 backdrop-blur-md">
          <Flame className="w-4 h-4 text-amber-300 shrink-0" />
          <span>Campfire lit at your last spot — your next step clears an extra tile.</span>
        </div>
      )}

      {/* Newly revealed discovery toast */}
      {lastBanner && (
        <div className="popover-in absolute top-16 left-1/2 -translate-x-1/2 z-20 max-w-sm w-[90vw] px-4 py-3 rounded-2xl bg-[#111b24]/92 border border-white/10 shadow-2xl backdrop-blur-md text-center">
          <div className="flex items-center justify-center gap-2">
            <span
              className="text-[14px] font-medium"
              style={{ color: getRarityColor(lastBanner.rarity) }}
            >
              {lastBanner.title}
            </span>
            {lastBanner.rarity !== 'common' && (
              <span className="text-[11px] uppercase tracking-wider text-zinc-400">
                · {lastBanner.rarity}
              </span>
            )}
          </div>
          <p className="mt-1 text-[13px] text-zinc-300">{lastBanner.note}</p>
        </div>
      )}

      {/* Quiet tile inspector popover when clicking an already-discovered tile */}
      {selectedTile && (
        <div className="popover-in absolute top-16 left-5 z-30 w-64 p-4 rounded-2xl bg-[#111b24]/94 border border-white/12 shadow-2xl backdrop-blur-md">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[14px] font-medium text-white">{selectedTile.title}</p>
              <p className="text-[11px] text-zinc-400 capitalize">{selectedTile.rarity}</p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedTile(null)}
              aria-label="Close"
              className="text-zinc-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="mt-2 text-[13px] text-zinc-300">{selectedTile.note}</p>
          {selectedTile.stepText && (
            <p className="mt-2.5 pt-2 border-t border-white/[0.07] text-[12px] text-zinc-400">
              {selectedTile.stepText}
            </p>
          )}
        </div>
      )}

      {/* Parked confusing notes drawer */}
      {showParked && (
        <div className="popover-in absolute top-16 right-5 z-30 w-72 max-h-72 overflow-y-auto shelf-scroll p-4 rounded-2xl bg-[#111b24]/94 border border-white/12 shadow-2xl backdrop-blur-md">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[13px] font-medium text-zinc-100">Parked for later</span>
            <button
              type="button"
              onClick={() => setShowParked(false)}
              className="text-zinc-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="space-y-2.5">
            {island.parkedNotes.map((n) => (
              <div
                key={n.id}
                className="flex items-start justify-between gap-2 text-[13px] border-b border-white/[0.06] pb-2 last:border-b-0"
              >
                <div className="min-w-0">
                  <p className="text-zinc-200">{n.text}</p>
                  <p className="text-[11px] text-zinc-500">{n.task}</p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setIsland((prev) => ({
                      ...prev,
                      parkedNotes: prev.parkedNotes.filter((p) => p.id !== n.id),
                    }))
                  }
                  className="text-[11px] text-zinc-500 hover:text-amber-200 cursor-pointer shrink-0"
                >
                  Clear
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Calm, zero-friction bottom step bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleDone(false);
        }}
        className="absolute bottom-6 left-1/2 -translate-x-1/2 z-20 w-[min(92vw,520px)] p-3.5 rounded-[18px] bg-[#111922]/90 border border-white/10 shadow-[0_20px_50px_rgba(0,0,0,0.6)] backdrop-blur-xl"
      >
        <div className="flex flex-col gap-2">
          <input
            type="text"
            value={taskInput}
            onChange={(e) => setTaskInput(e.target.value)}
            placeholder="Task (e.g. Organic chemistry chapter 4)"
            className="w-full h-9 px-3 rounded-[10px] bg-white/[0.04] border border-white/[0.08] text-[13px] text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-300/50 transition-colors"
          />
          <div className="flex items-center gap-2">
            <input
              ref={stepRef}
              type="text"
              value={stepInput}
              onChange={(e) => setStepInput(e.target.value)}
              placeholder="One tiny step..."
              className="flex-1 min-w-0 h-10 px-3 rounded-[10px] bg-white/[0.06] border border-white/[0.1] text-[14px] text-white placeholder:text-zinc-500 focus:outline-none focus:border-amber-300/60 transition-colors"
            />
            <button
              type="button"
              onClick={() => handleDone(true)}
              title="Stuck? Park this step gently for later and reveal a fresh spot"
              className="h-10 px-3 rounded-[10px] bg-white/[0.06] hover:bg-white/[0.12] text-[13px] text-zinc-300 hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Park
            </button>
            <button
              type="submit"
              className="h-10 px-5 rounded-[10px] bg-[#fbbf72] hover:bg-[#fcd094] active:scale-[0.97] text-[14px] font-medium text-[#14110c] transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              Done
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
