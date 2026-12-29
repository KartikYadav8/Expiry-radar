/**
 * Date Parsing for OCR text on Indian & international food/medicine packaging.
 * - Defaults to Indian date order (DD/MM/YYYY) per Section 3.7.
 * - Month-only dates (e.g. "06/2027" or "DEC 2026") default to the last day of that month.
 * - Recognizes common OCR mistakes on dot-matrix prints (O->0, I/l->1, S->5).
 * - Prioritizes dates near EXP / BB / BEST BEFORE / USE BY over MFG / PKD.
 */
import { isValidIsoDate, lastDayOfMonthIso } from './expiry.js';

const MONTHS = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
};

const EXP_HINT_RE = /\b(exp|exp\.|expiry|expires|use\s*by|best\s*before|bb|b\.b\.?)\b/i;
const MFG_HINT_RE = /\b(mfg|mfg\.|mfd|pkd|packed|date\s*of\s*mfg|dom)\b/i;

function normalizeYear(yStr) {
  const y = Number(yStr);
  if (yStr.length === 2) return y >= 70 ? 1900 + y : 2000 + y;
  return y;
}

function normalizeDigits(str) {
  return str
    .replace(/[Oo]/g, '0')
    .replace(/[Il|]/g, '1')
    .replace(/[Ss]/g, '5');
}

function buildIso(year, month, day) {
  if (year < 2000 || year > 2100) return null;
  if (month < 1 || month > 12) return null;
  if (day < 1 || day > 31) return null;
  const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return isValidIsoDate(iso) ? iso : null;
}

function classifyContext(text, index) {
  const prefix = text.slice(Math.max(0, index - 24), index);
  const expIdx = prefix.search(EXP_HINT_RE);
  const mfgIdx = prefix.search(MFG_HINT_RE);
  if (expIdx !== -1 && (mfgIdx === -1 || expIdx > mfgIdx)) {
    return { label: 'expiry', priority: 3 };
  }
  if (mfgIdx !== -1) {
    return { label: 'mfg', priority: 1 };
  }
  return { label: 'unknown', priority: 2 };
}

/**
 * Extract candidate dates from raw OCR text.
 * @param {string} rawText
 * @param {'DMY'|'MDY'} order - Date order assumption (default Indian 'DMY').
 * @returns {Array<{iso: string, raw: string, monthOnly: boolean, label: string, confidence: number}>}
 */
export function extractDatesFromText(rawText, order = 'DMY') {
  if (!rawText || typeof rawText !== 'string') return [];

  const text = rawText.replace(/\r/g, '\n');
  const candidates = [];
  const occupied = [];

  const isOverlapping = (start, end) =>
    occupied.some(([s, e]) => start < e && end > s);

  const pushCandidate = (start, end, raw, iso, monthOnly, baseScore) => {
    if (!iso || isOverlapping(start, end)) return;
    occupied.push([start, end]);
    const ctx = classifyContext(text, start);
    candidates.push({
      iso,
      raw: raw.trim(),
      monthOnly,
      label: ctx.label,
      score: ctx.priority * 10 + baseScore,
    });
  };

  // 1. ISO YYYY-MM-DD
  for (const m of text.matchAll(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/g)) {
    const iso = buildIso(Number(m[1]), Number(m[2]), Number(m[3]));
    pushCandidate(m.index, m.index + m[0].length, m[0], iso, false, 9);
  }

  // 2. Named month with day: "12 JAN 2027", "03-Dec-26", "31 October 2026"
  const monthNames = Object.keys(MONTHS).join('|');
  const dMonYRe = new RegExp(
    `\\b([0-3OIl]?[0-9OIlS])\\s*[-/.,\\s]\\s*(${monthNames})\\.?\\s*[-/.,\\s]\\s*(\\d{2,4})\\b`,
    'gi'
  );
  for (const m of text.matchAll(dMonYRe)) {
    const day = Number(normalizeDigits(m[1]));
    const month = MONTHS[m[2].toLowerCase()];
    const year = normalizeYear(m[3]);
    const iso = buildIso(year, month, day);
    pushCandidate(m.index, m.index + m[0].length, m[0], iso, false, 9);
  }

  // 3. Numeric full date: DD/MM/YYYY, DD-MM-YY, DD.MM.YYYY (with dot-matrix tolerance)
  const numFullRe = /\b([0-3OIl][0-9OIlS]|[1-9])\s*[-/.]\s*([0-1OIl][0-9OIlS]|[1-9])\s*[-/.]\s*([0-9OIlS]{2,4})\b/g;
  for (const m of text.matchAll(numFullRe)) {
    const a = Number(normalizeDigits(m[1]));
    const b = Number(normalizeDigits(m[2]));
    const yRaw = normalizeDigits(m[3]);
    if (yRaw.length !== 2 && yRaw.length !== 4) continue;
    const year = normalizeYear(yRaw);

    let day = order === 'DMY' ? a : b;
    let month = order === 'DMY' ? b : a;
    let iso = buildIso(year, month, day);

    // If invalid under chosen order, try swapped (e.g. 12/25/2026)
    if (!iso && a <= 12 && b <= 31) {
      iso = buildIso(year, a, b);
    } else if (!iso && b <= 12 && a <= 31) {
      iso = buildIso(year, b, a);
    }

    pushCandidate(m.index, m.index + m[0].length, m[0], iso, false, 8);
  }

  // 4. Month-only named: "DEC 2026", "JAN/27", "SEP 2027"
  const monYRe = new RegExp(`\\b(${monthNames})\\.?\\s*[-/.\\s]\\s*(20\\d{2}|\\d{2})\\b`, 'gi');
  for (const m of text.matchAll(monYRe)) {
    const month = MONTHS[m[1].toLowerCase()];
    const year = normalizeYear(m[2]);
    if (year >= 2000 && year <= 2100 && month >= 1 && month <= 12) {
      const iso = lastDayOfMonthIso(year, month);
      pushCandidate(m.index, m.index + m[0].length, m[0], iso, true, 6);
    }
  }

  // 5. Month-only numeric: "06/2027", "12-26" (defaults to last day of month)
  const mmYRe = /\b([0-1OIl]?[0-9OIlS])\s*[-/.]\s*(20[0-9OIlS]{2}|[2-4][0-9OIlS])\b/g;
  for (const m of text.matchAll(mmYRe)) {
    const month = Number(normalizeDigits(m[1]));
    const yRaw = normalizeDigits(m[2]);
    const year = normalizeYear(yRaw);
    if (year >= 2000 && year <= 2100 && month >= 1 && month <= 12) {
      const iso = lastDayOfMonthIso(year, month);
      pushCandidate(m.index, m.index + m[0].length, m[0], iso, true, 5);
    }
  }

  // Deduplicate by ISO date, keeping highest-scoring hit
  const bestByIso = new Map();
  for (const c of candidates) {
    const prev = bestByIso.get(c.iso);
    if (!prev || c.score > prev.score) {
      bestByIso.set(c.iso, c);
    }
  }

  return Array.from(bestByIso.values()).sort(
    (a, b) => b.score - a.score || b.iso.localeCompare(a.iso)
  );
}
