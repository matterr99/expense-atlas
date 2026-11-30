# Expense Atlas 🌍

A private, browser-based **multi-currency expense, Venezuela exchange rate, bank & crypto wallet, and travel budget tracker**.

## Features
- **Multi-Currency + Venezuela Exchange Rate Engine**: Track expenses in `VES (Bs)`, `USD`, `EUR`, `USDT`, and travel currencies (`GBP`, `COP`, `MXN`, `BRL`, `CAD`, `JPY`). Supports **BCV USD**, **BCV EUR**, **Parallel / Binance USDT**, and **Custom** rates — with automatic **BCV vs. Parallel ("brecha cambiaria")** comparison.
- **Bank Accounts & Crypto Wallets**: Track fiat accounts, cash, travel cards, and crypto holdings (**USDT, BTC, ETH, XRP**, plus custom tokens) with live price refresh (CoinGecko) and **Account Transfers / Currency Exchanges** (e.g., selling USDT for Bs or converting USD to EUR).
- **Trips & Travel Budgets**: Create dedicated trips (like **Spain 2026 🇪🇸**) with trip-specific currencies, budgets, daily burn-rate charts, and category breakdowns.
- **Interactive Analytics Dashboard**: Monthly spending trends, Budget vs. Actual, Category & Per-Person breakdowns, Net Worth allocation (Fiat vs. Crypto), and Venezuela Brecha impact charts.
- **Power Features**: Quick math expressions (`=1500+14`, `=486.2*30`), 50/50 person splitting, recurring monthly bills checklist, in-browser OCR receipt & Pago Móvil screenshot scanner (`Tesseract.js`) with **Phone-to-Desktop QR Transfer** (both WebRTC P2P for GitHub Pages and Local Wi-Fi offline mode), and Excel (`.xlsx`) + JSON import/export.
- **Privacy-First**: 100% client-side (`localStorage`). Starts empty by default with a 1-click **"Load Demo Data"** button so friends can test it safely in their browser.
- **Bilingual (English / Español)** + **Light & Dark Mode**.

## Run Locally

```bash
npm install
npm run dev
```

## Share Live on GitHub Pages (So Friends Can Test in a Browser)

This project already includes `.github/workflows/deploy.yml` and relative Vite paths (`base: './'`).

1. Create a new repository on GitHub (e.g. `expense-atlas`).
2. Inside the `expense-atlas` folder, push your code:
   ```bash
   git init
   git add .
   git commit -m "Initial commit: Expense Atlas"
   git branch -M main
   git remote add origin https://github.com/<your-username>/expense-atlas.git
   git push -u origin main
   ```
3. On GitHub, go to **Settings → Pages → Build and deployment → Source** and select **GitHub Actions**.
4. Wait ~1 minute for the workflow to finish. Your live shareable URL will be:
   `https://<your-username>.github.io/expense-atlas/`

> **Note:** Your personal `.xlsx` or `.json` backups are ignored by `.gitignore` so your private data is never accidentally pushed to GitHub.
