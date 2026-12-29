import React, { useRef, useState } from 'react';
import {
  Download,
  Upload,
  RotateCcw,
  Trash2,
  Sparkles,
  CalendarPlus,
  ShieldCheck,
} from 'lucide-react';
import { DEFAULT_CATEGORIES } from '../data/categories.js';
import { buildBackupJson, parseBackupJson } from '../lib/storage.js';

export default function SettingsScreen({
  items,
  categories,
  scanLog,
  onUpdateCategory,
  onResetCategories,
  onLoadSamples,
  onImportData,
  onClearAllItems,
  onClearScanLog,
  onExportAllIcs,
  onToast,
}) {
  const fileRef = useRef(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const scanStats = (() => {
    const total = scanLog.length;
    const correct = scanLog.filter((s) => s.correct).length;
    const pct = total > 0 ? Math.round((correct / total) * 100) : 0;
    return { total, correct, pct };
  })();

  const handleDownloadBackup = () => {
    const json = buildBackupJson(items, categories);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `expiry-radar-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    onToast('Backup JSON downloaded');
  };

  const handleFileImport = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const data = parseBackupJson(text);
      onImportData(data);
    } catch {
      onToast('Could not import backup — invalid JSON file.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div>
      <h2 className="section-heading">Settings &amp; Data</h2>
      <p className="section-desc">
        All data is stored locally in your browser (<code>localStorage</code>) — no account or
        server required.
      </p>

      <div className="panel">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <div>
            <h3 className="card-title">Category defaults &amp; alert windows</h3>
            <p className="card-subtitle">Estimates are editable (days).</p>
          </div>
          <button type="button" className="btn btn-sm" onClick={onResetCategories}>
            <RotateCcw size={13} /> Reset
          </button>
        </div>

        <div className="cat-edit-row cat-edit-head">
          <span>Category</span>
          <span>Shelf days</span>
          <span>Alert days</span>
        </div>

        {categories.map((cat) => (
          <div key={cat.id} className="cat-edit-row">
            <div>
              <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{cat.name}</div>
              <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>{cat.type}</div>
            </div>
            <input
              type="number"
              min="1"
              max="3650"
              className="input"
              value={cat.defaultShelfDays}
              aria-label={`${cat.name} default shelf days`}
              onChange={(e) => {
                const v = Math.max(1, Number(e.target.value) || 1);
                onUpdateCategory(cat.id, { defaultShelfDays: v });
              }}
            />
            <input
              type="number"
              min="0"
              max="365"
              className="input"
              value={cat.alertDays}
              aria-label={`${cat.name} alert days`}
              onChange={(e) => {
                const v = Math.max(0, Number(e.target.value) || 0);
                onUpdateCategory(cat.id, { alertDays: v });
              }}
            />
          </div>
        ))}
        <p className="field-hint" style={{ marginTop: 8 }}>
          Defaults: {DEFAULT_CATEGORIES.find((c) => c.id === 'bread')?.alertDays} days for food,{' '}
          {DEFAULT_CATEGORIES.find((c) => c.id === 'medicine')?.alertDays} days for medicine.
        </p>
      </div>

      <div className="panel">
        <h3 className="card-title">Backup, Export &amp; Sample Data</h3>
        <p className="card-subtitle" style={{ marginBottom: 12 }}>
          Export calendar reminders or back up your list as JSON.
        </p>

        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={handleFileImport}
        />

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="btn" onClick={onExportAllIcs} disabled={items.length === 0}>
            <CalendarPlus size={15} /> Export all .ics
          </button>
          <button type="button" className="btn" onClick={handleDownloadBackup}>
            <Download size={15} /> Export JSON
          </button>
          <button type="button" className="btn" onClick={() => fileRef.current?.click()}>
            <Upload size={15} /> Import JSON
          </button>
          <button type="button" className="btn" onClick={onLoadSamples}>
            <Sparkles size={15} /> Add sample items
          </button>
        </div>

        <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid #efede5' }}>
          {!confirmClear ? (
            <button
              type="button"
              className="btn btn-danger-outline btn-sm"
              onClick={() => setConfirmClear(true)}
              disabled={items.length === 0}
            >
              <Trash2 size={14} /> Clear all saved items
            </button>
          ) : (
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--danger)' }}>
                Remove all {items.length} items?
              </span>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() => {
                  onClearAllItems();
                  setConfirmClear(false);
                }}
              >
                Yes, clear all
              </button>
              <button type="button" className="btn btn-sm" onClick={() => setConfirmClear(false)}>
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="panel">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h3 className="card-title">OCR Scan Accuracy Log</h3>
            <p className="card-subtitle">
              Track share of correctly read dates on real packs (from test plan).
            </p>
          </div>
          {scanLog.length > 0 && (
            <button type="button" className="btn btn-sm" onClick={onClearScanLog}>
              Clear log
            </button>
          )}
        </div>

        {scanStats.total === 0 ? (
          <p className="field-hint" style={{ marginTop: 10 }}>
            No pack scans recorded yet. After scanning a date on the Add Item tab, tap Yes or No to
            record whether OCR read it accurately.
          </p>
        ) : (
          <div style={{ marginTop: 10 }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginBottom: 6 }}>
              <strong style={{ fontSize: '1.35rem', color: 'var(--brand)' }}>{scanStats.pct}%</strong>
              <span className="card-subtitle" style={{ margin: 0 }}>
                accurate ({scanStats.correct} of {scanStats.total} scans)
              </span>
            </div>
            <div className="progress-bar">
              <div className="progress-fill" style={{ width: `${scanStats.pct}%` }} />
            </div>
          </div>
        )}
      </div>

      <div className="note-box">
        <ShieldCheck size={16} style={{ flexShrink: 0, marginTop: 2, color: 'var(--brand)' }} />
        <span>
          <strong>Privacy:</strong> Expiry Radar stores data solely under{' '}
          <code>expiry-radar-items</code> in your browser. Photos scanned with Tesseract.js are
          processed on your device and never uploaded.
        </span>
      </div>
    </div>
  );
}
