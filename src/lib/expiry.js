/**
 * Expiry Status Calculation — directly matching Figure 3.10 of the report.
 * Works strictly on UTC calendar dates (YYYY-MM-DD) to avoid DST / time-of-day errors.
 */
export const DAY_MS = 86400000;

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidIsoDate(iso) {
  if (typeof iso !== 'string' || !ISO_DATE_RE.test(iso)) return false;
  const parsed = Date.parse(iso + 'T00:00:00Z');
  if (Number.isNaN(parsed)) return false;
  return new Date(parsed).toISOString().slice(0, 10) === iso;
}

const toDay = (iso) => Math.floor(Date.parse(iso + 'T00:00:00Z') / DAY_MS);

/** Returns today's local calendar date as YYYY-MM-DD. */
export function getTodayIso(now = new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function daysLeft(expiryIso, todayIso = getTodayIso()) {
  return toDay(expiryIso) - toDay(todayIso);
}

/**
 * Returns "expired" | "soon" | "ok" using 30 days for medicine and 3 days for food
 * (or the item's custom/category alertDays when provided).
 */
export function statusOf(item, todayIso = getTodayIso()) {
  const left = daysLeft(item.expiryDate, todayIso);
  const defaultWindow = item.type === 'medicine' ? 30 : 3;
  const window =
    typeof item.alertDays === 'number' && Number.isFinite(item.alertDays)
      ? item.alertDays
      : defaultWindow;

  if (left < 0) return 'expired';
  if (left <= window) return 'soon';
  return 'ok';
}

/** Human-friendly urgency text label (always paired with color for accessibility). */
export function formatDaysLeft(item, todayIso = getTodayIso()) {
  const left = daysLeft(item.expiryDate, todayIso);
  const medTag = item.type === 'medicine' ? ' (medicine)' : '';
  if (left < -1) return `Expired ${Math.abs(left)} days ago${medTag}`;
  if (left === -1) return `Expired yesterday${medTag}`;
  if (left === 0) return `Expires today${medTag}`;
  if (left === 1) return `1 day left${medTag}`;
  return `${left} days left${medTag}`;
}

/** Format YYYY-MM-DD into Indian display format DD/MM/YYYY. */
export function formatDisplayDate(iso) {
  if (!isValidIsoDate(iso)) return iso ?? '—';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

/** Add whole calendar days to an ISO date string (UTC-safe across month/year boundaries). */
export function addDaysIso(iso, days) {
  const ms = Date.parse(iso + 'T00:00:00Z') + Math.round(days) * DAY_MS;
  return new Date(ms).toISOString().slice(0, 10);
}

/** Add calendar months to an ISO date string, clamping day to the target month's length. */
export function addMonthsIso(iso, months) {
  const [y, m, d] = iso.split('-').map(Number);
  const totalMonths = y * 12 + (m - 1) + months;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonthIndex = ((totalMonths % 12) + 12) % 12;
  const maxDay = new Date(Date.UTC(targetYear, targetMonthIndex + 1, 0)).getUTCDate();
  const clampedDay = Math.min(d, maxDay);
  return `${targetYear}-${String(targetMonthIndex + 1).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

/** Return the last day of a given (year, month 1..12) as YYYY-MM-DD. */
export function lastDayOfMonthIso(year, month1to12) {
  const lastDay = new Date(Date.UTC(year, month1to12, 0)).getUTCDate();
  return `${year}-${String(month1to12).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
}

const STATUS_RANK = {
  expired: 0,
  soon: 1,
  ok: 2,
};

/** Sort active items by status urgency (expired -> soon -> ok), then earliest expiryDate first. */
export function sortItemsByUrgency(items, todayIso = getTodayIso()) {
  return [...items].sort((a, b) => {
    const rankDiff = STATUS_RANK[statusOf(a, todayIso)] - STATUS_RANK[statusOf(b, todayIso)];
    if (rankDiff !== 0) return rankDiff;
    const diff = daysLeft(a.expiryDate, todayIso) - daysLeft(b.expiryDate, todayIso);
    if (diff !== 0) return diff;
    return a.name.localeCompare(b.name);
  });
}

/** Compute severity tone for visual stripe & badges. */
export function visualTone(item, todayIso = getTodayIso()) {
  const left = daysLeft(item.expiryDate, todayIso);
  const st = statusOf(item, todayIso);
  if (st === 'expired' || left === 0) return 'danger';
  if (st === 'soon') return 'warning';
  return 'ok';
}
