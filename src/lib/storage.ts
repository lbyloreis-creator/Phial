import type { SavedPotion } from './potions';

const SHELF_KEY = 'phial_potion_shelf_v1';
const SETTINGS_KEY = 'phial_settings_v2';

export interface AppSettings {
  durationMinutes: number;
  muted: boolean;
  mixMode: 'mix' | 'fresh';
}

const DEFAULT_SETTINGS: AppSettings = {
  durationMinutes: 10,
  muted: false,
  mixMode: 'fresh',
};

export function loadSavedPotions(): SavedPotion[] {
  try {
    const raw = localStorage.getItem(SHELF_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function savePotions(potions: SavedPotion[]) {
  try {
    localStorage.setItem(SHELF_KEY, JSON.stringify(potions.slice(0, 48)));
  } catch {
    // Ignore storage quota issues cleanly
  }
}

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw);
    return {
      durationMinutes:
        typeof parsed.durationMinutes === 'number' && parsed.durationMinutes >= 1
          ? parsed.durationMinutes
          : 10,
      muted: Boolean(parsed.muted),
      mixMode: parsed.mixMode === 'fresh' ? 'fresh' : 'mix',
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AppSettings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors cleanly
  }
}
