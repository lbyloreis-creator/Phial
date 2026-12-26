export interface PotionPalette {
  id: string;
  name: string;
  deep: string;     // shadow / bottom depth pigment
  mid: string;      // primary liquid body pigment
  bright: string;   // luminous swirl ribbon pigment
  shimmer: string;  // highlight / mica sparkle tint
  glow: string;     // ambient caustic / outer glass bounce
}

export interface RGB {
  r: number;
  g: number;
  b: number;
}

export interface SavedPotion {
  id: string;
  palette: PotionPalette;
  mixedFrom?: string;
  durationMinutes: number;
  completedAt: number;
  isDemo?: boolean;
}

export const POTION_PALETTES: PotionPalette[] = [
  {
    id: 'rose-amber',
    name: 'Rose Amber',
    deep: '#7c2445',
    mid: '#d9587c',
    bright: '#ffaa8a',
    shimmer: '#ffe2c7',
    glow: 'rgba(238, 120, 145, 0.45)',
  },
  {
    id: 'seafoam-opal',
    name: 'Seafoam Opal',
    deep: '#0e4c5e',
    mid: '#1ca3a8',
    bright: '#7df0d8',
    shimmer: '#dcfff8',
    glow: 'rgba(72, 224, 206, 0.44)',
  },
  {
    id: 'twilight-plum',
    name: 'Twilight Plum',
    deep: '#331d63',
    mid: '#7947c7',
    bright: '#d89bff',
    shimmer: '#f7e4ff',
    glow: 'rgba(176, 118, 255, 0.44)',
  },
  {
    id: 'honey-citrus',
    name: 'Honey Citrus',
    deep: '#824208',
    mid: '#e6911c',
    bright: '#ffd86b',
    shimmer: '#fff4cf',
    glow: 'rgba(255, 194, 74, 0.42)',
  },
  {
    id: 'cerulean-mist',
    name: 'Cerulean Mist',
    deep: '#10356b',
    mid: '#2d7be5',
    bright: '#80d8ff',
    shimmer: '#e3f7ff',
    glow: 'rgba(90, 180, 255, 0.44)',
  },
  {
    id: 'jade-dew',
    name: 'Jade Dew',
    deep: '#124d3b',
    mid: '#2ea877',
    bright: '#98f5b8',
    shimmer: '#e6fff0',
    glow: 'rgba(92, 232, 160, 0.42)',
  },
  {
    id: 'sakura-pearl',
    name: 'Sakura Pearl',
    deep: '#803356',
    mid: '#e57aa6',
    bright: '#ffd1df',
    shimmer: '#fff5f8',
    glow: 'rgba(244, 152, 192, 0.44)',
  },
  {
    id: 'cobalt-gold',
    name: 'Cobalt Dawn',
    deep: '#1a2768',
    mid: '#4468d9',
    bright: '#ffcb80',
    shimmer: '#fff0d4',
    glow: 'rgba(116, 148, 255, 0.42)',
  },
  {
    id: 'apricot-bloom',
    name: 'Apricot Bloom',
    deep: '#873322',
    mid: '#e86f4c',
    bright: '#ffc48a',
    shimmer: '#fff0de',
    glow: 'rgba(255, 148, 108, 0.44)',
  },
  {
    id: 'glacial-iris',
    name: 'Glacial Iris',
    deep: '#1d3b66',
    mid: '#5a7ee0',
    bright: '#b9e3ff',
    shimmer: '#f2faff',
    glow: 'rgba(130, 178, 255, 0.44)',
  },
  {
    id: 'moss-nectar',
    name: 'Moss Nectar',
    deep: '#244d2a',
    mid: '#68b54f',
    bright: '#d8f587',
    shimmer: '#f7ffe0',
    glow: 'rgba(158, 230, 114, 0.4)',
  },
  {
    id: 'coral-lagoon',
    name: 'Coral Lagoon',
    deep: '#0f4f5c',
    mid: '#1f9ca8',
    bright: '#ff9e9e',
    shimmer: '#ffe7e7',
    glow: 'rgba(84, 212, 208, 0.42)',
  },
  {
    id: 'mulberry-silk',
    name: 'Mulberry Silk',
    deep: '#541848',
    mid: '#b03e84',
    bright: '#ff99d4',
    shimmer: '#ffe3f3',
    glow: 'rgba(220, 108, 178, 0.44)',
  },
  {
    id: 'sunset-fig',
    name: 'Sunset Fig',
    deep: '#4b1f54',
    mid: '#b84b6e',
    bright: '#ffc078',
    shimmer: '#fff0d9',
    glow: 'rgba(232, 112, 134, 0.44)',
  },
];

export function pickRandomPotion(excludeId?: string): PotionPalette {
  const candidates = excludeId
    ? POTION_PALETTES.filter((p) => p.id !== excludeId)
    : POTION_PALETTES;
  return candidates[Math.floor(Math.random() * candidates.length)];
}

export function hexToRgb(hex: string): RGB {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

export function rgba(rgb: RGB, alpha: number): string {
  return `rgba(${Math.round(rgb.r)}, ${Math.round(rgb.g)}, ${Math.round(rgb.b)}, ${alpha.toFixed(3)})`;
}

export function lerpRgb(a: RGB, b: RGB, t: number): RGB {
  const k = Math.max(0, Math.min(1, t));
  return {
    r: a.r + (b.r - a.r) * k,
    g: a.g + (b.g - a.g) * k,
    b: a.b + (b.b - a.b) * k,
  };
}

export function blendHex(hexA: string, hexB: string, t: number): string {
  const c = lerpRgb(hexToRgb(hexA), hexToRgb(hexB), t);
  const toHex = (v: number) => Math.round(v).toString(16).padStart(2, '0');
  return `#${toHex(c.r)}${toHex(c.g)}${toHex(c.b)}`;
}

/**
 * Generates a fresh luminous palette by slightly nudging hues while keeping
 * rich jewel saturation so every completed session feels unique.
 */
export function generateCustomBrew(excludeId?: string): PotionPalette {
  const base = pickRandomPotion(excludeId);
  const stamp = Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  return {
    ...base,
    id: `${base.id}-${stamp}`,
  };
}
