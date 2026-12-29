# Expiry Radar

**Expiry Tracking and Alert System for Groceries and Medicines**

Built with **React**, **Vite**, **browser `localStorage`**, **on-device OCR (`tesseract.js`)**, and **RFC 5545 `.ics` calendar export** — no account or backend server required.

## Features

- **Item Management**: Add, edit, delete, search, filter, and mark items as Used or Discarded (with Undo and History view).
- **3 Ways to Add Dates**:
  - **Scan expiry date**: Live camera or photo upload → canvas crop, rotation, contrast & B&W thresholding → on-device Tesseract.js OCR → Indian date order (`DD/MM/YYYY`) parsing, dot-matrix cleanup, and month-only handling (defaults to the last day of the month). Always asks the user to confirm before saving.
  - **Type the date**: Enter expiry date directly, or compute from **MFG + best-before** duration (days or months).
  - **Pick a category**: Built-in food & medicine categories with editable default shelf-life estimates.
- **Expiry Monitoring**: UTC calendar-day math prevents DST and time-of-day errors; items are sorted by urgency with color-coded left stripes and explicit text labels.
- **Smart Alerts**: Warns **3 days** before food expires and **30 days** before medicine expires, with an in-app alert banner and single/batch **`.ics` calendar export** (including `VALARM` triggers).
- **Recipe Suggestions**: *Use These Soon* matches expiring-soon **food** items against built-in recipes with expandable steps. Expired items and medicines are strictly excluded.
- **Privacy & Resilience**: Stored solely under `expiry-radar-items` in `localStorage`. Corrupted or empty storage safely opens with an empty list. Includes JSON backup export/import and an **OCR Scan Accuracy Log** for recording real-pack test scans.

## Project Structure

```
├── index.html
├── package.json
├── vite.config.js
├── public/
│   ├── favicon.svg
│   └── manifest.json
├── src/
│   ├── main.jsx
│   ├── App.jsx
│   ├── index.css
│   ├── data/
│   │   ├── categories.js      # Editable food & medicine defaults
│   │   └── recipes.js         # Built-in household recipes
│   ├── lib/
│   │   ├── expiry.js          # UTC calendar day diff, statusOf, sorting
│   │   ├── storage.js         # Resilient localStorage module & JSON backup
│   │   ├── recipes.js         # suggestRecipes matching logic
│   │   ├── dateParser.js      # DD/MM/YYYY, named month, month-only, dot-matrix cleanup
│   │   ├── ocr.js             # Canvas preprocessing + Tesseract.js runner
│   │   └── ics.js             # RFC 5545 .ics calendar file generator
│   ├── components/            # Header, BottomNav, AlertBanner, ItemCard, EditItemModal, OcrScanner
│   └── screens/               # HomeScreen, AddItemScreen, RecipesScreen, SettingsScreen
└── tests/
    └── core.test.js           # Node unit tests covering the report test plan
```

## Getting Started

```bash
npm install
npm run dev
```

## Run Tests

```bash
npm test
```

## Production Build

```bash
npm run build
npm run preview
```

## Note on Scope

Expiry Radar is an expiry reminder tool. It does not judge whether food is safe to eat or provide medical advice.
