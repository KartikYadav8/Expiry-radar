/**
 * RFC 5545 .ics Calendar File Generator for offline expiry alerts.
 * Generates all-day event on expiry date plus a VALARM reminder (3 days food / 30 days medicine).
 */
import { addDaysIso } from './expiry.js';

function escapeIcs(text) {
  return String(text ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

function toIcsDate(iso) {
  return iso.replace(/-/g, '');
}

function formatUtcStamp(date = new Date()) {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

export function buildItemEvent(item, stamp = formatUtcStamp()) {
  const leadDays =
    typeof item.alertDays === 'number'
      ? item.alertDays
      : item.type === 'medicine'
        ? 30
        : 3;

  const summary =
    item.type === 'medicine'
      ? `Medicine expires: ${item.name}`
      : `Use before expiry: ${item.name}`;

  const desc =
    item.type === 'medicine'
      ? `${item.name} expires on ${item.expiryDate}. Check and replace safely if needed.`
      : `${item.name} expires on ${item.expiryDate}. Open Expiry Radar for recipe ideas.`;

  const startDate = toIcsDate(item.expiryDate);
  const endDate = toIcsDate(addDaysIso(item.expiryDate, 1));
  const uid = `expiry-radar-${item.id}@local`;

  const lines = [
    'BEGIN:VEVENT',
    `UID:${escapeIcs(uid)}`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${startDate}`,
    `DTEND;VALUE=DATE:${endDate}`,
    `SUMMARY:${escapeIcs(summary)}`,
    `DESCRIPTION:${escapeIcs(desc)}`,
  ];

  if (leadDays > 0) {
    lines.push(
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      `DESCRIPTION:${escapeIcs(`${item.name} expires in ${leadDays} day${leadDays === 1 ? '' : 's'}`)}`,
      `TRIGGER:-P${leadDays}D`,
      'END:VALARM'
    );
  }

  lines.push('END:VEVENT');
  return lines.join('\r\n');
}

export function generateIcsContent(items) {
  const stamp = formatUtcStamp();
  const events = items.map((item) => buildItemEvent(item, stamp)).join('\r\n');
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Expiry Radar//Local Web App//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Expiry Radar Reminders',
    events,
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}

export function downloadIcs(items, filename) {
  const list = Array.isArray(items) ? items : [items];
  if (list.length === 0) return false;
  const content = generateIcsContent(list);
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const safeName =
    filename ??
    (list.length === 1
      ? `expiry-${list[0].name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32)}.ics`
      : 'expiry-radar-all-reminders.ics');
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
