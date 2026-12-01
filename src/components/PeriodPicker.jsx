import React, { useMemo } from 'react';
import { Calendar } from 'lucide-react';
import { extractAvailablePeriods } from '../utils/periodFilter';
import { getLocalTodayISO } from '../utils/currency';

const WEEK_PRESETS = ['2', '4', '8', '12'];

export default function PeriodPicker({ items = [], period, onChange, t }) {
  const available = useMemo(() => extractAvailablePeriods(items), [items]);

  function handleModeChange(newMode) {
    if (newMode === 'all') {
      onChange({ mode: 'all', value: '', from: '', to: '' });
    } else if (newMode === 'week') {
      onChange({ mode: 'week', value: available.weeks[0] || '', from: '', to: '' });
    } else if (newMode === 'weeks') {
      onChange({ mode: 'weeks', value: '4', from: '', to: '' });
    } else if (newMode === 'month') {
      onChange({ mode: 'month', value: available.months[0] || '', from: '', to: '' });
    } else if (newMode === 'quarter') {
      onChange({ mode: 'quarter', value: available.quarters[0] || '', from: '', to: '' });
    } else if (newMode === 'year') {
      onChange({ mode: 'year', value: available.years[0] || '', from: '', to: '' });
    } else if (newMode === 'custom') {
      const today = getLocalTodayISO();
      const startOfYear = `${today.slice(0, 4)}-01-01`;
      onChange({ mode: 'custom', value: '', from: period.from || startOfYear, to: period.to || today });
    }
  }

  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', maxWidth: '100%' }}>
      <div className="pill-group" title={t('periodLabel')}>
        {[
          { id: 'all', label: t('periodAll') },
          { id: 'week', label: t('periodWeek') },
          { id: 'weeks', label: t('periodWeeks') },
          { id: 'month', label: t('periodMonth') },
          { id: 'quarter', label: t('periodQuarter') },
          { id: 'year', label: t('periodYear') },
          { id: 'custom', label: t('periodCustom') },
        ].map((opt) => (
          <button
            key={opt.id}
            type="button"
            className={`pill-btn ${period.mode === opt.id ? 'active' : ''}`}
            onClick={() => handleModeChange(opt.id)}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {period.mode === 'week' && (
        <select
          className="select"
          style={{ width: 'auto', minWidth: 125 }}
          value={period.value}
          onChange={(e) => onChange({ ...period, value: e.target.value })}
        >
          {available.weeks.map((w) => (
            <option key={w} value={w}>{w}</option>
          ))}
        </select>
      )}

      {period.mode === 'weeks' && (
        <select
          className="select"
          style={{ width: 'auto', minWidth: 135 }}
          value={period.value || '4'}
          onChange={(e) => onChange({ ...period, value: e.target.value })}
        >
          {WEEK_PRESETS.map((n) => (
            <option key={n} value={n}>
              {t('periodLast')} {n} {t('periodWeeksUnit')}
            </option>
          ))}
        </select>
      )}

      {period.mode === 'month' && (
        <select
          className="select"
          style={{ width: 'auto', minWidth: 125 }}
          value={period.value}
          onChange={(e) => onChange({ ...period, value: e.target.value })}
        >
          {available.months.map((m) => (
            <option key={m} value={m}>{m}</option>
          ))}
        </select>
      )}

      {period.mode === 'quarter' && (
        <select
          className="select"
          style={{ width: 'auto', minWidth: 125 }}
          value={period.value}
          onChange={(e) => onChange({ ...period, value: e.target.value })}
        >
          {available.quarters.map((q) => (
            <option key={q} value={q}>{q}</option>
          ))}
        </select>
      )}

      {period.mode === 'year' && (
        <select
          className="select"
          style={{ width: 'auto', minWidth: 105 }}
          value={period.value}
          onChange={(e) => onChange({ ...period, value: e.target.value })}
        >
          {available.years.map((y) => (
            <option key={y} value={y}>{y}</option>
          ))}
        </select>
      )}

      {period.mode === 'custom' && (
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <Calendar size={14} color="var(--text-muted)" />
          <input
            type="date"
            className="input"
            style={{ width: 'auto', padding: '6px 9px' }}
            value={period.from || ''}
            onChange={(e) => onChange({ ...period, from: e.target.value })}
          />
          <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem' }}>→</span>
          <input
            type="date"
            className="input"
            style={{ width: 'auto', padding: '6px 9px' }}
            value={period.to || ''}
            onChange={(e) => onChange({ ...period, to: e.target.value })}
          />
        </div>
      )}
    </div>
  );
}
