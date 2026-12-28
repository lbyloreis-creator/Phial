export type DiscoveryRarity = 'common' | 'uncommon' | 'rare' | 'mythic';

export type DiscoveryKind =
  | 'campfire_home'
  | 'pines'
  | 'stones'
  | 'tidepool'
  | 'meadow'
  | 'ferns'
  | 'driftwood'
  | 'birch'
  | 'mushrooms'
  | 'fireflies'
  | 'well'
  | 'bridge'
  | 'lantern_post'
  | 'rowboat'
  | 'archway'
  | 'crystal_spring'
  | 'compass'
  | 'bell_shrine'
  | 'seaglass'
  | 'telescope'
  | 'observatory'
  | 'aurora_pool'
  | 'lantern_tree'
  | 'turtle_shell';

export interface IslandTile {
  key: string;
  q: number;
  r: number;
  kind: DiscoveryKind;
  rarity: DiscoveryRarity;
  title: string;
  note: string;
  stepText?: string;
  taskText?: string;
  seed: number;
  revealedAt: number;
  isStuckNote?: boolean;
}

export interface IslandState {
  tiles: Record<string, IslandTile>;
  lanternKey: string;
  campfireKey: string | null;
  bonusReady: boolean;
  currentTask: string;
  lastActiveAt: number;
  parkedNotes: Array<{ id: string; text: string; task: string; tileKey: string; createdAt: number }>;
}

const STORAGE_KEY = 'phial_lantern_island_v1';
const BREAK_THRESHOLD_MS = 20 * 60 * 1000; // 20 minutes away triggers cozy return campfire + bonus reveal

export function coordKey(q: number, r: number): string {
  return `${q},${r}`;
}

export const HEX_DIRS: ReadonlyArray<[number, number]> = [
  [1, 0],
  [1, -1],
  [0, -1],
  [-1, 0],
  [-1, 1],
  [0, 1],
];

interface DiscoveryDef {
  kind: DiscoveryKind;
  rarity: DiscoveryRarity;
  title: string;
  notes: string[];
}

// Secret internal discovery pool — intentionally never shown ahead of time in the UI
const POOL: DiscoveryDef[] = [
  // Common
  {
    kind: 'pines',
    rarity: 'common',
    title: 'Whispering Pines',
    notes: ['Soft wind slips through tall dark needles.', 'Resin and rain linger beneath the boughs.'],
  },
  {
    kind: 'stones',
    rarity: 'common',
    title: 'Mossy Stones',
    notes: ['Smooth gray stones rest in quiet rows.', 'Velvet moss catches the lantern glow.'],
  },
  {
    kind: 'tidepool',
    rarity: 'common',
    title: 'Quiet Tidepool',
    notes: ['Tiny ripples mirror your warm flame.', 'Still clear water gathered in the hollow.'],
  },
  {
    kind: 'meadow',
    rarity: 'common',
    title: 'Night Clover',
    notes: ['Pale petals curl lightly beneath the mist.', 'Soft ground opens between dark ridges.'],
  },
  {
    kind: 'ferns',
    rarity: 'common',
    title: 'Fern Hollow',
    notes: ['Curled fronds brush the lantern rim.', 'Dew rests on every emerald rib.'],
  },
  {
    kind: 'driftwood',
    rarity: 'common',
    title: 'Weathered Log',
    notes: ['Salt-smoothed timber lies along the shore.', 'A resting place beside the hush of tide.'],
  },
  // Uncommon
  {
    kind: 'birch',
    rarity: 'uncommon',
    title: 'Silver Birch',
    notes: ['Chalky bark glimmers like quiet moonlight.', 'Slender branches tremble in the warm draft.'],
  },
  {
    kind: 'mushrooms',
    rarity: 'uncommon',
    title: 'Luminous Caps',
    notes: ['Tiny blue-teal gills breathe gentle light.', 'A hidden ring of forest lanterns wakes.'],
  },
  {
    kind: 'fireflies',
    rarity: 'uncommon',
    title: 'Firefly Glade',
    notes: ['Amber sparks drift lazily around your path.', 'The clearing answers your flame with dozens more.'],
  },
  {
    kind: 'well',
    rarity: 'uncommon',
    title: 'Old Stone Well',
    notes: ['Cool echo rises from the deep mossy ring.', 'Smooth worn stones hold decades of rain.'],
  },
  {
    kind: 'bridge',
    rarity: 'uncommon',
    title: 'Timber Footbridge',
    notes: ['Low wooden planks cross a silver trickle.', 'Built long ago to keep going gently.'],
  },
  {
    kind: 'lantern_post',
    rarity: 'uncommon',
    title: 'Wayfarer Post',
    notes: ['A weathered wick catches fire as you pass.', 'One more light now steadies the shore.'],
  },
  {
    kind: 'rowboat',
    rarity: 'uncommon',
    title: 'Moored Skiff',
    notes: ['A narrow cedar boat rocks softly in the reed.', 'Its oars rest dry and waiting.'],
  },
  // Rare
  {
    kind: 'archway',
    rarity: 'rare',
    title: 'Sunken Arch',
    notes: ['Carved stone frames a slice of open sky.', 'Old ivy holds the silence like a secret.'],
  },
  {
    kind: 'crystal_spring',
    rarity: 'rare',
    title: 'Crystal Spring',
    notes: ['Pale aquamarine light blooms from the water.', 'Every ripple hums softly against the bank.'],
  },
  {
    kind: 'compass',
    rarity: 'rare',
    title: 'Brass Compass',
    notes: ['Half-buried in sand, its needle still turns gently.', 'A small reminder that wandering still counts.'],
  },
  {
    kind: 'bell_shrine',
    rarity: 'rare',
    title: 'Bell Shrine',
    notes: ['A tiny bronze chime rings once when the fog parts.', 'Warm echoes linger across the cove.'],
  },
  {
    kind: 'seaglass',
    rarity: 'rare',
    title: 'Sea-Glass Cove',
    notes: ['Smoothed jade and amber shards glitter underfoot.', 'Time rounded every sharp edge away.'],
  },
  {
    kind: 'telescope',
    rarity: 'rare',
    title: 'Brass Spyglass',
    notes: ['Aimed upward where the mist thins into stars.', 'A quiet overlook above the restless fog.'],
  },
  // Mythic / very rare
  {
    kind: 'observatory',
    rarity: 'mythic',
    title: 'Starlight Dome',
    notes: ['An old glass dome glows warm with trapped constellations.', 'Hidden deep in the island for patient travelers.'],
  },
  {
    kind: 'aurora_pool',
    rarity: 'mythic',
    title: 'Aurora Basin',
    notes: ['Ribbons of emerald and violet shimmer inside the stone pool.', 'The fog itself seems to pause and listen here.'],
  },
  {
    kind: 'lantern_tree',
    rarity: 'mythic',
    title: 'Lantern Tree',
    notes: ['Dozens of tiny warm paper lights sway from silver boughs.', 'It lights half the dark meadow all by itself.'],
  },
  {
    kind: 'turtle_shell',
    rarity: 'mythic',
    title: 'Sleeping Isleback',
    notes: ['Moss and wildflowers grow across an ancient stone shell.', 'It breathes so slowly the mist rises in rhythm.'],
  },
];

function rollDiscovery(existingKinds: Set<DiscoveryKind>, distanceFromCenter: number): DiscoveryDef {
  // Subtle bias so very rare wonders wait slightly deeper into the island
  const roll = Math.random();
  let rarity: DiscoveryRarity = 'common';
  if (distanceFromCenter >= 2 && roll > 0.965) {
    rarity = 'mythic';
  } else if (roll > 0.85) {
    rarity = 'rare';
  } else if (roll > 0.56) {
    rarity = 'uncommon';
  }

  let candidates = POOL.filter((d) => d.rarity === rarity);
  // Gently favor unseen discoveries so every step feels surprising
  const unseen = candidates.filter((d) => !existingKinds.has(d.kind));
  if (unseen.length > 0 && Math.random() < 0.82) {
    candidates = unseen;
  }
  return candidates[Math.floor(Math.random() * candidates.length)];
}

export function createFreshIsland(): IslandState {
  const originKey = coordKey(0, 0);
  const now = Date.now();
  return {
    tiles: {
      [originKey]: {
        key: originKey,
        q: 0,
        r: 0,
        kind: 'campfire_home',
        rarity: 'uncommon',
        title: 'Starting Shore',
        note: 'Your lantern warms a small circle in the fog.',
        seed: 0.42,
        revealedAt: now,
      },
    },
    lanternKey: originKey,
    campfireKey: null,
    bonusReady: false,
    currentTask: '',
    lastActiveAt: now,
    parkedNotes: [],
  };
}

export function loadIslandState(): IslandState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createFreshIsland();
    const parsed = JSON.parse(raw) as IslandState;
    if (!parsed || !parsed.tiles || !parsed.lanternKey) {
      return createFreshIsland();
    }

    const now = Date.now();
    const awayMs = now - (parsed.lastActiveAt || now);
    const returnedAfterBreak = awayMs >= BREAK_THRESHOLD_MS;

    return {
      ...parsed,
      campfireKey: returnedAfterBreak ? parsed.lanternKey : parsed.campfireKey,
      bonusReady: returnedAfterBreak ? true : Boolean(parsed.bonusReady),
      parkedNotes: Array.isArray(parsed.parkedNotes) ? parsed.parkedNotes : [],
    };
  } catch {
    return createFreshIsland();
  }
}

export function saveIslandState(state: IslandState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

/**
 * Picks an unrevealed adjacent tile right on the frontier around the lantern,
 * spiraling naturally outward if the immediate ring is already lit.
 */
export function pickNextFogTile(state: IslandState): { q: number; r: number } {
  const current = state.tiles[state.lanternKey];
  const baseQ = current ? current.q : 0;
  const baseR = current ? current.r : 0;

  // Prefer direct neighbor of the lantern so the glow walks smoothly outward
  const direct = HEX_DIRS
    .map(([dq, dr]) => ({ q: baseQ + dq, r: baseR + dr }))
    .filter(({ q, r }) => !state.tiles[coordKey(q, r)]);

  if (direct.length > 0) {
    // Slight preference for compact organic island shape (closer to origin)
    direct.sort((a, b) => {
      const da = Math.abs(a.q) + Math.abs(a.r) + Math.abs(-a.q - a.r) + Math.random() * 1.8;
      const db = Math.abs(b.q) + Math.abs(b.r) + Math.abs(-b.q - b.r) + Math.random() * 1.8;
      return da - db;
    });
    return direct[0];
  }

  // Otherwise choose a frontier neighbor adjacent to any discovered tile
  const frontierMap = new Map<string, { q: number; r: number; dist: number }>();
  for (const tile of Object.values(state.tiles)) {
    for (const [dq, dr] of HEX_DIRS) {
      const nq = tile.q + dq;
      const nr = tile.r + dr;
      const k = coordKey(nq, nr);
      if (!state.tiles[k] && !frontierMap.has(k)) {
        const dist = (Math.abs(nq) + Math.abs(nr) + Math.abs(-nq - nr)) / 2;
        frontierMap.set(k, { q: nq, r: nr, dist });
      }
    }
  }

  const frontier = Array.from(frontierMap.values());
  frontier.sort((a, b) => a.dist + Math.random() * 1.4 - (b.dist + Math.random() * 1.4));
  return frontier[0] ?? { q: baseQ + 1, r: baseR };
}

export function revealNewTile(
  state: IslandState,
  opts: { stepText?: string; taskText?: string; isStuckNote?: boolean }
): { nextState: IslandState; revealedTile: IslandTile } {
  const { q, r } = pickNextFogTile(state);
  const key = coordKey(q, r);
  const existingKinds = new Set<DiscoveryKind>(
    Object.values(state.tiles).map((t) => t.kind)
  );
  const distance = (Math.abs(q) + Math.abs(r) + Math.abs(-q - r)) / 2;
  const def = rollDiscovery(existingKinds, distance);
  const note = def.notes[Math.floor(Math.random() * def.notes.length)];

  const newTile: IslandTile = {
    key,
    q,
    r,
    kind: def.kind,
    rarity: def.rarity,
    title: def.title,
    note,
    stepText: opts.stepText?.trim() || undefined,
    taskText: opts.taskText?.trim() || undefined,
    seed: Math.random(),
    revealedAt: Date.now(),
    isStuckNote: opts.isStuckNote,
  };

  const nextState: IslandState = {
    ...state,
    tiles: {
      ...state.tiles,
      [key]: newTile,
    },
    lanternKey: key,
    lastActiveAt: Date.now(),
  };

  return { nextState, revealedTile: newTile };
}
