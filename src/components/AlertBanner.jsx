import React from 'react';
import { AlertTriangle, ChefHat, X } from 'lucide-react';

export default function AlertBanner({
  expiredCount,
  soonFoodCount,
  soonMedCount,
  recipeCount,
  onViewRecipes,
  onFilterAttention,
  onDismiss,
}) {
  const totalAttention = expiredCount + soonFoodCount + soonMedCount;
  if (totalAttention === 0) return null;

  const isDanger = expiredCount > 0;
  const parts = [];
  if (expiredCount > 0) parts.push(`${expiredCount} expired`);
  if (soonFoodCount > 0) parts.push(`${soonFoodCount} food expiring soon`);
  if (soonMedCount > 0) parts.push(`${soonMedCount} medicine within 30 days`);

  return (
    <section
      className={`alert-banner ${isDanger ? 'danger' : ''}`}
      role="status"
      aria-live="polite"
    >
      <div className="alert-body">
        <AlertTriangle size={20} className="alert-icon" />
        <div>
          <p className="alert-title">
            {isDanger ? 'Action needed on expired items' : 'Items approaching expiry'}
          </p>
          <p className="alert-text">{parts.join(' · ')}.</p>
          <div className="alert-actions">
            <button
              type="button"
              className="btn btn-sm"
              onClick={onFilterAttention}
            >
              Show urgent
            </button>
            {recipeCount > 0 && (
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={onViewRecipes}
              >
                <ChefHat size={14} />
                See {recipeCount} recipe{recipeCount === 1 ? '' : 's'}
              </button>
            )}
          </div>
        </div>
      </div>

      <button
        type="button"
        className="icon-btn"
        onClick={onDismiss}
        aria-label="Dismiss alert banner"
      >
        <X size={16} />
      </button>
    </section>
  );
}
