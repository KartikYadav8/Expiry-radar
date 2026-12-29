import React, { useState } from 'react';
import { X, Trash2 } from 'lucide-react';
import { isValidIsoDate } from '../lib/expiry.js';

export default function EditItemModal({ item, categories, onSave, onDelete, onClose }) {
  const [name, setName] = useState(item.name);
  const [categoryId, setCategoryId] = useState(item.categoryId);
  const [expiryDate, setExpiryDate] = useState(item.expiryDate);
  const [mfgDate, setMfgDate] = useState(item.mfgDate ?? '');
  const [error, setError] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Please enter an item name.');
      return;
    }
    if (!isValidIsoDate(expiryDate)) {
      setError('Please enter a valid expiry date.');
      return;
    }
    if (mfgDate && !isValidIsoDate(mfgDate)) {
      setError('Please enter a valid manufacturing date or leave it blank.');
      return;
    }
    const cat = categories.find((c) => c.id === categoryId) ?? categories[0];
    onSave({
      ...item,
      name: trimmed,
      categoryId: cat.id,
      type: cat.type,
      alertDays: cat.alertDays,
      expiryDate,
      mfgDate: mfgDate || null,
    });
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card">
        <div className="modal-head">
          <h2 id="edit-modal-title" className="section-heading" style={{ margin: 0 }}>
            Edit Item
          </h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="form-grid">
          <div className="field">
            <label htmlFor="edit-name">Item name</label>
            <input
              id="edit-name"
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={80}
            />
          </div>

          <div className="field">
            <label htmlFor="edit-cat">Category</label>
            <select
              id="edit-cat"
              className="select"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name} ({cat.type === 'medicine' ? 'Medicine · 30d alert' : `Food · ${cat.alertDays}d alert`})
                </option>
              ))}
            </select>
          </div>

          <div className="form-row">
            <div className="field">
              <label htmlFor="edit-exp">Expiry date</label>
              <input
                id="edit-exp"
                type="date"
                className="input"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="edit-mfg">MFG date (optional)</label>
              <input
                id="edit-mfg"
                type="date"
                className="input"
                value={mfgDate}
                onChange={(e) => setMfgDate(e.target.value)}
              />
            </div>
          </div>

          {error && (
            <p className="field-hint" style={{ color: 'var(--danger)', fontWeight: 600 }}>
              {error}
            </p>
          )}

          <div style={{ display: 'flex', gap: 8, justifyContent: 'space-between', marginTop: 4 }}>
            <button
              type="button"
              className="btn btn-danger-outline"
              onClick={() => onDelete(item)}
            >
              <Trash2 size={15} /> Delete
            </button>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn" onClick={onClose}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary">
                Save changes
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
