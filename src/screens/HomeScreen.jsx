import React, { useMemo, useState } from 'react';
import { Search, PlusCircle, PackageOpen, Sparkles } from 'lucide-react';
import AlertBanner from '../components/AlertBanner.jsx';
import ItemCard from '../components/ItemCard.jsx';
import { sortItemsByUrgency, statusOf } from '../lib/expiry.js';

export default function HomeScreen({
  items,
  categories,
  todayIso,
  recipeCount,
  onAddItem,
  onLoadSamples,
  onViewRecipes,
  onMarkUsed,
  onMarkDiscarded,
  onRestore,
  onExportIcs,
  onEdit,
  onDelete,
}) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'urgent' | 'expired' | 'soon' | 'ok' | 'history'
  const [typeFilter, setTypeFilter] = useState('all'); // 'all' | 'food' | 'medicine'
  const [bannerDismissed, setBannerDismissed] = useState(false);

  const categoryNameById = useMemo(
    () => Object.fromEntries(categories.map((c) => [c.id, c.name])),
    [categories]
  );

  const activeItems = useMemo(
    () => items.filter((i) => i.status !== 'used' && i.status !== 'discarded'),
    [items]
  );
  const archivedItems = useMemo(
    () => items.filter((i) => i.status === 'used' || i.status === 'discarded'),
    [items]
  );

  const counts = useMemo(() => {
    let expired = 0;
    let soon = 0;
    let soonFood = 0;
    let soonMed = 0;
    let ok = 0;
    for (const item of activeItems) {
      const st = statusOf(item, todayIso);
      if (st === 'expired') expired++;
      else if (st === 'soon') {
        soon++;
        if (item.type === 'medicine') soonMed++;
        else soonFood++;
      } else ok++;
    }
    return { expired, soon, soonFood, soonMed, ok };
  }, [activeItems, todayIso]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const base = statusFilter === 'history' ? archivedItems : activeItems;
    const list = base.filter((item) => {
      if (typeFilter !== 'all' && item.type !== typeFilter) return false;
      if (q) {
        const catName = (categoryNameById[item.categoryId] ?? '').toLowerCase();
        if (!item.name.toLowerCase().includes(q) && !catName.includes(q)) return false;
      }
      if (statusFilter === 'history' || statusFilter === 'all') return true;
      const st = statusOf(item, todayIso);
      if (statusFilter === 'urgent') return st === 'expired' || st === 'soon';
      return st === statusFilter;
    });
    return sortItemsByUrgency(list, todayIso);
  }, [activeItems, archivedItems, categoryNameById, query, statusFilter, todayIso, typeFilter]);

  return (
    <div>
      {!bannerDismissed && (
        <AlertBanner
          expiredCount={counts.expired}
          soonFoodCount={counts.soonFood}
          soonMedCount={counts.soonMed}
          recipeCount={recipeCount}
          onViewRecipes={onViewRecipes}
          onFilterAttention={() => setStatusFilter('urgent')}
          onDismiss={() => setBannerDismissed(true)}
        />
      )}

      <div className="stats-grid" role="group" aria-label="Expiry summary">
        <button
          type="button"
          className={`stat-card ${statusFilter === 'expired' ? 'active' : ''}`}
          onClick={() => setStatusFilter(statusFilter === 'expired' ? 'all' : 'expired')}
        >
          <span className="stat-num danger">{counts.expired}</span>
          <span className="stat-label">Expired</span>
        </button>

        <button
          type="button"
          className={`stat-card ${statusFilter === 'soon' ? 'active' : ''}`}
          onClick={() => setStatusFilter(statusFilter === 'soon' ? 'all' : 'soon')}
        >
          <span className="stat-num warning">{counts.soon}</span>
          <span className="stat-label">Expiring soon</span>
        </button>

        <button
          type="button"
          className={`stat-card ${statusFilter === 'ok' ? 'active' : ''}`}
          onClick={() => setStatusFilter(statusFilter === 'ok' ? 'all' : 'ok')}
        >
          <span className="stat-num ok">{counts.ok}</span>
          <span className="stat-label">Fresh</span>
        </button>
      </div>

      {items.length > 0 && (
        <>
          <div className="search-row">
            <div className="search-wrap">
              <Search size={17} className="search-icon" />
              <input
                type="search"
                className="input with-icon"
                placeholder="Search milk, bread, syrup…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Search items"
              />
            </div>
            <button type="button" className="btn btn-primary" onClick={onAddItem}>
              <PlusCircle size={17} /> Add
            </button>
          </div>

          <div className="chips-row" role="group" aria-label="Filters">
            {[
              { id: 'all', label: `Active (${activeItems.length})` },
              { id: 'urgent', label: `Urgent (${counts.expired + counts.soon})` },
              { id: 'history', label: `History (${archivedItems.length})` },
            ].map((chip) => (
              <button
                key={chip.id}
                type="button"
                className={`chip ${statusFilter === chip.id ? 'active' : ''}`}
                onClick={() => setStatusFilter(chip.id)}
              >
                {chip.label}
              </button>
            ))}

            <button
              type="button"
              className={`chip ${typeFilter === 'food' ? 'active' : ''}`}
              onClick={() => setTypeFilter(typeFilter === 'food' ? 'all' : 'food')}
            >
              Food
            </button>
            <button
              type="button"
              className={`chip ${typeFilter === 'medicine' ? 'active' : ''}`}
              onClick={() => setTypeFilter(typeFilter === 'medicine' ? 'all' : 'medicine')}
            >
              Medicine
            </button>
          </div>
        </>
      )}

      {items.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">
            <PackageOpen size={26} />
          </div>
          <h2 className="empty-title">No items tracked yet</h2>
          <p className="empty-text">
            Add groceries or medicines by scanning the printed date, typing a date, or picking a
            category with a default shelf life.
          </p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-primary btn-lg" onClick={onAddItem}>
              <PlusCircle size={18} /> Add your first item
            </button>
            <button type="button" className="btn btn-lg" onClick={onLoadSamples}>
              <Sparkles size={17} /> Load sample items
            </button>
          </div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="empty-state">
          <h2 className="empty-title">No matching items</h2>
          <p className="empty-text">
            Try clearing your search or switching back to all active items.
          </p>
          <button
            type="button"
            className="btn"
            onClick={() => {
              setQuery('');
              setStatusFilter('all');
              setTypeFilter('all');
            }}
          >
            Reset filters
          </button>
        </div>
      ) : (
        <div className="card-list">
          {filtered.map((item) => (
            <ItemCard
              key={item.id}
              item={item}
              categoryName={categoryNameById[item.categoryId]}
              todayIso={todayIso}
              onMarkUsed={onMarkUsed}
              onMarkDiscarded={onMarkDiscarded}
              onRestore={onRestore}
              onExportIcs={onExportIcs}
              onEdit={onEdit}
              onDelete={onDelete}
            />
          ))}
        </div>
      )}
    </div>
  );
}
