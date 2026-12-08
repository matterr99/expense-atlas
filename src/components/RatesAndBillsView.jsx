import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  RefreshCw,
  CheckCircle2,
  Circle,
  Plus,
  Users,
  Calculator,
  Trash2,
} from 'lucide-react';
import {
  computeExpenseValues,
  convertFromUsd,
  formatMoney,
  getLocalTodayISO,
} from '../utils/currency';
import { filterByPeriod } from '../utils/periodFilter';
import PeriodPicker from './PeriodPicker';
import RateHistorySection from './RateHistorySection';

export default function RatesAndBillsView({
  state,
  displayCurrency,
  t,
  onSaveRates,
  onDeleteRate,
  onSyncHistory,
  syncingHistory,
  onLookupDateRate,
  onRefreshRates,
  refreshing,
  onPayBill,
  onAddBill,
  onDeleteBill,
  onUpdateBudgets,
  onAddPerson,
}) {
  const { liveRates, rateHistory, recurringBills, budgets, people, expenses, categories } = state;

  const [rateForm, setRateForm] = useState({
    date: getLocalTodayISO(),
    bcvUsd: String(liveRates.bcvUsd),
    bcvEur: String(liveRates.bcvEur),
    parallelUsd: String(liveRates.parallelUsd),
    eurPerUsd: String(liveRates.fiatPerUsd?.EUR ?? 0.92),
    brlPerUsd: String(liveRates.fiatPerUsd?.BRL ?? 5.85),
  });

  useEffect(() => {
    setRateForm((prev) => ({
      ...prev,
      bcvUsd: String(liveRates.bcvUsd),
      bcvEur: String(liveRates.bcvEur),
      parallelUsd: String(liveRates.parallelUsd),
      eurPerUsd: String(liveRates.fiatPerUsd?.EUR ?? 0.92),
      brlPerUsd: String(liveRates.fiatPerUsd?.BRL ?? 5.85),
    }));
  }, [liveRates.bcvUsd, liveRates.bcvEur, liveRates.parallelUsd, liveRates.fiatPerUsd?.EUR, liveRates.fiatPerUsd?.BRL]);

  const [calcBs, setCalcBs] = useState('5000');
  const [newBill, setNewBill] = useState({ description: '', category: categories[0] || 'Utilities', amount: '', currency: 'USD', person: people[0] || 'Home / General' });
  const [newPerson, setNewPerson] = useState('');
  const [newBudgetCat, setNewBudgetCat] = useState('');
  const [newBudgetAmt, setNewBudgetAmt] = useState('');
  const [peoplePeriod, setPeoplePeriod] = useState({ mode: 'all', value: '', from: '', to: '' });
  const rateFormCardRef = useRef(null);

  function handleEditRateRow(row) {
    setRateForm((prev) => ({
      ...prev,
      date: row.date,
      bcvUsd: String(row.bcvUsd),
      bcvEur: String(row.bcvEur),
      parallelUsd: String(row.parallelUsd),
    }));
    rateFormCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  const currentMonth = getLocalTodayISO().slice(0, 7);
  const toDisp = (usd) => convertFromUsd(usd, displayCurrency, liveRates);

  const bsVal = Number(calcBs) || 0;
  const bcvUsdRes = liveRates.bcvUsd > 0 ? bsVal / liveRates.bcvUsd : 0;
  const bcvEurRes = liveRates.bcvEur > 0 ? bsVal / liveRates.bcvEur : 0;
  const parUsdRes = liveRates.parallelUsd > 0 ? bsVal / liveRates.parallelUsd : 0;
  const brechaSaved = bcvUsdRes - parUsdRes;
  const brechaPct = bcvUsdRes > 0 ? ((brechaSaved / bcvUsdRes) * 100).toFixed(1) : '0.0';

  const personTotals = useMemo(() => {
    const map = {};
    people.forEach((p) => (map[p] = { name: p, count: 0, officialUsd: 0, realUsd: 0 }));
    filterByPeriod(expenses, peoplePeriod).forEach((e) => {
      if (e.type === 'income') return;
      const p = e.person || 'Home / General';
      if (!map[p]) map[p] = { name: p, count: 0, officialUsd: 0, realUsd: 0 };
      const c = computeExpenseValues(e, rateHistory, liveRates);
      map[p].count += 1;
      map[p].officialUsd += c.officialUsd;
      map[p].realUsd += c.realUsd;
    });
    return Object.values(map).sort((a, b) => b.officialUsd - a.officialUsd);
  }, [people, expenses, peoplePeriod, rateHistory, liveRates]);

  const peopleGrandTotal = useMemo(
    () =>
      personTotals.reduce(
        (acc, p) => ({
          count: acc.count + p.count,
          officialUsd: acc.officialUsd + p.officialUsd,
          realUsd: acc.realUsd + p.realUsd,
        }),
        { count: 0, officialUsd: 0, realUsd: 0 }
      ),
    [personTotals]
  );

  function handleSaveRate(e) {
    e.preventDefault();
    onSaveRates({
      date: rateForm.date,
      bcvUsd: Number(rateForm.bcvUsd) || liveRates.bcvUsd,
      bcvEur: Number(rateForm.bcvEur) || liveRates.bcvEur,
      parallelUsd: Number(rateForm.parallelUsd) || liveRates.parallelUsd,
      eurPerUsd: Number(rateForm.eurPerUsd) || liveRates.fiatPerUsd?.EUR || 0.92,
      brlPerUsd: Number(rateForm.brlPerUsd) || liveRates.fiatPerUsd?.BRL || 5.85,
    });
  }

  function handleAddBillSubmit(e) {
    e.preventDefault();
    if (!newBill.description.trim() || !Number(newBill.amount)) return;
    onAddBill({
      id: `bill-${Date.now()}`,
      description: newBill.description.trim(),
      category: newBill.category || categories[0] || 'Utilities',
      amount: Number(newBill.amount),
      currency: newBill.currency,
      person: newBill.person || people[0] || 'Home / General',
      paidMonths: [],
    });
    setNewBill({ ...newBill, description: '', amount: '' });
  }

  function handleAddBudget(e) {
    e.preventDefault();
    if (!newBudgetCat.trim() || !Number(newBudgetAmt)) return;
    const filtered = budgets.filter((b) => b.category.toLowerCase() !== newBudgetCat.trim().toLowerCase());
    onUpdateBudgets([...filtered, { category: newBudgetCat.trim(), limitUsd: Number(newBudgetAmt) }]);
    setNewBudgetCat('');
    setNewBudgetAmt('');
  }

  return (
    <div>
      {/* Row 1: Venezuela Brecha Calculator & Rate Entry */}
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <h3 className="card-title"><Calculator size={17} color="var(--warning)" /> {t('brechaCalcTitle')}</h3>
            <button className="btn btn-sm" onClick={onRefreshRates} disabled={refreshing}>
              <RefreshCw size={13} /> {refreshing ? t('updatingRates') : t('refreshRates')}
            </button>
          </div>
          <div className="field" style={{ marginBottom: 14 }}>
            <label>{t('brechaInputBs')}</label>
            <input
              type="number"
              step="any"
              className="input"
              value={calcBs}
              onChange={(e) => setCalcBs(e.target.value)}
            />
          </div>
          <div className="calc-grid-3">
            <div style={{ padding: 10, borderRadius: 10, background: 'var(--bg-subtle)' }}>
              <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>{t('brechaResultBcv')}</div>
              <div style={{ fontSize: '1.15rem', fontWeight: 800 }}>${bcvUsdRes.toFixed(2)}</div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>@ {liveRates.bcvUsd.toFixed(2)}</div>
            </div>
            <div style={{ padding: 10, borderRadius: 10, background: 'var(--bg-subtle)' }}>
              <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>{t('brechaResultEur')}</div>
              <div style={{ fontSize: '1.15rem', fontWeight: 800 }}>€{bcvEurRes.toFixed(2)}</div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>@ {liveRates.bcvEur.toFixed(2)}</div>
            </div>
            <div style={{ padding: 10, borderRadius: 10, background: 'var(--success-soft)' }}>
              <div style={{ fontSize: '0.73rem', color: 'var(--success)' }}>{t('brechaResultPar')}</div>
              <div style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--success)' }}>${parUsdRes.toFixed(2)}</div>
              <div style={{ fontSize: '0.72rem', color: 'var(--success)' }}>@ {liveRates.parallelUsd.toFixed(2)}</div>
            </div>
          </div>
          {brechaSaved > 0 && (
            <div className="badge badge-success" style={{ width: '100%', justifyContent: 'center', padding: '8px 10px' }}>
              {t('brechaSavedText')}: ${brechaSaved.toFixed(2)} ({brechaPct}% {t('cheaperInUsdt')})
            </div>
          )}
        </div>

        <div className="card" ref={rateFormCardRef}>
          <div className="card-header">
            <h3 className="card-title"><ArrowLeftRight size={17} color="var(--primary)" /> {t('ratesTitle')}</h3>
          </div>
          <form onSubmit={handleSaveRate} className="form-grid">
            <div className="field">
              <label>{t('date')}</label>
              <input type="date" className="input" value={rateForm.date} onChange={(e) => setRateForm({ ...rateForm, date: e.target.value })} />
            </div>
            <div className="field">
              <label>{t('bcvUsd')} (Bs/$)</label>
              <input type="number" step="any" className="input" value={rateForm.bcvUsd} onChange={(e) => setRateForm({ ...rateForm, bcvUsd: e.target.value })} />
            </div>
            <div className="field">
              <label>{t('bcvEur')} (Bs/€)</label>
              <input type="number" step="any" className="input" value={rateForm.bcvEur} onChange={(e) => setRateForm({ ...rateForm, bcvEur: e.target.value })} />
            </div>
            <div className="field">
              <label>{t('parallelUsdt')} (Bs/$)</label>
              <input type="number" step="any" className="input" value={rateForm.parallelUsd} onChange={(e) => setRateForm({ ...rateForm, parallelUsd: e.target.value })} />
            </div>
            <div className="field">
              <label>🇪🇺 EUR / USD (1 USD = €)</label>
              <input type="number" step="any" className="input" value={rateForm.eurPerUsd} onChange={(e) => setRateForm({ ...rateForm, eurPerUsd: e.target.value })} />
            </div>
            <div className="field">
              <label>🇧🇷 BRL / USD (1 USD = R$)</label>
              <input type="number" step="any" className="input" value={rateForm.brlPerUsd} onChange={(e) => setRateForm({ ...rateForm, brlPerUsd: e.target.value })} />
            </div>
            <div className="field full">
              <button type="submit" className="btn btn-primary">{t('addRateRow')}</button>
            </div>
          </form>
        </div>
      </div>

      {/* Row 1.5: Customizable Exchange Rate History & Analytics Studio */}
      <RateHistorySection
        rateHistory={rateHistory}
        liveRates={liveRates}
        t={t}
        onDeleteRate={onDeleteRate}
        onEditRateRow={handleEditRateRow}
        onSyncHistory={onSyncHistory}
        syncingHistory={syncingHistory}
        onLookupDateRate={onLookupDateRate}
      />

      {/* Row 2: Recurring Monthly Bills & People Summary */}
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">{t('billsTitle')} ({currentMonth})</h3>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14 }}>
            {recurringBills.map((bill) => {
              const isPaid = (bill.paidMonths || []).includes(currentMonth);
              return (
                <div
                  key={bill.id}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 10,
                    border: '1px solid var(--border)',
                    background: isPaid ? 'var(--success-soft)' : 'var(--bg)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 8,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1 }}>
                    {isPaid ? <CheckCircle2 size={18} color="var(--success)" style={{ flexShrink: 0 }} /> : <Circle size={18} color="var(--text-muted)" style={{ flexShrink: 0 }} />}
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: '0.88rem', overflowWrap: 'anywhere' }}>{bill.description}</div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        {bill.category} · {bill.person} · {formatMoney(bill.amount, bill.currency)}
                      </div>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                    {!isPaid ? (
                      <button className="btn btn-sm btn-primary" onClick={() => onPayBill(bill, currentMonth)}>
                        {t('markPaid')}
                      </button>
                    ) : (
                      <span className="badge badge-success">{t('paidThisMonth')}</span>
                    )}
                    <button className="btn btn-sm btn-icon btn-danger" onClick={() => onDeleteBill(bill.id)}>
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <form onSubmit={handleAddBillSubmit} style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <input
              className="input"
              style={{ flex: '1 1 130px' }}
              placeholder={t('billNamePlaceholder')}
              value={newBill.description}
              onChange={(e) => setNewBill({ ...newBill, description: e.target.value })}
            />
            <input
              type="number"
              step="any"
              className="input"
              style={{ width: 90 }}
              placeholder="USD"
              value={newBill.amount}
              onChange={(e) => setNewBill({ ...newBill, amount: e.target.value })}
            />
            <button type="submit" className="btn btn-sm"><Plus size={14} /> {t('addBill')}</button>
          </form>
        </div>

        <div className="card">
          <div className="card-header">
            <h3 className="card-title"><Users size={17} color="var(--accent)" /> {t('peopleTitle')}</h3>
          </div>
          <div style={{ marginBottom: 12 }}>
            <PeriodPicker items={expenses} period={peoplePeriod} onChange={setPeoplePeriod} t={t} />
          </div>
          <div className="table-wrap" style={{ marginBottom: 12 }}>
            <table className="tx-table tx-compact">
              <colgroup>
                <col />
                <col style={{ width: '52px' }} />
                <col style={{ width: '98px' }} />
                <col style={{ width: '98px' }} />
              </colgroup>
              <thead>
                <tr>
                  <th>{t('person')}</th>
                  <th className="num">#</th>
                  <th className="num" title={t('officialEquiv')}>{t('officialShort')}</th>
                  <th className="num" title={t('realEquiv')}>{t('realShort')}</th>
                </tr>
              </thead>
              <tbody>
                {personTotals.map((p) => (
                  <tr key={p.name}>
                    <td style={{ fontWeight: 700 }}>{p.name}</td>
                    <td className="num">{p.count}</td>
                    <td className="num">{formatMoney(toDisp(p.officialUsd), displayCurrency)}</td>
                    <td className="num" style={{ color: 'var(--success)' }}>{formatMoney(toDisp(p.realUsd), displayCurrency)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr style={{ background: 'rgba(83, 55, 37, 0.2)', borderTop: '1px solid var(--border-strong)' }}>
                  <td style={{ fontWeight: 700, fontFamily: 'var(--font-mono)', textTransform: 'uppercase', fontSize: '0.75rem' }}>Total</td>
                  <td className="num" style={{ fontWeight: 700 }}>{peopleGrandTotal.count}</td>
                  <td className="num" style={{ fontWeight: 700 }}>{formatMoney(toDisp(peopleGrandTotal.officialUsd), displayCurrency)}</td>
                  <td className="num" style={{ fontWeight: 700, color: 'var(--accent)' }}>{formatMoney(toDisp(peopleGrandTotal.realUsd), displayCurrency)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <input
              className="input"
              placeholder={t('addPersonPlaceholder')}
              value={newPerson}
              onChange={(e) => setNewPerson(e.target.value)}
            />
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                if (newPerson.trim()) {
                  onAddPerson(newPerson.trim());
                  setNewPerson('');
                }
              }}
            >
              <Plus size={14} /> {t('addPerson')}
            </button>
          </div>
        </div>
      </div>

      {/* Row 3: Monthly Category Budgets */}
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">{t('budgetsTitle')} (USD)</h3>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
          {budgets.map((b) => (
            <span key={b.category} className="badge badge-primary" style={{ padding: '6px 10px', fontSize: '0.82rem' }}>
              {b.category}: ${b.limitUsd}
              <button
                type="button"
                onClick={() => onUpdateBudgets(budgets.filter((x) => x.category !== b.category))}
                style={{ border: 'none', background: 'transparent', cursor: 'pointer', marginLeft: 4, color: 'inherit' }}
              >
                ×
              </button>
            </span>
          ))}
        </div>
        <form onSubmit={handleAddBudget} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <input
            list="atlas-budget-cats"
            className="input"
            style={{ width: 180 }}
            placeholder={t('category')}
            value={newBudgetCat}
            onChange={(e) => setNewBudgetCat(e.target.value)}
          />
          <datalist id="atlas-budget-cats">
            {categories.map((c) => <option key={c} value={c} />)}
          </datalist>
          <input
            type="number"
            step="any"
            className="input"
            style={{ width: 120 }}
            placeholder={t('budgetLimitPlaceholder')}
            value={newBudgetAmt}
            onChange={(e) => setNewBudgetAmt(e.target.value)}
          />
          <button type="submit" className="btn btn-sm btn-primary"><Plus size={14} /> {t('saveBudget')}</button>
        </form>
      </div>
    </div>
  );
}
