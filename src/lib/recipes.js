/**
 * Recipe Matching — matches Figure 3.12 of the report.
 * Only considers active FOOD items currently marked "soon" (excludes expired items and medicines).
 */
import { statusOf, getTodayIso } from './expiry.js';

const DERIVATIVE_MODIFIERS = ['sauce', 'ketchup', 'paste', 'puree', 'soup', 'juice', 'powder', 'jam', 'pickle', 'oil', 'essence'];

function ingredientMatchesItem(ingredient, itemNameLower) {
  const ing = ingredient.toLowerCase().trim();
  const item = itemNameLower.trim();
  if (!ing || !item) return false;
  // Exact match always wins
  if (item === ing) return true;
  // Word-boundary match (e.g. "brown bread" -> "bread", "amul milk" -> "milk")
  const escaped = ing.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`\\b${escaped}\\b`, 'i');
  if (!re.test(item)) return false;
  // Avoid matching a fresh produce ingredient (e.g. "tomato") to a condiment/derivative ("tomato sauce")
  for (const mod of DERIVATIVE_MODIFIERS) {
    const modRe = new RegExp(`\\b${mod}\\b`, 'i');
    if (modRe.test(item) && !modRe.test(ing)) return false;
  }
  return true;
}

/**
 * Returns matched recipes sorted by number of expiring-soon food ingredients used.
 * Defaults to top 2 suggestions per Figure 3.12 / Abstract; pass `limit = null` for all matches.
 */
export function suggestRecipes(items, recipes, todayIso = getTodayIso(), limit = 2) {
  const soonItems = items
    .filter((i) => i.type === 'food')
    .filter((i) => i.status !== 'used' && i.status !== 'discarded')
    .filter((i) => statusOf(i, todayIso) === 'soon');

  if (soonItems.length === 0) return [];

  const matched = recipes
    .map((r) => {
      const matchedIngredients = [];
      const matchedItemIds = new Set();
      const claimedItemIds = new Set();

      // Match longest/most-specific ingredients first so one item isn't double-counted
      const orderedIngredients = [...r.ingredients].sort((a, b) => b.length - a.length);

      for (const ing of orderedIngredients) {
        const hitItems = soonItems.filter(
          (i) => !claimedItemIds.has(i.id) && ingredientMatchesItem(ing, i.name.toLowerCase())
        );
        if (hitItems.length > 0) {
          matchedIngredients.push(ing);
          hitItems.forEach((h) => {
            matchedItemIds.add(h.id);
            claimedItemIds.add(h.id);
          });
        }
      }

      // Preserve recipe's natural ingredient order for display
      matchedIngredients.sort(
        (a, b) => r.ingredients.indexOf(a) - r.ingredients.indexOf(b)
      );

      return {
        ...r,
        score: matchedIngredients.length,
        matchedIngredients,
        matchedItemIds: Array.from(matchedItemIds),
      };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title));

  return limit == null ? matched : matched.slice(0, limit);
}
