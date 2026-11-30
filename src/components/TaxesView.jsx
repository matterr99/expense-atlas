import React, { useEffect, useMemo, useState } from 'react';
import { Scale, Plus, Calculator, ShieldAlert, CheckCircle2 } from 'lucide-react';
import {
  computeExpenseValues,
  convertFromUsd,
  convertUsdToAsset,
  formatMoney,
  getLocalTodayISO,
} from '../utils/currency';

const SPAIN_IRPF_BRACKETS_EUR = [
  { upTo: 12450, rate: 0.19, label: '€0 – €12,450 (19%)' },
  { upTo: 20200, rate: 0.24, label: '€12,450 – €20,200 (24%)' },
  { upTo: 35200, rate: 0.3, label: '€20,200 – €35,200 (30%)' },
  { upTo: 60000, rate: 0.37, label: '€35,200 – €60,000 (37%)' },
  { upTo: 300000, rate: 0.45, label: '€60,000 – €300,000 (45%)' },
  { upTo: Infinity, rate: 0.47, label: '€300,000+ (47%)' },
];

const SPAIN_CRYPTO_BRACKETS_EUR = [
  { upTo: 6000, rate: 0.19, label: '€0 – €6,000 (19%)' },
  { upTo: 50000, rate: 0.21, label: '€6,000 – €50,000 (21%)' },
  { upTo: 200000, rate: 0.23, label: '€50,000 – €200,000 (23%)' },
  { upTo: 300000, rate: 0.27, label: '€200,000 – €300,000 (27%)' },
  { upTo: Infinity, rate: 0.28, label: '€300,000+ (28%)' },
];

function computeProgressiveTax(amount, brackets) {
  let prev = 0;
  let total = 0;
  const breakdown = [];
  for (const b of brackets) {
    if (amount <= prev) break;
    const slice = Math.min(amount, b.upTo) - prev;
    const tax = slice * b.rate;
    total += tax;
    breakdown.push({ label: b.label, slice, tax, rate: b.rate });
    prev = b.upTo;
  }
  return { total, breakdown };
}

export default function TaxesView({ state, displayCurrency, t, onLogTaxPayment }) {
  const { expenses, rateHistory, liveRates } = state;

  const years = useMemo(() => {
    const set = new Set(expenses.map((e) => (e.date || '').slice(0, 4)).filter(Boolean));
    set.add(getLocalTodayISO().slice(0, 4));
    return Array.from(set).sort().reverse();
  }, [expenses]);

  const [yearFilter, setYearFilter] = useState(years[0] || getLocalTodayISO().slice(0, 4));
  const [preset, setPreset] = useState('spain_irpf'); // 'vzla_islr' | 'spain_irpf' | 'spain_crypto' | 'custom'
  const [customRatePct, setCustomRatePct] = useState('15');
  const [vzlaRatePct, setVzlaRatePct] = useState('12');
  const [igtfAmount, setIgtfAmount] = useState('100');

  useEffect(() => {
    if (yearFilter !== 'ALL' && !years.includes(yearFilter)) {
      setYearFilter(years[0] || 'ALL');
    }
  }, [years, yearFilter]);

  const toDisp = (usd) => convertFromUsd(usd, displayCurrency, liveRates);

  const summary = useMemo(() => {
    const yearItems = expenses.filter((e) =>
      yearFilter === 'ALL' ? true : (e.date || '').slice(0, 4) === yearFilter
    );

    let incomeUsd = 0;
    let cryptoIncomeUsd = 0;
    let deductibleUsd = 0;
    let taxesPaidUsd = 0;
    const taxRecords = [];

    yearItems.forEach((e) => {
      const calc = computeExpenseValues(e, rateHistory, liveRates);
      if (e.type === 'income') {
        incomeUsd += calc.officialUsd;
        if (/crypto|btc|eth|xrp|usdt|binance/i.test(`${e.category} ${e.description} ${e.currency}`)) {
          cryptoIncomeUsd += calc.officialUsd;
        }
      } else {
        const isTaxPayment = /tax|islr|impuesto|irpf|igtf|iva|hacienda|seniat/i.test(
          `${e.category} ${e.description}`
        );
        if (isTaxPayment) {
          taxesPaidUsd += calc.officialUsd;
          taxRecords.push({ ...e, kind: 'paid', usd: calc.officialUsd });
        } else if (e.taxDeductible) {
          deductibleUsd += calc.officialUsd;
          taxRecords.push({ ...e, kind: 'deductible', usd: calc.officialUsd });
        }
      }
    });

    const taxableUsd = Math.max(0, incomeUsd - deductibleUsd);
    const eurPerUsd = liveRates.fiatPerUsd?.EUR || 0.92;
    const taxableEur = convertUsdToAsset(taxableUsd, 'EUR', liveRates);
    const cryptoEur = convertUsdToAsset(cryptoIncomeUsd, 'EUR', liveRates);

    let estimatedTaxUsd = 0;
    let bracketBreakdown = [];

    if (preset === 'spain_irpf') {
      const res = computeProgressiveTax(taxableEur, SPAIN_IRPF_BRACKETS_EUR);
      estimatedTaxUsd = eurPerUsd > 0 ? res.total / eurPerUsd : res.total;
      bracketBreakdown = res.breakdown.map((b) => ({
        ...b,
        sliceDisp: toDisp(eurPerUsd > 0 ? b.slice / eurPerUsd : b.slice),
        taxDisp: toDisp(eurPerUsd > 0 ? b.tax / eurPerUsd : b.tax),
      }));
    } else if (preset === 'spain_crypto') {
      const baseEur = cryptoEur > 0 ? cryptoEur : taxableEur;
      const res = computeProgressiveTax(baseEur, SPAIN_CRYPTO_BRACKETS_EUR);
      estimatedTaxUsd = eurPerUsd > 0 ? res.total / eurPerUsd : res.total;
      bracketBreakdown = res.breakdown.map((b) => ({
        ...b,
        sliceDisp: toDisp(eurPerUsd > 0 ? b.slice / eurPerUsd : b.slice),
        taxDisp: toDisp(eurPerUsd > 0 ? b.tax / eurPerUsd : b.tax),
      }));
    } else if (preset === 'vzla_islr') {
      const r = Math.max(0, Math.min(100, Number(vzlaRatePct) || 0)) / 100;
      estimatedTaxUsd = taxableUsd * r;
    } else {
      const r = Math.max(0, Math.min(100, Number(customRatePct) || 0)) / 100;
      estimatedTaxUsd = taxableUsd * r;
    }

    const effectivePct = taxableUsd > 0 ? (estimatedTaxUsd / taxableUsd) * 100 : 0;
    const remainingUsd = Math.max(0, estimatedTaxUsd - taxesPaidUsd);
    const paidPct = estimatedTaxUsd > 0 ? Math.min(100, (taxesPaidUsd / estimatedTaxUsd) * 100) : 0;

    return {
      incomeUsd,
      cryptoIncomeUsd,
      deductibleUsd,
      taxableUsd,
      estimatedTaxUsd,
      taxesPaidUsd,
      remainingUsd,
      effectivePct,
      paidPct,
      bracketBreakdown,
      taxRecords: taxRecords.sort((a, b) => ((a.date || '') > (b.date || '') ? -1 : (a.date || '') < (b.date || '') ? 1 : 0)),
    };
  }, [expenses, rateHistory, liveRates, yearFilter, preset, customRatePct, vzlaRatePct, displayCurrency]);

  const igtfNum = Number(igtfAmount) || 0;
  const igtfFee = igtfNum * 0.03;

  return (
    <div>
      {/* Header */}
      <div className="card-header" style={{ marginBottom: 14 }}>
        <h2 className="card-title" style={{ fontSize: '1.15rem' }}>
          <Scale size={20} color="var(--primary)" /> {t('taxesTitle')}
        </h2>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <select
            className="select"
            style={{ width: 'auto' }}
            value={yearFilter}
            onChange={(e) => setYearFilter(e.target.value)}
          >
            <option value="ALL">All Years</option>
            {years.map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
          <button
            className="btn btn-primary"
            onClick={() =>
              onLogTaxPayment({
                type: 'expense',
                date: getLocalTodayISO(),
                category: 'Taxes / ISLR',
                description: preset.startsWith('spain') ? 'IRPF / Tax payment' : 'ISLR / Tax payment',
                currency: preset.startsWith('spain') ? 'EUR' : 'USD',
              })
            }
          >
            <Plus size={15} /> {t('taxLogPayment')}
          </button>
        </div>
      </div>

      {/* Disclaimer */}
      <div
        style={{
          marginBottom: 16,
          padding: '10px 14px',
          borderRadius: 'var(--radius-sm)',
          border: '1px solid var(--border)',
          background: 'var(--bg-subtle)',
          fontSize: '0.8rem',
          color: 'var(--text-muted)',
          display: 'flex',
          alignItems: 'center',
          gap: 8,
        }}
      >
        <ShieldAlert size={16} color="var(--warning)" style={{ flexShrink: 0 }} />
        <span>{t('taxesDisclaimer')}</span>
      </div>

      {/* KPI Row */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">{t('taxAnnualIncome')} ({yearFilter})</div>
          <div className="kpi-value">{formatMoney(toDisp(summary.incomeUsd), displayCurrency)}</div>
          <div className="kpi-sub">
            {t('taxDeductibleTotal')}: {formatMoney(toDisp(summary.deductibleUsd), displayCurrency)}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">{t('taxEstimatedOwed')}</div>
          <div className="kpi-value" style={{ color: 'var(--primary)' }}>
            {formatMoney(toDisp(summary.estimatedTaxUsd), displayCurrency)}
          </div>
          <div className="kpi-sub">
            <span className="badge badge-primary">
              {t('taxEffectiveRate')}: {summary.effectivePct.toFixed(1)}%
            </span>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">{t('taxAlreadyPaid')}</div>
          <div className="kpi-value" style={{ color: 'var(--accent)' }}>
            {formatMoney(toDisp(summary.taxesPaidUsd), displayCurrency)}
          </div>
          <div className="kpi-sub">{summary.paidPct.toFixed(0)}% of estimate covered</div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">{t('taxRemainingSetAside')}</div>
          <div className="kpi-value">
            {formatMoney(toDisp(summary.remainingUsd), displayCurrency)}
          </div>
          <div className="progress-track" style={{ marginTop: 4 }}>
            <div className="progress-fill" style={{ width: `${summary.paidPct}%` }} />
          </div>
        </div>
      </div>

      {/* Preset & Calculators */}
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <h3 className="card-title"><Scale size={17} color="var(--primary)" /> {t('taxProfile')}</h3>
          </div>

          <div className="pill-group" style={{ marginBottom: 16 }}>
            <button type="button" className={`pill-btn ${preset === 'spain_irpf' ? 'active' : ''}`} onClick={() => setPreset('spain_irpf')}>
              🇪🇸 Spain IRPF
            </button>
            <button type="button" className={`pill-btn ${preset === 'spain_crypto' ? 'active' : ''}`} onClick={() => setPreset('spain_crypto')}>
              🇪🇸 Spain Crypto
            </button>
            <button type="button" className={`pill-btn ${preset === 'vzla_islr' ? 'active' : ''}`} onClick={() => setPreset('vzla_islr')}>
              🇻🇪 VZLA ISLR
            </button>
            <button type="button" className={`pill-btn ${preset === 'custom' ? 'active' : ''}`} onClick={() => setPreset('custom')}>
              🌍 Custom %
            </button>
          </div>

          {preset === 'vzla_islr' && (
            <div className="field" style={{ marginBottom: 12 }}>
              <label>Estimated Effective ISLR Rate (%)</label>
              <input
                type="number"
                step="0.5"
                min="0"
                max="50"
                className="input"
                value={vzlaRatePct}
                onChange={(e) => setVzlaRatePct(e.target.value)}
              />
              <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                Tip: Venezuela ISLR (Tarifa Nº 1) ranges from 6% to 34% depending on Unidad Tributaria brackets. Set your target effective % here to track how much to reserve.
              </span>
            </div>
          )}

          {preset === 'custom' && (
            <div className="field" style={{ marginBottom: 12 }}>
              <label>Custom Tax Set-Aside Rate (%)</label>
              <input
                type="number"
                step="0.5"
                min="0"
                max="70"
                className="input"
                value={customRatePct}
                onChange={(e) => setCustomRatePct(e.target.value)}
              />
            </div>
          )}

          {summary.bracketBreakdown.length > 0 && (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Bracket</th>
                    <th className="num">Taxable Slice</th>
                    <th className="num">Est. Tax</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.bracketBreakdown.map((b) => (
                    <tr key={b.label}>
                      <td>{b.label}</td>
                      <td className="num">{formatMoney(b.sliceDisp, displayCurrency)}</td>
                      <td className="num" style={{ color: 'var(--primary)', fontWeight: 700 }}>
                        {formatMoney(b.taxDisp, displayCurrency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Venezuela IGTF 3% Calculator */}
        <div className="card">
          <div className="card-header">
            <h3 className="card-title"><Calculator size={17} color="var(--accent)" /> {t('taxIgtfTitle')}</h3>
          </div>
          <p style={{ marginTop: 0, fontSize: '0.83rem', color: 'var(--text-muted)' }}>
            Calculate the 3% IGTF surcharge when paying in foreign cash/divisas (USD/EUR) in Venezuela.
          </p>
          <div className="field" style={{ marginBottom: 14 }}>
            <label>Payment Amount (USD / EUR)</label>
            <input
              type="number"
              step="any"
              className="input"
              value={igtfAmount}
              onChange={(e) => setIgtfAmount(e.target.value)}
            />
          </div>
          <div className="calc-grid-3">
            <div style={{ padding: 10, borderRadius: 'var(--radius-sm)', background: 'var(--bg-subtle)' }}>
              <div className="kpi-label">Base</div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '1.05rem', fontWeight: 700 }}>${igtfNum.toFixed(2)}</div>
            </div>
            <div style={{ padding: 10, borderRadius: 'var(--radius-sm)', background: 'var(--primary-soft)' }}>
              <div className="kpi-label" style={{ color: 'var(--primary)' }}>IGTF (3%)</div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '1.05rem', fontWeight: 700, color: 'var(--primary)' }}>+${igtfFee.toFixed(2)}</div>
            </div>
            <div style={{ padding: 10, borderRadius: 'var(--radius-sm)', background: 'var(--bg-subtle)' }}>
              <div className="kpi-label">Total</div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '1.05rem', fontWeight: 700 }}>${(igtfNum + igtfFee).toFixed(2)}</div>
            </div>
          </div>
        </div>
      </div>

      {/* Audit Trail: Tax Payments & Deductible Expenses */}
      <div className="card">
        <div className="card-header">
          <h3 className="card-title"><CheckCircle2 size={17} color="var(--accent)" /> Tax Payments & Deductible Expenses ({yearFilter})</h3>
        </div>
        {summary.taxRecords.length === 0 ? (
          <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', margin: 0 }}>
            No tax payments or deductible expenses logged yet. Log a payment with the button above, or check &quot;Tax-deductible expense&quot; when adding medical/work expenses.
          </p>
        ) : (
          <div className="table-wrap">
            <table className="tx-table tx-compact">
              <colgroup>
                <col style={{ width: '96px' }} />
                <col style={{ width: '108px' }} />
                <col style={{ width: '18%' }} />
                <col />
                <col style={{ width: '120px' }} />
              </colgroup>
              <thead>
                <tr>
                  <th>{t('date')}</th>
                  <th>Type</th>
                  <th>{t('category')}</th>
                  <th>{t('description')}</th>
                  <th className="num">{t('valueInDisplay')} ({displayCurrency})</th>
                </tr>
              </thead>
              <tbody>
                {summary.taxRecords.map((r) => (
                  <tr key={r.id}>
                    <td>{r.date}</td>
                    <td>
                      <span className={`badge ${r.kind === 'paid' ? 'badge-primary' : 'badge-success'}`}>
                        {r.kind === 'paid' ? 'Tax Paid' : 'Deductible'}
                      </span>
                    </td>
                    <td>{r.category}</td>
                    <td>{r.description || '—'}</td>
                    <td className="num">{formatMoney(toDisp(r.usd), displayCurrency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
