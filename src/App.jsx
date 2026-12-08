import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Globe,
  LayoutDashboard,
  Receipt,
  Plane,
  Wallet,
  ArrowLeftRight,
  Camera,
  Plus,
  RefreshCw,
  Sun,
  Moon,
  Upload,
  FileSpreadsheet,
  Download,
  Undo2,
  Sparkles,
  Trash2,
  Scale,
} from 'lucide-react';
import Dashboard from './components/Dashboard';
import ExpenseTable from './components/ExpenseTable';
import ExpenseModal from './components/ExpenseModal';
import TripsView from './components/TripsView';
import WalletsView from './components/WalletsView';
import RatesAndBillsView from './components/RatesAndBillsView';
import OcrScannerView from './components/OcrScannerView';
import MobileSenderView from './components/MobileSenderView';
import TaxesView from './components/TaxesView';
import { createTranslator } from './utils/i18n';
import {
  DEFAULT_LIVE_RATES,
  computeExpenseValues,
  convertUsdToAsset,
  fetchAllLiveRates,
  fetchHistoricalVzlaRates,
  fetchRatesForSpecificDate,
  getLocalTodayISO,
} from './utils/currency';
import { evaluateMathExpression } from './utils/mathEval';
import { buildDemoData } from './utils/demoData';
import {
  exportAtlasToExcel,
  exportAtlasToJson,
  importFileToAtlas,
} from './utils/excelSync';

const STORAGE_KEY = 'expense_atlas_v1';

const EMPTY_STATE = {
  expenses: [],
  accounts: [],
  trips: [],
  transfers: [],
  rateHistory: [],
  budgets: [],
  recurringBills: [],
  people: ['Home / General', 'Me', 'Partner', 'Parents'],
  categories: [
    'Groceries',
    'Dining',
    'Utilities',
    'Internet',
    'Phone',
    'Transport',
    'Health',
    'Lodging',
    'Flights',
    'Activities',
    'Shopping',
    'Subscriptions',
    'Other',
  ],
  liveRates: DEFAULT_LIVE_RATES,
};

function normalizeState(raw) {
  const parsed = raw && typeof raw === 'object' ? raw : {};
  return {
    ...EMPTY_STATE,
    ...parsed,
    expenses: Array.isArray(parsed.expenses) ? parsed.expenses : [],
    accounts: Array.isArray(parsed.accounts) ? parsed.accounts : [],
    trips: Array.isArray(parsed.trips) ? parsed.trips : [],
    transfers: Array.isArray(parsed.transfers) ? parsed.transfers : [],
    rateHistory: Array.isArray(parsed.rateHistory) ? parsed.rateHistory : [],
    budgets: Array.isArray(parsed.budgets) ? parsed.budgets : [],
    recurringBills: Array.isArray(parsed.recurringBills) ? parsed.recurringBills : [],
    people: Array.isArray(parsed.people) && parsed.people.length ? parsed.people : EMPTY_STATE.people,
    categories: Array.isArray(parsed.categories) && parsed.categories.length ? parsed.categories : EMPTY_STATE.categories,
    liveRates: {
      ...DEFAULT_LIVE_RATES,
      ...(parsed.liveRates || {}),
      fiatPerUsd: { ...DEFAULT_LIVE_RATES.fiatPerUsd, ...(parsed.liveRates?.fiatPerUsd || {}) },
      cryptoUsd: { ...DEFAULT_LIVE_RATES.cryptoUsd, ...(parsed.liveRates?.cryptoUsd || {}) },
    },
  };
}

function loadInitialState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY_STATE;
    return normalizeState(JSON.parse(raw));
  } catch {
    return EMPTY_STATE;
  }
}

export default function App() {
  // Check if opened on phone via QR code (?mobilePeer=... or ?mobileLocal=1)
  const urlParams = new URLSearchParams(window.location.search);
  const mobilePeer = urlParams.get('mobilePeer');
  const mobileLocal = urlParams.get('mobileLocal') === '1';
  const mobileLangParam = urlParams.get('lang');

  const [state, setState] = useState(loadInitialState);
  const [undoStack, setUndoStack] = useState([]);
  const [tab, setTab] = useState('dashboard');
  const [lang, setLang] = useState(() => localStorage.getItem('atlas_lang') || 'en');
  const [theme, setTheme] = useState(() => localStorage.getItem('atlas_theme') || 'dark');
  const [displayCurrency, setDisplayCurrency] = useState(() => localStorage.getItem('atlas_disp') || 'USD');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [syncingHistory, setSyncingHistory] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState('');

  const stateRef = useRef(state);
  stateRef.current = state;
  const fileInputRef = useRef(null);
  const toastRef = useRef(null);
  const t = useMemo(() => createTranslator(lang), [lang]);

  function notify(msg) {
    setToast(msg);
    if (toastRef.current) clearTimeout(toastRef.current);
    toastRef.current = setTimeout(() => setToast(''), 4200);
  }

  // Persist theme, language, displayCurrency, and app state
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('atlas_theme', theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem('atlas_lang', lang);
  }, [lang]);

  useEffect(() => {
    localStorage.setItem('atlas_disp', displayCurrency);
  }, [displayCurrency]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage quota issues
    }
  }, [state]);

  // Subtle 3D pointer tilt & specular highlight on KPI & hero cards only (desktop pointers, rAF-throttled)
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    let activeEl = null;
    let rafId = 0;

    function resetEl(el) {
      if (!el) return;
      el.style.setProperty('--rx', '0deg');
      el.style.setProperty('--ry', '0deg');
    }

    function onPointerMove(e) {
      if (e.pointerType !== 'mouse') return;
      const target = e.target?.closest?.('.kpi-card, .empty-hero');
      const clientX = e.clientX;
      const clientY = e.clientY;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        if (activeEl && activeEl !== target) resetEl(activeEl);
        activeEl = target || null;
        if (!activeEl) return;

        const rect = activeEl.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const x = (clientX - rect.left) / rect.width;
        const y = (clientY - rect.top) / rect.height;
        const maxTilt = activeEl.classList.contains('kpi-card') ? 4.2 : 2.0;
        const rx = ((0.5 - y) * maxTilt).toFixed(2);
        const ry = ((x - 0.5) * maxTilt).toFixed(2);

        activeEl.style.setProperty('--rx', `${rx}deg`);
        activeEl.style.setProperty('--ry', `${ry}deg`);
        activeEl.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`);
        activeEl.style.setProperty('--my', `${(y * 100).toFixed(1)}%`);
      });
    }

    function onPointerOut() {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (activeEl) {
        resetEl(activeEl);
        activeEl = null;
      }
    }

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('blur', onPointerOut);
    document.addEventListener('mouseleave', onPointerOut);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('blur', onPointerOut);
      document.removeEventListener('mouseleave', onPointerOut);
    };
  }, []);

  function commitState(updater) {
    const prev = stateRef.current;
    const next = typeof updater === 'function' ? updater(prev) : updater;
    setUndoStack((stack) => [...stack.slice(-14), prev]);
    setState(next);
  }

  function getExpenseDeductionInAccountCurrency(exp, acc, rateHistory, liveRates) {
    const amt = evaluateMathExpression(exp.amountExpr);
    if (!amt) return 0;
    const raw =
      acc.currency === exp.currency
        ? amt
        : convertUsdToAsset(
            computeExpenseValues(exp, rateHistory, liveRates).officialUsd,
            acc.currency,
            liveRates,
            'bcv'
          );
    // Income adds to account balance (negative deduction); Expense deducts (positive deduction)
    return exp.type === 'income' ? -raw : raw;
  }

  function handleUndo() {
    if (!undoStack.length) return;
    const previous = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setState(previous);
    notify(t('undone'));
  }

  async function handleRefreshRates() {
    setRefreshing(true);
    const { rates, partial } = await fetchAllLiveRates(state.liveRates);
    const today = getLocalTodayISO();
    setState((prev) => {
      const filteredHistory = prev.rateHistory.filter((r) => r.date !== today);
      return {
        ...prev,
        liveRates: rates,
        rateHistory: [
          ...filteredHistory,
          { date: today, bcvUsd: rates.bcvUsd, bcvEur: rates.bcvEur, parallelUsd: rates.parallelUsd },
        ],
      };
    });
    setRefreshing(false);
    notify(partial ? t('ratesPartial') : t('ratesUpdated'));
  }

  function handleLoadDemo() {
    const demo = buildDemoData();
    commitState((prev) => ({
      ...prev,
      ...demo,
      liveRates: {
        ...prev.liveRates,
        bcvUsd: 54.5,
        bcvEur: 58.9,
        parallelUsd: 68.0,
      },
    }));
    notify(t('demoLoaded'));
  }

  function handleResetData() {
    if (!window.confirm(t('confirmReset'))) return;
    commitState(EMPTY_STATE);
    notify(t('deleted'));
  }

  // Save expense(s) & automatically deduct from linked account balance
  function handleSaveExpenses(newItems, isEdit) {
    commitState((prev) => {
      let nextAccounts = [...prev.accounts];
      let nextExpenses = [...prev.expenses];

      if (isEdit && newItems.length === 1) {
        const updated = newItems[0];
        const old = prev.expenses.find((e) => e.id === updated.id);
        // Refund old account deduction (supports both same-currency and cross-currency)
        if (old?.accountId) {
          nextAccounts = nextAccounts.map((a) => {
            if (a.id !== old.accountId) return a;
            const delta = getExpenseDeductionInAccountCurrency(old, a, prev.rateHistory, prev.liveRates);
            return { ...a, balance: Number((a.balance + delta).toFixed(6)) };
          });
        }
        // Deduct new amount
        if (updated.accountId) {
          nextAccounts = nextAccounts.map((a) => {
            if (a.id !== updated.accountId) return a;
            const delta = getExpenseDeductionInAccountCurrency(updated, a, prev.rateHistory, prev.liveRates);
            return { ...a, balance: Number((a.balance - delta).toFixed(6)) };
          });
        }
        nextExpenses = nextExpenses.map((e) => (e.id === updated.id ? updated : e));
      } else {
        newItems.forEach((item) => {
          if (item.accountId) {
            nextAccounts = nextAccounts.map((a) => {
              if (a.id !== item.accountId) return a;
              const delta = getExpenseDeductionInAccountCurrency(item, a, prev.rateHistory, prev.liveRates);
              return { ...a, balance: Number((a.balance - delta).toFixed(6)) };
            });
          }
        });
        nextExpenses = [...newItems, ...nextExpenses];
      }

      const newCats = Array.from(new Set([...prev.categories, ...newItems.map((i) => i.category).filter(Boolean)]));
      return {
        ...prev,
        expenses: nextExpenses,
        accounts: nextAccounts,
        categories: newCats,
      };
    });
    notify(t('saved'));
  }

  function handleDeleteExpense(id) {
    commitState((prev) => {
      const target = prev.expenses.find((e) => e.id === id);
      let nextAccounts = prev.accounts;
      if (target?.accountId) {
        nextAccounts = prev.accounts.map((a) => {
          if (a.id !== target.accountId) return a;
          const delta = getExpenseDeductionInAccountCurrency(target, a, prev.rateHistory, prev.liveRates);
          return { ...a, balance: Number((a.balance + delta).toFixed(6)) };
        });
      }
      return {
        ...prev,
        expenses: prev.expenses.filter((e) => e.id !== id),
        accounts: nextAccounts,
      };
    });
    notify(t('deleted'));
  }

  function handleSaveAccount(acc) {
    commitState((prev) => {
      const exists = prev.accounts.some((a) => a.id === acc.id);
      return {
        ...prev,
        accounts: exists
          ? prev.accounts.map((a) => (a.id === acc.id ? acc : a))
          : [...prev.accounts, acc],
      };
    });
    notify(t('saved'));
  }

  function handleDeleteAccount(id) {
    commitState((prev) => ({
      ...prev,
      accounts: prev.accounts.filter((a) => a.id !== id),
    }));
    notify(t('deleted'));
  }

  function handleRecordTransfer(tr) {
    commitState((prev) => ({
      ...prev,
      transfers: [tr, ...prev.transfers],
      accounts: prev.accounts.map((a) => {
        if (a.id === tr.fromAccountId) return { ...a, balance: Number((a.balance - tr.fromAmount).toFixed(6)) };
        if (a.id === tr.toAccountId) return { ...a, balance: Number((a.balance + tr.toAmount).toFixed(6)) };
        return a;
      }),
    }));
    notify(t('saved'));
  }

  function handleDeleteTransfer(id) {
    commitState((prev) => {
      const target = prev.transfers.find((x) => x.id === id);
      if (!target) return prev;
      return {
        ...prev,
        transfers: prev.transfers.filter((x) => x.id !== id),
        accounts: prev.accounts.map((a) => {
          if (a.id === target.fromAccountId) return { ...a, balance: Number((a.balance + target.fromAmount).toFixed(6)) };
          if (a.id === target.toAccountId) return { ...a, balance: Number((a.balance - target.toAmount).toFixed(6)) };
          return a;
        }),
      };
    });
    notify(t('deleted'));
  }

  function handleUpdateCryptoPrice(symbol, priceUsd) {
    setState((prev) => ({
      ...prev,
      liveRates: {
        ...prev.liveRates,
        cryptoUsd: { ...prev.liveRates.cryptoUsd, [symbol]: priceUsd },
      },
    }));
  }

  function handleSaveTrip(trip) {
    commitState((prev) => ({ ...prev, trips: [...prev.trips, trip] }));
    notify(t('saved'));
  }

  function handleDeleteTrip(id) {
    commitState((prev) => ({
      ...prev,
      trips: prev.trips.filter((x) => x.id !== id),
      expenses: prev.expenses.map((e) => (e.tripId === id ? { ...e, tripId: '' } : e)),
    }));
    notify(t('deleted'));
  }

  function handleSaveRates(entry) {
    commitState((prev) => {
      const filtered = prev.rateHistory.filter((r) => r.date !== entry.date);
      const nextHistory = [
        ...filtered,
        { date: entry.date, bcvUsd: entry.bcvUsd, bcvEur: entry.bcvEur, parallelUsd: entry.parallelUsd },
      ].sort((a, b) => (a.date || '').localeCompare(b.date || ''));
      return {
        ...prev,
        rateHistory: nextHistory,
        liveRates: {
          ...prev.liveRates,
          bcvUsd: entry.bcvUsd,
          bcvEur: entry.bcvEur,
          parallelUsd: entry.parallelUsd,
          fiatPerUsd: {
            ...prev.liveRates.fiatPerUsd,
            ...(entry.eurPerUsd ? { EUR: entry.eurPerUsd } : {}),
            ...(entry.brlPerUsd ? { BRL: entry.brlPerUsd } : {}),
          },
        },
      };
    });
    notify(t('saved'));
  }

  function handleDeleteRate(date) {
    commitState((prev) => ({
      ...prev,
      rateHistory: prev.rateHistory.filter((r) => r.date !== date),
    }));
    notify(t('deleted'));
  }

  async function handleSyncHistoricalRates() {
    setSyncingHistory(true);
    const res = await fetchHistoricalVzlaRates(stateRef.current.liveRates);
    if (!res.ok || res.entries.length === 0) {
      setSyncingHistory(false);
      notify(t('syncHistoryFailed'));
      return { ok: false, added: 0 };
    }
    let addedCount = 0;
    commitState((prev) => {
      const map = new Map();
      for (const r of prev.rateHistory || []) {
        if (r?.date) map.set(r.date, r);
      }
      for (const e of res.entries) {
        const existing = map.get(e.date);
        if (!existing) {
          map.set(e.date, e);
          addedCount++;
        } else {
          map.set(e.date, {
            date: e.date,
            bcvUsd: Number(existing.bcvUsd) > 0 ? existing.bcvUsd : e.bcvUsd,
            bcvEur: Number(existing.bcvEur) > 0 ? existing.bcvEur : e.bcvEur,
            parallelUsd: Number(existing.parallelUsd) > 0 ? existing.parallelUsd : e.parallelUsd,
          });
        }
      }
      const nextHistory = Array.from(map.values()).sort((a, b) => (a.date || '').localeCompare(b.date || ''));
      return { ...prev, rateHistory: nextHistory };
    });
    setSyncingHistory(false);
    notify(`${t('syncHistoryDone')} (${res.oldestDate} → ${res.newestDate}, +${addedCount})`);
    return { ok: true, added: addedCount, total: res.count, oldestDate: res.oldestDate, newestDate: res.newestDate };
  }

  async function handleLookupDateRate(isoDate) {
    const res = await fetchRatesForSpecificDate(isoDate, stateRef.current.liveRates);
    if (!res.ok || !res.entry) {
      notify(t('lookupDateNotFound'));
      return { ok: false, entry: null };
    }
    commitState((prev) => {
      const map = new Map();
      for (const r of prev.rateHistory || []) {
        if (r?.date) map.set(r.date, r);
      }
      const existing = map.get(res.entry.date);
      if (!existing) {
        map.set(res.entry.date, res.entry);
      } else {
        map.set(res.entry.date, {
          date: res.entry.date,
          bcvUsd: Number(existing.bcvUsd) > 0 ? existing.bcvUsd : res.entry.bcvUsd,
          bcvEur: Number(existing.bcvEur) > 0 ? existing.bcvEur : res.entry.bcvEur,
          parallelUsd: Number(existing.parallelUsd) > 0 ? existing.parallelUsd : res.entry.parallelUsd,
        });
      }
      const nextHistory = Array.from(map.values()).sort((a, b) => (a.date || '').localeCompare(b.date || ''));
      return { ...prev, rateHistory: nextHistory };
    });
    notify(`${t('saved')} (${isoDate})`);
    return { ok: true, entry: res.entry };
  }

  function handlePayBill(bill, month) {
    const newExp = {
      id: `exp-bill-${Date.now()}`,
      date: getLocalTodayISO(),
      category: bill.category,
      description: bill.description,
      amountExpr: String(bill.amount),
      currency: bill.currency || 'USD',
      rateType: bill.currency === 'VES' ? 'bcvUsd' : 'live',
      customRate: '',
      accountId: '',
      person: bill.person || 'Home / General',
      tripId: '',
    };
    commitState((prev) => ({
      ...prev,
      expenses: [newExp, ...prev.expenses],
      recurringBills: prev.recurringBills.map((b) =>
        b.id === bill.id ? { ...b, paidMonths: Array.from(new Set([...(b.paidMonths || []), month])) } : b
      ),
    }));
    notify(t('saved'));
  }

  async function handleImportFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const result = await importFileToAtlas(file);
      if (result.kind === 'full') {
        commitState(normalizeState(result.state));
      } else {
        commitState((prev) => {
          const mergedRatesMap = new Map();
          for (const r of prev.rateHistory || []) {
            if (r?.date) mergedRatesMap.set(r.date, r);
          }
          for (const r of result.rateHistory || []) {
            if (r?.date) mergedRatesMap.set(r.date, r);
          }
          const nextRateHistory = Array.from(mergedRatesMap.values()).sort((a, b) =>
            (a.date || '').localeCompare(b.date || '')
          );

          return {
            ...prev,
            expenses: [...(result.expenses || []), ...prev.expenses],
            rateHistory: nextRateHistory,
            people: result.people?.length ? Array.from(new Set([...prev.people, ...result.people])) : prev.people,
            categories: result.categories?.length
              ? Array.from(new Set([...prev.categories, ...result.categories]))
              : prev.categories,
          };
        });
      }
      notify(`Imported ${file.name}!`);
    } catch (err) {
      notify(`Import error: ${err?.message || 'Invalid file'}`);
    } finally {
      e.target.value = '';
    }
  }

  const isEmpty = state.expenses.length === 0 && state.accounts.length === 0 && state.trips.length === 0;

  const navItems = [
    { id: 'dashboard', label: t('navDashboard'), icon: LayoutDashboard },
    { id: 'expenses', label: t('navExpenses'), icon: Receipt },
    { id: 'trips', label: t('navTrips'), icon: Plane },
    { id: 'wallets', label: t('navWallets'), icon: Wallet },
    { id: 'rates', label: t('navRates'), icon: ArrowLeftRight },
    { id: 'taxes', label: t('navTaxes'), icon: Scale },
    { id: 'scanner', label: t('navScanner'), icon: Camera },
  ];

  if (mobilePeer) {
    return <MobileSenderView mode="webrtc" peerId={mobilePeer} initialLang={mobileLangParam || lang} />;
  }
  if (mobileLocal) {
    return <MobileSenderView mode="local" peerId="" initialLang={mobileLangParam || lang} />;
  }

  return (
    <div className="app-shell">
      {/* Desktop Sidebar */}
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">
            <Globe size={21} />
          </div>
          <div>
            <div className="brand-title">{t('appName')}</div>
            <div className="brand-sub">{t('appSubtitle')}</div>
          </div>
        </div>

        <nav className="nav-list">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                className={`nav-btn ${tab === item.id ? 'active' : ''}`}
                onClick={() => setTab(item.id)}
              >
                <Icon size={18} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <button className="btn btn-sm" onClick={handleLoadDemo}>
            <Sparkles size={14} color="var(--primary)" /> {t('loadDemo')}
          </button>
          <button className="btn btn-sm" onClick={() => fileInputRef.current?.click()}>
            <Upload size={14} /> {t('importData')} (.xlsx / .json)
          </button>
          <button className="btn btn-sm" onClick={() => exportAtlasToExcel(state)}>
            <FileSpreadsheet size={14} color="var(--success)" /> {t('exportExcel')}
          </button>
          <button className="btn btn-sm" onClick={() => exportAtlasToJson(state)}>
            <Download size={14} /> {t('exportJson')}
          </button>
          {!isEmpty && (
            <button className="btn btn-sm btn-danger" onClick={handleResetData}>
              <Trash2 size={14} /> {t('clearData')}
            </button>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <div className="pill-group" title={t('displayIn')}>
              {['USD', 'EUR', 'VES', 'BRL'].map((cur) => (
                <button
                  key={cur}
                  className={`pill-btn ${displayCurrency === cur ? 'active' : ''}`}
                  onClick={() => setDisplayCurrency(cur)}
                >
                  {cur === 'USD' ? '$ USD' : cur === 'EUR' ? '€ EUR' : cur === 'VES' ? 'Bs VES' : 'R$ BRL'}
                </button>
              ))}
            </div>

            <button className="btn btn-sm" onClick={handleRefreshRates} disabled={refreshing}>
              <RefreshCw size={14} /> {refreshing ? t('updatingRates') : t('refreshRates')}
            </button>

            {undoStack.length > 0 && (
              <button className="btn btn-sm" onClick={handleUndo}>
                <Undo2 size={14} /> {t('undo')}
              </button>
            )}
          </div>

          <div className="topbar-right">
            <div className="pill-group">
              <button className={`pill-btn ${lang === 'en' ? 'active' : ''}`} onClick={() => setLang('en')}>EN</button>
              <button className={`pill-btn ${lang === 'es' ? 'active' : ''}`} onClick={() => setLang('es')}>ES</button>
            </div>

            <button
              className="btn btn-icon"
              onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
              title="Toggle Light / Dark Theme"
            >
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>

            <div className="mobile-data-menu" style={{ position: 'relative' }}>
              <button
                className="btn btn-sm"
                onClick={() => setMobileMenuOpen((v) => !v)}
              >
                <Download size={14} /> Data
              </button>
              {mobileMenuOpen && (
                <div
                  style={{
                    position: 'absolute',
                    right: 0,
                    top: 'calc(100% + 6px)',
                    background: 'var(--bg-elev)',
                    border: '1px solid var(--border)',
                    borderRadius: 12,
                    padding: 8,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                    minWidth: 185,
                    boxShadow: 'var(--shadow-md)',
                    zIndex: 50,
                  }}
                >
                  <button className="btn btn-sm" onClick={() => { setMobileMenuOpen(false); handleLoadDemo(); }}>
                    <Sparkles size={14} color="var(--primary)" /> {t('loadDemo')}
                  </button>
                  <button className="btn btn-sm" onClick={() => { setMobileMenuOpen(false); fileInputRef.current?.click(); }}>
                    <Upload size={14} /> {t('importData')}
                  </button>
                  <button className="btn btn-sm" onClick={() => { setMobileMenuOpen(false); exportAtlasToExcel(state); }}>
                    <FileSpreadsheet size={14} color="var(--success)" /> {t('exportExcel')}
                  </button>
                  <button className="btn btn-sm" onClick={() => { setMobileMenuOpen(false); exportAtlasToJson(state); }}>
                    <Download size={14} /> {t('exportJson')}
                  </button>
                  {!isEmpty && (
                    <button className="btn btn-sm btn-danger" onClick={() => { setMobileMenuOpen(false); handleResetData(); }}>
                      <Trash2 size={14} /> {t('clearData')}
                    </button>
                  )}
                </div>
              )}
            </div>

            <button
              className="btn btn-primary"
              onClick={() => {
                setEditingExpense(null);
                setModalOpen(true);
              }}
            >
              <Plus size={16} /> {t('quickAdd')}
            </button>
          </div>
        </header>

        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx,.xls,.json"
          style={{ display: 'none' }}
          onChange={handleImportFile}
        />

        <main className="content">
          {isEmpty && tab === 'dashboard' ? (
            <div className="empty-hero">
              <div className="brand-icon" style={{ width: 56, height: 56, margin: '0 auto', borderRadius: 16 }}>
                <Globe size={30} />
              </div>
              <h1>{t('emptyTitle')}</h1>
              <p>{t('emptySubtitle')}</p>
              <div className="empty-actions">
                <button className="btn btn-primary" onClick={handleLoadDemo}>
                  <Sparkles size={16} /> {t('emptyLoadDemo')}
                </button>
                <button
                  className="btn"
                  onClick={() => {
                    setEditingExpense(null);
                    setModalOpen(true);
                  }}
                >
                  <Plus size={16} /> {t('emptyStartBlank')}
                </button>
                <button className="btn" onClick={() => fileInputRef.current?.click()}>
                  <Upload size={16} /> {t('emptyImportExisting')}
                </button>
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                🔒 {t('emptyPrivacyNote')}
              </div>
            </div>
          ) : (
            <>
              {tab === 'dashboard' && (
                <Dashboard
                  state={state}
                  displayCurrency={displayCurrency}
                  t={t}
                  onNavigate={setTab}
                />
              )}

              {tab === 'expenses' && (
                <ExpenseTable
                  state={state}
                  displayCurrency={displayCurrency}
                  t={t}
                  onAdd={() => {
                    setEditingExpense(null);
                    setModalOpen(true);
                  }}
                  onEdit={(exp) => {
                    setEditingExpense(exp);
                    setModalOpen(true);
                  }}
                  onDelete={handleDeleteExpense}
                />
              )}

              {tab === 'trips' && (
                <TripsView
                  state={state}
                  displayCurrency={displayCurrency}
                  t={t}
                  onSaveTrip={handleSaveTrip}
                  onDeleteTrip={handleDeleteTrip}
                  onAddTripExpense={(trip) => {
                    setEditingExpense({
                      date: getLocalTodayISO(),
                      currency: trip.currency,
                      tripId: trip.id,
                      rateType: trip.currency === 'VES' ? 'bcvUsd' : 'live',
                    });
                    setModalOpen(true);
                  }}
                />
              )}

              {tab === 'wallets' && (
                <WalletsView
                  state={state}
                  displayCurrency={displayCurrency}
                  t={t}
                  onSaveAccount={handleSaveAccount}
                  onDeleteAccount={handleDeleteAccount}
                  onRecordTransfer={handleRecordTransfer}
                  onDeleteTransfer={handleDeleteTransfer}
                  onUpdateCryptoPrice={handleUpdateCryptoPrice}
                  onRefreshRates={handleRefreshRates}
                  refreshing={refreshing}
                />
              )}

              {tab === 'rates' && (
                <RatesAndBillsView
                  state={state}
                  displayCurrency={displayCurrency}
                  t={t}
                  onSaveRates={handleSaveRates}
                  onDeleteRate={handleDeleteRate}
                  onSyncHistory={handleSyncHistoricalRates}
                  syncingHistory={syncingHistory}
                  onLookupDateRate={handleLookupDateRate}
                  onRefreshRates={handleRefreshRates}
                  refreshing={refreshing}
                  onPayBill={handlePayBill}
                  onAddBill={(bill) => commitState((prev) => ({ ...prev, recurringBills: [...prev.recurringBills, bill] }))}
                  onDeleteBill={(id) =>
                    commitState((prev) => ({ ...prev, recurringBills: prev.recurringBills.filter((b) => b.id !== id) }))
                  }
                  onUpdateBudgets={(budgets) => commitState((prev) => ({ ...prev, budgets }))}
                  onAddPerson={(name) =>
                    commitState((prev) => ({ ...prev, people: Array.from(new Set([...prev.people, name])) }))
                  }
                />
              )}

              {tab === 'taxes' && (
                <TaxesView
                  state={state}
                  displayCurrency={displayCurrency}
                  t={t}
                  onLogTaxPayment={(prefill) => {
                    setEditingExpense(prefill);
                    setModalOpen(true);
                  }}
                />
              )}

              {tab === 'scanner' && (
                <OcrScannerView
                  lang={lang}
                  t={t}
                  onSendToExpense={(prefill) => {
                    setEditingExpense(prefill);
                    setModalOpen(true);
                  }}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="mobile-nav">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              className={`mobile-nav-btn ${tab === item.id ? 'active' : ''}`}
              onClick={() => setTab(item.id)}
            >
              <Icon size={18} />
              <span>{item.label.split(' ')[0]}</span>
            </button>
          );
        })}
      </nav>

      {/* Add / Edit Transaction Modal */}
      <ExpenseModal
        open={modalOpen}
        initialExpense={editingExpense}
        state={state}
        displayCurrency={displayCurrency}
        t={t}
        onClose={() => setModalOpen(false)}
        onSave={handleSaveExpenses}
        onRecordTransfer={handleRecordTransfer}
      />

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
