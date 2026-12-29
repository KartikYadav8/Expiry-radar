/**
 * Date Parsing for OCR text on Indian & international food/medicine packaging.
 * - Defaults to Indian date order (DD/MM/YYYY) per Section 3.7.
 * - Month-only dates (e.g. "06/2027" or "DEC 2026") default to the last day of that month.
 * - Recognizes common OCR mistakes on dot-matrix prints (O/Q/D->0, I/l/!->1, Z->2, S->5, G->6, B->8).
 * - Handles noisy separators (/, -, ., |, \, :, ,, space) and attached labels (EXP02/01/2027).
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

const EXP_HINT_RE =
  /\b(?:exp|expy|exp\.?\s*dt|ex\.?\s*dt|e\.?\s*dt|expiry|expires|use\s*by|use\s*before|best\s*before|b\.?\s*b\.?\s*e?|ub|ed)\b/gi;
const MFG_HINT_RE =
  /\b(?:mfg|mfd|m\.?\s*f\.?\s*g|m\.?\s*d|pkd|p\.?\s*k\.?\s*d|packed|prod|prd|produced|production|date\s*of\s*mfg|dom|pd)\b/gi;
const PRICE_HINT_RE = /(?:mrp|rs\.?|inr|₹|price|rate)(?:\s+(?:rs\.?|inr|₹))?\s*[:\-]?\s*$/i;
const DIGIT_CHAR = '[0-9OQDILl|!iZzSsGgB]';
const Y20 = '[2Zz][0OoQD]';

function normalizeDigits(str) {
  return String(str)
    .replace(/[OoQD]/g, '0')
    .replace(/[Il|!i]/g, '1')
    .replace(/[Zz]/g, '2')
    .replace(/[Ss]/g, '5')
    .replace(/[Gg]/g, '6')
    .replace(/[B]/g, '8');
}

function normalizeYear(yStr) {
  const cleaned = normalizeDigits(yStr);
  const y = Number(cleaned);
  if (!Number.isFinite(y)) return NaN;
  if (cleaned.length === 2) return y >= 70 ? 1900 + y : 2000 + y;
  return y;
}

function parseMonthToken(token) {
  if (!token) return null;
  const lower = token.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (MONTHS[lower]) return MONTHS[lower];
  // Repair common OCR substitutions inside month abbreviations (e.g. 0EC -> dec, 5EP -> sep, J4N -> jan)
  const repaired = lower
    .replace(/0/g, 'o')
    .replace(/3/g, 'e')
    .replace(/4/g, 'a')
    .replace(/5/g, 's')
    .replace(/8/g, 'b')
    .replace(/[1|!]/g, 'l');
  if (MONTHS[repaired]) return MONTHS[repaired];
  // Handle "ju1" -> "jul" vs "1an" -> "jan"
  if (/^ju[li1]$/.test(lower)) return 7;
  if (/^[j1i]an$/.test(lower)) return 1;
  if (/^[o0d]ec$/.test(repaired)) return 12;
  return null;
}

function buildIso(year, month, day) {
  if (!Number.isInteger(year) || year < 2000 || year > 2100) return null;
  if (!Number.isInteger(month) || month < 1 || month > 12) return null;
  if (!Number.isInteger(day) || day < 1 || day > 31) return null;
  const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return isValidIsoDate(iso) ? iso : null;
}

function lastMatchIndex(str, globalRe) {
  const re = new RegExp(globalRe.source, globalRe.flags);
  let last = -1;
  let m;
  while ((m = re.exec(str)) !== null) {
    last = m.index;
  }
  return last;
}

function classifyContext(text, index) {
  const prefix = text.slice(Math.max(0, index - 32), index);
  const expIdx = lastMatchIndex(prefix, EXP_HINT_RE);
  const mfgIdx = lastMatchIndex(prefix, MFG_HINT_RE);
  if (expIdx !== -1 && (mfgIdx === -1 || expIdx > mfgIdx)) {
    return { label: 'expiry', priority: 3 };
  }
  if (mfgIdx !== -1) {
    return { label: 'mfg', priority: 1 };
  }
  return { label: 'unknown', priority: 2 };
}

function isWordMiddleStart(text, start, raw) {
  if (start <= 0) return false;
  const firstChar = raw[0];
  const prevChar = text[start - 1];
  // Reject matches starting with an OCR-substituted letter glued inside a word (e.g. "s. 12.25" from "Rs. 12.25")
  return /[A-Za-z]/.test(firstChar) && /[A-Za-z]/.test(prevChar);
}

function isLikelyPrice(text, index, raw) {
  if (!raw.includes('.') || raw.includes('/') || raw.includes('-')) return false;
  const prefix = text.slice(Math.max(0, index - 14), index);
  return PRICE_HINT_RE.test(prefix);
}

/**
 * Extract candidate dates from raw OCR text.
 * @param {string} rawText
 * @param {'DMY'|'MDY'} order - Date order assumption (default Indian 'DMY').
 * @returns {Array<{iso: string, raw: string, monthOnly: boolean, label: string, score: number}>}
 */
export function extractDatesFromText(rawText, order = 'DMY') {
  if (!rawText || typeof rawText !== 'string') return [];

  const text = rawText.replace(/\r/g, '\n');
  const candidates = [];
  const occupied = [];

  const isOverlapping = (start, end) =>
    occupied.some(([s, e]) => start < e && end > s);

  const pushCandidate = (start, end, raw, iso, monthOnly, baseScore) => {
    if (
      !iso ||
      isOverlapping(start, end) ||
      isWordMiddleStart(text, start, raw) ||
      isLikelyPrice(text, start, raw)
    ) {
      return;
    }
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

  // Flexible OCR month token (matches real month names + common digit-for-letter errors)
  const monthNames = Object.keys(MONTHS).join('|');
  const noisyMonth = `(?:${monthNames}|[j1i][a4]n|fe[b8]|m[a4]r|[a4]pr|m[a4]y|jun|ju[l1i]|[a4]ug|[s5][e3]pt?|[o0]ct|n[o0]v|[d0][e3]c)`;

  // 1. ISO YYYY-MM-DD (or YYYY/MM/DD, YYYY.MM.DD)
  const isoRe = new RegExp(
    `(?<![0-9])(${Y20}${DIGIT_CHAR}{2})\\s*[-/.\\\\|: ,]\\s*(${DIGIT_CHAR}{1,2})\\s*[-/.\\\\|: ,]\\s*(${DIGIT_CHAR}{1,2})(?![0-9])`,
    'g'
  );
  for (const m of text.matchAll(isoRe)) {
    const year = normalizeYear(m[1]);
    const month = Number(normalizeDigits(m[2]));
    const day = Number(normalizeDigits(m[3]));
    const iso = buildIso(year, month, day);
    pushCandidate(m.index, m.index + m[0].length, m[0], iso, false, 9);
  }

  // 2a. Named month with day: "12 JAN 2027", "03-Dec-26", "15JAN2027", "31 October 2026"
  const dMonYRe = new RegExp(
    `(?<![0-9])(${DIGIT_CHAR}{1,2})\\s*[-/.,\\\\|: '’]?\\s*(${noisyMonth})\\.?\\s*[-/.,\\\\|: '’]?\\s*(${Y20}${DIGIT_CHAR}{2}|${DIGIT_CHAR}{2})(?![0-9A-Za-z])`,
    'gi'
  );
  for (const m of text.matchAll(dMonYRe)) {
    const day = Number(normalizeDigits(m[1]));
    const month = parseMonthToken(m[2]);
    const year = normalizeYear(m[3]);
    if (!month) continue;
    const iso = buildIso(year, month, day);
    pushCandidate(m.index, m.index + m[0].length, m[0], iso, false, 9);
  }

  // 2b. Month-first named with day: "JAN 15, 2027", "DEC 30 2026"
  const monDYRe = new RegExp(
    `(?<![A-Za-z0-9])(${noisyMonth})\\.?\\s*[-/.,\\\\|: '’]\\s*(${DIGIT_CHAR}{1,2})\\s*[-/.,\\\\|: '’]+\\s*(${Y20}${DIGIT_CHAR}{2}|${DIGIT_CHAR}{2})(?![0-9])`,
    'gi'
  );
  for (const m of text.matchAll(monDYRe)) {
    const month = parseMonthToken(m[1]);
    const day = Number(normalizeDigits(m[2]));
    const year = normalizeYear(m[3]);
    if (!month) continue;
    const iso = buildIso(year, month, day);
    pushCandidate(m.index, m.index + m[0].length, m[0], iso, false, 9);
  }

  // 3a. Numeric full date with clear separator (/, -, ., \, |, :, ,)
  // Allows attached label like "EXP30/12/2026" by checking non-digit boundary instead of \b
  const numFullRe = new RegExp(
    `(?<![0-9])(${DIGIT_CHAR}{1,2})\\s*[-/.\\\\|:,]\\s*(${DIGIT_CHAR}{1,2})\\s*[-/.\\\\|:,]\\s*(${Y20}${DIGIT_CHAR}{2}|${DIGIT_CHAR}{2})(?![0-9])`,
    'g'
  );
  for (const m of text.matchAll(numFullRe)) {
    const a = Number(normalizeDigits(m[1]));
    const b = Number(normalizeDigits(m[2]));
    const yRaw = normalizeDigits(m[3]);
    if (yRaw.length !== 2 && yRaw.length !== 4) continue;
    const year = normalizeYear(yRaw);
    if (yRaw.length === 2 && (year < 2015 || year > 2050)) continue;

    const day = order === 'DMY' ? a : b;
    const month = order === 'DMY' ? b : a;
    let iso = buildIso(year, month, day);

    // If invalid under chosen order, try swapped (e.g. 12/25/2026)
    if (!iso && a <= 12 && b <= 31) {
      iso = buildIso(year, a, b);
    } else if (!iso && b <= 12 && a <= 31) {
      iso = buildIso(year, b, a);
    }

    pushCandidate(m.index, m.index + m[0].length, m[0], iso, false, 8);
  }

  // 3b. Numeric full date separated by spaces (common when dot-matrix slashes drop out): "02 01 2027"
  const numSpaceRe = new RegExp(
    `(?<![0-9])(${DIGIT_CHAR}{1,2})\\s+(${DIGIT_CHAR}{1,2})\\s+(${Y20}${DIGIT_CHAR}{2}|[2-4]${DIGIT_CHAR})(?![0-9])`,
    'g'
  );
  for (const m of text.matchAll(numSpaceRe)) {
    const yRaw = normalizeDigits(m[3]);
    const ctx = classifyContext(text, m.index);
    // For 2-digit year with spaces only, require EXP/MFG context to avoid random number triples
    if (yRaw.length === 2 && ctx.label === 'unknown') continue;

    const a = Number(normalizeDigits(m[1]));
    const b = Number(normalizeDigits(m[2]));
    const year = normalizeYear(yRaw);

    const day = order === 'DMY' ? a : b;
    const month = order === 'DMY' ? b : a;
    let iso = buildIso(year, month, day);
    if (!iso && a <= 12 && b <= 31) iso = buildIso(year, a, b);
    else if (!iso && b <= 12 && a <= 31) iso = buildIso(year, b, a);

    pushCandidate(m.index, m.index + m[0].length, m[0], iso, false, 7);
  }

  // 4a. Month-only named: "DEC 2026", "JAN/27", "JAN'27", "DEC26", "SEP 2027"
  const monYRe = new RegExp(
    `(?<![A-Za-z])(${noisyMonth})\\.?\\s*[-/.\\\\|'’\\s]?\\s*(${Y20}${DIGIT_CHAR}{2}|[2-4]${DIGIT_CHAR})(?![0-9])`,
    'gi'
  );
  for (const m of text.matchAll(monYRe)) {
    const month = parseMonthToken(m[1]);
    const year = normalizeYear(m[2]);
    if (month && year >= 2000 && year <= 2100) {
      const iso = lastDayOfMonthIso(year, month);
      pushCandidate(m.index, m.index + m[0].length, m[0], iso, true, 6);
    }
  }

  // 4b. Reversed month-only named: "2027 JAN", "2026-DEC"
  const yMonRe = new RegExp(
    `(?<![0-9])(${Y20}${DIGIT_CHAR}{2})\\s*[-/.\\\\|'’\\s]\\s*(${noisyMonth})\\.?(?![A-Za-z])`,
    'gi'
  );
  for (const m of text.matchAll(yMonRe)) {
    const year = normalizeYear(m[1]);
    const month = parseMonthToken(m[2]);
    if (month && year >= 2000 && year <= 2100) {
      const iso = lastDayOfMonthIso(year, month);
      pushCandidate(m.index, m.index + m[0].length, m[0], iso, true, 6);
    }
  }

  // 5a. Month-only numeric reversed: "2027/01", "2027-06" (excludes ':' so timestamps never match)
  const yMmRe = new RegExp(
    `(?<![0-9])(${Y20}${DIGIT_CHAR}{2})\\s*[-/.\\\\|]\\s*(${DIGIT_CHAR}{1,2})(?![0-9])`,
    'g'
  );
  for (const m of text.matchAll(yMmRe)) {
    const year = normalizeYear(m[1]);
    const month = Number(normalizeDigits(m[2]));
    if (year >= 2000 && year <= 2100 && month >= 1 && month <= 12) {
      const iso = lastDayOfMonthIso(year, month);
      pushCandidate(m.index, m.index + m[0].length, m[0], iso, true, 5);
    }
  }

  // 5b. Month-only numeric: "06/2027", "12-26", "01|2027" (excludes ':' so HH:MM times never match)
  const mmYRe = new RegExp(
    `(?<![0-9])(${DIGIT_CHAR}{1,2})\\s*[-/.\\\\|]\\s*(${Y20}${DIGIT_CHAR}{2}|[2-4]${DIGIT_CHAR})(?![0-9])`,
    'g'
  );
  for (const m of text.matchAll(mmYRe)) {
    const rawMonth = m[1];
    const rawYear = m[2];
    const ctx = classifyContext(text, m.index);
    // Reject noisy letter-to-digit substitutions in unlabeled short MM/YY dates to avoid fake guesses
    if (
      ctx.label === 'unknown' &&
      rawYear.length === 2 &&
      (!/^\d+$/.test(rawMonth) || !/^\d+$/.test(rawYear))
    ) {
      continue;
    }
    const month = Number(normalizeDigits(rawMonth));
    const year = normalizeYear(rawYear);
    if (year >= 2000 && year <= 2100 && month >= 1 && month <= 12) {
      const iso = lastDayOfMonthIso(year, month);
      pushCandidate(m.index, m.index + m[0].length, m[0], iso, true, 5);
    }
  }

  // 5c. Month-only numeric separated by space with 4-digit year: "01 2027"
  const mmSpaceYRe = new RegExp(
    `(?<![0-9])(${DIGIT_CHAR}{1,2})\\s+(${Y20}${DIGIT_CHAR}{2})(?![0-9])`,
    'g'
  );
  for (const m of text.matchAll(mmSpaceYRe)) {
    const month = Number(normalizeDigits(m[1]));
    const year = normalizeYear(m[2]);
    if (year >= 2000 && year <= 2100 && month >= 1 && month <= 12) {
      const iso = lastDayOfMonthIso(year, month);
      pushCandidate(m.index, m.index + m[0].length, m[0], iso, true, 4);
    }
  }

  // 6. Compact unseparated 8-digit / 6-digit dates ONLY when immediately labeled (e.g. "EXP 02012027", "EXP 28012018")
  const compactRe = new RegExp(
    `(?<![0-9])(${DIGIT_CHAR}{2})(${DIGIT_CHAR}{2})(${Y20}[0-4]${DIGIT_CHAR}|[0-4]${DIGIT_CHAR})(?![0-9])`,
    'g'
  );
  for (const m of text.matchAll(compactRe)) {
    const ctx = classifyContext(text, m.index);
    if (ctx.label === 'unknown') continue;
    const a = Number(normalizeDigits(m[1]));
    const b = Number(normalizeDigits(m[2]));
    const year = normalizeYear(m[3]);
    if (m[3].length === 2 && (year < 2015 || year > 2049)) continue;
    const day = order === 'DMY' ? a : b;
    const month = order === 'DMY' ? b : a;
    const iso = buildIso(year, month, day);
    pushCandidate(m.index, m.index + m[0].length, m[0], iso, false, 4);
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
