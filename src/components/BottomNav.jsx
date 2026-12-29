import React from 'react';
import { Home, PlusCircle, ChefHat, Settings } from 'lucide-react';

export default function BottomNav({ activeTab, onChange, alertCount, recipeCount }) {
  const tabs = [
    { id: 'home', label: 'Items', icon: Home, badge: alertCount, badgeTone: 'danger' },
    { id: 'add', label: 'Add Item', icon: PlusCircle },
    { id: 'recipes', label: 'Recipes', icon: ChefHat, badge: recipeCount, badgeTone: 'ok' },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <nav className="bottom-nav" aria-label="Main navigation">
      <div className="bottom-nav-inner">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              className={`nav-btn ${isActive ? 'active' : ''}`}
              onClick={() => onChange(tab.id)}
              aria-current={isActive ? 'page' : undefined}
            >
              <Icon size={21} strokeWidth={isActive ? 2.4 : 1.9} />
              <span>{tab.label}</span>
              {tab.badge > 0 && (
                <span className={`nav-badge ${tab.badgeTone === 'ok' ? 'ok' : ''}`}>
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
