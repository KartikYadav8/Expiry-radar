import React, { useMemo, useState } from 'react';
import { ChefHat, Clock, ChevronDown, ChevronUp, Check, ShieldAlert } from 'lucide-react';
import { BUILT_IN_RECIPES } from '../data/recipes.js';
import { suggestRecipes } from '../lib/recipes.js';
import { statusOf } from '../lib/expiry.js';

export default function RecipesScreen({ items, todayIso, onMarkItemIdsUsed }) {
  const [expandedId, setExpandedId] = useState(null);
  const [showAll, setShowAll] = useState(false);

  const soonFood = useMemo(
    () =>
      items.filter(
        (i) =>
          i.type === 'food' &&
          i.status !== 'used' &&
          i.status !== 'discarded' &&
          statusOf(i, todayIso) === 'soon'
      ),
    [items, todayIso]
  );

  const matches = useMemo(
    () => suggestRecipes(items, BUILT_IN_RECIPES, todayIso, showAll ? null : 2),
    [items, todayIso, showAll]
  );

  const allMatchCount = useMemo(
    () => suggestRecipes(items, BUILT_IN_RECIPES, todayIso, null).length,
    [items, todayIso]
  );

  return (
    <div>
      <h2 className="section-heading">Use These Soon</h2>
      <p className="section-desc">
        Built-in recipe ideas matched from your food items expiring within 3 days. Expired items
        and medicines are always excluded.
      </p>

      {soonFood.length > 0 && (
        <div className="panel" style={{ padding: '12px 14px' }}>
          <p style={{ margin: '0 0 8px', fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-muted)' }}>
            Food items expiring soon ({soonFood.length}):
          </p>
          <div className="chips-row" style={{ marginBottom: 0 }}>
            {soonFood.map((item) => (
              <span key={item.id} className="badge warning">
                {item.name}
              </span>
            ))}
          </div>
        </div>
      )}

      {matches.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">
            <ChefHat size={26} />
          </div>
          <h3 className="empty-title">
            {soonFood.length === 0 ? 'No food expiring soon' : 'No matching built-in recipes'}
          </h3>
          <p className="empty-text">
            {soonFood.length === 0
              ? 'When groceries like bread, milk, curd, paneer, or tomato sauce are within 3 days of expiry, recipes will appear here automatically.'
              : 'Try combining your expiring ingredients into a quick stir-fry, toast, or soup.'}
          </p>
        </div>
      ) : (
        <>
          <div className="card-list">
            {matches.map((recipe) => {
              const isOpen = expandedId === recipe.id;
              return (
                <article key={recipe.id} className="radar-card">
                  <div className="stripe ok" aria-hidden="true" />
                  <div className="card-content">
                    <div className="card-top">
                      <div>
                        <h3 className="card-title">{recipe.title}</h3>
                        <p className="card-subtitle">
                          Uses: {recipe.matchedIngredients.join(', ')}
                        </p>
                      </div>
                      <span className="badge ok">
                        {recipe.score} match{recipe.score === 1 ? '' : 'es'}
                      </span>
                    </div>

                    <div className="card-meta">
                      <span className="badge neutral">
                        <Clock size={12} /> {recipe.timeMinutes} min
                      </span>
                      <span className="badge neutral">
                        All ingredients: {recipe.ingredients.slice(0, 4).join(', ')}
                        {recipe.ingredients.length > 4 ? '…' : ''}
                      </span>
                    </div>

                    {isOpen && (
                      <ol className="steps-list">
                        {recipe.steps.map((step, idx) => (
                          <li key={idx}>{step}</li>
                        ))}
                      </ol>
                    )}

                    <div className="card-actions">
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => setExpandedId(isOpen ? null : recipe.id)}
                      >
                        {isOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                        {isOpen ? 'Hide steps' : 'View steps'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={() => onMarkItemIdsUsed(recipe.matchedItemIds, recipe.title)}
                      >
                        <Check size={14} /> Mark used
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {allMatchCount > 2 && (
            <button
              type="button"
              className="btn btn-block"
              style={{ marginTop: 12 }}
              onClick={() => setShowAll((s) => !s)}
            >
              {showAll ? 'Show top 2 suggestions' : `Show all ${allMatchCount} matching recipes`}
            </button>
          )}
        </>
      )}

      <div className="note-box" style={{ marginTop: 16 }}>
        <ShieldAlert size={16} style={{ flexShrink: 0, marginTop: 2 }} />
        <span>
          Expiry Radar only reminds you about recorded dates — it does not judge whether food is
          safe to eat or provide medical advice. Always check smell, appearance, and packaging
          before using any item.
        </span>
      </div>
    </div>
  );
}
