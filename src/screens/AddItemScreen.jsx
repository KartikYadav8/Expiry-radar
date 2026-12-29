import React, { useMemo, useState } from 'react';
import {
  Camera,
  Keyboard,
  LayoutGrid,
  ChevronRight,
  CheckCircle2,
  ArrowLeft,
} from 'lucide-react';
import OcrScanner from '../components/OcrScanner.jsx';
import {
  addDaysIso,
  addMonthsIso,
  formatDisplayDate,
  isValidIsoDate,
} from '../lib/expiry.js';

export default function AddItemScreen({
  categories,
  todayIso,
  onSaveItem,
  onLogScanResult,
}) {
  const [mode, setMode] = useState('menu'); // 'menu' | 'scan' | 'manual' | 'category'
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? 'milk');
  const [expiryDate, setExpiryDate] = useState('');
  const [mfgDate, setMfgDate] = useState('');
  const [shelfValue, setShelfValue] = useState(6);
  const [shelfUnit, setShelfUnit] = useState('months'); // 'days' | 'months'
  const [manualSubMode, setManualSubMode] = useState('expiry'); // 'expiry' | 'mfg'
  const [source, setSource] = useState('manual');
  const [detectedNote, setDetectedNote] = useState('');
  const [error, setError] = useState('');

  const selectedCategory = useMemo(
    () => categories.find((c) => c.id === categoryId) ?? categories[0],
    [categories, categoryId]
  );

  const computedMfgExpiry = useMemo(() => {
    if (!isValidIsoDate(mfgDate) || !Number.isFinite(Number(shelfValue)) || Number(shelfValue) <= 0) {
      return '';
    }
    const val = Math.round(Number(shelfValue));
    return shelfUnit === 'months' ? addMonthsIso(mfgDate, val) : addDaysIso(mfgDate, val);
  }, [mfgDate, shelfValue, shelfUnit]);

  const categoryExpiry = useMemo(
    () => addDaysIso(todayIso, selectedCategory?.defaultShelfDays ?? 7),
    [todayIso, selectedCategory]
  );

  const resetForm = () => {
    setName('');
    setExpiryDate('');
    setMfgDate('');
    setDetectedNote('');
    setError('');
    setSource('manual');
    setMode('menu');
  };

  const handleConfirmOcrDate = (iso, meta = {}) => {
    setExpiryDate(iso);
    setSource('ocr');
    setManualSubMode('expiry');
    setDetectedNote(
      meta.monthOnly
        ? `Detected month-only date (${meta.raw}). Defaulted to ${formatDisplayDate(iso)}. You can change it below.`
        : `Detected from photo: ${formatDisplayDate(iso)}. Review before saving.`
    );
    setError('');
    setMode('manual');
  };

  const handleFallbackManual = (prefillIso = '') => {
    if (prefillIso) setExpiryDate(prefillIso);
    setSource('manual');
    setManualSubMode('expiry');
    setDetectedNote('');
    setError('');
    setMode('manual');
  };

  const handleCategorySelect = (cat) => {
    setCategoryId(cat.id);
    if (!name.trim()) setName(cat.name);
    setSource('category');
    setError('');
  };

  const handleSave = (e) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Please enter an item name.');
      return;
    }

    let finalExpiry = expiryDate;
    let finalMfg = mfgDate || null;
    let finalSource = source;

    if (mode === 'category') {
      finalExpiry = categoryExpiry;
      finalMfg = todayIso;
      finalSource = 'category';
    } else if (manualSubMode === 'mfg') {
      if (!computedMfgExpiry) {
        setError('Please enter a valid manufacturing date and best-before duration.');
        return;
      }
      finalExpiry = computedMfgExpiry;
      finalMfg = mfgDate;
    } else {
      if (!isValidIsoDate(finalExpiry)) {
        setError('Please choose a valid expiry date.');
        return;
      }
      finalMfg = null;
    }

    onSaveItem({
      id: `item-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: trimmed,
      categoryId: selectedCategory.id,
      type: selectedCategory.type,
      alertDays: selectedCategory.alertDays,
      mfgDate: finalMfg,
      expiryDate: finalExpiry,
      source: finalSource,
      status: 'active',
    });
    resetForm();
  };

  return (
    <div>
      {mode !== 'menu' && (
        <button
          type="button"
          className="btn btn-sm"
          style={{ marginBottom: 12 }}
          onClick={() => {
            setError('');
            setMode('menu');
          }}
        >
          <ArrowLeft size={15} /> Back to add options
        </button>
      )}

      {mode === 'menu' && (
        <div>
          <h2 className="section-heading">Add an item</h2>
          <p className="section-desc">Choose the fastest way to record an expiry date.</p>

          <div className="card-list">
            <button type="button" className="option-card" onClick={() => setMode('scan')}>
              <div className="stripe info" aria-hidden="true" />
              <div className="card-content">
                <div className="option-icon">
                  <Camera size={22} />
                </div>
                <div className="option-text">
                  <h3 className="card-title">Scan expiry date</h3>
                  <p className="card-subtitle">Open camera or upload a photo (on-device OCR)</p>
                </div>
                <ChevronRight size={19} color="#5d6661" />
              </div>
            </button>

            <button
              type="button"
              className="option-card"
              onClick={() => {
                setSource('manual');
                setDetectedNote('');
                setManualSubMode('expiry');
                setMode('manual');
              }}
            >
              <div className="stripe info" aria-hidden="true" />
              <div className="card-content">
                <div className="option-icon">
                  <Keyboard size={22} />
                </div>
                <div className="option-text">
                  <h3 className="card-title">Type the date</h3>
                  <p className="card-subtitle">Expiry date, or MFG + best-before period</p>
                </div>
                <ChevronRight size={19} color="#5d6661" />
              </div>
            </button>

            <button
              type="button"
              className="option-card"
              onClick={() => {
                setSource('category');
                setDetectedNote('');
                setMode('category');
              }}
            >
              <div className="stripe info" aria-hidden="true" />
              <div className="card-content">
                <div className="option-icon">
                  <LayoutGrid size={22} />
                </div>
                <div className="option-text">
                  <h3 className="card-title">Pick a category</h3>
                  <p className="card-subtitle">Bread, Milk, Sauce, Medicine with default shelf life</p>
                </div>
                <ChevronRight size={19} color="#5d6661" />
              </div>
            </button>
          </div>

          <div className="note-box" style={{ marginTop: 16 }}>
            <span>
              <strong>Tip:</strong> Food warns <strong>3 days</strong> before expiry and medicine
              warns <strong>30 days</strong> before expiry. Both thresholds can be customized in
              Settings.
            </span>
          </div>
        </div>
      )}

      {mode === 'scan' && (
        <OcrScanner
          onConfirmDate={handleConfirmOcrDate}
          onFallbackManual={handleFallbackManual}
          onLogScanResult={onLogScanResult}
        />
      )}

      {mode === 'manual' && (
        <form className="panel form-grid" onSubmit={handleSave}>
          <div>
            <h2 className="section-heading">
              {source === 'ocr' ? 'Confirm scanned item' : 'Enter item details'}
            </h2>
            <p className="section-desc" style={{ marginBottom: 0 }}>
              Verify the name, category, and expiry date before saving.
            </p>
          </div>

          {detectedNote && (
            <div className="detected-card" style={{ marginBottom: 0 }}>
              <div className="stripe ok" aria-hidden="true" />
              <div className="card-content" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <CheckCircle2 size={18} color="#1b8a5a" style={{ flexShrink: 0 }} />
                <span style={{ fontSize: '0.86rem', fontWeight: 600 }}>{detectedNote}</span>
              </div>
            </div>
          )}

          <div className="field">
            <label htmlFor="item-name">Item name</label>
            <input
              id="item-name"
              className="input"
              placeholder="e.g. Milk, Tomato sauce, Cough syrup"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={80}
              autoFocus
            />
          </div>

          <div className="field">
            <label htmlFor="item-cat">Category</label>
            <select
              id="item-cat"
              className="select"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
            >
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name} ({cat.type === 'medicine' ? 'Medicine' : 'Food'} · alert {cat.alertDays}d before)
                </option>
              ))}
            </select>
          </div>

          <div className="chips-row" style={{ marginBottom: 0 }}>
            <button
              type="button"
              className={`chip ${manualSubMode === 'expiry' ? 'active' : ''}`}
              onClick={() => setManualSubMode('expiry')}
            >
              Expiry date printed
            </button>
            <button
              type="button"
              className={`chip ${manualSubMode === 'mfg' ? 'active' : ''}`}
              onClick={() => setManualSubMode('mfg')}
            >
              MFG + best before
            </button>
          </div>

          {manualSubMode === 'expiry' ? (
            <div className="field">
              <label htmlFor="item-exp">Expiry date</label>
              <input
                id="item-exp"
                type="date"
                className="input"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
              />
              {isValidIsoDate(expiryDate) && (
                <p className="field-hint">Display (Indian format): {formatDisplayDate(expiryDate)}</p>
              )}
            </div>
          ) : (
            <div className="form-grid">
              <div className="field">
                <label htmlFor="item-mfg">Manufacturing / Packed date (MFG)</label>
                <input
                  id="item-mfg"
                  type="date"
                  className="input"
                  value={mfgDate}
                  onChange={(e) => setMfgDate(e.target.value)}
                />
              </div>

              <div className="form-row">
                <div className="field">
                  <label htmlFor="shelf-val">Best before duration</label>
                  <input
                    id="shelf-val"
                    type="number"
                    min="1"
                    max="120"
                    className="input"
                    value={shelfValue}
                    onChange={(e) => setShelfValue(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label htmlFor="shelf-unit">Unit</label>
                  <select
                    id="shelf-unit"
                    className="select"
                    value={shelfUnit}
                    onChange={(e) => setShelfUnit(e.target.value)}
                  >
                    <option value="days">Days</option>
                    <option value="months">Months</option>
                  </select>
                </div>
              </div>

              {computedMfgExpiry && (
                <div className="detected-card" style={{ marginBottom: 0 }}>
                  <div className="stripe ok" aria-hidden="true" />
                  <div className="card-content">
                    <strong>Calculated expiry: {formatDisplayDate(computedMfgExpiry)}</strong>
                  </div>
                </div>
              )}
            </div>
          )}

          {error && (
            <p className="field-hint" style={{ color: 'var(--danger)', fontWeight: 600 }}>
              {error}
            </p>
          )}

          <button type="submit" className="btn btn-primary btn-lg btn-block">
            Save item
          </button>
        </form>
      )}

      {mode === 'category' && (
        <form className="panel form-grid" onSubmit={handleSave}>
          <div>
            <h2 className="section-heading">Pick a category default</h2>
            <p className="section-desc" style={{ marginBottom: 0 }}>
              Useful when no date is printed. Default shelf-life estimates can be edited in Settings.
            </p>
          </div>

          <div className="cat-grid">
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                className={`cat-tile ${categoryId === cat.id ? 'selected' : ''}`}
                onClick={() => handleCategorySelect(cat)}
              >
                <span className="cat-name">{cat.name}</span>
                <span className="cat-days">
                  +{cat.defaultShelfDays} days · {cat.type}
                </span>
              </button>
            ))}
          </div>

          <div className="field">
            <label htmlFor="cat-item-name">Item name</label>
            <input
              id="cat-item-name"
              className="input"
              placeholder={selectedCategory?.name}
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={80}
            />
            <p className="field-hint">{selectedCategory?.hint}</p>
          </div>

          <div className="detected-card" style={{ marginBottom: 0 }}>
            <div className="stripe ok" aria-hidden="true" />
            <div className="card-content">
              <strong>Estimated expiry: {formatDisplayDate(categoryExpiry)}</strong>
              <p className="card-subtitle">
                {selectedCategory?.defaultShelfDays} days from today ({formatDisplayDate(todayIso)})
              </p>
            </div>
          </div>

          {error && (
            <p className="field-hint" style={{ color: 'var(--danger)', fontWeight: 600 }}>
              {error}
            </p>
          )}

          <button type="submit" className="btn btn-primary btn-lg btn-block">
            Save with default shelf life
          </button>
        </form>
      )}
    </div>
  );
}
