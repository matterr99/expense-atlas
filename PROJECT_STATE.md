# Expense Atlas — Project State

> Last updated: 2026-12-05 | Branch: `main` (clean, synced with `origin/main` at `1d0c9dd`)

## 1. Current Status
**Expense Atlas** is a privacy-first, bilingual (EN/ES), multi-currency personal finance, crypto, and travel expense web app deployed live on GitHub Pages at `https://matterr99.github.io/expense-atlas/`. The working tree is clean, the latest production build passes cleanly, and all recent feature requests and bug fixes are live.

## 2. Completed Recently
- **Smart Transfers & Add Transaction Modal (`src/components/WalletsView.jsx`, `src/components/ExpenseModal.jsx`, `src/App.jsx`):**
  - Added `⇄ Transfer` directly into the `+ Add Transaction` modal alongside `− Expense` and `+ Income`.
  - Fixed same-currency transfers so `Amount Received` is hidden and auto-matched; cross-currency transfers auto-estimate the received amount with manual override and a date picker.
  - Added Delete Transfer with automatic balance reversal on both accounts.
  - Prevented modal from accidentally pre-selecting a non-matching crypto wallet for fiat transactions.
- **Period Filtering & Totals (`src/utils/periodFilter.js`, `src/components/PeriodPicker.jsx`, `src/components/Dashboard.jsx`, `src/components/ExpenseTable.jsx`, `src/components/RatesAndBillsView.jsx`):**
  - Added `All / Week / Weeks / Month / Quarter / Year / Range` filtering across Dashboard, Transactions, and People Summary.
  - Added dynamic `<tfoot>` totals (Total Earnings, Total Expenses, Net Balance) to the Transactions table.
- **Multi-Currency, Venezuela FX & Manual Rate Editing (`src/utils/currency.js`, `src/components/Dashboard.jsx`, `src/components/ExpenseModal.jsx`):**
  - Added `BRL` (Brazilian Real) to currency choices, topbar switcher, and live rate fetcher.
  - Displayed `BCV USD`, `BCV EUR`, and `USDT / Parallel` rates on the Dashboard.
  - Made transaction exchange rates directly editable while preserving their rate type label (`BCV USD`, `BCV EUR`, `USDT / Parallel`).
- **Full EN/ES Localization & QR Sync (`src/utils/i18n.js`, `src/components/OcrScannerView.jsx`, `src/components/MobileSenderView.jsx`):**
  - Completed Spanish translations across all views and passed `&lang=es|en` in QR URLs so the mobile receipt sender matches the desktop language.
- **Excel Export & Legacy Import Fixes (`src/utils/excelSync.js`):**
  - Filtered income rows out of the `By Person` sheet, added a dedicated `Transfers` sheet, and normalized Excel serial dates on import (compatible with legacy `app-gastos` JSON/Excel).

## 3. Open Issues / In Progress
- None currently open or broken; `npm run build` passes with zero errors and `main` is synced with `origin/main`.
- **Constraints to keep in mind:**
  - Never modify or delete the original legacy folder (`/home/gabriel/Desktop/Expenses/Herreamienta para gastos`).
  - Never commit personal financial data (`initial-data.json`, `.xlsx` backups, personal balances) to this public repo.

## 4. Next Steps
1. Verify the newly deployed Transfer UX (`Wallets & Crypto` and `+ Add Transaction` → `⇄ Transfer`) and Excel export on `https://matterr99.github.io/expense-atlas/`.
2. Decide whether to add optional cross-device cloud sync (e.g., private GitHub Gist or Firebase) while keeping local-first privacy as the default.
3. Add any new categories, tax rules, or trip budgets as needed.

## 5. Key Files & Commands
- **App Shell & Styling:** `src/App.jsx`, `src/styles.css`, `index.html`, `vite.config.js`
- **Core Logic (`src/utils/`):** `currency.js`, `mathEval.js`, `periodFilter.js`, `excelSync.js`, `i18n.js`, `demoData.js`
- **Views (`src/components/`):** `Dashboard.jsx`, `ExpenseTable.jsx`, `ExpenseModal.jsx`, `WalletsView.jsx`, `TripsView.jsx`, `RatesAndBillsView.jsx`, `TaxesView.jsx`, `OcrScannerView.jsx`, `MobileSenderView.jsx`, `PeriodPicker.jsx`
- **Local Offline Wi-Fi Servers:** `serve-linux.py`, `serve-windows.ps1`
- **CI/CD:** `.github/workflows/deploy.yml` (auto-deploys to GitHub Pages on push to `main`)

```bash
# Dev server
npm --prefix /home/gabriel/Desktop/Expenses/expense-atlas run dev

# Production build
npm --prefix /home/gabriel/Desktop/Expenses/expense-atlas run build

# Offline local Wi-Fi QR server (Linux)
python3 /home/gabriel/Desktop/Expenses/expense-atlas/serve-linux.py

# Deploy to GitHub Pages
cd /home/gabriel/Desktop/Expenses/expense-atlas && git add . && git commit -m "Update" && git push
```
