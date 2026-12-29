import React, { useEffect, useMemo, useRef, useState } from 'react';
import Header from './components/Header.jsx';
import BottomNav from './components/BottomNav.jsx';
import EditItemModal from './components/EditItemModal.jsx';
import HomeScreen from './screens/HomeScreen.jsx';
import AddItemScreen from './screens/AddItemScreen.jsx';
import RecipesScreen from './screens/RecipesScreen.jsx';
import SettingsScreen from './screens/SettingsScreen.jsx';
import { DEFAULT_CATEGORIES } from './data/categories.js';
import { BUILT_IN_RECIPES } from './data/recipes.js';
import { addDaysIso, getTodayIso, statusOf } from './lib/expiry.js';
import {
  loadCategories,
  loadItems,
  loadScanLog,
  saveCategories,
  saveItems,
  saveScanLog,
} from './lib/storage.js';
import { suggestRecipes } from './lib/recipes.js';
import { downloadIcs } from './lib/ics.js';

function createSampleItems(todayIso) {
  const stamp = Date.now();
  return [
    {
      id: `sample-milk-${stamp}`,
      name: 'Milk',
      categoryId: 'milk',
      type: 'food',
      alertDays: 3,
      mfgDate: addDaysIso(todayIso, -3),
      expiryDate: todayIso,
      source: 'ocr',
      status: 'active',
    },
    {
      id: `sample-sauce-${stamp}`,
      name: 'Tomato sauce',
      categoryId: 'sauce',
      type: 'food',
      alertDays: 3,
      mfgDate: addDaysIso(todayIso, -28),
      expiryDate: addDaysIso(todayIso, 2),
      source: 'manual',
      status: 'active',
    },
    {
      id: `sample-bread-${stamp}`,
      name: 'Bread',
      categoryId: 'bread',
      type: 'food',
      alertDays: 3,
      mfgDate: addDaysIso(todayIso, -2),
      expiryDate: addDaysIso(todayIso, 3),
      source: 'category',
      status: 'active',
    },
    {
      id: `sample-syrup-${stamp}`,
      name: 'Cough syrup',
      categoryId: 'syrup',
      type: 'medicine',
      alertDays: 30,
      mfgDate: addDaysIso(todayIso, -120),
      expiryDate: addDaysIso(todayIso, 26),
      source: 'ocr',
      status: 'active',
    },
    {
      id: `sample-curd-${stamp}`,
      name: 'Curd',
      categoryId: 'curd',
      type: 'food',
      alertDays: 3,
      mfgDate: todayIso,
      expiryDate: addDaysIso(todayIso, 6),
      source: 'category',
      status: 'active',
    },
  ];
}

export default function App() {
  const [todayIso, setTodayIso] = useState(() => getTodayIso());
  const [items, setItems] = useState(() => loadItems());
  const [categories, setCategories] = useState(() => loadCategories());
  const [scanLog, setScanLog] = useState(() => loadScanLog());
  const [activeTab, setActiveTab] = useState('home');
  const [editingItem, setEditingItem] = useState(null);
  const [toast, setToast] = useState(null); // { message, undoFn? }
  const toastTimerRef = useRef(null);

  // Refresh todayIso when tab becomes visible (handles midnight rollover)
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'visible') {
        setTodayIso(getTodayIso());
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  useEffect(() => {
    saveItems(items);
  }, [items]);

  useEffect(() => {
    saveCategories(categories);
  }, [categories]);

  useEffect(() => {
    saveScanLog(scanLog);
  }, [scanLog]);

  const showToast = (message, undoFn = null) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ message, undoFn });
    toastTimerRef.current = setTimeout(() => setToast(null), 4200);
  };

  const activeItems = useMemo(
    () => items.filter((i) => i.status !== 'used' && i.status !== 'discarded'),
    [items]
  );

  const alertCount = useMemo(
    () =>
      activeItems.filter((i) => {
        const st = statusOf(i, todayIso);
        return st === 'expired' || st === 'soon';
      }).length,
    [activeItems, todayIso]
  );

  const recipeSuggestions = useMemo(
    () => suggestRecipes(items, BUILT_IN_RECIPES, todayIso, 2),
    [items, todayIso]
  );

  const handleSaveNewItem = (newItem) => {
    setItems((prev) => [newItem, ...prev]);
    setActiveTab('home');
    showToast(`Added ${newItem.name}`);
  };

  const handleUpdateItem = (updated) => {
    setItems((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
    setEditingItem(null);
    showToast(`Updated ${updated.name}`);
  };

  const handleChangeStatus = (targetItem, nextStatus) => {
    const prevStatus = targetItem.status;
    setItems((prev) =>
      prev.map((i) => (i.id === targetItem.id ? { ...i, status: nextStatus } : i))
    );
    const label =
      nextStatus === 'used'
        ? `Marked ${targetItem.name} as used`
        : nextStatus === 'discarded'
          ? `Marked ${targetItem.name} as discarded`
          : `Restored ${targetItem.name}`;
    showToast(label, () => {
      setItems((prev) =>
        prev.map((i) => (i.id === targetItem.id ? { ...i, status: prevStatus } : i))
      );
      setToast(null);
    });
  };

  const handleMarkIdsUsed = (ids, recipeTitle) => {
    const idSet = new Set(ids);
    setItems((prev) =>
      prev.map((i) => (idSet.has(i.id) ? { ...i, status: 'used' } : i))
    );
    showToast(`Marked ingredients used for ${recipeTitle}`, () => {
      setItems((prev) =>
        prev.map((i) => (idSet.has(i.id) ? { ...i, status: 'active' } : i))
      );
      setToast(null);
    });
  };

  const handleDeleteItem = (targetItem) => {
    const snapshot = items;
    setItems((prev) => prev.filter((i) => i.id !== targetItem.id));
    setEditingItem(null);
    showToast(`Deleted ${targetItem.name}`, () => {
      setItems(snapshot);
      setToast(null);
    });
  };

  const handleExportItemIcs = (item) => {
    if (downloadIcs(item)) {
      showToast(`Downloaded reminder for ${item.name}`);
    }
  };

  const handleExportAllIcs = () => {
    if (activeItems.length === 0) {
      showToast('No active items to export');
      return;
    }
    if (downloadIcs(activeItems)) {
      showToast(`Exported ${activeItems.length} reminders (.ics)`);
    }
  };

  const handleLoadSamples = () => {
    const samples = createSampleItems(todayIso);
    setItems((prev) => [...samples, ...prev]);
    setActiveTab('home');
    showToast('Loaded sample groceries & medicine');
  };

  const handleUpdateCategory = (id, patch) => {
    setCategories((prev) =>
      prev.map((c) => (c.id === id ? { ...c, ...patch } : c))
    );
    if (typeof patch.alertDays === 'number') {
      setItems((prev) =>
        prev.map((i) => (i.categoryId === id ? { ...i, alertDays: patch.alertDays } : i))
      );
    }
  };

  const handleResetCategories = () => {
    setCategories(DEFAULT_CATEGORIES);
    showToast('Reset category defaults');
  };

  const handleImportData = ({ items: importedItems, categories: importedCats }) => {
    setItems(importedItems);
    if (importedCats) setCategories(importedCats);
    setActiveTab('home');
    showToast(`Imported ${importedItems.length} items`);
  };

  const handleClearAllItems = () => {
    setItems([]);
    showToast('Cleared all saved items');
  };

  const handleLogScanResult = (entry) => {
    setScanLog((prev) => [entry, ...prev]);
  };

  const headerSubtitle =
    activeTab === 'home'
      ? 'Groceries & medicines, sorted by urgency'
      : activeTab === 'add'
        ? 'Scan, type, or pick a category'
        : activeTab === 'recipes'
          ? 'Smart ideas for expiring food'
          : 'On-device preferences & backup';

  return (
    <div className="app-shell">
      <Header
        title="Expiry Radar"
        subtitle={headerSubtitle}
        canExport={activeItems.length > 0 && activeTab === 'home'}
        onExportAll={handleExportAllIcs}
      />

      <main className="app-main">
        {activeTab === 'home' && (
          <HomeScreen
            items={items}
            categories={categories}
            todayIso={todayIso}
            recipeCount={recipeSuggestions.length}
            onAddItem={() => setActiveTab('add')}
            onLoadSamples={handleLoadSamples}
            onViewRecipes={() => setActiveTab('recipes')}
            onMarkUsed={(item) => handleChangeStatus(item, 'used')}
            onMarkDiscarded={(item) => handleChangeStatus(item, 'discarded')}
            onRestore={(item) => handleChangeStatus(item, 'active')}
            onExportIcs={handleExportItemIcs}
            onEdit={setEditingItem}
            onDelete={handleDeleteItem}
          />
        )}

        {activeTab === 'add' && (
          <AddItemScreen
            categories={categories}
            todayIso={todayIso}
            onSaveItem={handleSaveNewItem}
            onLogScanResult={handleLogScanResult}
          />
        )}

        {activeTab === 'recipes' && (
          <RecipesScreen
            items={items}
            todayIso={todayIso}
            onMarkItemIdsUsed={handleMarkIdsUsed}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsScreen
            items={items}
            categories={categories}
            scanLog={scanLog}
            onUpdateCategory={handleUpdateCategory}
            onResetCategories={handleResetCategories}
            onLoadSamples={handleLoadSamples}
            onImportData={handleImportData}
            onClearAllItems={handleClearAllItems}
            onClearScanLog={() => {
              setScanLog([]);
              showToast('Scan accuracy log cleared');
            }}
            onExportAllIcs={handleExportAllIcs}
            onToast={(msg) => showToast(msg)}
          />
        )}
      </main>

      <BottomNav
        activeTab={activeTab}
        onChange={setActiveTab}
        alertCount={alertCount}
        recipeCount={recipeSuggestions.length}
      />

      {editingItem && (
        <EditItemModal
          item={editingItem}
          categories={categories}
          onSave={handleUpdateItem}
          onDelete={handleDeleteItem}
          onClose={() => setEditingItem(null)}
        />
      )}

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          <span>{toast.message}</span>
          {toast.undoFn && (
            <button type="button" className="toast-undo" onClick={toast.undoFn}>
              Undo
            </button>
          )}
        </div>
      )}
    </div>
  );
}
