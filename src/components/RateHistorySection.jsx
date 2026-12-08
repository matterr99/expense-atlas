import React, { useEffect, useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
  Brush,
} from 'recharts';
import {
  TrendingUp,
  ArrowLeftRight,
  RefreshCw,
  Download,
  Pencil,
  Trash2,
  Calendar,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { getLocalTodayISO } from '../utils/currency';
import { parseLocalDate, formatLocalISO } from '../utils/periodFilter';

const SERIES_COLORS = {
  bcvUsd: '#CA8C73',
  bcvEur: '#BCBABB',
  parallelUsd: '#DF4118',
  ma7: '#E59F71',
};

const AXIS_TICK = {
  fill: 'var(--text-muted)',
  fontFamily: 'var(--font-mono)',
  fontSize: 11,
};

function addDaysISO(isoDate, deltaDays) {
  const d = parseLocalDate(isoDate) || new Date();
  d.setDate(d.getDate() + deltaDays);
  return formatLocalISO(d);
}

function addMonthsISO(isoDate, deltaMonths) {
  const d = parseLocalDate(isoDate) || new Date();
  d.setMonth(d.getMonth() + deltaMonths);
  return formatLocalISO(d);
}

function RateChartTooltip({ active, payload, chartMode, t }) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  return (
    <div
      style={{
        background: 'var(--bg-elev-solid)',
        border: '1px solid var(--border-strong)',
        borderRadius: 6,
        padding: '10px 12px',
        fontFamily: 'var(--font-mono)',
        fontSize: '0.75rem',
        color: 'var(--text)',
        boxShadow: 'var(--shadow-md)',
        minWidth: 195,
      }}
    >
      <div style={{ fontWeight: 700, marginBottom: 6, color: 'var(--text)', borderBottom: '1px solid var(--border)', paddingBottom: 4 }}>
        {row.date}
      </div>
      {payload.map((entry) => (
        <div
          key={entry.dataKey}
          style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 14, marginBottom: 3 }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--text-muted)' }}>
            <span className="series-dot" style={{ background: entry.color }} />
            {entry.name}
          </span>
          <span style={{ fontWeight: 700, color: entry.color }}>
            {chartMode === 'price'
              ? `Bs ${Number(entry.value).toFixed(2)}`
              : `${Number(entry.value) >= 0 ? '+' : ''}${Number(entry.value).toFixed(2)}%`}
          </span>
        </div>
      ))}
      <div style={{ marginTop: 6, paddingTop: 5, borderTop: '1px solid var(--border)', fontSize: '0.7rem', color: 'var(--text-muted)', display: 'flex', flexDirection: 'column', gap: 2 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
          <span>{t('gapLabel')}:</span>
          <span style={{ color: 'var(--warning)', fontWeight: 600 }}>
            {row.gapBs >= 0 ? '+' : ''}Bs {row.gapBs.toFixed(2)} ({row.gapPct >= 0 ? '+' : ''}{row.gapPct.toFixed(1)}%)
          </span>
        </div>
        {row.binanceDailyPct !== null && (
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
            <span>{t('dailyDeltaCol')} (Binance):</span>
            <span style={{ color: row.binanceDailyPct >= 0 ? 'var(--primary)' : 'var(--accent)', fontWeight: 600 }}>
              {row.binanceDailyPct >= 0 ? '+' : ''}{row.binanceDailyPct.toFixed(2)}%
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

export default function RateHistorySection({
  rateHistory = [],
  liveRates,
  t,
  onDeleteRate,
  onEditRateRow,
  onSyncHistory,
  syncingHistory,
  onLookupDateRate,
}) {
  // 1. Chronological normalized dataset with pre-computed daily deltas & 7D moving averages
  const allRatesChrono = useMemo(() => {
    const source =
      rateHistory && rateHistory.length > 0
        ? rateHistory
        : [
            {
              date: getLocalTodayISO(),
              bcvUsd: liveRates.bcvUsd,
              bcvEur: liveRates.bcvEur,
              parallelUsd: liveRates.parallelUsd,
              isLiveFallback: true,
            },
          ];

    const sorted = [...source]
      .filter((r) => r && r.date)
      .sort((a, b) => (a.date || '').localeCompare(b.date || ''));

    return sorted.map((r, idx) => {
      const bcvUsd = Number(r.bcvUsd) || 0;
      const bcvEur = Number(r.bcvEur) || 0;
      const parallelUsd = Number(r.parallelUsd) || 0;
      const gapBs = parallelUsd - bcvUsd;
      const gapPct = bcvUsd > 0 ? (gapBs / bcvUsd) * 100 : 0;

      const prev = idx > 0 ? sorted[idx - 1] : null;
      const prevBcv = prev ? Number(prev.bcvUsd) || 0 : 0;
      const prevEur = prev ? Number(prev.bcvEur) || 0 : 0;
      const prevBin = prev ? Number(prev.parallelUsd) || 0 : 0;

      const bcvDailyPct = prevBcv > 0 ? ((bcvUsd - prevBcv) / prevBcv) * 100 : null;
      const eurDailyPct = prevEur > 0 ? ((bcvEur - prevEur) / prevEur) * 100 : null;
      const binanceDailyPct = prevBin > 0 ? ((parallelUsd - prevBin) / prevBin) * 100 : null;

      // 7-point trailing simple moving average
      const winStart = Math.max(0, idx - 6);
      const winSlice = sorted.slice(winStart, idx + 1);
      const ma7Binance = winSlice.reduce((s, x) => s + (Number(x.parallelUsd) || 0), 0) / winSlice.length;
      const ma7Bcv = winSlice.reduce((s, x) => s + (Number(x.bcvUsd) || 0), 0) / winSlice.length;

      return {
        date: r.date,
        bcvUsd,
        bcvEur,
        parallelUsd,
        gapBs,
        gapPct,
        bcvDailyPct,
        eurDailyPct,
        binanceDailyPct,
        ma7Binance: Number(ma7Binance.toFixed(2)),
        ma7Bcv: Number(ma7Bcv.toFixed(2)),
        isLiveFallback: Boolean(r.isLiveFallback),
      };
    });
  }, [rateHistory, liveRates.bcvUsd, liveRates.bcvEur, liveRates.parallelUsd]);

  const oldestDate = allRatesChrono[0]?.date || getLocalTodayISO();
  const latestDate = allRatesChrono[allRatesChrono.length - 1]?.date || getLocalTodayISO();

  // 2. Timeframe & layout controls
  const [timeframe, setTimeframe] = useState('all'); // '7d' | '14d' | '1m' | '3m' | '6m' | 'ytd' | '1y' | 'all' | 'day' | 'range'
  const [specificDate, setSpecificDate] = useState(latestDate);
  const [rangeFrom, setRangeFrom] = useState(oldestDate);
  const [rangeTo, setRangeTo] = useState(latestDate);
  const [lookingUpDate, setLookingUpDate] = useState(false);

  const [layout, setLayout] = useState('stacked'); // 'stacked' | 'split' | 'chart' | 'table'
  const [chartMode, setChartMode] = useState('price'); // 'price' | 'pct' | 'gap'
  const [chartType, setChartType] = useState('line'); // 'line' | 'area'
  const [yScale, setYScale] = useState('auto'); // 'auto' | 'zero'
  const [visibleSeries, setVisibleSeries] = useState({ bcvUsd: true, bcvEur: true, parallelUsd: true });
  const [showMa7, setShowMa7] = useState(false);
  const [showAvgLine, setShowAvgLine] = useState(false);
  const [showBrush, setShowBrush] = useState(true);
  const [brushIndices, setBrushIndices] = useState({ startIndex: 0, endIndex: 0 });

  // Table customization controls
  const [searchDate, setSearchDate] = useState('');
  const [sortCol, setSortCol] = useState('date');
  const [sortDir, setSortDir] = useState('desc');
  const [visibleCols, setVisibleCols] = useState({
    bcvUsd: true,
    bcvEur: true,
    parallelUsd: true,
    gapBs: true,
    gapPct: true,
    dailyDelta: true,
  });
  const [pageSize, setPageSize] = useState(25);
  const [page, setPage] = useState(1);

  // Keep range defaults in sync when history grows
  useEffect(() => {
    setRangeFrom((prev) => (!prev || prev > oldestDate ? oldestDate : prev));
    setRangeTo((prev) => (!prev || prev < latestDate ? latestDate : prev));
  }, [oldestDate, latestDate]);

  // 3. Filter chronological rates by selected timeframe
  const { filteredChartRates, filteredTableRates, daySnapshot } = useMemo(() => {
    if (allRatesChrono.length === 0) {
      return { filteredChartRates: [], filteredTableRates: [], daySnapshot: null };
    }

    if (timeframe === 'all') {
      return { filteredChartRates: allRatesChrono, filteredTableRates: allRatesChrono, daySnapshot: null };
    }

    if (timeframe === 'day') {
      const target = specificDate || latestDate;
      const exact = allRatesChrono.find((r) => r.date === target) || null;
      let nearest = exact;
      if (!nearest) {
        for (let i = allRatesChrono.length - 1; i >= 0; i--) {
          if (allRatesChrono[i].date <= target) {
            nearest = allRatesChrono[i];
            break;
          }
        }
        if (!nearest) nearest = allRatesChrono[0];
      }
      const winStart = addDaysISO(target, -14);
      const winEnd = addDaysISO(target, 14);
      const chartWin = allRatesChrono.filter((r) => r.date >= winStart && r.date <= winEnd);
      const tableWin = exact ? [exact] : allRatesChrono.filter((r) => r.date >= addDaysISO(target, -7) && r.date <= addDaysISO(target, 7));
      return {
        filteredChartRates: chartWin.length > 0 ? chartWin : allRatesChrono.slice(-14),
        filteredTableRates: tableWin.length > 0 ? tableWin : nearest ? [nearest] : [],
        daySnapshot: { target, entry: nearest, isExact: Boolean(exact) },
      };
    }

    let startIso = oldestDate;
    let endIso = latestDate;

    if (timeframe === '7d') startIso = addDaysISO(latestDate, -6);
    else if (timeframe === '14d') startIso = addDaysISO(latestDate, -13);
    else if (timeframe === '1m') startIso = addMonthsISO(latestDate, -1);
    else if (timeframe === '3m') startIso = addMonthsISO(latestDate, -3);
    else if (timeframe === '6m') startIso = addMonthsISO(latestDate, -6);
    else if (timeframe === '1y') startIso = addMonthsISO(latestDate, -12);
    else if (timeframe === 'ytd') startIso = `${latestDate.slice(0, 4)}-01-01`;
    else if (timeframe === 'range') {
      startIso = rangeFrom || '';
      endIso = rangeTo || '';
    }

    const subset = allRatesChrono.filter((r) => {
      if (startIso && r.date < startIso) return false;
      if (endIso && r.date > endIso) return false;
      return true;
    });

    return { filteredChartRates: subset, filteredTableRates: subset, daySnapshot: null };
  }, [allRatesChrono, timeframe, specificDate, rangeFrom, rangeTo, oldestDate, latestDate]);

  // Reset brush & page when filtered dataset changes
  useEffect(() => {
    setBrushIndices({ startIndex: 0, endIndex: Math.max(0, filteredChartRates.length - 1) });
    setPage(1);
  }, [filteredChartRates.length, timeframe, rangeFrom, rangeTo, specificDate]);

  // 4. Prepare chart data (supports Price, % Change, Gap % modes)
  const chartData = useMemo(() => {
    if (filteredChartRates.length === 0) return [];
    const firstYear = filteredChartRates[0].date.slice(0, 4);
    const lastYear = filteredChartRates[filteredChartRates.length - 1].date.slice(0, 4);
    const multiYear = firstYear !== lastYear;

    const base = filteredChartRates[0];
    const baseBcv = base.bcvUsd || 1;
    const baseEur = base.bcvEur || 1;
    const baseBin = base.parallelUsd || 1;

    return filteredChartRates.map((r) => ({
      ...r,
      axisDate: multiYear ? r.date.slice(2) : r.date.slice(5),
      bcvUsdPct: Number((((r.bcvUsd - baseBcv) / baseBcv) * 100).toFixed(2)),
      bcvEurPct: Number((((r.bcvEur - baseEur) / baseEur) * 100).toFixed(2)),
      parallelUsdPct: Number((((r.parallelUsd - baseBin) / baseBin) * 100).toFixed(2)),
    }));
  }, [filteredChartRates]);

  // Active slice (respects Brush zoom so KPIs & auto-fit Y-axis stay synchronized!)
  const activeSlice = useMemo(() => {
    if (chartData.length === 0) return [];
    const s = Math.max(0, Math.min(brushIndices.startIndex || 0, chartData.length - 1));
    const e = Math.max(s, Math.min(brushIndices.endIndex ?? chartData.length - 1, chartData.length - 1));
    return chartData.slice(s, e + 1);
  }, [chartData, brushIndices]);

  // 5. Compute explicit Y-axis domain (fixes flat-line issue!)
  const yDomain = useMemo(() => {
    if (activeSlice.length === 0) return [0, 'auto'];
    if (chartMode === 'price' && yScale === 'zero') return [0, 'auto'];

    const values = [];
    for (const r of activeSlice) {
      if (chartMode === 'gap') {
        values.push(r.gapPct);
      } else if (chartMode === 'pct') {
        if (visibleSeries.bcvUsd) values.push(r.bcvUsdPct);
        if (visibleSeries.bcvEur) values.push(r.bcvEurPct);
        if (visibleSeries.parallelUsd) values.push(r.parallelUsdPct);
      } else {
        if (visibleSeries.bcvUsd) values.push(r.bcvUsd);
        if (visibleSeries.bcvEur) values.push(r.bcvEur);
        if (visibleSeries.parallelUsd) values.push(r.parallelUsd);
        if (showMa7) values.push(r.ma7Binance);
      }
    }

    if (values.length === 0) return [0, 'auto'];
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = max - min;
    const pad = chartMode === 'price' ? Math.max(span * 0.08, max * 0.005, 0.5) : Math.max(span * 0.12, 0.5);
    return [Number((min - pad).toFixed(2)), Number((max + pad).toFixed(2))];
  }, [activeSlice, chartMode, yScale, visibleSeries, showMa7]);

  // 6. Period KPI stats from activeSlice
  const kpis = useMemo(() => {
    if (activeSlice.length === 0) return null;
    const first = activeSlice[0];
    const last = activeSlice[activeSlice.length - 1];

    const calcSeriesStats = (key) => {
      const vals = activeSlice.map((r) => r[key]);
      const min = Math.min(...vals);
      const max = Math.max(...vals);
      const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
      const diff = last[key] - first[key];
      const pct = first[key] > 0 ? (diff / first[key]) * 100 : 0;
      return { latest: last[key], min, max, avg, diff, pct };
    };

    const gaps = activeSlice.map((r) => r.gapPct);
    const avgGap = gaps.reduce((a, b) => a + b, 0) / gaps.length;

    return {
      bcvUsd: calcSeriesStats('bcvUsd'),
      bcvEur: calcSeriesStats('bcvEur'),
      parallelUsd: calcSeriesStats('parallelUsd'),
      gap: {
        latestPct: last.gapPct,
        latestBs: last.gapBs,
        avgPct: avgGap,
        minPct: Math.min(...gaps),
        maxPct: Math.max(...gaps),
      },
    };
  }, [activeSlice]);

  // 7. Table filtering, sorting, averages, and pagination
  const processedTableRows = useMemo(() => {
    let rows = filteredTableRates;
    if (searchDate.trim()) {
      const q = searchDate.trim().toLowerCase();
      rows = rows.filter((r) => r.date.toLowerCase().includes(q));
    }

    const sorted = [...rows].sort((a, b) => {
      let cmp = 0;
      if (sortCol === 'date') {
        cmp = a.date.localeCompare(b.date);
      } else {
        const av = a[sortCol] ?? -Infinity;
        const bv = b[sortCol] ?? -Infinity;
        cmp = av - bv;
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });

    return sorted;
  }, [filteredTableRates, searchDate, sortCol, sortDir]);

  const tableAverages = useMemo(() => {
    if (processedTableRows.length === 0) return null;
    const n = processedTableRows.length;
    return {
      bcvUsd: processedTableRows.reduce((s, r) => s + r.bcvUsd, 0) / n,
      bcvEur: processedTableRows.reduce((s, r) => s + r.bcvEur, 0) / n,
      parallelUsd: processedTableRows.reduce((s, r) => s + r.parallelUsd, 0) / n,
      gapBs: processedTableRows.reduce((s, r) => s + r.gapBs, 0) / n,
      gapPct: processedTableRows.reduce((s, r) => s + r.gapPct, 0) / n,
    };
  }, [processedTableRows]);

  const totalPages = pageSize === 'all' ? 1 : Math.max(1, Math.ceil(processedTableRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedRows = useMemo(() => {
    if (pageSize === 'all') return processedTableRows;
    const start = (safePage - 1) * pageSize;
    return processedTableRows.slice(start, start + pageSize);
  }, [processedTableRows, pageSize, safePage]);

  function handleSort(col) {
    if (sortCol === col) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortCol(col);
      setSortDir('desc');
    }
  }

  function handleExportCsv() {
    const headers = ['Date', 'BCV_USD_Bs', 'BCV_EUR_Bs', 'Binance_USDT_Bs', 'Gap_Bs', 'Gap_Pct', 'Binance_Daily_Delta_Pct'];
    const lines = [headers.join(',')];
    for (const r of processedTableRows) {
      lines.push(
        [
          r.date,
          r.bcvUsd.toFixed(4),
          r.bcvEur.toFixed(4),
          r.parallelUsd.toFixed(4),
          r.gapBs.toFixed(4),
          r.gapPct.toFixed(2),
          r.binanceDailyPct !== null ? r.binanceDailyPct.toFixed(2) : '',
        ].join(',')
      );
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `expense-atlas-rates-${getLocalTodayISO()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleFetchSpecificDate() {
    if (!onLookupDateRate || !specificDate) return;
    setLookingUpDate(true);
    await onLookupDateRate(specificDate);
    setLookingUpDate(false);
  }

  const showDots = activeSlice.length <= 35;
  const brushKey = `${timeframe}-${chartMode}-${chartData.length}`;
  const selectedDayAxisLabel = useMemo(() => {
    if (timeframe !== 'day' || !daySnapshot?.entry) return null;
    const match = chartData.find((c) => c.date === daySnapshot.entry.date);
    return match ? match.axisDate : null;
  }, [timeframe, daySnapshot, chartData]);

  const avgLineValue = useMemo(() => {
    if (!showAvgLine || !kpis) return null;
    if (chartMode === 'gap') return kpis.gap.avgPct;
    if (chartMode === 'price') {
      if (visibleSeries.parallelUsd) return kpis.parallelUsd.avg;
      if (visibleSeries.bcvUsd) return kpis.bcvUsd.avg;
      if (visibleSeries.bcvEur) return kpis.bcvEur.avg;
    }
    return null;
  }, [showAvgLine, kpis, chartMode, visibleSeries]);

  const ChartComponent = chartMode === 'gap' || chartType === 'area' ? AreaChart : LineChart;

  return (
    <div style={{ marginBottom: 20 }}>
      {/* Top Studio Command Bar */}
      <div className="card" style={{ marginBottom: 16, padding: '16px 20px' }}>
        <div className="rate-toolbar" style={{ marginBottom: 12 }}>
          <div className="rate-controls-row">
            <h3 className="card-title">
              <TrendingUp size={17} color="var(--primary)" /> {t('rateStudioTitle')}
            </h3>
            <span className="badge badge-primary">
              {oldestDate} → {latestDate} · {rateHistory.length || 1} {t('rateEntriesCount')}
            </span>
          </div>

          <div className="rate-controls-row">
            {onSyncHistory && (
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={onSyncHistory}
                disabled={syncingHistory}
              >
                <RefreshCw size={13} /> {syncingHistory ? t('syncingHistory') : t('syncHistoryBtn')}
              </button>
            )}

            <div className="pill-group">
              {[
                { id: 'stacked', label: t('layoutStacked') },
                { id: 'split', label: t('layoutSplit') },
                { id: 'chart', label: t('layoutChart') },
                { id: 'table', label: t('layoutTable') },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`pill-btn ${layout === opt.id ? 'active' : ''}`}
                  onClick={() => setLayout(opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Timeframe Presets + Specific Date + Custom Range */}
        <div className="rate-toolbar">
          <div className="pill-group">
            {[
              { id: '7d', label: t('tf7d') },
              { id: '14d', label: t('tf14d') },
              { id: '1m', label: t('tf1m') },
              { id: '3m', label: t('tf3m') },
              { id: '6m', label: t('tf6m') },
              { id: 'ytd', label: t('tfYtd') },
              { id: '1y', label: t('tf1y') },
              { id: 'all', label: t('tfAll') },
              { id: 'day', label: t('tfDay') },
              { id: 'range', label: t('tfRange') },
            ].map((tf) => (
              <button
                key={tf.id}
                type="button"
                className={`pill-btn ${timeframe === tf.id ? 'active' : ''}`}
                onClick={() => setTimeframe(tf.id)}
              >
                {tf.label}
              </button>
            ))}
          </div>

          {timeframe === 'day' && (
            <div className="rate-controls-row">
              <Calendar size={14} color="var(--text-muted)" />
              <input
                type="date"
                className="input"
                style={{ width: 'auto', padding: '6px 10px' }}
                value={specificDate}
                onChange={(e) => setSpecificDate(e.target.value)}
              />
              {onLookupDateRate && (
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={handleFetchSpecificDate}
                  disabled={lookingUpDate || !specificDate}
                >
                  <RefreshCw size={13} /> {lookingUpDate ? t('lookupDateLoading') : t('lookupDateBtn')}
                </button>
              )}
            </div>
          )}

          {timeframe === 'range' && (
            <div className="rate-controls-row">
              <Calendar size={14} color="var(--text-muted)" />
              <input
                type="date"
                className="input"
                style={{ width: 'auto', padding: '6px 10px' }}
                value={rangeFrom}
                onChange={(e) => setRangeFrom(e.target.value)}
              />
              <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>→</span>
              <input
                type="date"
                className="input"
                style={{ width: 'auto', padding: '6px 10px' }}
                value={rangeTo}
                onChange={(e) => setRangeTo(e.target.value)}
              />
            </div>
          )}
        </div>
      </div>

      {/* Single-Day Snapshot Card (when Day mode is selected) */}
      {timeframe === 'day' && daySnapshot?.entry && (
        <div className="day-snapshot-card">
          <div className="rate-toolbar" style={{ marginBottom: 10 }}>
            <div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.7rem', textTransform: 'uppercase', color: 'var(--primary)', fontWeight: 700 }}>
                {t('daySnapshotTitle')} · {daySnapshot.entry.date}
              </div>
              {!daySnapshot.isExact && (
                <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: 2 }}>
                  {t('daySnapshotNearest')} ({daySnapshot.target})
                </div>
              )}
            </div>
            {onEditRateRow && !daySnapshot.entry.isLiveFallback && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => onEditRateRow(daySnapshot.entry)}
              >
                <Pencil size={13} /> {t('editRateLabel')}
              </button>
            )}
          </div>
          <div className="rate-kpi-grid" style={{ marginBottom: 0 }}>
            <div className="rate-kpi-tile" style={{ background: 'var(--bg-elev-solid)' }}>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.66rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>{t('bcvUsd')}</span>
              <strong style={{ fontSize: '1.15rem', fontFamily: 'var(--font-display)' }}>Bs {daySnapshot.entry.bcvUsd.toFixed(2)}</strong>
            </div>
            <div className="rate-kpi-tile" style={{ background: 'var(--bg-elev-solid)' }}>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.66rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>{t('bcvEur')}</span>
              <strong style={{ fontSize: '1.15rem', fontFamily: 'var(--font-display)', color: 'var(--accent)' }}>Bs {daySnapshot.entry.bcvEur.toFixed(2)}</strong>
            </div>
            <div className="rate-kpi-tile" style={{ background: 'var(--bg-elev-solid)' }}>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.66rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>{t('binanceUsdt')}</span>
              <strong style={{ fontSize: '1.15rem', fontFamily: 'var(--font-display)', color: 'var(--primary)' }}>Bs {daySnapshot.entry.parallelUsd.toFixed(2)}</strong>
            </div>
            <div className="rate-kpi-tile" style={{ background: 'var(--bg-elev-solid)' }}>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.66rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>{t('gapLabel')}</span>
              <strong style={{ fontSize: '1.15rem', fontFamily: 'var(--font-display)', color: 'var(--warning)' }}>
                {daySnapshot.entry.gapPct >= 0 ? '+' : ''}{daySnapshot.entry.gapPct.toFixed(1)}% ({daySnapshot.entry.gapBs >= 0 ? '+' : ''}Bs {daySnapshot.entry.gapBs.toFixed(2)})
              </strong>
            </div>
          </div>
        </div>
      )}

      {/* Period Summary KPI Strip */}
      {kpis && (
        <div className="rate-kpi-grid">
          <div className="rate-kpi-tile">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.67rem', textTransform: 'uppercase', color: 'var(--text-muted)' }}>{t('bcvUsd')}</span>
              <span className="badge" style={{ fontSize: '0.65rem' }}>
                {kpis.bcvUsd.pct >= 0 ? '+' : ''}{kpis.bcvUsd.pct.toFixed(1)}%
              </span>
            </div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.22rem', fontWeight: 700, color: 'var(--text)', fontVariantNumeric: 'tabular-nums' }}>
              Bs {kpis.bcvUsd.latest.toFixed(2)}
            </div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.68rem', color: 'var(--text-muted)' }}>
              {t('periodHighLow')}: {kpis.bcvUsd.min.toFixed(1)}–{kpis.bcvUsd.max.toFixed(1)} · {t('periodAvg')}: {kpis.bcvUsd.avg.toFixed(1)}
            </div>
          </div>

          <div className="rate-kpi-tile">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.67rem', textTransform: 'uppercase', color: 'var(--text-muted)' }}>{t('bcvEur')}</span>
              <span className="badge" style={{ fontSize: '0.65rem' }}>
                {kpis.bcvEur.pct >= 0 ? '+' : ''}{kpis.bcvEur.pct.toFixed(1)}%
              </span>
            </div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.22rem', fontWeight: 700, color: 'var(--accent)', fontVariantNumeric: 'tabular-nums' }}>
              Bs {kpis.bcvEur.latest.toFixed(2)}
            </div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.68rem', color: 'var(--text-muted)' }}>
              {t('periodHighLow')}: {kpis.bcvEur.min.toFixed(1)}–{kpis.bcvEur.max.toFixed(1)} · {t('periodAvg')}: {kpis.bcvEur.avg.toFixed(1)}
            </div>
          </div>

          <div className="rate-kpi-tile">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.67rem', textTransform: 'uppercase', color: 'var(--text-muted)' }}>{t('binanceUsdt')}</span>
              <span className="badge badge-primary" style={{ fontSize: '0.65rem' }}>
                {kpis.parallelUsd.pct >= 0 ? '+' : ''}{kpis.parallelUsd.pct.toFixed(1)}%
              </span>
            </div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.22rem', fontWeight: 700, color: 'var(--primary)', fontVariantNumeric: 'tabular-nums' }}>
              Bs {kpis.parallelUsd.latest.toFixed(2)}
            </div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.68rem', color: 'var(--text-muted)' }}>
              {t('periodHighLow')}: {kpis.parallelUsd.min.toFixed(1)}–{kpis.parallelUsd.max.toFixed(1)} · {t('periodAvg')}: {kpis.parallelUsd.avg.toFixed(1)}
            </div>
          </div>

          <div className="rate-kpi-tile">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.67rem', textTransform: 'uppercase', color: 'var(--text-muted)' }}>{t('gapLabel')}</span>
              <span className="badge badge-warning" style={{ fontSize: '0.65rem' }}>
                {kpis.gap.latestBs >= 0 ? '+' : ''}Bs {kpis.gap.latestBs.toFixed(1)}
              </span>
            </div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.22rem', fontWeight: 700, color: 'var(--warning)', fontVariantNumeric: 'tabular-nums' }}>
              {kpis.gap.latestPct >= 0 ? '+' : ''}{kpis.gap.latestPct.toFixed(1)}%
            </div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.68rem', color: 'var(--text-muted)' }}>
              {t('periodAvg')}: {kpis.gap.avgPct.toFixed(1)}% · {t('periodHighLow')}: {kpis.gap.minPct.toFixed(1)}–{kpis.gap.maxPct.toFixed(1)}%
            </div>
          </div>
        </div>
      )}

      {/* Main Chart + Table Container */}
      <div className={layout === 'split' ? 'grid-2' : ''} style={{ display: layout === 'split' ? 'grid' : 'flex', flexDirection: 'column', gap: 18 }}>
        {/* CHART CARD */}
        {layout !== 'table' && (
          <div className="card">
            <div className="rate-toolbar" style={{ marginBottom: 12 }}>
              <div className="rate-controls-row">
                <div className="pill-group">
                  {[
                    { id: 'price', label: t('modePrice') },
                    { id: 'pct', label: t('modePctChange') },
                    { id: 'gap', label: t('modeGap') },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      className={`pill-btn ${chartMode === m.id ? 'active' : ''}`}
                      onClick={() => setChartMode(m.id)}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                {chartMode !== 'gap' && (
                  <div className="pill-group">
                    <button
                      type="button"
                      className={`pill-btn ${chartType === 'line' ? 'active' : ''}`}
                      onClick={() => setChartType('line')}
                    >
                      {t('chartTypeLine')}
                    </button>
                    <button
                      type="button"
                      className={`pill-btn ${chartType === 'area' ? 'active' : ''}`}
                      onClick={() => setChartType('area')}
                    >
                      {t('chartTypeArea')}
                    </button>
                  </div>
                )}

                {chartMode === 'price' && (
                  <div className="pill-group">
                    <button
                      type="button"
                      className={`pill-btn ${yScale === 'auto' ? 'active' : ''}`}
                      onClick={() => setYScale('auto')}
                    >
                      {t('scaleAuto')}
                    </button>
                    <button
                      type="button"
                      className={`pill-btn ${yScale === 'zero' ? 'active' : ''}`}
                      onClick={() => setYScale('zero')}
                    >
                      {t('scaleZero')}
                    </button>
                  </div>
                )}
              </div>

              {/* Series & Overlay Toggle Chips */}
              <div className="rate-controls-row">
                {chartMode !== 'gap' && (
                  <>
                    {[
                      { key: 'bcvUsd', label: t('bcvUsd'), color: SERIES_COLORS.bcvUsd },
                      { key: 'bcvEur', label: t('bcvEur'), color: SERIES_COLORS.bcvEur },
                      { key: 'parallelUsd', label: t('binanceUsdt'), color: SERIES_COLORS.parallelUsd },
                    ].map((s) => (
                      <button
                        key={s.key}
                        type="button"
                        className={`series-chip ${visibleSeries[s.key] ? 'active' : ''}`}
                        style={{ '--chip-color': s.color }}
                        onClick={() => setVisibleSeries((prev) => ({ ...prev, [s.key]: !prev[s.key] }))}
                      >
                        <span className="series-dot" style={{ background: s.color }} />
                        {s.label}
                      </button>
                    ))}
                  </>
                )}

                {chartMode === 'price' && (
                  <button
                    type="button"
                    className={`series-chip ${showMa7 ? 'active' : ''}`}
                    style={{ '--chip-color': SERIES_COLORS.ma7 }}
                    onClick={() => setShowMa7((v) => !v)}
                  >
                    {t('toggleMa7')}
                  </button>
                )}

                {chartMode !== 'pct' && (
                  <button
                    type="button"
                    className={`series-chip ${showAvgLine ? 'active' : ''}`}
                    style={{ '--chip-color': '#CA8C73' }}
                    onClick={() => setShowAvgLine((v) => !v)}
                  >
                    {t('toggleAvgLine')}
                  </button>
                )}

                {chartData.length > 7 && (
                  <button
                    type="button"
                    className={`series-chip ${showBrush ? 'active' : ''}`}
                    style={{ '--chip-color': '#DF4118' }}
                    onClick={() => setShowBrush((v) => !v)}
                  >
                    {t('toggleBrush')}
                  </button>
                )}
              </div>
            </div>

            {chartData.length === 0 ? (
              <div style={{ height: 280, display: 'grid', placeItems: 'center', color: 'var(--text-muted)', fontSize: '0.84rem', textAlign: 'center', padding: 16 }}>
                {t('noRatesInRange')}
              </div>
            ) : (
              <div style={{ width: '100%', height: layout === 'split' ? 310 : 350 }}>
                <ResponsiveContainer>
                  <ChartComponent data={chartData} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
                    <defs>
                      <linearGradient id="gradRateBin" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#DF4118" stopOpacity={0.32} />
                        <stop offset="100%" stopColor="#DF4118" stopOpacity={0.02} />
                      </linearGradient>
                      <linearGradient id="gradRateBcv" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#CA8C73" stopOpacity={0.28} />
                        <stop offset="100%" stopColor="#CA8C73" stopOpacity={0.02} />
                      </linearGradient>
                      <linearGradient id="gradRateEur" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#BCBABB" stopOpacity={0.22} />
                        <stop offset="100%" stopColor="#BCBABB" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="2 4" stroke="var(--border)" vertical={false} />
                    <XAxis dataKey="axisDate" stroke="var(--border)" tick={AXIS_TICK} minTickGap={18} />
                    <YAxis
                      stroke="var(--border)"
                      tick={AXIS_TICK}
                      domain={yDomain}
                      width={58}
                      tickFormatter={(v) => (chartMode === 'price' ? `${Number(v).toFixed(0)}` : `${Number(v).toFixed(1)}%`)}
                    />
                    <Tooltip content={<RateChartTooltip chartMode={chartMode} t={t} />} />
                    <Legend wrapperStyle={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem' }} />

                    {selectedDayAxisLabel && (
                      <ReferenceLine x={selectedDayAxisLabel} stroke="#DF4118" strokeDasharray="3 3" strokeWidth={1.5} />
                    )}

                    {avgLineValue !== null && (
                      <ReferenceLine
                        y={avgLineValue}
                        stroke="#E59F71"
                        strokeDasharray="4 4"
                        strokeWidth={1.3}
                      />
                    )}

                    {chartMode === 'gap' ? (
                      <Area
                        type="monotone"
                        dataKey="gapPct"
                        name={t('gapPctCol')}
                        stroke="#DF4118"
                        fill="url(#gradRateBin)"
                        strokeWidth={2.2}
                        dot={showDots ? { r: 2.8, fill: '#DF4118', strokeWidth: 0 } : false}
                        activeDot={{ r: 5, fill: '#DF4118', strokeWidth: 0 }}
                        isAnimationActive={showDots}
                      />
                    ) : chartType === 'area' ? (
                      <>
                        {visibleSeries.bcvUsd && (
                          <Area
                            type="monotone"
                            dataKey={chartMode === 'pct' ? 'bcvUsdPct' : 'bcvUsd'}
                            name={t('bcvUsd')}
                            stroke={SERIES_COLORS.bcvUsd}
                            fill="url(#gradRateBcv)"
                            strokeWidth={2}
                            dot={showDots ? { r: 2.5, fill: SERIES_COLORS.bcvUsd, strokeWidth: 0 } : false}
                            activeDot={{ r: 5, fill: SERIES_COLORS.bcvUsd, strokeWidth: 0 }}
                            isAnimationActive={showDots}
                          />
                        )}
                        {visibleSeries.bcvEur && (
                          <Area
                            type="monotone"
                            dataKey={chartMode === 'pct' ? 'bcvEurPct' : 'bcvEur'}
                            name={t('bcvEur')}
                            stroke={SERIES_COLORS.bcvEur}
                            fill="url(#gradRateEur)"
                            strokeWidth={1.8}
                            strokeDasharray="4 3"
                            dot={showDots ? { r: 2.2, fill: SERIES_COLORS.bcvEur, strokeWidth: 0 } : false}
                            activeDot={{ r: 5, fill: SERIES_COLORS.bcvEur, strokeWidth: 0 }}
                            isAnimationActive={showDots}
                          />
                        )}
                        {visibleSeries.parallelUsd && (
                          <Area
                            type="monotone"
                            dataKey={chartMode === 'pct' ? 'parallelUsdPct' : 'parallelUsd'}
                            name={t('binanceUsdt')}
                            stroke={SERIES_COLORS.parallelUsd}
                            fill="url(#gradRateBin)"
                            strokeWidth={2.2}
                            dot={showDots ? { r: 2.8, fill: SERIES_COLORS.parallelUsd, strokeWidth: 0 } : false}
                            activeDot={{ r: 5, fill: SERIES_COLORS.parallelUsd, strokeWidth: 0 }}
                            isAnimationActive={showDots}
                          />
                        )}
                        {chartMode === 'price' && showMa7 && (
                          <Area
                            type="monotone"
                            dataKey="ma7Binance"
                            name={`${t('toggleMa7')} (Binance)`}
                            stroke={SERIES_COLORS.ma7}
                            fill="transparent"
                            strokeWidth={1.5}
                            strokeDasharray="5 3"
                            dot={false}
                            isAnimationActive={false}
                          />
                        )}
                      </>
                    ) : (
                      <>
                        {visibleSeries.bcvUsd && (
                          <Line
                            type="monotone"
                            dataKey={chartMode === 'pct' ? 'bcvUsdPct' : 'bcvUsd'}
                            name={t('bcvUsd')}
                            stroke={SERIES_COLORS.bcvUsd}
                            strokeWidth={2}
                            dot={showDots ? { r: 2.5, fill: SERIES_COLORS.bcvUsd, strokeWidth: 0 } : false}
                            activeDot={{ r: 5, fill: SERIES_COLORS.bcvUsd, strokeWidth: 0 }}
                            isAnimationActive={showDots}
                          />
                        )}
                        {visibleSeries.bcvEur && (
                          <Line
                            type="monotone"
                            dataKey={chartMode === 'pct' ? 'bcvEurPct' : 'bcvEur'}
                            name={t('bcvEur')}
                            stroke={SERIES_COLORS.bcvEur}
                            strokeWidth={1.8}
                            strokeDasharray="4 3"
                            dot={showDots ? { r: 2.2, fill: SERIES_COLORS.bcvEur, strokeWidth: 0 } : false}
                            activeDot={{ r: 5, fill: SERIES_COLORS.bcvEur, strokeWidth: 0 }}
                            isAnimationActive={showDots}
                          />
                        )}
                        {visibleSeries.parallelUsd && (
                          <Line
                            type="monotone"
                            dataKey={chartMode === 'pct' ? 'parallelUsdPct' : 'parallelUsd'}
                            name={t('binanceUsdt')}
                            stroke={SERIES_COLORS.parallelUsd}
                            strokeWidth={2.2}
                            dot={showDots ? { r: 2.8, fill: SERIES_COLORS.parallelUsd, strokeWidth: 0 } : false}
                            activeDot={{ r: 5, fill: SERIES_COLORS.parallelUsd, strokeWidth: 0 }}
                            isAnimationActive={showDots}
                          />
                        )}
                        {chartMode === 'price' && showMa7 && (
                          <Line
                            type="monotone"
                            dataKey="ma7Binance"
                            name={`${t('toggleMa7')} (Binance)`}
                            stroke={SERIES_COLORS.ma7}
                            strokeWidth={1.5}
                            strokeDasharray="5 3"
                            dot={false}
                            isAnimationActive={false}
                          />
                        )}
                      </>
                    )}

                    {showBrush && chartData.length > 7 && (
                      <Brush
                        key={brushKey}
                        dataKey="axisDate"
                        height={24}
                        stroke="#DF4118"
                        fill="var(--bg-elev-solid)"
                        travellerWidth={8}
                        onChange={(range) => {
                          if (range && typeof range.startIndex === 'number' && typeof range.endIndex === 'number') {
                            setBrushIndices({ startIndex: range.startIndex, endIndex: range.endIndex });
                          }
                        }}
                      />
                    )}
                  </ChartComponent>
                </ResponsiveContainer>
              </div>
            )}

            {rateHistory.length === 0 && (
              <div style={{ marginTop: 8, fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                {t('noRateHistoryYet')}
              </div>
            )}
          </div>
        )}

        {/* TABLE CARD */}
        {layout !== 'chart' && (
          <div className="card">
            <div className="rate-toolbar" style={{ marginBottom: 12 }}>
              <h3 className="card-title">
                <ArrowLeftRight size={17} color="var(--accent)" /> {t('rateHistoryTitle')}
              </h3>

              <div className="rate-controls-row">
                <div style={{ position: 'relative' }}>
                  <Search size={13} color="var(--text-muted)" style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }} />
                  <input
                    type="text"
                    className="input"
                    style={{ width: 175, padding: '6px 10px 6px 28px', fontSize: '0.78rem' }}
                    placeholder={t('searchDatePlaceholder')}
                    value={searchDate}
                    onChange={(e) => {
                      setSearchDate(e.target.value);
                      setPage(1);
                    }}
                  />
                </div>

                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={handleExportCsv}
                  disabled={processedTableRows.length === 0}
                >
                  <Download size={13} /> {t('exportCsv')}
                </button>
              </div>
            </div>

            {/* Column Visibility Toggles */}
            <div className="rate-controls-row" style={{ marginBottom: 12 }}>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.68rem', color: 'var(--text-muted)', textTransform: 'uppercase', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <SlidersHorizontal size={12} /> {t('columnsLabel')}:
              </span>
              {[
                { key: 'bcvUsd', label: t('bcvUsd') },
                { key: 'bcvEur', label: t('bcvEur') },
                { key: 'parallelUsd', label: t('binanceUsdt') },
                { key: 'gapBs', label: t('gapBsCol') },
                { key: 'gapPct', label: t('gapPctCol') },
                { key: 'dailyDelta', label: t('dailyDeltaCol') },
              ].map((col) => (
                <button
                  key={col.key}
                  type="button"
                  className={`series-chip ${visibleCols[col.key] ? 'active' : ''}`}
                  onClick={() => setVisibleCols((prev) => ({ ...prev, [col.key]: !prev[col.key] }))}
                >
                  {col.label}
                </button>
              ))}
            </div>

            {processedTableRows.length === 0 ? (
              <div style={{ padding: 28, textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.84rem' }}>
                {t('noRatesInRange')}
              </div>
            ) : (
              <>
                <div className="table-wrap" style={{ maxHeight: 420, overflowY: 'auto' }}>
                  <table className="tx-table tx-compact table-sticky">
                    <thead>
                      <tr>
                        <th
                          scope="col"
                          className={`th-sortable ${sortCol === 'date' ? 'sorted' : ''}`}
                          onClick={() => handleSort('date')}
                        >
                          {t('date')} {sortCol === 'date' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                        </th>
                        {visibleCols.bcvUsd && (
                          <th
                            scope="col"
                            className={`num th-sortable ${sortCol === 'bcvUsd' ? 'sorted' : ''}`}
                            onClick={() => handleSort('bcvUsd')}
                          >
                            {t('bcvUsd')} {sortCol === 'bcvUsd' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                          </th>
                        )}
                        {visibleCols.bcvEur && (
                          <th
                            scope="col"
                            className={`num th-sortable ${sortCol === 'bcvEur' ? 'sorted' : ''}`}
                            onClick={() => handleSort('bcvEur')}
                          >
                            {t('bcvEur')} {sortCol === 'bcvEur' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                          </th>
                        )}
                        {visibleCols.parallelUsd && (
                          <th
                            scope="col"
                            className={`num th-sortable ${sortCol === 'parallelUsd' ? 'sorted' : ''}`}
                            onClick={() => handleSort('parallelUsd')}
                          >
                            {t('binanceUsdt')} {sortCol === 'parallelUsd' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                          </th>
                        )}
                        {visibleCols.gapBs && (
                          <th
                            scope="col"
                            className={`num th-sortable ${sortCol === 'gapBs' ? 'sorted' : ''}`}
                            onClick={() => handleSort('gapBs')}
                          >
                            {t('gapBsCol')} {sortCol === 'gapBs' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                          </th>
                        )}
                        {visibleCols.gapPct && (
                          <th
                            scope="col"
                            className={`num th-sortable ${sortCol === 'gapPct' ? 'sorted' : ''}`}
                            onClick={() => handleSort('gapPct')}
                          >
                            {t('gapPctCol')} {sortCol === 'gapPct' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                          </th>
                        )}
                        {visibleCols.dailyDelta && (
                          <th
                            scope="col"
                            className={`num th-sortable ${sortCol === 'binanceDailyPct' ? 'sorted' : ''}`}
                            onClick={() => handleSort('binanceDailyPct')}
                          >
                            {t('dailyDeltaCol')} {sortCol === 'binanceDailyPct' ? (sortDir === 'asc' ? '↑' : '↓') : ''}
                          </th>
                        )}
                        <th scope="col" className="num" style={{ width: 82 }} aria-label={t('actions')}>
                          {t('actions')}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedRows.map((row, idx) => (
                        <tr key={`${row.date}-${idx}`}>
                          <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.78rem', whiteSpace: 'nowrap' }}>
                            {row.date}
                          </td>
                          {visibleCols.bcvUsd && (
                            <td className="num">Bs {row.bcvUsd.toFixed(2)}</td>
                          )}
                          {visibleCols.bcvEur && (
                            <td className="num" style={{ color: 'var(--accent)' }}>
                              Bs {row.bcvEur.toFixed(2)}
                            </td>
                          )}
                          {visibleCols.parallelUsd && (
                            <td className="num" style={{ fontWeight: 700, color: 'var(--primary)' }}>
                              Bs {row.parallelUsd.toFixed(2)}
                            </td>
                          )}
                          {visibleCols.gapBs && (
                            <td className="num" style={{ color: 'var(--text-muted)' }}>
                              {row.gapBs >= 0 ? '+' : ''}Bs {row.gapBs.toFixed(2)}
                            </td>
                          )}
                          {visibleCols.gapPct && (
                            <td className="num">
                              <span className="badge badge-warning">
                                {row.gapPct >= 0 ? '+' : ''}{row.gapPct.toFixed(1)}%
                              </span>
                            </td>
                          )}
                          {visibleCols.dailyDelta && (
                            <td className="num" style={{ color: row.binanceDailyPct === null ? 'var(--text-muted)' : row.binanceDailyPct >= 0 ? 'var(--primary)' : 'var(--accent)' }}>
                              {row.binanceDailyPct === null
                                ? '—'
                                : `${row.binanceDailyPct >= 0 ? '+' : ''}${row.binanceDailyPct.toFixed(2)}%`}
                            </td>
                          )}
                          <td className="num" style={{ whiteSpace: 'nowrap' }}>
                            {!row.isLiveFallback && (
                              <div style={{ display: 'inline-flex', gap: 4 }}>
                                {onEditRateRow && (
                                  <button
                                    type="button"
                                    className="btn btn-sm btn-icon"
                                    onClick={() => onEditRateRow(row)}
                                    title={t('editRateLabel')}
                                  >
                                    <Pencil size={12} />
                                  </button>
                                )}
                                {onDeleteRate && (
                                  <button
                                    type="button"
                                    className="btn btn-sm btn-icon btn-danger"
                                    onClick={() => onDeleteRate(row.date)}
                                    title={t('deleteLabel')}
                                  >
                                    <Trash2 size={12} />
                                  </button>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    {tableAverages && (
                      <tfoot>
                        <tr>
                          <td style={{ fontFamily: 'var(--font-mono)', fontSize: '0.73rem', textTransform: 'uppercase' }}>
                            {t('tableAvgFooter')} ({processedTableRows.length})
                          </td>
                          {visibleCols.bcvUsd && <td className="num">Bs {tableAverages.bcvUsd.toFixed(2)}</td>}
                          {visibleCols.bcvEur && <td className="num" style={{ color: 'var(--accent)' }}>Bs {tableAverages.bcvEur.toFixed(2)}</td>}
                          {visibleCols.parallelUsd && <td className="num" style={{ color: 'var(--primary)' }}>Bs {tableAverages.parallelUsd.toFixed(2)}</td>}
                          {visibleCols.gapBs && <td className="num">{tableAverages.gapBs >= 0 ? '+' : ''}Bs {tableAverages.gapBs.toFixed(2)}</td>}
                          {visibleCols.gapPct && <td className="num" style={{ color: 'var(--warning)' }}>{tableAverages.gapPct >= 0 ? '+' : ''}{tableAverages.gapPct.toFixed(1)}%</td>}
                          {visibleCols.dailyDelta && <td className="num">—</td>}
                          <td className="num"></td>
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>

                {/* Pagination Bar */}
                {processedTableRows.length > 25 && (
                  <div className="pagination-bar">
                    <span>
                      {t('showingRows')} {paginatedRows.length} / {processedTableRows.length}
                    </span>
                    <div className="pagination-controls">
                      <label style={{ fontSize: '0.75rem' }}>{t('rowsPerPage')}:</label>
                      <select
                        className="select"
                        style={{ width: 'auto', padding: '4px 8px', fontSize: '0.76rem' }}
                        value={pageSize}
                        onChange={(e) => {
                          const v = e.target.value === 'all' ? 'all' : Number(e.target.value);
                          setPageSize(v);
                          setPage(1);
                        }}
                      >
                        <option value={25}>25</option>
                        <option value={50}>50</option>
                        <option value={100}>100</option>
                        <option value="all">{t('allRows')}</option>
                      </select>
                      {pageSize !== 'all' && totalPages > 1 && (
                        <>
                          <button
                            type="button"
                            className="btn btn-sm"
                            disabled={safePage <= 1}
                            onClick={() => setPage((p) => Math.max(1, p - 1))}
                          >
                            {t('prevPage')}
                          </button>
                          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.74rem' }}>
                            {safePage} / {totalPages}
                          </span>
                          <button
                            type="button"
                            className="btn btn-sm"
                            disabled={safePage >= totalPages}
                            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                          >
                            {t('nextPage')}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
