import { getLocalTodayISO } from './currency';

/**
 * Parse an ISO YYYY-MM-DD date string safely as local midnight (avoids UTC off-by-one shifts).
 */
export function parseLocalDate(isoStr) {
  if (!isoStr || typeof isoStr !== 'string') return null;
  const m = isoStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

export function formatLocalISO(dateObj) {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Compute ISO-8601 week key ("2026-W48") for a YYYY-MM-DD date string.
 */
export function getIsoWeekKey(isoStr) {
  const d = parseLocalDate(isoStr);
  if (!d) return '';
  const target = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = target.getUTCDay() || 7;
  target.setUTCDate(target.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(target.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((target - yearStart) / 86400000 + 1) / 7);
  return `${target.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

/**
 * Compute quarter key ("2026-Q4") for a YYYY-MM-DD date string.
 */
export function getQuarterKey(isoStr) {
  if (!isoStr || isoStr.length < 7) return '';
  const y = isoStr.slice(0, 4);
  const m = Number(isoStr.slice(5, 7));
  if (!m || m < 1 || m > 12) return '';
  const q = Math.ceil(m / 3);
  return `${y}-Q${q}`;
}

/**
 * Extract all available weeks, months, quarters, and years from a list of transactions.
 */
export function extractAvailablePeriods(items = []) {
  const weeks = new Set();
  const months = new Set();
  const quarters = new Set();
  const years = new Set();

  const today = getLocalTodayISO();
  weeks.add(getIsoWeekKey(today));
  months.add(today.slice(0, 7));
  quarters.add(getQuarterKey(today));
  years.add(today.slice(0, 4));

  for (const item of items) {
    const d = item?.date;
    if (!d || typeof d !== 'string' || d.length < 10) continue;
    const wk = getIsoWeekKey(d);
    const mo = d.slice(0, 7);
    const qt = getQuarterKey(d);
    const yr = d.slice(0, 4);
    if (wk) weeks.add(wk);
    if (mo) months.add(mo);
    if (qt) quarters.add(qt);
    if (yr) years.add(yr);
  }

  return {
    weeks: Array.from(weeks).sort().reverse(),
    months: Array.from(months).sort().reverse(),
    quarters: Array.from(quarters).sort().reverse(),
    years: Array.from(years).sort().reverse(),
  };
}

/**
 * Filter items by period object:
 *   { mode: 'all' | 'week' | 'weeks' | 'month' | 'quarter' | 'year' | 'custom',
 *     value: string,       // e.g. '2026-W48', '4' (last 4 weeks), '2026-11', '2026-Q4', '2026'
 *     from: string,        // YYYY-MM-DD for 'custom'
 *     to: string }         // YYYY-MM-DD for 'custom'
 */
export function filterByPeriod(items = [], period) {
  if (!period || period.mode === 'all') return items;

  if (period.mode === 'week') {
    if (!period.value) return items;
    return items.filter((e) => getIsoWeekKey(e.date) === period.value);
  }

  if (period.mode === 'weeks') {
    const count = Math.max(1, Number(period.value) || 4);
    // Anchor on the latest transaction date or today (whichever is more recent) so historical demo data works seamlessly
    let anchor = parseLocalDate(getLocalTodayISO()) || new Date();
    const dates = items.map((e) => e.date).filter(Boolean).sort();
    if (dates.length > 0) {
      const latest = parseLocalDate(dates[dates.length - 1]);
      if (latest && latest < anchor) {
        // If all data is older than today (e.g., past dataset), check if any data falls in today's window; if not, anchor to latest data date
        const cutoffToday = new Date(anchor);
        cutoffToday.setDate(cutoffToday.getDate() - count * 7 + 1);
        const cutoffIso = formatLocalISO(cutoffToday);
        const hasRecent = items.some((e) => e.date >= cutoffIso);
        if (!hasRecent) anchor = latest;
      }
    }
    const start = new Date(anchor);
    start.setDate(start.getDate() - count * 7 + 1);
    const startIso = formatLocalISO(start);
    const endIso = formatLocalISO(anchor);
    return items.filter((e) => e.date && e.date >= startIso && e.date <= endIso);
  }

  if (period.mode === 'month') {
    if (!period.value) return items;
    return items.filter((e) => (e.date || '').slice(0, 7) === period.value);
  }

  if (period.mode === 'quarter') {
    if (!period.value) return items;
    return items.filter((e) => getQuarterKey(e.date) === period.value);
  }

  if (period.mode === 'year') {
    if (!period.value) return items;
    return items.filter((e) => (e.date || '').slice(0, 4) === period.value);
  }

  if (period.mode === 'custom') {
    const from = period.from || '';
    const to = period.to || '';
    return items.filter((e) => {
      if (!e.date) return false;
      if (from && e.date < from) return false;
      if (to && e.date > to) return false;
      return true;
    });
  }

  return items;
}

export function getPeriodDisplayLabel(period, t) {
  if (!period || period.mode === 'all') return t ? t('periodAll') : 'All Time';
  if (period.mode === 'week') return period.value || 'Week';
  if (period.mode === 'weeks') return `${t ? t('periodLast') : 'Last'} ${period.value || 4} ${t ? t('periodWeeksUnit') : 'Weeks'}`;
  if (period.mode === 'month') return period.value || 'Month';
  if (period.mode === 'quarter') return period.value || 'Quarter';
  if (period.mode === 'year') return period.value || 'Year';
  if (period.mode === 'custom') {
    if (period.from && period.to) return `${period.from} → ${period.to}`;
    if (period.from) return `≥ ${period.from}`;
    if (period.to) return `≤ ${period.to}`;
    return t ? t('periodCustom') : 'Custom Range';
  }
  return 'All Time';
}
