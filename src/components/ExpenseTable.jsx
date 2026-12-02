import React, { useDeferredValue, useEffect, useMemo, useState } from 'react';
import {
  Search,
  Pencil,
  Trash2,
  Plus,
  Calculator,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import {
  computeExpenseValues,
  convertFromUsd,
  formatMoney,
} from '../utils/currency';
import { isFormulaString } from '../utils/mathEval';
import { filterByPeriod, getPeriodDisplayLabel } from '../utils/periodFilter';
import PeriodPicker from './PeriodPicker';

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
  const deferredSearch = useDeferredValue(search);
  const [typeFilter, setTypeFilter] = useState('ALL'); // 'ALL' | 'expense' | 'income'
  const [period, setPeriod] = useState({ mode: 'all', value: '', from: '', to: '' });
  const [personFilter, setPersonFilter] = useState('ALL');
  const [currencyFilter, setCurrencyFilter] = useState('ALL');
  const [scopeFilter, setScopeFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState('50'); // '25' | '50' | '100' | 'ALL'

  const accountMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const tripMap = useMemo(() => new Map(trips.map((tr) => [tr.id, tr])), [trips]);

  const currencies = useMemo(() => {
    const set = new Set(expenses.map((e) => e.currency || 'USD'));
    return Array.from(set).sort();
  }, [expenses]);

  const computedRows = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return filterByPeriod(expenses, period)
      .filter((e) => {
        const txType = e.type === 'income' ? 'income' : 'expense';
        if (typeFilter !== 'ALL' && txType !== typeFilter) return false;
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
      .sort((a, b) => {
        const da = a.date || '';
        const db = b.date || '';
        return da > db ? -1 : da < db ? 1 : 0;
      })
      .map((exp) => ({
        exp,
        calc: computeExpenseValues(exp, rateHistory, liveRates),
        acc: exp.accountId ? accountMap.get(exp.accountId) || null : null,
        tr: exp.tripId ? tripMap.get(exp.tripId) || null : null,
        hasFormula: isFormulaString(exp.amountExpr),
      }));
  }, [
    expenses,
    deferredSearch,
    typeFilter,
    period,
    personFilter,
    currencyFilter,
    scopeFilter,
    rateHistory,
    liveRates,
    accountMap,
    tripMap,
  ]);

  const totals = useMemo(() => {
    let officialUsd = 0;
    let realUsd = 0;
    let incomeUsd = 0;
    let incomeRealUsd = 0;
    let expenseCount = 0;
    let incomeCount = 0;
    for (const { exp, calc } of computedRows) {
      if (exp.type === 'income') {
        incomeUsd += calc.officialUsd;
        incomeRealUsd += calc.realUsd;
        incomeCount += 1;
      } else {
        officialUsd += calc.officialUsd;
        realUsd += calc.realUsd;
        expenseCount += 1;
      }
    }
    return {
      officialUsd,
      realUsd,
      incomeUsd,
      incomeRealUsd,
      expenseCount,
      incomeCount,
      netUsd: incomeUsd - officialUsd,
      netRealUsd: incomeRealUsd - realUsd,
      brechaUsd: officialUsd - realUsd,
    };
  }, [computedRows]);

  const showAccountCol = accounts.length > 0 || computedRows.some((r) => Boolean(r.acc));

  // Reset to page 1 when filters or page size change
  useEffect(() => {
    setPage(1);
  }, [deferredSearch, typeFilter, period, personFilter, currencyFilter, scopeFilter, pageSize]);

  const pageSizeNum = pageSize === 'ALL' ? Math.max(1, computedRows.length) : Number(pageSize) || 50;
  const totalPages = Math.max(1, Math.ceil(computedRows.length / pageSizeNum));
  const safePage = Math.min(page, totalPages);

  useEffect(() => {
    if (page !== safePage) setPage(safePage);
  }, [page, safePage]);

  const startIdx = pageSize === 'ALL' ? 0 : (safePage - 1) * pageSizeNum;
  const endIdx = pageSize === 'ALL' ? computedRows.length : Math.min(computedRows.length, startIdx + pageSizeNum);
  const visibleRows = computedRows.slice(startIdx, endIdx);

  const toDisp = (usd) => convertFromUsd(usd, displayCurrency, liveRates);
  const colCount = showAccountCol ? 9 : 8;
  const labelSpan = showAccountCol ? 6 : 5;
  const periodLabel = getPeriodDisplayLabel(period, t);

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

        {/* Time Period Selector (All / Week / Weeks / Month / Quarter / Year / Range) */}
        <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
          <PeriodPicker items={expenses} period={period} onChange={setPeriod} t={t} />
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
            {t('totalFiltered')}: <strong>{computedRows.length}</strong>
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
              {t('netCashFlow')}:{' '}
              <strong style={{ color: totals.netUsd >= 0 ? 'var(--accent)' : 'var(--danger)' }}>
                {totals.netUsd >= 0 ? '+' : ''}{formatMoney(toDisp(totals.netUsd), displayCurrency)}
              </strong>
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
          <table className="tx-table">
            <colgroup>
              <col style={{ width: '94px' }} />
              <col style={{ width: '13%' }} />
              <col />
              <col style={{ width: '11%' }} />
              {showAccountCol && <col style={{ width: '11%' }} />}
              <col style={{ width: '136px' }} />
              <col style={{ width: '96px' }} />
              <col style={{ width: '96px' }} />
              <col style={{ width: '84px' }} />
            </colgroup>
            <thead>
              <tr>
                <th>{t('date')}</th>
                <th>{t('category')}</th>
                <th>{t('description')}</th>
                <th>{t('person')}</th>
                {showAccountCol && <th>{t('account')}</th>}
                <th className="num">{t('amount').split(' (')[0]}</th>
                <th className="num" title={t('officialEquiv')}>{t('officialShort')} ({displayCurrency})</th>
                <th className="num" title={t('realEquiv')}>{t('realShort')} ({displayCurrency})</th>
                <th className="col-actions">{t('actions')}</th>
              </tr>
            </thead>
            <tbody>
              {visibleRows.length === 0 ? (
                <tr>
                  <td colSpan={colCount} style={{ textAlign: 'center', padding: 32, color: 'var(--text-muted)' }}>
                    {t('noExpensesYet')}
                  </td>
                </tr>
              ) : (
                visibleRows.map(({ exp, calc, acc, tr, hasFormula }) => (
                  <tr key={exp.id}>
                    <td style={{ whiteSpace: 'nowrap', fontFamily: 'var(--font-mono)', fontSize: '0.77rem' }}>
                      {exp.date}
                    </td>
                    <td>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                        <span className={`badge ${exp.type === 'income' ? 'badge-success' : 'badge-primary'}`}>
                          {exp.type === 'income' ? '+ ' : ''}{exp.category}
                        </span>
                        {exp.taxDeductible && (
                          <span className="badge badge-warning">TAX</span>
                        )}
                        {tr && (
                          <span className="badge badge-success">
                            {tr.emoji || '✈️'} {tr.name}
                          </span>
                        )}
                      </div>
                    </td>
                    <td>
                      <div style={{ fontWeight: 500, lineHeight: 1.3 }}>{exp.description || '—'}</div>
                      {exp.currency === 'VES' && (
                        <div style={{ fontSize: '0.71rem', color: 'var(--text-muted)', marginTop: 2, fontFamily: 'var(--font-mono)' }}>
                          {exp.rateType === 'bcvEur'
                            ? 'BCV EUR'
                            : exp.rateType === 'parallel'
                            ? 'USDT / Parallel'
                            : 'BCV USD'}{' '}
                          @ {Number(calc.appliedRate || 0).toFixed(2)}
                        </div>
                      )}
                      {exp.currency !== 'VES' && exp.currency !== 'USD' && exp.customRate && Number(exp.customRate) > 0 && (
                        <div style={{ fontSize: '0.71rem', color: 'var(--text-muted)', marginTop: 2, fontFamily: 'var(--font-mono)' }}>
                          {exp.currency} @ {Number(exp.customRate).toFixed(2)}
                        </div>
                      )}
                    </td>
                    <td style={{ fontSize: '0.8rem' }}>{exp.person || 'Home / General'}</td>
                    {showAccountCol && (
                      <td style={{ color: 'var(--text-muted)', fontSize: '0.79rem' }}>
                        {acc ? acc.name : '—'}
                      </td>
                    )}
                    <td className="num">
                      <div style={{ fontWeight: 700, color: exp.type === 'income' ? 'var(--accent)' : 'var(--text)' }}>
                        {exp.type === 'income' ? '+' : ''}{formatMoney(calc.numericAmount, exp.currency)}
                      </div>
                      {hasFormula && (
                        <div className="formula-chip" title={exp.amountExpr}>
                          <Calculator size={10} style={{ flexShrink: 0 }} />
                          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{exp.amountExpr}</span>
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
                    <td className="col-actions">
                      <button
                        type="button"
                        className="btn btn-sm btn-icon"
                        onClick={() => onEdit(exp)}
                        title="Edit"
                        aria-label="Edit transaction"
                        style={{ marginRight: 4 }}
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-icon btn-danger"
                        onClick={() => onDelete(exp.id)}
                        title="Delete"
                        aria-label="Delete transaction"
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {computedRows.length > 0 && (
              <tfoot>
                {typeFilter !== 'expense' && (totals.incomeCount > 0 || typeFilter === 'income') && (
                  <tr style={{ background: 'rgba(202, 140, 115, 0.08)', borderTop: '1px solid var(--border-strong)' }}>
                    <td colSpan={labelSpan} style={{ fontFamily: 'var(--font-mono)', fontSize: '0.74rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--accent)' }}>
                      {t('totalIncomeLabel')} ({periodLabel} · {totals.incomeCount})
                    </td>
                    <td className="num" style={{ fontWeight: 700, color: 'var(--accent)' }}>
                      +{formatMoney(toDisp(totals.incomeUsd), displayCurrency)}
                    </td>
                    <td className="num" style={{ fontWeight: 600, color: 'var(--accent)' }}>
                      +{formatMoney(toDisp(totals.incomeRealUsd), displayCurrency)}
                    </td>
                    <td />
                  </tr>
                )}
                {typeFilter !== 'income' && (
                  <tr style={{ background: 'rgba(83, 55, 37, 0.16)', borderTop: '1px solid var(--border-strong)' }}>
                    <td colSpan={labelSpan} style={{ fontFamily: 'var(--font-mono)', fontSize: '0.74rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text)' }}>
                      {t('totalExpensesLabel')} ({periodLabel} · {totals.expenseCount})
                    </td>
                    <td className="num" style={{ fontWeight: 700, color: 'var(--text)' }}>
                      {formatMoney(toDisp(totals.officialUsd), displayCurrency)}
                    </td>
                    <td className="num" style={{ fontWeight: 700, color: 'var(--success)' }}>
                      {formatMoney(toDisp(totals.realUsd), displayCurrency)}
                    </td>
                    <td />
                  </tr>
                )}
                {typeFilter === 'ALL' && (
                  <tr style={{ background: 'rgba(223, 65, 24, 0.1)', borderTop: '1px solid var(--border-accent)' }}>
                    <td colSpan={labelSpan} style={{ fontFamily: 'var(--font-mono)', fontSize: '0.76rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text)' }}>
                      {t('netBalanceLabel')} ({periodLabel} · {computedRows.length})
                    </td>
                    <td className="num" style={{ fontWeight: 800, color: totals.netUsd >= 0 ? 'var(--accent)' : 'var(--danger)' }}>
                      {totals.netUsd >= 0 ? '+' : ''}{formatMoney(toDisp(totals.netUsd), displayCurrency)}
                    </td>
                    <td className="num" style={{ fontWeight: 700, color: totals.netRealUsd >= 0 ? 'var(--accent)' : 'var(--danger)' }}>
                      {totals.netRealUsd >= 0 ? '+' : ''}{formatMoney(toDisp(totals.netRealUsd), displayCurrency)}
                    </td>
                    <td />
                  </tr>
                )}
              </tfoot>
            )}
          </table>
        </div>

        {/* Pagination Bar */}
        {computedRows.length > 0 && (
          <div className="pagination-bar">
            <span>
              {t('showingRows')} <strong>{startIdx + 1}–{endIdx}</strong> / <strong>{computedRows.length}</strong>
            </span>
            <div className="pagination-controls">
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <span>{t('rowsPerPage')}:</span>
                <select
                  className="select"
                  style={{ width: 'auto', padding: '4px 8px', fontSize: '0.78rem' }}
                  value={pageSize}
                  onChange={(e) => setPageSize(e.target.value)}
                >
                  <option value="25">25</option>
                  <option value="50">50</option>
                  <option value="100">100</option>
                  <option value="ALL">{t('allRows')}</option>
                </select>
              </label>

              {pageSize !== 'ALL' && totalPages > 1 && (
                <>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft size={14} /> {t('prevPage')}
                  </button>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.76rem' }}>
                    {safePage} / {totalPages}
                  </span>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  >
                    {t('nextPage')} <ChevronRight size={14} />
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
