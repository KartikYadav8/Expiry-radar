/**
 * Automated Unit Tests covering Table 4.2 Test Plan from the Expiry Radar report.
 * Run with: npm test
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  daysLeft,
  statusOf,
  addDaysIso,
  addMonthsIso,
  lastDayOfMonthIso,
  sortItemsByUrgency,
} from '../src/lib/expiry.js';
import { loadItems, saveItems, ITEMS_KEY } from '../src/lib/storage.js';
import { suggestRecipes } from '../src/lib/recipes.js';
import { extractDatesFromText } from '../src/lib/dateParser.js';
import { generateIcsContent } from '../src/lib/ics.js';
import { BUILT_IN_RECIPES } from '../src/data/recipes.js';

function makeMockStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

test('Food item expiring in 3 days is marked expiring soon', () => {
  const today = '2026-12-29';
  const item = { type: 'food', expiryDate: '2027-01-01' };
  assert.equal(daysLeft(item.expiryDate, today), 3);
  assert.equal(statusOf(item, today), 'soon');

  const okItem = { type: 'food', expiryDate: '2027-01-02' };
  assert.equal(daysLeft(okItem.expiryDate, today), 4);
  assert.equal(statusOf(okItem, today), 'ok');
});

test('Medicine expiring in 30 days is marked expiring soon', () => {
  const today = '2026-12-01';
  const med30 = { type: 'medicine', expiryDate: '2026-12-31' };
  assert.equal(daysLeft(med30.expiryDate, today), 30);
  assert.equal(statusOf(med30, today), 'soon');

  const med31 = { type: 'medicine', expiryDate: '2027-01-01' };
  assert.equal(daysLeft(med31.expiryDate, today), 31);
  assert.equal(statusOf(med31, today), 'ok');
});

test('Item past its date is marked expired and excluded from recipes', () => {
  const today = '2026-12-29';
  const expiredBread = {
    id: '1',
    name: 'Bread',
    type: 'food',
    expiryDate: '2026-12-28',
    status: 'active',
  };
  const soonSauce = {
    id: '2',
    name: 'Tomato sauce',
    type: 'food',
    expiryDate: '2026-12-31',
    status: 'active',
  };
  const soonMed = {
    id: '3',
    name: 'Milk of Magnesia',
    type: 'medicine',
    expiryDate: '2027-01-10',
    status: 'active',
  };

  assert.equal(statusOf(expiredBread, today), 'expired');
  const suggestions = suggestRecipes([expiredBread, soonSauce, soonMed], BUILT_IN_RECIPES, today);
  assert.ok(suggestions.length > 0 && suggestions.length <= 2);
  for (const r of suggestions) {
    assert.ok(!r.matchedIngredients.includes('bread'), 'expired bread must not be used');
    assert.ok(!r.matchedItemIds.includes('3'), 'medicine must never appear in recipes');
  }
});

test('Month and year boundary calculations are accurate (including leap year)', () => {
  assert.equal(daysLeft('2027-01-02', '2026-12-30'), 3);
  assert.equal(daysLeft('2024-03-01', '2024-02-28'), 2); // leap year
  assert.equal(daysLeft('2026-03-01', '2026-02-28'), 1); // non-leap year
  assert.equal(addDaysIso('2026-12-30', 3), '2027-01-02');
  assert.equal(addMonthsIso('2026-01-31', 1), '2026-02-28');
  assert.equal(lastDayOfMonthIso(2024, 2), '2024-02-29');
  assert.equal(lastDayOfMonthIso(2026, 2), '2026-02-28');
});

test('Urgency sorting groups expired and expiring soon ahead of fresh items', () => {
  const today = '2026-12-29';
  const sorted = sortItemsByUrgency(
    [
      { id: 'c', name: 'Curd', type: 'food', expiryDate: '2027-01-04' }, // 6d fresh
      { id: 'd', name: 'Cough syrup', type: 'medicine', expiryDate: '2027-01-24' }, // 26d soon (med)
      { id: 'a', name: 'Milk', type: 'food', expiryDate: '2026-12-29' }, // 0d soon
      { id: 'b', name: 'Bread', type: 'food', expiryDate: '2027-01-01' }, // 3d soon
      { id: 'e', name: 'Tomato sauce', type: 'food', expiryDate: '2026-12-31' }, // 2d soon
    ],
    today
  );
  assert.deepEqual(
    sorted.map((i) => i.name),
    ['Milk', 'Tomato sauce', 'Bread', 'Cough syrup', 'Curd']
  );
});

test('Corrupted or empty localStorage opens safely with an empty list', () => {
  assert.deepEqual(loadItems(makeMockStorage()), []);
  assert.deepEqual(loadItems(makeMockStorage({ [ITEMS_KEY]: '{not valid json' })), []);
  assert.deepEqual(loadItems(makeMockStorage({ [ITEMS_KEY]: '{"oops":true}' })), []);

  const store = makeMockStorage();
  const sample = [
    {
      id: 'item-1',
      name: 'Milk',
      categoryId: 'milk',
      type: 'food',
      expiryDate: '2026-12-30',
      source: 'ocr',
      status: 'active',
    },
  ];
  saveItems(sample, store);
  assert.equal(loadItems(store).length, 1);
  assert.equal(loadItems(store)[0].name, 'Milk');
});

test('OCR date parser handles Indian DMY order, EXP hints, dot-matrix errors, and month-only dates', () => {
  const expText = 'MFG: 01/06/2026\nEXP: 30/12/2026';
  const hits = extractDatesFromText(expText, 'DMY');
  assert.equal(hits[0].iso, '2026-12-30');
  assert.equal(hits[0].label, 'expiry');

  const monthOnly = extractDatesFromText('BEST BEFORE 02/2027', 'DMY');
  assert.equal(monthOnly[0].iso, '2027-02-28');
  assert.equal(monthOnly[0].monthOnly, true);

  const namedMonth = extractDatesFromText('EXP 15 JAN 2027', 'DMY');
  assert.equal(namedMonth[0].iso, '2027-01-15');
  assert.equal(namedMonth[0].monthOnly, false);

  const dotMatrix = extractDatesFromText('EXP: O5/I2/2026', 'DMY');
  assert.equal(dotMatrix[0].iso, '2026-12-05');

  const empty = extractDatesFromText('no date printed here', 'DMY');
  assert.equal(empty.length, 0);
});

test('OCR date parser handles real-world noisy packaging text without matching prices', () => {
  // Attached label with no space
  assert.equal(extractDatesFromText('EXP30/12/2026', 'DMY')[0].iso, '2026-12-30');
  // Space-separated dot-matrix date with missing slashes
  assert.equal(extractDatesFromText('USE BY 02 01 2027', 'DMY')[0].iso, '2027-01-02');
  // Noisy separators (|, :)
  assert.equal(extractDatesFromText('EXP: 15|01|2027', 'DMY')[0].iso, '2027-01-15');
  assert.equal(extractDatesFromText('BB 08:03:27', 'DMY')[0].iso, '2027-03-08');
  // Joined named month + OCR typo in year/month
  assert.equal(extractDatesFromText('BB15JAN2O27', 'DMY')[0].iso, '2027-01-15');
  assert.equal(extractDatesFromText('EXP 0EC 2026', 'DMY')[0].iso, '2026-12-31');
  assert.equal(extractDatesFromText('BEST BEFORE 5EP 2027', 'DMY')[0].iso, '2027-09-30');
  assert.equal(extractDatesFromText('EXP 2027/04', 'DMY')[0].iso, '2027-04-30');
  assert.equal(extractDatesFromText('EXP 2027 JAN', 'DMY')[0].iso, '2027-01-31');
  assert.equal(extractDatesFromText('EXP JAN 15, 2027', 'DMY')[0].iso, '2027-01-15');
  // Compact 8-digit date when labeled
  assert.equal(extractDatesFromText('EXP 02012027', 'DMY')[0].iso, '2027-01-02');
  // Does not misread MRP price as a month/year date
  assert.equal(extractDatesFromText('MRP Rs. 12.25 incl. of all taxes', 'DMY').length, 0);
  // Prioritizes EXP over MFG even when MFG appears earlier in the same window
  const dual = extractDatesFromText('MFG 01/02/2026 EXP 01/02/2027', 'DMY');
  assert.equal(dual[0].iso, '2027-02-01');
  assert.equal(dual[0].label, 'expiry');
  // Unlabeled bottle dot-matrix lines: ignores HH:MM timestamp and prefers later expiry date
  const bottle = extractDatesFromText('24.06.25 06:33 2\n12.07.25 L319 10342', 'DMY');
  assert.equal(bottle[0].iso, '2025-07-12');
  assert.ok(!bottle.some((c) => c.raw === '06:33'), 'HH:MM timestamp must not match as MM/YY date');
  // Compact 8-digit metal can bottom dates (PROD + EXP including 2010-2019 years)
  const canLid = extractDatesFromText('PROD 28012015\nEXP 28012018', 'DMY');
  assert.equal(canLid[0].iso, '2018-01-28');
  assert.equal(canLid[0].label, 'expiry');
  assert.equal(canLid[1].iso, '2015-01-28');
  assert.equal(canLid[1].label, 'mfg');
});

test('Recipe matching returns top 2 recipes without double-counting sauce as fresh produce', () => {
  const today = '2026-12-29';
  const items = [
    { id: '1', name: 'Bread', type: 'food', expiryDate: '2026-12-31', status: 'active' },
    { id: '2', name: 'Tomato sauce', type: 'food', expiryDate: '2026-12-30', status: 'active' },
    { id: '3', name: 'Milk', type: 'food', expiryDate: '2026-12-29', status: 'active' },
  ];
  const top = suggestRecipes(items, BUILT_IN_RECIPES, today, 2);
  assert.equal(top.length, 2);
  assert.equal(top[0].title, 'Bread Pizza Toast');
  assert.deepEqual(top[0].matchedIngredients, ['bread', 'tomato sauce']);
  assert.equal(top[0].score, 2);
  assert.equal(top[1].title, 'Bread Pudding');
  assert.deepEqual(top[1].matchedIngredients, ['bread', 'milk']);
  assert.equal(top[1].score, 2);
});

test('Calendar .ics export generates valid RFC 5545 event with VALARM trigger', () => {
  const ics = generateIcsContent([
    {
      id: 'med-1',
      name: 'Cough syrup',
      type: 'medicine',
      alertDays: 30,
      expiryDate: '2027-01-24',
    },
  ]);
  assert.ok(ics.includes('BEGIN:VCALENDAR'));
  assert.ok(ics.includes('DTSTART;VALUE=DATE:20270124'));
  assert.ok(ics.includes('DTEND;VALUE=DATE:20270125'));
  assert.ok(ics.includes('TRIGGER:-P30D'));
  assert.ok(ics.includes('SUMMARY:Medicine expires: Cough syrup'));
  assert.ok(ics.includes('END:VCALENDAR'));
});
