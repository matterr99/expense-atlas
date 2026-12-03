import React, { useState, useEffect } from 'react';
import { X, Calculator, Split, ArrowLeftRight } from 'lucide-react';
import {
  ALL_ASSETS,
  computeExpenseValues,
  convertFromUsd,
  convertToUsd,
  convertUsdToAsset,
  formatMoney,
  getAssetMeta,
  getLocalTodayISO,
  getRatesForDate,
} from '../utils/currency';
import { evaluateMathExpression, isFormulaString } from '../utils/mathEval';

const INCOME_CATEGORIES = [
  'Salary / Freelance',
  'Freelance',
  'Crypto Profit',
  'Dividends',
  'Refund',
  'Gift / Transfer',
  'Other Income',
];

export default function ExpenseModal({
  open,
  initialExpense,
  state,
  displayCurrency,
  t,
  onClose,
  onSave,
  onRecordTransfer,
}) {
  const { accounts, trips, people, categories, rateHistory, liveRates } = state;

  const [form, setForm] = useState({
    type: 'expense', // 'expense' | 'income' | 'transfer'
    date: getLocalTodayISO(),
    category: categories[0] || 'Groceries',
    description: '',
    amountExpr: '',
    currency: 'VES',
    rateType: 'bcvUsd',
    customRate: '',
    accountId: '',
    toAccountId: '',
    toAmount: '',
    person: people[0] || 'Home / General',
    tripId: '',
    taxDeductible: false,
    split5050: false,
    splitWith: people[1] || 'Partner',
  });
  const [transferError, setTransferError] = useState('');

  function getDefaultVesRate(rateType, dateStr) {
    const d = getRatesForDate(dateStr, rateHistory, liveRates);
    if (rateType === 'bcvEur') return d.bcvEur;
    if (rateType === 'parallel') return d.parallelUsd;
    return d.bcvUsd;
  }

  useEffect(() => {
    if (!open) return;
    if (initialExpense) {
      const cur = initialExpense.currency || 'USD';
      const txType = initialExpense.type === 'income' ? 'income' : 'expense';
      const dt = initialExpense.date || getLocalTodayISO();
      const rt =
        cur === 'VES'
          ? initialExpense.rateType && initialExpense.rateType !== 'custom'
            ? initialExpense.rateType
            : 'bcvUsd'
          : initialExpense.rateType || 'live';
      const defaultAcc =
        initialExpense.accountId !== undefined
          ? initialExpense.accountId
          : !initialExpense.id
          ? accounts.find((a) => a.currency === cur)?.id || ''
          : '';
      const initialRateVal =
        initialExpense.customRate !== undefined && initialExpense.customRate !== ''
          ? String(initialExpense.customRate)
          : cur === 'VES'
          ? String(getDefaultVesRate(rt, dt))
          : '';
      setTransferError('');
      setForm({
        id: initialExpense.id,
        type: txType,
        date: dt,
        category: initialExpense.category || (txType === 'income' ? INCOME_CATEGORIES[0] : categories[0] || 'Groceries'),
        description: initialExpense.description || '',
        amountExpr: String(initialExpense.amountExpr ?? ''),
        currency: cur,
        rateType: rt,
        customRate: initialRateVal,
        accountId: defaultAcc,
        toAccountId: accounts[1]?.id || '',
        toAmount: '',
        person: initialExpense.person || people[0] || 'Home / General',
        tripId: initialExpense.tripId || '',
        taxDeductible: Boolean(initialExpense.taxDeductible),
        split5050: false,
        splitWith: people.find((p) => p !== (initialExpense.person || people[0])) || people[0] || 'Partner',
      });
    } else {
      const today = getLocalTodayISO();
      setTransferError('');
      setForm({
        type: 'expense',
        date: today,
        category: categories[0] || 'Groceries',
        description: '',
        amountExpr: '',
        currency: 'VES',
        rateType: 'bcvUsd',
        customRate: String(getDefaultVesRate('bcvUsd', today)),
        accountId: accounts.find((a) => a.currency === 'VES')?.id || '',
        toAccountId: accounts[1]?.id || '',
        toAmount: '',
        person: people[0] || 'Home / General',
        tripId: '',
        taxDeductible: false,
        split5050: false,
        splitWith: people[1] || 'Partner',
      });
    }
  }, [open, initialExpense]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const personOptions =
    form.person && !people.includes(form.person) ? [form.person, ...people] : people;

  const dayRates = getRatesForDate(form.date, rateHistory, liveRates);
  const previewCalc = computeExpenseValues(
    {
      ...form,
      customRate: form.customRate !== '' ? Number(form.customRate) : '',
    },
    rateHistory,
    liveRates
  );
  const numericAmt = evaluateMathExpression(form.amountExpr);
  const isFormula = isFormulaString(form.amountExpr);

  function handleCurrencyChange(newCurrency) {
    const matchingAcc = accounts.find((a) => a.currency === newCurrency);
    setForm((prev) => ({
      ...prev,
      currency: newCurrency,
      rateType: newCurrency === 'VES' ? 'bcvUsd' : 'live',
      customRate: newCurrency === 'VES' ? String(getDefaultVesRate('bcvUsd', prev.date)) : '',
      accountId: matchingAcc ? matchingAcc.id : prev.accountId,
    }));
  }

  function handleDateChange(newDate) {
    setForm((prev) => ({
      ...prev,
      date: newDate,
      customRate:
        prev.currency === 'VES'
          ? String(getDefaultVesRate(prev.rateType, newDate))
          : prev.customRate,
    }));
  }

  function handleRateTypeChange(newRateType) {
    setForm((prev) => ({
      ...prev,
      rateType: newRateType,
      customRate: String(getDefaultVesRate(newRateType, prev.date)),
    }));
  }

  function handleTripChange(newTripId) {
    const tr = trips.find((x) => x.id === newTripId);
    if (tr) {
      const matchingAcc = accounts.find((a) => a.currency === tr.currency);
      setForm((prev) => ({
        ...prev,
        tripId: newTripId,
        currency: tr.currency,
        rateType: tr.currency === 'VES' ? 'bcvUsd' : 'live',
        customRate: tr.currency === 'VES' ? String(getDefaultVesRate('bcvUsd', prev.date)) : '',
        accountId: matchingAcc ? matchingAcc.id : prev.accountId,
      }));
    } else {
      setForm((prev) => ({ ...prev, tripId: '' }));
    }
  }

  const fromTransferAcc = accounts.find((a) => a.id === form.accountId) || null;
  const toTransferAcc = accounts.find((a) => a.id === form.toAccountId) || null;
  const isSameCurrencyTransfer = Boolean(
    fromTransferAcc && toTransferAcc && fromTransferAcc.currency === toTransferAcc.currency
  );

  function estimateTransferTarget(exprStr, fAcc, tAcc) {
    const amt = evaluateMathExpression(exprStr);
    if (!amt || amt <= 0 || !fAcc || !tAcc) return '';
    if (fAcc.currency === tAcc.currency) return String(amt);
    const usd = convertToUsd(amt, fAcc.currency, liveRates, 'parallel');
    const converted = convertUsdToAsset(usd, tAcc.currency, liveRates, 'parallel');
    return converted > 0 ? String(Number(converted.toFixed(4))) : '';
  }

  function handleSubmit(e) {
    e.preventDefault();
    if (form.type === 'transfer') {
      setTransferError('');
      const fromAcc = accounts.find((a) => a.id === form.accountId);
      const toAcc = accounts.find((a) => a.id === form.toAccountId);
      const fromAmt = evaluateMathExpression(form.amountExpr);
      const sameCur = fromAcc && toAcc && fromAcc.currency === toAcc.currency;
      const toAmt = sameCur ? fromAmt : Number(form.toAmount);
      if (!fromAcc || !toAcc) {
        setTransferError(t('trErrBoth'));
        return;
      }
      if (fromAcc.id === toAcc.id) {
        setTransferError(t('trErrSame'));
        return;
      }
      if (!fromAmt || fromAmt <= 0 || !toAmt || toAmt <= 0) {
        setTransferError(t('trErrPositive'));
        return;
      }
      if (onRecordTransfer) {
        onRecordTransfer({
          id: `tr-${Date.now()}`,
          date: form.date || getLocalTodayISO(),
          fromAccountId: fromAcc.id,
          toAccountId: toAcc.id,
          fromAmount: fromAmt,
          fromCurrency: fromAcc.currency,
          toAmount: toAmt,
          toCurrency: toAcc.currency,
          note: form.description.trim() || `${fromAcc.name} → ${toAcc.name}`,
        });
      }
      onClose();
      return;
    }

    if (!numericAmt || numericAmt <= 0) return;

    const parsedManualRate = form.customRate !== '' && Number(form.customRate) > 0 ? Number(form.customRate) : '';

    const basePayload = {
      id: form.id || `exp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type: form.type === 'income' ? 'income' : 'expense',
      date: form.date,
      category: form.category.trim() || (form.type === 'income' ? 'Other Income' : 'Other'),
      description: form.description.trim(),
      amountExpr: form.amountExpr.trim(),
      currency: form.currency,
      rateType: form.currency === 'VES' ? form.rateType : parsedManualRate ? 'custom' : 'live',
      customRate:
        form.currency === 'VES'
          ? parsedManualRate || previewCalc.appliedRate
          : parsedManualRate,
      parallelRateSnapshot:
        form.currency === 'VES'
          ? form.rateType === 'parallel' && parsedManualRate
            ? parsedManualRate
            : dayRates.parallelUsd
          : null,
      accountId: form.accountId || '',
      person: form.person || 'Home / General',
      tripId: form.type === 'income' ? '' : form.tripId || '',
      taxDeductible: form.type === 'expense' ? Boolean(form.taxDeductible) : false,
    };

    if (!form.id && form.type === 'expense' && form.split5050 && form.splitWith && form.splitWith !== form.person) {
      const halfExpr = `=(${form.amountExpr.replace(/^=/, '')})/2`;
      const rowA = {
        ...basePayload,
        id: `exp-${Date.now()}-a`,
        amountExpr: halfExpr,
        description: `${basePayload.description} (50% ${form.person})`.trim(),
      };
      const rowB = {
        ...basePayload,
        id: `exp-${Date.now()}-b`,
        amountExpr: halfExpr,
        person: form.splitWith,
        description: `${basePayload.description} (50% ${form.splitWith})`.trim(),
      };
      onSave([rowA, rowB], false);
    } else {
      onSave([basePayload], Boolean(form.id));
    }
    onClose();
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="card-header" style={{ marginBottom: 16 }}>
          <h3 className="card-title">{form.id ? t('editExpenseTitle') : t('addExpenseTitle')}</h3>
          <button type="button" className="btn btn-icon btn-sm" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          {/* Expense vs Income Toggle */}
          <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <div className="pill-group">
              <button
                type="button"
                className={`pill-btn ${form.type === 'expense' ? 'active' : ''}`}
                onClick={() =>
                  setForm((prev) => ({
                    ...prev,
                    type: 'expense',
                    category: INCOME_CATEGORIES.includes(prev.category) ? categories[0] || 'Groceries' : prev.category,
                  }))
                }
              >
                − {t('typeExpense')}
              </button>
              <button
                type="button"
                className={`pill-btn ${form.type === 'income' ? 'active' : ''}`}
                onClick={() =>
                  setForm((prev) => ({
                    ...prev,
                    type: 'income',
                    category: INCOME_CATEGORIES.includes(prev.category) ? prev.category : INCOME_CATEGORIES[0],
                    tripId: '',
                    split5050: false,
                  }))
                }
              >
                + {t('typeIncome')}
              </button>
              {!form.id && onRecordTransfer && (
                <button
                  type="button"
                  className={`pill-btn ${form.type === 'transfer' ? 'active' : ''}`}
                  onClick={() => {
                    setTransferError('');
                    setForm((prev) => {
                      const nextFrom = prev.accountId && accounts.some((a) => a.id === prev.accountId)
                        ? prev.accountId
                        : accounts[0]?.id || '';
                      const nextTo = prev.toAccountId && prev.toAccountId !== nextFrom && accounts.some((a) => a.id === prev.toAccountId)
                        ? prev.toAccountId
                        : accounts.find((a) => a.id !== nextFrom)?.id || '';
                      return {
                        ...prev,
                        type: 'transfer',
                        accountId: nextFrom,
                        toAccountId: nextTo,
                        tripId: '',
                        split5050: false,
                      };
                    });
                  }}
                >
                  ⇄ {t('typeTransfer')}
                </button>
              )}
            </div>
            {form.type === 'expense' && (
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.78rem', cursor: 'pointer', color: 'var(--text-muted)' }}>
                <input
                  type="checkbox"
                  checked={form.taxDeductible}
                  onChange={(e) => setForm({ ...form, taxDeductible: e.target.checked })}
                />
                {t('taxDeductible')}
              </label>
            )}
          </div>

          {form.type === 'transfer' ? (
            accounts.length < 2 ? (
              <div style={{ padding: 16, borderRadius: 'var(--radius-sm)', background: 'var(--bg-subtle)', color: 'var(--text-muted)', fontSize: '0.86rem' }}>
                {t('needTwoAccounts')}
              </div>
            ) : (
              <div className="form-grid">
                <div className="field">
                  <label>{t('fromAccount')}</label>
                  <select
                    className="select"
                    value={form.accountId}
                    onChange={(e) => {
                      const nextFrom = e.target.value;
                      const fAcc = accounts.find((a) => a.id === nextFrom);
                      const tAcc = accounts.find((a) => a.id === form.toAccountId);
                      setForm((prev) => ({
                        ...prev,
                        accountId: nextFrom,
                        toAmount: prev.amountExpr ? estimateTransferTarget(prev.amountExpr, fAcc, tAcc) : prev.toAmount,
                      }));
                    }}
                    required
                  >
                    <option value="">{t('selectPlaceholder')}</option>
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({formatMoney(a.balance, a.currency)})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field">
                  <label>{t('toAccount')}</label>
                  <select
                    className="select"
                    value={form.toAccountId}
                    onChange={(e) => {
                      const nextTo = e.target.value;
                      const fAcc = accounts.find((a) => a.id === form.accountId);
                      const tAcc = accounts.find((a) => a.id === nextTo);
                      setForm((prev) => ({
                        ...prev,
                        toAccountId: nextTo,
                        toAmount: prev.amountExpr ? estimateTransferTarget(prev.amountExpr, fAcc, tAcc) : prev.toAmount,
                      }));
                    }}
                    required
                  >
                    <option value="">{t('selectPlaceholder')}</option>
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name} ({formatMoney(a.balance, a.currency)})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="field">
                  <label>{t('date')}</label>
                  <input
                    type="date"
                    className="input"
                    value={form.date}
                    onChange={(e) => setForm({ ...form, date: e.target.value })}
                    required
                  />
                </div>

                <div className="field">
                  <label>
                    {isSameCurrencyTransfer
                      ? `${t('transferAmount')} (${fromTransferAcc?.currency || ''})`
                      : `${t('fromAmount')} (${fromTransferAcc?.currency || ''})`}
                  </label>
                  <input
                    type="text"
                    className="input"
                    placeholder="e.g. 500 or =200+300"
                    value={form.amountExpr}
                    onChange={(e) => {
                      const val = e.target.value;
                      setForm((prev) => ({
                        ...prev,
                        amountExpr: val,
                        toAmount: isSameCurrencyTransfer
                          ? String(evaluateMathExpression(val) || '')
                          : estimateTransferTarget(val, fromTransferAcc, toTransferAcc),
                      }));
                    }}
                    required
                    autoFocus
                  />
                </div>

                {!isSameCurrencyTransfer && (
                  <div className="field full">
                    <label>{t('toAmount')} ({toTransferAcc?.currency || ''})</label>
                    <input
                      type="number"
                      step="any"
                      className="input"
                      placeholder="Auto-estimated from live rate"
                      value={form.toAmount}
                      onChange={(e) => setForm({ ...form, toAmount: e.target.value })}
                      required
                    />
                  </div>
                )}

                <div className="field full">
                  <label>{t('transferNote')}</label>
                  <input
                    type="text"
                    className="input"
                    placeholder="e.g. Moving savings, Sold USDT on Binance, USD → EUR..."
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                  />
                </div>

                {transferError && (
                  <div className="field full" style={{ color: 'var(--danger)', fontSize: '0.82rem', fontWeight: 600 }}>
                    {transferError}
                  </div>
                )}
              </div>
            )
          ) : (
          <div className="form-grid">
            <div className="field">
              <label>{t('date')}</label>
              <input
                type="date"
                className="input"
                value={form.date}
                onChange={(e) => handleDateChange(e.target.value)}
                required
              />
            </div>

            {form.type === 'expense' && (
              <div className="field">
                <label>{t('trip')}</label>
                <select className="select" value={form.tripId} onChange={(e) => handleTripChange(e.target.value)}>
                  <option value="">{t('noTrip')}</option>
                  {trips.map((tr) => (
                    <option key={tr.id} value={tr.id}>
                      {tr.emoji || '✈️'} {tr.name} ({tr.currency})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="field">
              <label>{t('currency')}</label>
              <select
                className="select"
                value={form.currency}
                onChange={(e) => handleCurrencyChange(e.target.value)}
              >
                {ALL_ASSETS.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.flag} {c.code} — {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label>
                {t('amount')}{' '}
                {isFormula && (
                  <span className="badge badge-primary" style={{ marginLeft: 4 }}>
                    <Calculator size={11} /> = {numericAmt.toLocaleString()}
                  </span>
                )}
              </label>
              <input
                type="text"
                className="input"
                placeholder="e.g. 45.50 or =1500+14"
                value={form.amountExpr}
                onChange={(e) => setForm({ ...form, amountExpr: e.target.value })}
                required
                autoFocus
              />
            </div>

            {form.currency === 'VES' && (
              <>
                <div className="field">
                  <label>{t('rateType')}</label>
                  <select
                    className="select"
                    value={form.rateType}
                    onChange={(e) => handleRateTypeChange(e.target.value)}
                  >
                    <option value="bcvUsd">BCV USD ({dayRates.bcvUsd.toFixed(2)} Bs/$)</option>
                    <option value="bcvEur">BCV EUR ({dayRates.bcvEur.toFixed(2)} Bs/€)</option>
                    <option value="parallel">USDT / Parallel ({dayRates.parallelUsd.toFixed(2)} Bs/USDT)</option>
                  </select>
                </div>

                <div className="field">
                  <label>
                    {form.rateType === 'bcvEur'
                      ? 'Rate (Bs / €)'
                      : form.rateType === 'parallel'
                      ? 'Rate (Bs / USDT)'
                      : 'Rate (Bs / $)'}
                  </label>
                  <input
                    type="number"
                    step="any"
                    className="input"
                    placeholder={String(getDefaultVesRate(form.rateType, form.date))}
                    value={form.customRate}
                    onChange={(e) => setForm({ ...form, customRate: e.target.value })}
                    required
                  />
                </div>
              </>
            )}

            {form.currency !== 'VES' && form.currency !== 'USD' && form.currency !== 'USDT' && (
              <div className="field">
                <label>
                  {getAssetMeta(form.currency).kind === 'crypto'
                    ? `Rate (USD / 1 ${form.currency})`
                    : `Rate (${form.currency} / 1 USD)`}
                </label>
                <input
                  type="number"
                  step="any"
                  className="input"
                  placeholder={String(
                    getAssetMeta(form.currency).kind === 'crypto'
                      ? liveRates.cryptoUsd?.[form.currency] ?? ''
                      : liveRates.fiatPerUsd?.[form.currency] ?? ''
                  )}
                  value={form.customRate}
                  onChange={(e) => setForm({ ...form, customRate: e.target.value })}
                />
              </div>
            )}

            <div className="field">
              <label>{t('category')}</label>
              <input
                list="atlas-categories"
                className="input"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                required
              />
              <datalist id="atlas-categories">
                {(form.type === 'income' ? INCOME_CATEGORIES : categories).map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>

            <div className="field">
              <label>{t('account')}</label>
              <select
                className="select"
                value={form.accountId}
                onChange={(e) => setForm({ ...form, accountId: e.target.value })}
              >
                <option value="">{t('noAccountChange')}</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({formatMoney(a.balance, a.currency)})
                  </option>
                ))}
              </select>
            </div>

            <div className="field full">
              <label>{t('description')}</label>
              <input
                type="text"
                className="input"
                placeholder="e.g. Tapas in Madrid, Weekly market, Fiber internet..."
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </div>

            <div className="field">
              <label>{t('person')}</label>
              <select
                className="select"
                value={form.person}
                onChange={(e) => {
                  const nextPerson = e.target.value;
                  setForm((prev) => ({
                    ...prev,
                    person: nextPerson,
                    splitWith:
                      prev.splitWith === nextPerson
                        ? people.find((p) => p !== nextPerson) || ''
                        : prev.splitWith,
                  }));
                }}
              >
                {personOptions.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            {!form.id && form.type === 'expense' && (
              <div className="field" style={{ justifyContent: 'center' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={form.split5050}
                    onChange={(e) => setForm({ ...form, split5050: e.target.checked })}
                  />
                  <Split size={14} /> {t('split5050')}
                </label>
                {form.split5050 && (
                  <select
                    className="select"
                    value={form.splitWith}
                    onChange={(e) => setForm({ ...form, splitWith: e.target.value })}
                  >
                    {people
                      .filter((p) => p !== form.person)
                      .map((p) => (
                        <option key={p} value={p}>
                          {t('splitWith')}: {p}
                        </option>
                      ))}
                  </select>
                )}
              </div>
            )}
          </div>
          )}

          {/* Live Conversion Preview Box */}
          {form.type !== 'transfer' && numericAmt > 0 && (
            <div
              style={{
                marginTop: 14,
                padding: '12px 14px',
                borderRadius: 10,
                background: 'var(--bg-subtle)',
                border: '1px solid var(--border)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                flexWrap: 'wrap',
                fontSize: '0.84rem',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <ArrowLeftRight size={15} color="var(--primary)" />
                <span>
                  {t('officialEquiv')}:{' '}
                  <strong>
                    {formatMoney(convertFromUsd(previewCalc.officialUsd, displayCurrency, liveRates), displayCurrency)}
                  </strong>
                </span>
              </div>
              {form.currency === 'VES' && (
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <span className="badge badge-success">
                    {t('realEquiv')}:{' '}
                    {formatMoney(convertFromUsd(previewCalc.realUsd, displayCurrency, liveRates), displayCurrency)}
                  </span>
                  {previewCalc.brechaDiffUsd > 0.01 && (
                    <span className="badge badge-warning">
                      Brecha: -{formatMoney(convertFromUsd(previewCalc.brechaDiffUsd, displayCurrency, liveRates), displayCurrency)}
                    </span>
                  )}
                </div>
              )}
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
            <button type="button" className="btn" onClick={onClose}>
              {t('cancel')}
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={form.type === 'transfer' && accounts.length < 2}
            >
              {form.type === 'transfer' ? t('saveTransfer') : t('saveExpense')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
