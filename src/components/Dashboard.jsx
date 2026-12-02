import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  Wallet,
  TrendingDown,
  Plane,
  ArrowLeftRight,
  Coins,
  PieChart as PieIcon,
  BarChart3,
  Users,
} from 'lucide-react';
import {
  computeExpenseValues,
  convertFromUsd,
  convertToUsd,
  formatMoney,
  getAssetMeta,
} from '../utils/currency';
import {
  filterByPeriod,
  getIsoWeekKey,
  getPeriodDisplayLabel,
} from '../utils/periodFilter';
import PeriodPicker from './PeriodPicker';

const CHART_COLORS = [
  '#DF4118',
  '#CA8C73',
  '#E59F71',
  '#9E7663',
  '#7D695E',
  '#BCBABB',
  '#F0643B',
  '#64554D',
  '#533725',
];

const TOOLTIP_STYLE = {
  background: 'var(--bg-elev-solid)',
  border: '1px solid var(--border-strong)',
  borderRadius: 6,
  fontFamily: 'var(--font-mono)',
  fontSize: '0.76rem',
  color: 'var(--text)',
};

const AXIS_TICK = {
  fill: 'var(--text-muted)',
  fontFamily: 'var(--font-mono)',
  fontSize: 11,
};

const GRID_STROKE = 'var(--border)';

export default function Dashboard({ state, displayCurrency, t, onNavigate }) {
  const { expenses, accounts, trips, rateHistory, liveRates, budgets } = state;
  const [scopeFilter, setScopeFilter] = useState('ALL'); // 'ALL' | 'HOME' | tripId
  const [period, setPeriod] = useState({ mode: 'all', value: '', from: '', to: '' });

  const scopedExpenses = useMemo(() => {
    if (scopeFilter === 'ALL') return expenses;
    if (scopeFilter === 'HOME') return expenses.filter((e) => !e.tripId);
    return expenses.filter((e) => e.tripId === scopeFilter);
  }, [expenses, scopeFilter]);

  const periodExpenses = useMemo(
    () => filterByPeriod(scopedExpenses, period),
    [scopedExpenses, period]
  );

  const periodLabel = getPeriodDisplayLabel(period, t);
  const toDisp = (usd) => convertFromUsd(usd, displayCurrency, liveRates);

  // 1. Net Worth (Fiat vs Crypto)
  const portfolio = useMemo(() => {
    let fiatUsd = 0;
    let cryptoUsd = 0;
    const byAsset = {};

    accounts.forEach((acc) => {
      const usd = convertToUsd(acc.balance, acc.currency, liveRates, 'parallel');
      const meta = getAssetMeta(acc.currency);
      const isCrypto = acc.type === 'crypto' || meta.kind === 'crypto';
      if (isCrypto) cryptoUsd += usd;
      else fiatUsd += usd;

      const key = `${acc.currency} (${isCrypto ? 'Crypto' : 'Fiat'})`;
      byAsset[key] = (byAsset[key] || 0) + usd;
    });

    const allocationData = Object.entries(byAsset)
      .filter(([, v]) => v > 0.01)
      .map(([name, usd]) => ({
        name,
        value: Number(toDisp(usd).toFixed(2)),
      }))
      .sort((a, b) => b.value - a.value);

    return {
      totalUsd: fiatUsd + cryptoUsd,
      fiatUsd,
      cryptoUsd,
      allocationData,
    };
  }, [accounts, liveRates, displayCurrency]);

  // 2. Period spend, income, cash flow, brecha impact, adaptive trends, categories, people
  const analytics = useMemo(() => {
    let periodOfficialUsd = 0;
    let periodRealUsd = 0;
    let periodIncomeUsd = 0;
    const byBucket = {};
    const byCategory = {};
    const byPerson = {};
    const brechaByBucket = {};

    const getBucketKey = (dateStr) => {
      if (!dateStr) return 'Unknown';
      if (period.mode === 'week' || period.mode === 'month') return dateStr.slice(5); // MM-DD
      if (period.mode === 'weeks') return getIsoWeekKey(dateStr) || dateStr.slice(0, 7);
      return dateStr.slice(0, 7); // YYYY-MM
    };

    periodExpenses.forEach((e) => {
      const calc = computeExpenseValues(e, rateHistory, liveRates);
      const bucket = getBucketKey(e.date);
      const isIncome = e.type === 'income';

      if (!byBucket[bucket]) byBucket[bucket] = { month: bucket, officialUsd: 0, realUsd: 0, incomeUsd: 0 };

      if (isIncome) {
        byBucket[bucket].incomeUsd += calc.officialUsd;
        periodIncomeUsd += calc.officialUsd;
        return;
      }

      byBucket[bucket].officialUsd += calc.officialUsd;
      byBucket[bucket].realUsd += calc.realUsd;
      periodOfficialUsd += calc.officialUsd;
      periodRealUsd += calc.realUsd;

      if (e.currency === 'VES') {
        if (!brechaByBucket[bucket]) brechaByBucket[bucket] = { month: bucket, bcvUsd: 0, parallelUsd: 0 };
        brechaByBucket[bucket].bcvUsd += calc.officialUsd;
        brechaByBucket[bucket].parallelUsd += calc.realUsd;
      }

      const cat = e.category || 'Other';
      byCategory[cat] = (byCategory[cat] || 0) + calc.officialUsd;

      const person = e.person || 'Home / General';
      byPerson[person] = (byPerson[person] || 0) + calc.officialUsd;
    });

    const monthlyTrend = Object.values(byBucket)
      .sort((a, b) => a.month.localeCompare(b.month))
      .map((row) => ({
        month: row.month,
        income: Number(toDisp(row.incomeUsd).toFixed(2)),
        official: Number(toDisp(row.officialUsd).toFixed(2)),
        real: Number(toDisp(row.realUsd).toFixed(2)),
      }));

    const brechaSeries = Object.values(brechaByBucket)
      .sort((a, b) => a.month.localeCompare(b.month))
      .map((row) => ({
        month: row.month,
        bcv: Number(toDisp(row.bcvUsd).toFixed(2)),
        parallel: Number(toDisp(row.parallelUsd).toFixed(2)),
      }));

    const categoryData = Object.entries(byCategory)
      .map(([name, usd]) => ({ name, value: Number(toDisp(usd).toFixed(2)) }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 9);

    const personData = Object.entries(byPerson)
      .map(([name, usd]) => ({ name, value: Number(toDisp(usd).toFixed(2)) }))
      .sort((a, b) => b.value - a.value);

    // Budget multiplier for selected period (Quarter = 3x, Year = 12x, Week = 0.25x, etc.)
    const budgetMultiplier =
      period.mode === 'quarter'
        ? 3
        : period.mode === 'year'
        ? 12
        : period.mode === 'week'
        ? 0.25
        : period.mode === 'weeks'
        ? (Number(period.value) || 4) / 4
        : 1;

    const budgetVsActual = budgets.map((b) => ({
      category: b.category,
      budget: Number(toDisp(b.limitUsd * budgetMultiplier).toFixed(2)),
      actual: Number(toDisp(byCategory[b.category] || 0).toFixed(2)),
    }));

    return {
      monthOfficialUsd: periodOfficialUsd,
      monthRealUsd: periodRealUsd,
      monthIncomeUsd: periodIncomeUsd,
      monthNetUsd: periodIncomeUsd - periodOfficialUsd,
      monthBrechaUsd: periodOfficialUsd - periodRealUsd,
      monthlyTrend,
      brechaSeries,
      categoryData,
      personData,
      budgetVsActual,
    };
  }, [periodExpenses, period, rateHistory, liveRates, budgets, displayCurrency]);

  const gapPct =
    liveRates.bcvUsd > 0
      ? (((liveRates.parallelUsd - liveRates.bcvUsd) / liveRates.bcvUsd) * 100).toFixed(1)
      : '0.0';

  const rateChartData = useMemo(() => {
    return [...rateHistory]
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((r) => ({
        date: r.date.slice(5),
        bcvUsd: Number(r.bcvUsd),
        bcvEur: Number(r.bcvEur),
        parallelUsd: Number(r.parallelUsd),
      }));
  }, [rateHistory]);

  const showRateDots = rateChartData.length <= 40;
  const rotateBudgetLabels = analytics.budgetVsActual.length > 5;

  return (
    <div>
      {/* Scope & Period Filter Bar */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          marginBottom: 18,
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <select
              className="select"
              style={{ width: 'auto', minWidth: 180 }}
              value={scopeFilter}
              onChange={(e) => setScopeFilter(e.target.value)}
            >
              <option value="ALL">{t('allScopes')}</option>
              <option value="HOME">{t('homeOnly')}</option>
              {trips.map((tr) => (
                <option key={tr.id} value={tr.id}>
                  {tr.emoji || '✈️'} {tr.name} ({tr.currency})
                </option>
              ))}
            </select>
            <span className="badge badge-primary">
              {periodLabel} · {periodExpenses.length} {t('navExpenses').toLowerCase()}
            </span>
          </div>

          {/* Live Crypto & FX Mini Ticker */}
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <span className="badge">BTC ${Number(liveRates.cryptoUsd?.BTC || 0).toLocaleString()}</span>
            <span className="badge">ETH ${Number(liveRates.cryptoUsd?.ETH || 0).toLocaleString()}</span>
            <span className="badge badge-primary">XRP ${Number(liveRates.cryptoUsd?.XRP || 0).toFixed(2)}</span>
            <span className="badge">1 USD = {Number(liveRates.fiatPerUsd?.EUR || 0.92).toFixed(3)} EUR</span>
            <span className="badge">1 USD = {Number(liveRates.fiatPerUsd?.BRL || 5.85).toFixed(2)} BRL</span>
          </div>
        </div>

        <PeriodPicker items={scopedExpenses} period={period} onChange={setPeriod} t={t} />
      </div>

      {/* KPI Row */}
      <div className="kpi-grid">
        <div className="kpi-card" onClick={() => onNavigate('wallets')} style={{ cursor: 'pointer' }}>
          <div className="kpi-label">
            <span>{t('netWorth')}</span>
            <Wallet size={16} color="var(--primary)" />
          </div>
          <div className="kpi-value">{formatMoney(toDisp(portfolio.totalUsd), displayCurrency)}</div>
          <div className="kpi-sub">
            <span className="badge">{t('fiatTotal')}: {formatMoney(toDisp(portfolio.fiatUsd), displayCurrency, true)}</span>
            <span className="badge badge-primary">{t('cryptoTotal')}: {formatMoney(toDisp(portfolio.cryptoUsd), displayCurrency, true)}</span>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">
            <span>{t('periodSpend')} ({periodLabel})</span>
            <TrendingDown size={16} color="var(--accent)" />
          </div>
          <div className="kpi-value">{formatMoney(toDisp(analytics.monthOfficialUsd), displayCurrency)}</div>
          <div className="kpi-sub">
            {analytics.monthIncomeUsd > 0 && (
              <span className="badge badge-success">
                {t('typeIncome')}: +{formatMoney(toDisp(analytics.monthIncomeUsd), displayCurrency, true)}
              </span>
            )}
            <span>{t('realParallelCost')}: <strong>{formatMoney(toDisp(analytics.monthRealUsd), displayCurrency)}</strong></span>
          </div>
        </div>

        <div className="kpi-card" onClick={() => onNavigate('rates')} style={{ cursor: 'pointer' }}>
          <div className="kpi-label">
            <span>{t('vzlaRates')}</span>
            <ArrowLeftRight size={16} color="var(--warning)" />
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
              gap: 6,
              marginTop: 2,
            }}
          >
            <div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.62rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                BCV USD
              </div>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.05rem', fontWeight: 700, color: 'var(--text)', fontVariantNumeric: 'tabular-nums' }}>
                {liveRates.bcvUsd.toFixed(2)}
              </div>
            </div>
            <div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.62rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                BCV EUR
              </div>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.05rem', fontWeight: 700, color: 'var(--accent)', fontVariantNumeric: 'tabular-nums' }}>
                {liveRates.bcvEur.toFixed(2)}
              </div>
            </div>
            <div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.62rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                USDT / Par
              </div>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.05rem', fontWeight: 700, color: 'var(--primary)', fontVariantNumeric: 'tabular-nums' }}>
                {liveRates.parallelUsd.toFixed(2)}
              </div>
            </div>
          </div>
          <div className="kpi-sub">
            <span className="badge badge-warning">{t('gapLabel')}: +{gapPct}%</span>
            {analytics.monthBrechaUsd > 0.01 && (
              <span className="badge badge-success">
                {t('brechaSavings')}: {formatMoney(toDisp(analytics.monthBrechaUsd), displayCurrency)}
              </span>
            )}
          </div>
        </div>

        <div className="kpi-card" onClick={() => onNavigate('trips')} style={{ cursor: 'pointer' }}>
          <div className="kpi-label">
            <span>{t('activeTrips')}</span>
            <Plane size={16} color="var(--success)" />
          </div>
          <div className="kpi-value">{trips.length}</div>
          <div className="kpi-sub">
            {trips.length > 0
              ? trips.slice(0, 2).map((tr) => (
                  <span key={tr.id} className="badge badge-success">
                    {tr.emoji || '✈️'} {tr.name} ({tr.currency})
                  </span>
                ))
              : <span>{t('noTripsYet')}</span>}
          </div>
        </div>
      </div>

      {/* Row 1: Monthly Trend & Budget vs Actual */}
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <h3 className="card-title"><BarChart3 size={17} color="var(--primary)" /> {t('chartMonthlyTrend')}</h3>
            <span className="badge">{displayCurrency}</span>
          </div>
          <div style={{ width: '100%', height: 265 }}>
            <ResponsiveContainer>
              <AreaChart data={analytics.monthlyTrend}>
                <defs>
                  <linearGradient id="gradOfficial" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#DF4118" stopOpacity={0.34} />
                    <stop offset="100%" stopColor="#DF4118" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="gradReal" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#CA8C73" stopOpacity={0.3} />
                    <stop offset="100%" stopColor="#CA8C73" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="2 4" stroke={GRID_STROKE} vertical={false} />
                <XAxis dataKey="month" stroke={GRID_STROKE} tick={AXIS_TICK} />
                <YAxis stroke={GRID_STROKE} tick={AXIS_TICK} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem' }} />
                <Area type="monotone" dataKey="income" name={t('typeIncome')} stroke="#E59F71" fill="url(#gradReal)" strokeWidth={1.8} strokeDasharray="4 3" dot={{ r: 2.5, fill: '#E59F71', strokeWidth: 0 }} />
                <Area type="monotone" dataKey="official" name={t('officialEquiv')} stroke="#DF4118" fill="url(#gradOfficial)" strokeWidth={1.8} dot={{ r: 2.5, fill: '#DF4118', strokeWidth: 0 }} activeDot={{ r: 5, fill: '#DF4118', stroke: '#070606', strokeWidth: 2 }} />
                <Area type="monotone" dataKey="real" name={t('realEquiv')} stroke="#CA8C73" fill="url(#gradReal)" strokeWidth={1.8} dot={{ r: 2.5, fill: '#CA8C73', strokeWidth: 0 }} activeDot={{ r: 5, fill: '#CA8C73', stroke: '#070606', strokeWidth: 2 }} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h3 className="card-title"><BarChart3 size={17} color="var(--accent)" /> {t('chartBudgetVsActual')} ({periodLabel})</h3>
          </div>
          <div style={{ width: '100%', height: 265 }}>
            <ResponsiveContainer>
              <BarChart data={analytics.budgetVsActual}>
                <CartesianGrid strokeDasharray="2 4" stroke={GRID_STROKE} vertical={false} />
                <XAxis
                  dataKey="category"
                  stroke={GRID_STROKE}
                  tick={rotateBudgetLabels ? { ...AXIS_TICK, fontSize: 10 } : AXIS_TICK}
                  interval={rotateBudgetLabels ? 0 : 'preserveEnd'}
                  angle={rotateBudgetLabels ? -25 : 0}
                  textAnchor={rotateBudgetLabels ? 'end' : 'middle'}
                  height={rotateBudgetLabels ? 56 : 30}
                />
                <YAxis stroke={GRID_STROKE} tick={AXIS_TICK} />
                <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: 'rgba(202, 140, 115, 0.06)' }} />
                <Legend wrapperStyle={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem' }} />
                <Bar dataKey="budget" name={t('budgetLabel')} fill="rgba(100, 85, 77, 0.65)" stroke="rgba(188, 186, 187, 0.25)" strokeWidth={1} radius={[4, 4, 0, 0]} />
                <Bar dataKey="actual" name={t('actualLabel')} fill="#DF4118" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Row 2: Category Donut & Person Horizontal Bar */}
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <h3 className="card-title"><PieIcon size={17} color="var(--primary)" /> {t('chartByCategory')}</h3>
          </div>
          <div style={{ width: '100%', height: 265 }}>
            <ResponsiveContainer>
              <PieChart>
                <Pie
                  data={analytics.categoryData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={62}
                  outerRadius={94}
                  paddingAngle={2.5}
                  stroke="#070606"
                  strokeWidth={1.5}
                >
                  {analytics.categoryData.map((_, i) => (
                    <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(v) => formatMoney(v, displayCurrency)} contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h3 className="card-title"><Users size={17} color="var(--accent)" /> {t('chartByPerson')}</h3>
          </div>
          <div style={{ width: '100%', height: 265 }}>
            <ResponsiveContainer>
              <BarChart data={analytics.personData} layout="vertical" margin={{ left: 20 }}>
                <CartesianGrid strokeDasharray="2 4" stroke={GRID_STROKE} horizontal={false} />
                <XAxis type="number" stroke={GRID_STROKE} tick={AXIS_TICK} />
                <YAxis type="category" dataKey="name" stroke={GRID_STROKE} tick={AXIS_TICK} width={100} />
                <Tooltip formatter={(v) => formatMoney(v, displayCurrency)} contentStyle={TOOLTIP_STYLE} cursor={{ fill: 'rgba(202, 140, 115, 0.06)' }} />
                <Bar dataKey="value" name={displayCurrency} fill="#CA8C73" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Row 3: Net Worth Allocation & Venezuela Brecha + Rate History */}
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <h3 className="card-title"><Coins size={17} color="var(--accent)" /> {t('chartNetWorth')}</h3>
          </div>
          <div style={{ width: '100%', height: 265 }}>
            {portfolio.allocationData.length > 0 ? (
              <ResponsiveContainer>
                <PieChart>
                  <Pie
                    data={portfolio.allocationData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={92}
                    paddingAngle={2.5}
                    stroke="#070606"
                    strokeWidth={1.5}
                  >
                    {portfolio.allocationData.map((_, i) => (
                      <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v) => formatMoney(v, displayCurrency)} contentStyle={TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem' }} />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div style={{ height: '100%', display: 'grid', placeItems: 'center', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', fontSize: '0.78rem' }}>
                Add bank or crypto wallets (USDT, BTC, ETH, XRP) in Wallets tab.
              </div>
            )}
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <h3 className="card-title"><ArrowLeftRight size={17} color="var(--primary)" /> {t('chartBrechaImpact')}</h3>
          </div>
          <div style={{ width: '100%', height: 265 }}>
            {analytics.brechaSeries.length > 0 ? (
              <ResponsiveContainer>
                <BarChart data={analytics.brechaSeries}>
                  <CartesianGrid strokeDasharray="2 4" stroke={GRID_STROKE} vertical={false} />
                  <XAxis dataKey="month" stroke={GRID_STROKE} tick={AXIS_TICK} />
                  <YAxis stroke={GRID_STROKE} tick={AXIS_TICK} />
                  <Tooltip formatter={(v) => formatMoney(v, displayCurrency)} contentStyle={TOOLTIP_STYLE} cursor={{ fill: 'rgba(202, 140, 115, 0.06)' }} />
                  <Legend wrapperStyle={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem' }} />
                  <Bar dataKey="bcv" name={t('bcvCostLabel')} fill="#DF4118" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="parallel" name={t('parallelCostLabel')} fill="#CA8C73" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <ResponsiveContainer>
                <LineChart data={rateChartData}>
                  <CartesianGrid strokeDasharray="2 4" stroke={GRID_STROKE} vertical={false} />
                  <XAxis dataKey="date" stroke={GRID_STROKE} tick={AXIS_TICK} />
                  <YAxis stroke={GRID_STROKE} tick={AXIS_TICK} />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem' }} />
                  <Line type="monotone" dataKey="bcvUsd" name="BCV USD" stroke="#CA8C73" strokeWidth={1.8} dot={showRateDots ? { r: 2.5, fill: '#CA8C73', strokeWidth: 0 } : false} activeDot={{ r: 4, fill: '#CA8C73', strokeWidth: 0 }} isAnimationActive={showRateDots} />
                  <Line type="monotone" dataKey="bcvEur" name="BCV EUR" stroke="#BCBABB" strokeWidth={1.5} strokeDasharray="3 3" dot={false} isAnimationActive={showRateDots} />
                  <Line type="monotone" dataKey="parallelUsd" name="Parallel / USDT" stroke="#DF4118" strokeWidth={2} dot={showRateDots ? { r: 3, fill: '#DF4118', strokeWidth: 0 } : false} activeDot={{ r: 4, fill: '#DF4118', strokeWidth: 0 }} isAnimationActive={showRateDots} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Rate History full-width when Brecha chart is also shown */}
      {rateChartData.length > 1 && analytics.brechaSeries.length > 0 && (
        <div className="card">
          <div className="card-header">
            <h3 className="card-title"><ArrowLeftRight size={17} color="var(--primary)" /> {t('chartRateHistory')}</h3>
          </div>
          <div style={{ width: '100%', height: 225 }}>
            <ResponsiveContainer>
              <LineChart data={rateChartData}>
                <CartesianGrid strokeDasharray="2 4" stroke={GRID_STROKE} vertical={false} />
                <XAxis dataKey="date" stroke={GRID_STROKE} tick={AXIS_TICK} />
                <YAxis stroke={GRID_STROKE} tick={AXIS_TICK} />
                <Tooltip contentStyle={TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontFamily: 'var(--font-mono)', fontSize: '0.72rem' }} />
                <Line type="monotone" dataKey="bcvUsd" name="BCV USD" stroke="#CA8C73" strokeWidth={1.8} dot={showRateDots ? { r: 2.5, fill: '#CA8C73', strokeWidth: 0 } : false} activeDot={{ r: 4, fill: '#CA8C73', strokeWidth: 0 }} isAnimationActive={showRateDots} />
                <Line type="monotone" dataKey="bcvEur" name="BCV EUR" stroke="#BCBABB" strokeWidth={1.5} strokeDasharray="3 3" dot={false} isAnimationActive={showRateDots} />
                <Line type="monotone" dataKey="parallelUsd" name="Parallel / USDT" stroke="#DF4118" strokeWidth={2} dot={showRateDots ? { r: 3, fill: '#DF4118', strokeWidth: 0 } : false} activeDot={{ r: 4, fill: '#DF4118', strokeWidth: 0 }} isAnimationActive={showRateDots} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  );
}
