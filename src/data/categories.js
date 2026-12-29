/**
 * Built-in categories matching Figure 3.6 ERD:
 * { id, name, type: "food" | "medicine", defaultShelfDays, alertDays }
 * Default shelf-life values are estimates and remain editable in Settings.
 */
export const DEFAULT_CATEGORIES = [
  {
    id: 'milk',
    name: 'Milk',
    type: 'food',
    defaultShelfDays: 3,
    alertDays: 3,
    hint: 'Pasteurised pouch or tetra pack (after opening)',
  },
  {
    id: 'bread',
    name: 'Bread',
    type: 'food',
    defaultShelfDays: 5,
    alertDays: 3,
    hint: 'Loaf, buns, or pav at room temperature',
  },
  {
    id: 'curd',
    name: 'Curd / Yogurt',
    type: 'food',
    defaultShelfDays: 6,
    alertDays: 3,
    hint: 'Refrigerated dahi or yogurt cup',
  },
  {
    id: 'paneer',
    name: 'Paneer / Cheese',
    type: 'food',
    defaultShelfDays: 7,
    alertDays: 3,
    hint: 'Fresh paneer or opened cheese pack',
  },
  {
    id: 'eggs',
    name: 'Eggs',
    type: 'food',
    defaultShelfDays: 14,
    alertDays: 3,
    hint: 'Refrigerated tray of eggs',
  },
  {
    id: 'vegetables',
    name: 'Fresh Produce',
    type: 'food',
    defaultShelfDays: 5,
    alertDays: 3,
    hint: 'Leafy greens, tomatoes, fruits',
  },
  {
    id: 'sauce',
    name: 'Sauce / Spread',
    type: 'food',
    defaultShelfDays: 30,
    alertDays: 3,
    hint: 'Opened tomato sauce, jam, chutney, mayo',
  },
  {
    id: 'packaged',
    name: 'Packaged Food',
    type: 'food',
    defaultShelfDays: 90,
    alertDays: 3,
    hint: 'Biscuits, pasta, oats, snacks, grains',
  },
  {
    id: 'leftovers',
    name: 'Cooked / Leftovers',
    type: 'food',
    defaultShelfDays: 2,
    alertDays: 3,
    hint: 'Refrigerated home-cooked meals',
  },
  {
    id: 'medicine',
    name: 'Medicine',
    type: 'medicine',
    defaultShelfDays: 180,
    alertDays: 30,
    hint: 'Tablets, capsules, ointments (use printed date when possible)',
  },
  {
    id: 'syrup',
    name: 'Syrup / Drops',
    type: 'medicine',
    defaultShelfDays: 30,
    alertDays: 30,
    hint: 'Opened cough syrup, eye drops, liquid medicines',
  },
];

export function getCategoryById(categories, id) {
  return categories.find((c) => c.id === id) ?? categories[0];
}
