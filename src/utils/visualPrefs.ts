import type { CardColor } from '../types/game';

export type TableTheme = 'emerald' | 'neon' | 'wood';

export interface VisualPrefs {
  tableTheme: TableTheme;
  colorblindMode: boolean;
}

export interface TableThemeMeta {
  id: TableTheme;
  label: string;
  swatch: string;
  accent: string;
}

export const TABLE_THEMES: TableThemeMeta[] = [
  {
    id: 'emerald',
    label: 'Esmeralda',
    swatch: '#122a25',
    accent: '#0ea567',
  },
  {
    id: 'neon',
    label: 'Neón',
    swatch: '#1e1648',
    accent: '#a855f7',
  },
  {
    id: 'wood',
    label: 'Madera',
    swatch: '#352014',
    accent: '#f59e0b',
  },
];

export const COLORBLIND_SYMBOLS: Record<CardColor, { glyph: string; name: string }> = {
  red: { glyph: '◆', name: 'Rombo' },
  blue: { glyph: '●', name: 'Círculo' },
  green: { glyph: '▲', name: 'Triángulo' },
  yellow: { glyph: '■', name: 'Cuadrado' },
};

const STORAGE_KEY = 'caos-uno-visual-prefs';

const DEFAULT_PREFS: VisualPrefs = {
  tableTheme: 'emerald',
  colorblindMode: false,
};

export function loadVisualPrefs(): VisualPrefs {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return DEFAULT_PREFS;
    }
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<VisualPrefs>;
    const tableTheme: TableTheme =
      parsed.tableTheme === 'emerald' ||
      parsed.tableTheme === 'neon' ||
      parsed.tableTheme === 'wood'
        ? parsed.tableTheme
        : DEFAULT_PREFS.tableTheme;
    return {
      tableTheme,
      colorblindMode: Boolean(parsed.colorblindMode),
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function saveVisualPrefs(prefs: VisualPrefs): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return;
    }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota or private mode errors
  }
}
