import { evaluateMathExpression } from './mathEval';

export const FIAT_CURRENCIES = [
  { code: 'USD', symbol: '$', name: 'US Dollar', flag: '🇺🇸', kind: 'fiat' },
  { code: 'EUR', symbol: '€', name: 'Euro', flag: '🇪🇺', kind: 'fiat' },
  { code: 'VES', symbol: 'Bs', name: 'Bolívar (VES)', flag: '🇻🇪', kind: 'fiat' },
  { code: 'GBP', symbol: '£', name: 'British Pound', flag: '🇬🇧', kind: 'fiat' },
  { code: 'COP', symbol: 'COP', name: 'Colombian Peso', flag: '🇨🇴', kind: 'fiat' },
  { code: 'MXN', symbol: 'MX$', name: 'Mexican Peso', flag: '🇲🇽', kind: 'fiat' },
  { code: 'BRL', symbol: 'R$', name: 'Brazilian Real', flag: '🇧🇷', kind: 'fiat' },
  { code: 'CAD', symbol: 'C$', name: 'Canadian Dollar', flag: '🇨🇦', kind: 'fiat' },
  { code: 'JPY', symbol: '¥', name: 'Japanese Yen', flag: '🇯🇵', kind: 'fiat' },
];

export const CRYPTO_ASSETS = [
  { code: 'USDT', symbol: 'USDT', name: 'Tether (USDT)', flag: '💵', kind: 'crypto', coingeckoId: 'tether' },
  { code: 'BTC', symbol: '₿', name: 'Bitcoin (BTC)', flag: '₿', kind: 'crypto', coingeckoId: 'bitcoin' },
  { code: 'ETH', symbol: 'Ξ', name: 'Ethereum (ETH)', flag: 'Ξ', kind: 'crypto', coingeckoId: 'ethereum' },
  { code: 'XRP', symbol: 'XRP', name: 'XRP (Ripple)', flag: '✕', kind: 'crypto', coingeckoId: 'ripple' },
];

export const ALL_ASSETS = [...FIAT_CURRENCIES, ...CRYPTO_ASSETS];

export const DEFAULT_LIVE_RATES = {
  // Venezuela rates (Bs per 1 USD or 1 EUR)
  bcvUsd: 54.5,
  bcvEur: 58.9,
  parallelUsd: 68.0,
  // Global fiat rates (units per 1 USD)
  fiatPerUsd: {
    USD: 1,
    EUR: 0.92,
    GBP: 0.79,
    COP: 4250,
    MXN: 20.1,
    BRL: 5.85,
    CAD: 1.4,
    JPY: 152,
  },
  // Crypto prices in USD
  cryptoUsd: {
    USDT: 1.0,
    BTC: 94500,
    ETH: 3350,
    XRP: 2.35,
  },
  updatedAt: null,
};

export function getAssetMeta(code) {
  return (
    ALL_ASSETS.find((a) => a.code === code) || {
      code,
      symbol: code,
      name: code,
      flag: '🪙',
      kind: 'crypto',
    }
  );
}

export function getLocalTodayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const sortedRateCache = new WeakMap();

function getSortedRates(rateHistory) {
  let sorted = sortedRateCache.get(rateHistory);
  if (!sorted) {
    sorted = [...rateHistory].sort((a, b) => ((a.date || '') < (b.date || '') ? -1 : (a.date || '') > (b.date || '') ? 1 : 0));
    sortedRateCache.set(rateHistory, sorted);
  }
  return sorted;
}

/**
 * Find the closest historical rate entry on or before the given ISO date via O(log M) binary search.
 */
export function getRatesForDate(dateStr, rateHistory = [], liveRates = DEFAULT_LIVE_RATES) {
  if (rateHistory && rateHistory.length > 0 && dateStr) {
    const sorted = getSortedRates(rateHistory);
    let lo = 0;
    let hi = sorted.length - 1;
    let matchIdx = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if ((sorted[mid].date || '') <= dateStr) {
        matchIdx = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    const match = matchIdx >= 0 ? sorted[matchIdx] : sorted[0];
    if (match) {
      return {
        bcvUsd: Number(match.bcvUsd) || liveRates.bcvUsd,
        bcvEur: Number(match.bcvEur) || liveRates.bcvEur,
        parallelUsd: Number(match.parallelUsd) || liveRates.parallelUsd,
      };
    }
  }
  return {
    bcvUsd: liveRates.bcvUsd,
    bcvEur: liveRates.bcvEur,
    parallelUsd: liveRates.parallelUsd,
  };
}

/**
 * Convert any currency/crypto balance to USD.
 */
export function convertToUsd(amount, currency, liveRates = DEFAULT_LIVE_RATES, vzlaMode = 'parallel') {
  const num = Number(amount) || 0;
  if (!num) return 0;
  if (currency === 'USD' || currency === 'USDT') return num;
  if (currency === 'VES') {
    const rate = vzlaMode === 'bcv' ? liveRates.bcvUsd : liveRates.parallelUsd || liveRates.bcvUsd;
    return rate > 0 ? num / rate : 0;
  }
  if (liveRates.cryptoUsd && Object.prototype.hasOwnProperty.call(liveRates.cryptoUsd, currency)) {
    return num * (Number(liveRates.cryptoUsd[currency]) || 0);
  }
  const perUsd = liveRates.fiatPerUsd?.[currency];
  if (perUsd && perUsd > 0) {
    return num / perUsd;
  }
  return 0;
}

/**
 * Convert a USD value into any target fiat currency or crypto asset.
 */
export function convertUsdToAsset(usdAmount, targetCurrency = 'USD', liveRates = DEFAULT_LIVE_RATES, vzlaMode = 'bcv') {
  const num = Number(usdAmount) || 0;
  if (!num) return 0;
  if (targetCurrency === 'USD' || targetCurrency === 'USDT') return num;
  if (targetCurrency === 'VES') {
    const rate = vzlaMode === 'parallel' ? liveRates.parallelUsd : liveRates.bcvUsd;
    return num * (rate || 54.5);
  }
  if (liveRates.cryptoUsd?.[targetCurrency] > 0) {
    return num / liveRates.cryptoUsd[targetCurrency];
  }
  const perUsd = liveRates.fiatPerUsd?.[targetCurrency];
  if (perUsd && perUsd > 0) {
    return num * perUsd;
  }
  return num;
}

/**
 * Convert a USD value to the user's selected display currency (USD, EUR, or VES).
 */
export function convertFromUsd(usdAmount, displayCurrency = 'USD', liveRates = DEFAULT_LIVE_RATES) {
  return convertUsdToAsset(usdAmount, displayCurrency, liveRates, 'bcv');
}

/**
 * Compute official USD and real (Parallel/USDT) USD for any expense object.
 * For VES expenses:
 *   - officialUsd uses the expense's selected rateType (bcvUsd, bcvEur, parallel, custom)
 *   - realUsd uses the Parallel/USDT rate on that date (to measure true purchasing power / brecha!)
 * For non-VES expenses:
 *   - officialUsd and realUsd are equal, converted via live or custom rate.
 */
export function computeExpenseValues(expense, rateHistory = [], liveRates = DEFAULT_LIVE_RATES) {
  const numericAmount = evaluateMathExpression(expense.amountExpr ?? expense.amount ?? 0);
  const currency = expense.currency || 'USD';
  const dayRates = getRatesForDate(expense.date, rateHistory, liveRates);

  if (currency === 'VES') {
    const rateType = expense.rateType || 'bcvUsd';
    let appliedRate = Number(expense.customRate) || 0;
    if (!appliedRate) {
      if (rateType === 'bcvUsd') appliedRate = dayRates.bcvUsd;
      else if (rateType === 'bcvEur') appliedRate = dayRates.bcvEur;
      else if (rateType === 'parallel') appliedRate = dayRates.parallelUsd;
      else appliedRate = dayRates.bcvUsd;
    }

    // If priced in BCV EUR, convert Bs -> EUR -> USD using EUR/USD ratio
    let officialUsd = 0;
    if (rateType === 'bcvEur') {
      const eurAmount = appliedRate > 0 ? numericAmount / appliedRate : 0;
      const eurPerUsd = liveRates.fiatPerUsd?.EUR || 0.92;
      officialUsd = eurPerUsd > 0 ? eurAmount / eurPerUsd : eurAmount;
    } else {
      officialUsd = appliedRate > 0 ? numericAmount / appliedRate : 0;
    }

    const parallelRate =
      rateType === 'parallel' && appliedRate > 0
        ? appliedRate
        : Number(expense.parallelRateSnapshot) || dayRates.parallelUsd || appliedRate;
    const realUsd = parallelRate > 0 ? numericAmount / parallelRate : officialUsd;

    return {
      numericAmount,
      appliedRate,
      parallelRate,
      officialUsd,
      realUsd,
      brechaDiffUsd: officialUsd - realUsd, // Positive when paying in Bs at BCV costs less real USDT!
    };
  }

  // Non-VES expense (USD, EUR, GBP, USDT, BTC, etc.)
  let usdVal = 0;
  if (expense.customRate && Number(expense.customRate) > 0 && currency !== 'USD') {
    // customRate for non-VES = units per 1 USD (e.g., 0.92 EUR/USD) or USD per crypto
    const meta = getAssetMeta(currency);
    usdVal =
      meta.kind === 'crypto'
        ? numericAmount * Number(expense.customRate)
        : numericAmount / Number(expense.customRate);
  } else {
    usdVal = convertToUsd(numericAmount, currency, liveRates);
  }

  return {
    numericAmount,
    appliedRate: Number(expense.customRate) || (liveRates.fiatPerUsd?.[currency] ?? liveRates.cryptoUsd?.[currency] ?? 1),
    parallelRate: null,
    officialUsd: usdVal,
    realUsd: usdVal,
    brechaDiffUsd: 0,
  };
}

export function formatMoney(amount, currency = 'USD', compact = false) {
  const num = Number(amount) || 0;
  const meta = getAssetMeta(currency);
  const abs = Math.abs(num);
  const sign = num < 0 ? '-' : '';

  if (meta.kind === 'crypto' && currency !== 'USDT') {
    const decimals = abs >= 100 ? 2 : abs >= 1 ? 4 : 6;
    return `${sign}${abs.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: decimals })} ${currency}`;
  }

  if (compact && abs >= 1000000) {
    return `${sign}${meta.symbol}${(abs / 1000000).toFixed(2)}M`;
  }
  if (compact && abs >= 10000) {
    return `${sign}${meta.symbol}${(abs / 1000).toFixed(1)}k`;
  }

  const formatted = abs.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  if (currency === 'VES') return `${sign}Bs ${formatted}`;
  if (currency === 'USDT') return `${sign}${formatted} USDT`;
  return `${sign}${meta.symbol}${formatted}`;
}

/**
 * Fetch live Venezuela BCV/Parallel rates, global fiat rates (EUR/USD, GBP, etc.),
 * and live crypto prices (BTC, ETH, XRP, USDT) directly from CORS-friendly public APIs.
 */
export async function fetchAllLiveRates(currentRates = DEFAULT_LIVE_RATES) {
  const next = {
    ...currentRates,
    fiatPerUsd: { ...currentRates.fiatPerUsd },
    cryptoUsd: { ...currentRates.cryptoUsd },
  };
  let successCount = 0;

  // 1. Venezuela BCV & Parallel (ve.dolarapi.com)
  let gotDirectBcvEur = false;
  try {
    const [dolRes, eurRes] = await Promise.allSettled([
      fetch('https://ve.dolarapi.com/v1/dolares', { signal: AbortSignal.timeout(8000) }),
      fetch('https://ve.dolarapi.com/v1/euros', { signal: AbortSignal.timeout(8000) }),
    ]);
    if (dolRes.status === 'fulfilled' && dolRes.value.ok) {
      const list = await dolRes.value.json();
      const oficial = list.find((x) => x.fuente === 'oficial' || /oficial|bcv/i.test(x.nombre));
      const paralelo = list.find((x) => x.fuente === 'paralelo' || /paralelo|bitcoin/i.test(x.nombre));
      if (oficial?.promedio > 0) {
        next.bcvUsd = Number(oficial.promedio.toFixed(4));
        successCount++;
      }
      if (paralelo?.promedio > 0) {
        next.parallelUsd = Number(paralelo.promedio.toFixed(4));
      }
    }
    if (eurRes.status === 'fulfilled' && eurRes.value.ok) {
      const list = await eurRes.value.json();
      const oficialEur = Array.isArray(list)
        ? list.find((x) => x.fuente === 'oficial' || /oficial|bcv/i.test(x.nombre))
        : null;
      if (oficialEur?.promedio > 0) {
        next.bcvEur = Number(oficialEur.promedio.toFixed(4));
        gotDirectBcvEur = true;
      }
    }
  } catch {
    // fallback silently
  }

  // 2. Global Fiat Rates (open.er-api.com)
  try {
    const res = await fetch('https://open.er-api.com/v6/latest/USD', { signal: AbortSignal.timeout(8000) });
    if (res.ok) {
      const data = await res.json();
      if (data?.rates) {
        for (const c of FIAT_CURRENCIES) {
          if (c.code !== 'VES' && data.rates[c.code]) {
            next.fiatPerUsd[c.code] = Number(data.rates[c.code]);
          }
        }
        // Compute BCV EUR from BCV USD and live EUR/USD rate if direct BCV EUR wasn't returned
        if (!gotDirectBcvEur && next.bcvUsd > 0 && next.fiatPerUsd.EUR > 0) {
          next.bcvEur = Number((next.bcvUsd / next.fiatPerUsd.EUR).toFixed(4));
        }
        successCount++;
      }
    }
  } catch {
    // fallback silently
  }

  // 3. Live Crypto Prices (CoinGecko public API: BTC, ETH, XRP, USDT)
  try {
    const ids = CRYPTO_ASSETS.map((c) => c.coingeckoId).join(',');
    const res = await fetch(
      `https://api.coingecko.com/api/v3/simple/price?ids=${ids}&vs_currencies=usd`,
      { signal: AbortSignal.timeout(8000) }
    );
    if (res.ok) {
      const data = await res.json();
      for (const c of CRYPTO_ASSETS) {
        const price = data?.[c.coingeckoId]?.usd;
        if (price > 0) {
          next.cryptoUsd[c.code] = Number(price);
        }
      }
      successCount++;
    }
  } catch {
    // fallback silently
  }

  next.updatedAt = new Date().toISOString();
  return { rates: next, partial: successCount < 3, successCount };
}

function extractRateValue(item) {
  if (!item || typeof item !== 'object') return 0;
  return Number(item.promedio) || Number(item.venta) || Number(item.compra) || 0;
}

function extractIsoDate(item) {
  if (!item || typeof item !== 'object') return '';
  const raw = String(item.fecha || item.fechaActualizacion || '');
  const m = raw.match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : '';
}

function classifyVzlaSource(item) {
  const s = String(item?.fuente || item?.nombre || '').toLowerCase();
  if (/oficial|bcv/.test(s)) return 'oficial';
  if (/paralelo|binance|bitcoin|enparalelo/.test(s)) return 'paralelo';
  return '';
}

/**
 * Fetch multi-year historical Venezuela rates (BCV USD, BCV EUR, Parallel/Binance)
 * from public CORS-friendly DolarAPI endpoints.
 */
export async function fetchHistoricalVzlaRates(liveRates = DEFAULT_LIVE_RATES) {
  const map = new Map();
  const eurPerUsd = Number(liveRates?.fiatPerUsd?.EUR) > 0 ? Number(liveRates.fiatPerUsd.EUR) : 0.92;

  const [dolRes, eurRes] = await Promise.allSettled([
    fetch('https://ve.dolarapi.com/v1/historicos/dolares', { signal: AbortSignal.timeout(12000) }),
    fetch('https://ve.dolarapi.com/v1/historicos/euros', { signal: AbortSignal.timeout(12000) }),
  ]);

  if (dolRes.status === 'fulfilled' && dolRes.value.ok) {
    try {
      const list = await dolRes.value.json();
      if (Array.isArray(list)) {
        for (const item of list) {
          const date = extractIsoDate(item);
          const val = extractRateValue(item);
          const src = classifyVzlaSource(item);
          if (!date || val <= 0 || !src) continue;
          const row = map.get(date) || { date, bcvUsd: 0, bcvEur: 0, parallelUsd: 0 };
          if (src === 'oficial') row.bcvUsd = val;
          else if (src === 'paralelo') row.parallelUsd = val;
          map.set(date, row);
        }
      }
    } catch {
      // ignore parse errors
    }
  }

  if (eurRes.status === 'fulfilled' && eurRes.value.ok) {
    try {
      const list = await eurRes.value.json();
      if (Array.isArray(list)) {
        for (const item of list) {
          const date = extractIsoDate(item);
          const val = extractRateValue(item);
          const src = classifyVzlaSource(item);
          if (!date || val <= 0 || src !== 'oficial') continue;
          const row = map.get(date) || { date, bcvUsd: 0, bcvEur: 0, parallelUsd: 0 };
          row.bcvEur = val;
          map.set(date, row);
        }
      }
    } catch {
      // ignore parse errors
    }
  }

  const sorted = Array.from(map.values()).sort((a, b) => a.date.localeCompare(b.date));
  let lastBcvUsd = 0;
  let lastBcvEur = 0;
  let lastParallelUsd = 0;
  const entries = [];

  for (const r of sorted) {
    let bcvUsd = r.bcvUsd > 0 ? r.bcvUsd : lastBcvUsd;
    let parallelUsd = r.parallelUsd > 0 ? r.parallelUsd : lastParallelUsd;
    let bcvEur =
      r.bcvEur > 0
        ? r.bcvEur
        : lastBcvEur > 0
        ? lastBcvEur
        : bcvUsd > 0
        ? bcvUsd / eurPerUsd
        : 0;

    if (r.bcvUsd > 0) lastBcvUsd = r.bcvUsd;
    if (r.bcvEur > 0) lastBcvEur = r.bcvEur;
    if (r.parallelUsd > 0) lastParallelUsd = r.parallelUsd;

    if (bcvUsd > 0 || parallelUsd > 0) {
      entries.push({
        date: r.date,
        bcvUsd: Number((bcvUsd || 0).toFixed(4)),
        bcvEur: Number((bcvEur || 0).toFixed(4)),
        parallelUsd: Number((parallelUsd || 0).toFixed(4)),
      });
    }
  }

  return {
    entries,
    count: entries.length,
    oldestDate: entries[0]?.date || '',
    newestDate: entries[entries.length - 1]?.date || '',
    ok: entries.length > 0,
  };
}

/**
 * Fetch Venezuela rates for a single specific ISO date (YYYY-MM-DD).
 */
export async function fetchRatesForSpecificDate(isoDate, liveRates = DEFAULT_LIVE_RATES) {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) {
    return { ok: false, entry: null };
  }
  const slashDate = isoDate.replace(/-/g, '/');
  const eurPerUsd = Number(liveRates?.fiatPerUsd?.EUR) > 0 ? Number(liveRates.fiatPerUsd.EUR) : 0.92;

  const [ofRes, parRes, eurRes] = await Promise.allSettled([
    fetch(`https://ve.dolarapi.com/v1/historicos/dolares/oficial/${slashDate}`, { signal: AbortSignal.timeout(8000) }),
    fetch(`https://ve.dolarapi.com/v1/historicos/dolares/paralelo/${slashDate}`, { signal: AbortSignal.timeout(8000) }),
    fetch(`https://ve.dolarapi.com/v1/historicos/euros/oficial/${slashDate}`, { signal: AbortSignal.timeout(8000) }),
  ]);

  const pickVal = async (settled) => {
    if (settled.status !== 'fulfilled' || !settled.value.ok) return 0;
    try {
      const data = await settled.value.json();
      const obj = Array.isArray(data) ? data[0] : data;
      return extractRateValue(obj);
    } catch {
      return 0;
    }
  };

  const [bcvUsd, parallelUsd, rawEur] = await Promise.all([pickVal(ofRes), pickVal(parRes), pickVal(eurRes)]);
  const bcvEur = rawEur > 0 ? rawEur : bcvUsd > 0 ? bcvUsd / eurPerUsd : 0;

  if (bcvUsd <= 0 && parallelUsd <= 0) {
    return { ok: false, entry: null };
  }

  return {
    ok: true,
    entry: {
      date: isoDate,
      bcvUsd: Number(bcvUsd.toFixed(4)),
      bcvEur: Number(bcvEur.toFixed(4)),
      parallelUsd: Number(parallelUsd.toFixed(4)),
    },
  };
}
