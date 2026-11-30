import React, { useMemo, useState } from 'react';
import { Search, Pencil, Trash2, Plus, Calculator } from 'lucide-react';
import {
  computeExpenseValues,
  convertFromUsd,
  formatMoney,
} from '../utils/currency';
import { isFormulaString } from '../utils/mathEval';

export default function ExpenseTable({
  state,
  displayCurrency,
  t,
  onAdd,
  onEdit,
  onDelete,
}) {
  const { expenses, accounts, trips, people, rateHistory, liveRates } = state;

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL'); // 'ALL' | 'expense' | 'income'
  const [monthFilter, setMonthFilter] = useState('ALL');
  const [personFilter, setPersonFilter] = useState('ALL');
  const [currencyFilter, setCurrencyFilter] = useState('ALL');
  const [scopeFilter, setScopeFilter] = useState('ALL');

  const months = useMemo(() => {
    const set = new Set(expenses.map((e) => (e.date || '').slice(0, 7)).filter(Boolean));
    return Array.from(set).sort().reverse();
  }, [expenses]);

  const currencies = useMemo(() => {
    const set = new Set(expenses.map((e) => e.currency || 'USD'));
    return Array.from(set).sort();
  }, [expenses]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return expenses
      .filter((e) => {
        const txType = e.type === 'income' ? 'income' : 'expense';
        if (typeFilter !== 'ALL' && txType !== typeFilter) return false;
        if (monthFilter !== 'ALL' && (e.date || '').slice(0, 7) !== monthFilter) return false;
        if (personFilter !== 'ALL' && (e.person || 'Home / General') !== personFilter) return false;
        if (currencyFilter !== 'ALL' && (e.currency || 'USD') !== currencyFilter) return false;
        if (scopeFilter === 'HOME' && e.tripId) return false;
        if (scopeFilter !== 'ALL' && scopeFilter !== 'HOME' && e.tripId !== scopeFilter) return false;
        if (q) {
          const hay = `${e.description || ''} ${e.category || ''} ${e.person || ''} ${e.currency || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => (a.date > b.date ? -1 : a.date < b.date ? 1 : 0));
  }, [expenses, search, typeFilter, monthFilter, personFilter, currencyFilter, scopeFilter]);

  const totals = useMemo(() => {
    let officialUsd = 0;
    let realUsd = 0;
    let incomeUsd = 0;
    filtered.forEach((e) => {
      const c = computeExpenseValues(e, rateHistory, liveRates);
      if (e.type === 'income') {
        incomeUsd += c.officialUsd;
      } else {
        officialUsd += c.officialUsd;
        realUsd += c.realUsd;
      }
    });
    return { officialUsd, realUsd, incomeUsd, netUsd: incomeUsd - officialUsd, brechaUsd: officialUsd - realUsd };
  }, [filtered, rateHistory, liveRates]);

  const toDisp = (usd) => convertFromUsd(usd, displayCurrency, liveRates);

  return (
    <div>
      {/* Filter Bar */}
      <div className="card" style={{ marginBottom: 16 }}>
        <div
          style={{
            display: 'flex',
            gap: 10,
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', flex: 1, minWidth: 260 }}>
            <div style={{ position: 'relative', flex: '1 1 200px' }}>
              <Search
                size={15}
                style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }}
              />
              <input
                className="input"
                style={{ paddingLeft: 32 }}
                placeholder={t('searchPlaceholder')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <select className="select" style={{ width: 'auto' }} value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
              <option value="ALL">{t('allTypes')}</option>
              <option value="expense">{t('expensesOnly')}</option>
              <option value="income">{t('incomeOnly')}</option>
            </select>

            <select className="select" style={{ width: 'auto' }} value={monthFilter} onChange={(e) => setMonthFilter(e.target.value)}>
              <option value="ALL">{t('allMonths')}</option>
              {months.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>

            <select className="select" style={{ width: 'auto' }} value={personFilter} onChange={(e) => setPersonFilter(e.target.value)}>
              <option value="ALL">{t('allPeople')}</option>
              {people.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>

            <select className="select" style={{ width: 'auto' }} value={currencyFilter} onChange={(e) => setCurrencyFilter(e.target.value)}>
              <option value="ALL">{t('allCurrencies')}</option>
              {currencies.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>

            <select className="select" style={{ width: 'auto' }} value={scopeFilter} onChange={(e) => setScopeFilter(e.target.value)}>
              <option value="ALL">{t('allScopes')}</option>
              <option value="HOME">{t('homeOnly')}</option>
              {trips.map((tr) => (
                <option key={tr.id} value={tr.id}>{tr.emoji || '✈️'} {tr.name}</option>
              ))}
            </select>
          </div>

          <button className="btn btn-primary" onClick={onAdd}>
            <Plus size={15} /> {t('quickAdd')}
          </button>
        </div>

        {/* Summary Strip */}
        <div
          style={{
            marginTop: 12,
            paddingTop: 12,
            borderTop: '1px solid var(--border)',
            display: 'flex',
            gap: 14,
            flexWrap: 'wrap',
            fontSize: '0.84rem',
          }}
        >
          <span>
            {t('totalFiltered')}: <strong>{filtered.length}</strong>
          </span>
          {totals.incomeUsd > 0 && (
            <span style={{ color: 'var(--accent)' }}>
              {t('typeIncome')}: <strong>+{formatMoney(toDisp(totals.incomeUsd), displayCurrency)}</strong>
            </span>
          )}
          <span>
            {t('typeExpense')}: <strong>{formatMoney(toDisp(totals.officialUsd), displayCurrency)}</strong>
          </span>
          {totals.incomeUsd > 0 && (
            <span>
              {t('netCashFlow')}: <strong style={{ color: totals.netUsd >= 0 ? 'var(--accent)' : 'var(--danger)' }}>{totals.netUsd >= 0 ? '+' : ''}{formatMoney(toDisp(totals.netUsd), displayCurrency)}</strong>
            </span>
          )}
          <span>
            {t('realEquiv')}: <strong style={{ color: 'var(--success)' }}>{formatMoney(toDisp(totals.realUsd), displayCurrency)}</strong>
          </span>
          {totals.brechaUsd > 0.01 && (
            <span className="badge badge-success">
              {t('brechaSavings')}: {formatMoney(toDisp(totals.brechaUsd), displayCurrency)}
            </span>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="table-wrap" style={{ border: 'none' }}>
          <table>
            <thead>
              <tr>
                <th>{t('date')}</th>
                <th>{t('category')}</th>
                <th>{t('description')}</th>
                <th>{t('person')}</th>
                <th>{t('account')}</th>
                <th className="num">{t('amount')}</th>
                <th className="num">{t('officialEquiv')} ({displayCurrency})</th>
                <th className="num">{t('realEquiv')} ({displayCurrency})</th>
                <th style={{ textAlign: 'right' }}>{t('actions')}</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={9} style={{ textAlign: 'center', padding: 32, color: 'var(--text-muted)' }}>
                    {t('noExpensesYet')}
                  </td>
                </tr>
              ) : (
                filtered.map((exp) => {
                  const calc = computeExpenseValues(exp, rateHistory, liveRates);
                  const acc = accounts.find((a) => a.id === exp.accountId);
                  const tr = trips.find((x) => x.id === exp.tripId);
                  const hasFormula = isFormulaString(exp.amountExpr);
                  return (
                    <tr key={exp.id}>
                      <td style={{ whiteSpace: 'nowrap' }}>{exp.date}</td>
                      <td>
                        <span className={`badge ${exp.type === 'income' ? 'badge-success' : 'badge-primary'}`}>
                          {exp.type === 'income' ? '+ ' : ''}{exp.category}
                        </span>
                        {exp.taxDeductible && (
                          <span className="badge badge-warning" style={{ marginLeft: 4 }}>TAX</span>
                        )}
                        {tr && (
                          <span className="badge badge-success" style={{ marginLeft: 4 }}>
                            {tr.emoji || '✈️'} {tr.name}
                          </span>
                        )}
                      </td>
                      <td>
                        <div style={{ fontWeight: 500 }}>{exp.description || '—'}</div>
                        {exp.currency === 'VES' && (
                          <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                            {exp.rateType === 'bcvEur'
                              ? 'BCV EUR'
                              : exp.rateType === 'parallel'
                              ? 'Parallel'
                              : exp.rateType === 'custom'
                              ? 'Custom'
                              : 'BCV USD'}{' '}
                            @ {Number(calc.appliedRate || 0).toFixed(2)}
                          </div>
                        )}
                      </td>
                      <td>{exp.person || 'Home / General'}</td>
                      <td style={{ color: 'var(--text-muted)', fontSize: '0.82rem' }}>
                        {acc ? acc.name : '—'}
                      </td>
                      <td className="num">
                        <div style={{ fontWeight: 700, color: exp.type === 'income' ? 'var(--accent)' : 'var(--text)' }}>
                          {exp.type === 'income' ? '+' : ''}{formatMoney(calc.numericAmount, exp.currency)}
                        </div>
                        {hasFormula && (
                          <div style={{ fontSize: '0.72rem', color: 'var(--primary)', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                            <Calculator size={10} /> {exp.amountExpr}
                          </div>
                        )}
                      </td>
                      <td className="num" style={{ fontWeight: 700 }}>
                        {formatMoney(toDisp(calc.officialUsd), displayCurrency)}
                      </td>
                      <td className="num">
                        <span style={{ color: exp.currency === 'VES' ? 'var(--success)' : 'var(--text-muted)', fontWeight: 600 }}>
                          {formatMoney(toDisp(calc.realUsd), displayCurrency)}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <button className="btn btn-sm btn-icon" onClick={() => onEdit(exp)} title="Edit" style={{ marginRight: 4 }}>
                          <Pencil size={14} />
                        </button>
                        <button className="btn btn-sm btn-icon btn-danger" onClick={() => onDelete(exp.id)} title="Delete">
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
