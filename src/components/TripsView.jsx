import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { Plane, Plus, Trash2, Calendar, TrendingUp } from 'lucide-react';
import {
  FIAT_CURRENCIES,
  computeExpenseValues,
  convertFromUsd,
  convertToUsd,
  convertUsdToAsset,
  formatMoney,
  getLocalTodayISO,
} from '../utils/currency';

export default function TripsView({
  state,
  displayCurrency,
  t,
  onSaveTrip,
  onDeleteTrip,
  onAddTripExpense,
}) {
  const { trips, expenses, rateHistory, liveRates } = state;
  const [showForm, setShowForm] = useState(false);
  const [selectedTripId, setSelectedTripId] = useState(trips[0]?.id || '');

  const [form, setForm] = useState({
    name: '',
    emoji: '🇪🇸',
    destination: '',
    startDate: getLocalTodayISO(),
    endDate: getLocalTodayISO(),
    currency: 'EUR',
    budget: '',
  });

  const activeTrip = trips.find((tr) => tr.id === selectedTripId) || trips[0] || null;
  const toDisp = (usd) => convertFromUsd(usd, displayCurrency, liveRates);

  function handleCreateTrip(e) {
    e.preventDefault();
    if (!form.name.trim()) return;
    const newTrip = {
      id: `trip-${Date.now()}`,
      name: form.name.trim(),
      emoji: form.emoji || '✈️',
      destination: form.destination.trim(),
      startDate: form.startDate,
      endDate: form.endDate,
      currency: form.currency,
      budget: Number(form.budget) || 0,
    };
    onSaveTrip(newTrip);
    setSelectedTripId(newTrip.id);
    setShowForm(false);
    setForm({
      name: '',
      emoji: '✈️',
      destination: '',
      startDate: getLocalTodayISO(),
      endDate: getLocalTodayISO(),
      currency: 'EUR',
      budget: '',
    });
  }

  const tripStats = useMemo(() => {
    if (!activeTrip) return null;
    const tripExps = expenses
      .filter((e) => e.tripId === activeTrip.id && e.type !== 'income')
      .sort((a, b) => (a.date || '').localeCompare(b.date || ''));

    let totalUsd = 0;
    const byDay = {};
    const byCat = {};

    tripExps.forEach((e) => {
      const calc = computeExpenseValues(e, rateHistory, liveRates);
      totalUsd += calc.officialUsd;
      const d = e.date.slice(5);
      byDay[d] = (byDay[d] || 0) + calc.officialUsd;
      byCat[e.category] = (byCat[e.category] || 0) + calc.officialUsd;
    });

    const budgetUsd = convertToUsd(activeTrip.budget || 0, activeTrip.currency, liveRates);
    const pct = budgetUsd > 0 ? (totalUsd / budgetUsd) * 100 : 0;

    // Convert totalUsd into tripCurrency for native trip readout (handles VES, EUR, GBP, etc.)
    const totalInTripCur = convertUsdToAsset(totalUsd, activeTrip.currency, liveRates, 'bcv');
    const daysCount = Math.max(1, Object.keys(byDay).length);
    const dailyAvgUsd = totalUsd / daysCount;

    const dailyData = Object.entries(byDay).map(([day, usd]) => ({
      day,
      amount: Number(toDisp(usd).toFixed(2)),
    }));

    const catList = Object.entries(byCat)
      .map(([cat, usd]) => ({ cat, usd }))
      .sort((a, b) => b.usd - a.usd);

    return {
      tripExps,
      totalUsd,
      totalInTripCur,
      budgetUsd,
      remainingUsd: budgetUsd - totalUsd,
      pct,
      dailyAvgUsd,
      dailyData,
      catList,
    };
  }, [activeTrip, expenses, rateHistory, liveRates, displayCurrency]);

  return (
    <div>
      <div className="card-header" style={{ marginBottom: 16 }}>
        <h2 className="card-title" style={{ fontSize: '1.15rem' }}>
          <Plane size={20} color="var(--primary)" /> {t('tripsTitle')}
        </h2>
        <button className="btn btn-primary" onClick={() => setShowForm((s) => !s)}>
          <Plus size={15} /> {t('newTrip')}
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleCreateTrip} className="card" style={{ marginBottom: 16 }}>
          <div className="form-grid">
            <div className="field">
              <label>{t('tripName')}</label>
              <input
                className="input"
                placeholder="e.g. Spain 2026"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />
            </div>
            <div className="field">
              <label>{t('destination')}</label>
              <input
                className="input"
                placeholder="e.g. Madrid & Barcelona"
                value={form.destination}
                onChange={(e) => setForm({ ...form, destination: e.target.value })}
              />
            </div>
            <div className="field">
              <label>{t('tripCurrency')}</label>
              <select
                className="select"
                value={form.currency}
                onChange={(e) => setForm({ ...form, currency: e.target.value })}
              >
                {FIAT_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.flag} {c.code} — {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>{t('tripBudget')} ({form.currency})</label>
              <input
                type="number"
                step="any"
                className="input"
                placeholder="2200"
                value={form.budget}
                onChange={(e) => setForm({ ...form, budget: e.target.value })}
                required
              />
            </div>
            <div className="field">
              <label>{t('startDate')}</label>
              <input type="date" className="input" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} />
            </div>
            <div className="field">
              <label>{t('endDate')}</label>
              <input type="date" className="input" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} />
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 14 }}>
            <button type="button" className="btn" onClick={() => setShowForm(false)}>{t('cancel')}</button>
            <button type="submit" className="btn btn-primary">{t('newTrip')}</button>
          </div>
        </form>
      )}

      {trips.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)' }}>
          <Plane size={36} style={{ marginBottom: 10, opacity: 0.5 }} />
          <p>{t('noTripsYet')}</p>
        </div>
      ) : (
        <>
          {/* Trip Selector Cards */}
          <div className="grid-3">
            {trips.map((tr) => {
              const isSelected = activeTrip?.id === tr.id;
              return (
                <div
                  key={tr.id}
                  className="card"
                  onClick={() => setSelectedTripId(tr.id)}
                  style={{
                    cursor: 'pointer',
                    borderColor: isSelected ? 'var(--primary)' : 'var(--border)',
                    boxShadow: isSelected ? '0 0 0 2px var(--primary-soft)' : undefined,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div>
                      <div style={{ fontSize: '1.05rem', fontWeight: 800 }}>
                        {tr.emoji || '✈️'} {tr.name}
                      </div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: 2 }}>
                        {tr.destination || tr.currency}
                      </div>
                    </div>
                    <button
                      className="btn btn-sm btn-icon btn-danger"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteTrip(tr.id);
                      }}
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                  <div style={{ marginTop: 10, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <span className="badge badge-primary">{tr.currency}</span>
                    <span className="badge">
                      <Calendar size={11} /> {tr.startDate} → {tr.endDate}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Active Trip Analytics */}
          {activeTrip && tripStats && (
            <>
              <div className="card" style={{ marginBottom: 16 }}>
                <div className="card-header">
                  <div>
                    <h3 className="card-title" style={{ fontSize: '1.1rem' }}>
                      {activeTrip.emoji || '✈️'} {activeTrip.name}
                    </h3>
                    <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                      {activeTrip.destination} · {activeTrip.startDate} → {activeTrip.endDate}
                    </div>
                  </div>
                  <button className="btn btn-primary" onClick={() => onAddTripExpense(activeTrip)}>
                    <Plus size={15} /> {t('addTripExpense')} ({activeTrip.currency})
                  </button>
                </div>

                <div className="kpi-grid-3" style={{ marginBottom: 14 }}>
                  <div style={{ padding: 12, borderRadius: 10, background: 'var(--bg-subtle)' }}>
                    <div className="kpi-label">{t('spent')}</div>
                    <div style={{ fontSize: '1.35rem', fontWeight: 800 }}>
                      {formatMoney(tripStats.totalInTripCur, activeTrip.currency)}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                      ≈ {formatMoney(toDisp(tripStats.totalUsd), displayCurrency)}
                    </div>
                  </div>

                  <div style={{ padding: 12, borderRadius: 10, background: 'var(--bg-subtle)' }}>
                    <div className="kpi-label">{t('remaining')} / {t('tripBudget')}</div>
                    <div
                      style={{
                        fontSize: '1.35rem',
                        fontWeight: 800,
                        color: tripStats.remainingUsd < 0 ? 'var(--danger)' : 'var(--success)',
                      }}
                    >
                      {formatMoney(toDisp(tripStats.remainingUsd), displayCurrency)}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                      {t('tripBudgetPrefix')}: {formatMoney(activeTrip.budget, activeTrip.currency)}
                    </div>
                  </div>

                  <div style={{ padding: 12, borderRadius: 10, background: 'var(--bg-subtle)' }}>
                    <div className="kpi-label">{t('dailyAvg')}</div>
                    <div style={{ fontSize: '1.35rem', fontWeight: 800 }}>
                      {formatMoney(toDisp(tripStats.dailyAvgUsd), displayCurrency)}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                      {tripStats.tripExps.length} {t('tripTransactions')}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', marginBottom: 5 }}>
                  <span>{t('tripBudgetUsage')}</span>
                  <strong>{tripStats.pct.toFixed(1)}%</strong>
                </div>
                <div className="progress-track">
                  <div
                    className={`progress-fill ${tripStats.remainingUsd < 0 ? 'over' : ''}`}
                    style={{ width: `${Math.min(100, tripStats.pct)}%` }}
                  />
                </div>
              </div>

              <div className="grid-2">
                <div className="card">
                  <div className="card-header">
                    <h3 className="card-title"><TrendingUp size={16} color="var(--primary)" /> {t('chartTripDaily')} ({displayCurrency})</h3>
                  </div>
                  <div style={{ width: '100%', height: 220 }}>
                    <ResponsiveContainer>
                      <BarChart data={tripStats.dailyData}>
                        <CartesianGrid strokeDasharray="2 4" stroke="var(--border)" vertical={false} />
                        <XAxis dataKey="day" stroke="var(--border)" tick={{ fill: 'var(--text-muted)', fontFamily: 'var(--font-mono)', fontSize: 11 }} />
                        <YAxis stroke="var(--border)" tick={{ fill: 'var(--text-muted)', fontFamily: 'var(--font-mono)', fontSize: 11 }} />
                        <Tooltip
                          formatter={(v) => formatMoney(v, displayCurrency)}
                          contentStyle={{
                            background: 'var(--bg-elev-solid)',
                            border: '1px solid var(--border-strong)',
                            borderRadius: 6,
                            fontFamily: 'var(--font-mono)',
                            fontSize: '0.76rem',
                            color: 'var(--text)',
                          }}
                          cursor={{ fill: 'rgba(202, 140, 115, 0.08)' }}
                        />
                        <Bar dataKey="amount" fill="#DF4118" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="card">
                  <div className="card-header">
                    <h3 className="card-title">{t('chartByCategory')}</h3>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {tripStats.catList.map((row) => (
                      <div key={row.cat} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.88rem' }}>
                        <span className="badge badge-primary">{row.cat}</span>
                        <strong>{formatMoney(toDisp(row.usd), displayCurrency)}</strong>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
