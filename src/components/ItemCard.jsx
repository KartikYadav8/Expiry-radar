import React from 'react';
import {
  Check,
  Trash2,
  CalendarPlus,
  Pencil,
  RotateCcw,
  Pill,
  Utensils,
} from 'lucide-react';
import {
  daysLeft,
  formatDaysLeft,
  formatDisplayDate,
  statusOf,
  visualTone,
} from '../lib/expiry.js';

const SOURCE_LABELS = {
  ocr: 'Scanned',
  category: 'Category default',
  manual: 'Manual',
};

export default function ItemCard({
  item,
  categoryName,
  todayIso,
  onMarkUsed,
  onMarkDiscarded,
  onRestore,
  onExportIcs,
  onEdit,
  onDelete,
}) {
  const isArchived = item.status === 'used' || item.status === 'discarded';
  const st = statusOf(item, todayIso);
  const left = daysLeft(item.expiryDate, todayIso);
  const tone = isArchived ? 'neutral' : visualTone(item, todayIso);

  const statusLabel = isArchived
    ? item.status === 'used'
      ? 'Used'
      : 'Discarded'
    : st === 'expired'
      ? 'Expired — advise discard'
      : left === 0
        ? 'Expires today'
        : st === 'soon'
          ? 'Expiring soon'
          : 'Fresh';

  return (
    <article className="radar-card">
      <div className={`stripe ${tone === 'neutral' ? '' : tone}`} aria-hidden="true" />
      <div className="card-content">
        <div className="card-top">
          <div style={{ minWidth: 0 }}>
            <h3 className="card-title">{item.name}</h3>
            <p className="card-subtitle">
              {isArchived
                ? `Was due ${formatDisplayDate(item.expiryDate)}`
                : formatDaysLeft(item, todayIso)}
            </p>
          </div>
          <span className={`badge ${tone}`}>{statusLabel}</span>
        </div>

        <div className="card-meta">
          <span className="badge neutral">
            {item.type === 'medicine' ? <Pill size={12} /> : <Utensils size={12} />}
            {categoryName || (item.type === 'medicine' ? 'Medicine' : 'Food')}
          </span>
          <span className="badge neutral">Exp: {formatDisplayDate(item.expiryDate)}</span>
          {item.mfgDate && (
            <span className="badge neutral">MFG: {formatDisplayDate(item.mfgDate)}</span>
          )}
          <span className="badge info">{SOURCE_LABELS[item.source] || 'Manual'}</span>
        </div>

        <div className="card-actions">
          {!isArchived ? (
            <>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => onMarkUsed(item)}
                title="Mark item as used"
              >
                <Check size={14} /> Used
              </button>
              <button
                type="button"
                className={`btn btn-sm ${st === 'expired' ? 'btn-danger-outline' : ''}`}
                onClick={() => onMarkDiscarded(item)}
                title="Mark item as discarded"
              >
                <Trash2 size={14} /> Discard
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => onExportIcs(item)}
                title="Download .ics calendar reminder"
              >
                <CalendarPlus size={14} /> .ics
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => onEdit(item)}
                title="Edit item"
              >
                <Pencil size={14} /> Edit
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => onRestore(item)}
              >
                <RotateCcw size={14} /> Restore
              </button>
              <button
                type="button"
                className="btn btn-sm btn-danger-outline"
                onClick={() => onDelete(item)}
              >
                <Trash2 size={14} /> Delete permanently
              </button>
            </>
          )}
        </div>
      </div>
    </article>
  );
}
