import React from 'react';
import { CalendarPlus, Radar } from 'lucide-react';

export default function Header({ title, subtitle, onExportAll, canExport }) {
  return (
    <header className="app-header">
      <div className="header-inner">
        <div className="brand-group">
          <div className="brand-logo" aria-hidden="true">
            <Radar size={20} strokeWidth={2.2} />
          </div>
          <div>
            <h1 className="brand-title">{title}</h1>
            {subtitle && <p className="brand-sub">{subtitle}</p>}
          </div>
        </div>

        {canExport && (
          <div className="header-actions">
            <button
              type="button"
              className="header-chip"
              onClick={onExportAll}
              title="Export all active expiry reminders as a calendar (.ics) file"
            >
              <CalendarPlus size={15} />
              <span>Export .ics</span>
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
