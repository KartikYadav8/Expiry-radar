/**
 * Local Storage Module — matches Figure 3.11 and Section 3.6.
 * Designed as an isolated data-access layer so it can later be swapped for SQLite/API.
 * Handles empty or corrupted storage safely without crashing.
 */
import { DEFAULT_CATEGORIES } from '../data/categories.js';
import { isValidIsoDate } from './expiry.js';

export const ITEMS_KEY = 'expiry-radar-items';
export const CATEGORIES_KEY = 'expiry-radar-categories';
export const SCAN_LOG_KEY = 'expiry-radar-scan-log';

function getStorage(customStorage) {
  if (customStorage) return customStorage;
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

function isValidItem(x) {
  return (
    x &&
    typeof x === 'object' &&
    typeof x.id === 'string' &&
    typeof x.name === 'string' &&
    x.name.trim().length > 0 &&
    (x.type === 'food' || x.type === 'medicine') &&
    isValidIsoDate(x.expiryDate)
  );
}

/** Load items from localStorage. Returns [] if missing or corrupted. */
export function loadItems(customStorage) {
  const store = getStorage(customStorage);
  if (!store) return [];
  try {
    const raw = store.getItem(ITEMS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidItem).map((item) => ({
      ...item,
      status:
        item.status === 'used' || item.status === 'discarded' ? item.status : 'active',
      source:
        item.source === 'ocr' || item.source === 'category' ? item.source : 'manual',
    }));
  } catch {
    return [];
  }
}

export function saveItems(items, customStorage) {
  const store = getStorage(customStorage);
  if (!store) return false;
  try {
    store.setItem(ITEMS_KEY, JSON.stringify(items));
    return true;
  } catch {
    return false;
  }
}

/** Load user-customized categories merged safely with built-in defaults. */
export function loadCategories(customStorage) {
  const store = getStorage(customStorage);
  if (!store) return DEFAULT_CATEGORIES;
  try {
    const raw = store.getItem(CATEGORIES_KEY);
    if (!raw) return DEFAULT_CATEGORIES;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_CATEGORIES;
    const overrides = new Map(parsed.filter((c) => c && c.id).map((c) => [c.id, c]));
    return DEFAULT_CATEGORIES.map((def) => {
      const custom = overrides.get(def.id);
      if (!custom) return def;
      return {
        ...def,
        defaultShelfDays:
          typeof custom.defaultShelfDays === 'number' && custom.defaultShelfDays > 0
            ? Math.round(custom.defaultShelfDays)
            : def.defaultShelfDays,
        alertDays:
          typeof custom.alertDays === 'number' && custom.alertDays >= 0
            ? Math.round(custom.alertDays)
            : def.alertDays,
      };
    });
  } catch {
    return DEFAULT_CATEGORIES;
  }
}

export function saveCategories(categories, customStorage) {
  const store = getStorage(customStorage);
  if (!store) return false;
  try {
    store.setItem(CATEGORIES_KEY, JSON.stringify(categories));
    return true;
  } catch {
    return false;
  }
}

/** Load OCR real-pack scan evaluation log (supports Table 4.2 accuracy testing). */
export function loadScanLog(customStorage) {
  const store = getStorage(customStorage);
  if (!store) return [];
  try {
    const raw = store.getItem(SCAN_LOG_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveScanLog(entries, customStorage) {
  const store = getStorage(customStorage);
  if (!store) return false;
  try {
    store.setItem(SCAN_LOG_KEY, JSON.stringify(entries.slice(0, 100)));
    return true;
  } catch {
    return false;
  }
}

/** Export a clean JSON backup of items and category preferences. */
export function buildBackupJson(items, categories) {
  return JSON.stringify(
    {
      app: 'Expiry Radar',
      version: 1,
      exportedAt: new Date().toISOString(),
      items,
      categories,
    },
    null,
    2
  );
}

/** Parse and validate an imported JSON backup safely. */
export function parseBackupJson(jsonText) {
  const parsed = JSON.parse(jsonText);
  const rawItems = Array.isArray(parsed) ? parsed : parsed?.items;
  if (!Array.isArray(rawItems)) {
    throw new Error('Backup file does not contain a valid items list.');
  }
  const items = rawItems.filter(isValidItem);
  return {
    items,
    categories: Array.isArray(parsed?.categories) ? parsed.categories : null,
  };
}
