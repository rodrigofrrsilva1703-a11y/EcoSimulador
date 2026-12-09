import {
  CountryConfig,
  EconomicSystemId,
  GameMode,
  SimulationState,
} from '../types/economy';
import { SYSTEM_METADATA } from './presets';

const SAVE_KEY = 'econlab3d_autosave_v1';
const SAVE_VERSION = 1;

export interface SavedGamePayload {
  version: number;
  savedAt: number;
  mode: GameMode;
  selectedSystemId: EconomicSystemId;
  config: CountryConfig;
  simState: SimulationState;
}

export interface SavedGameSummary {
  cityName: string;
  regimeName: string;
  regimeColor: string;
  stageName: string;
  population: number;
  currentMonth: number;
  savedAt: number;
}

function isValidSavedPayload(raw: unknown): raw is SavedGamePayload {
  if (!raw || typeof raw !== 'object') return false;
  const data = raw as Partial<SavedGamePayload>;
  if (data.version !== SAVE_VERSION) return false;
  if (!data.config || typeof data.config.name !== 'string') return false;
  if (!data.simState || typeof data.simState.currentMonth !== 'number') return false;
  if (!data.simState.city || !Array.isArray(data.simState.city.tiles)) return false;
  if (data.simState.city.tiles.length !== 400) return false;
  if (
    !data.simState.demographics ||
    typeof data.simState.demographics.totalPopulation !== 'number'
  ) {
    return false;
  }
  if (!data.simState.progression || typeof data.simState.progression.stageName !== 'string') {
    return false;
  }
  if (!data.simState.urbanEffects || !data.simState.diplomacy || !data.simState.systems) {
    return false;
  }
  return true;
}

export function saveGameToStorage(
  config: CountryConfig,
  mode: GameMode,
  selectedSystemId: EconomicSystemId,
  simState: SimulationState
): boolean {
  if (typeof window === 'undefined' || !window.localStorage) return false;
  try {
    // Trim news log slightly when persisting to keep storage footprint tiny & snappy
    const compactSimState: SimulationState = {
      ...simState,
      news: simState.news.slice(0, 50),
      streetVoices: simState.streetVoices.slice(0, 20),
    };
    const payload: SavedGamePayload = {
      version: SAVE_VERSION,
      savedAt: Date.now(),
      mode,
      selectedSystemId,
      config,
      simState: compactSimState,
    };
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    // Quota exceeded or private browsing restriction — fail silently without interrupting gameplay
    return false;
  }
}

export function loadGameFromStorage(): SavedGamePayload | null {
  if (typeof window === 'undefined' || !window.localStorage) return null;
  try {
    const rawStr = window.localStorage.getItem(SAVE_KEY);
    if (!rawStr) return null;
    const parsed: unknown = JSON.parse(rawStr);
    if (!isValidSavedPayload(parsed)) {
      window.localStorage.removeItem(SAVE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function getSavedGameSummary(): SavedGameSummary | null {
  const payload = loadGameFromStorage();
  if (!payload) return null;
  const govId =
    payload.simState.governedSystemId ??
    (payload.mode === 'sandbox' ? 'sandbox' : payload.selectedSystemId);
  const meta = SYSTEM_METADATA[govId] ?? SYSTEM_METADATA.mixed;
  return {
    cityName: payload.config.name,
    regimeName: meta.shortName,
    regimeColor: meta.color,
    stageName: payload.simState.progression.stageName,
    population: payload.simState.demographics.totalPopulation,
    currentMonth: payload.simState.currentMonth,
    savedAt: payload.savedAt,
  };
}

export function clearSavedGame(): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.removeItem(SAVE_KEY);
  } catch {
    // Ignore storage access errors
  }
}
