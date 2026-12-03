import React, { useEffect, useState } from 'react';
import {
  Landmark,
  Coins,
  CreditCard,
  Banknote,
  Plus,
  ArrowLeftRight,
  Trash2,
  Pencil,
  RefreshCw,
} from 'lucide-react';
import {
  ALL_ASSETS,
  CRYPTO_ASSETS,
  convertFromUsd,
  convertToUsd,
  convertUsdToAsset,
  formatMoney,
  getAssetMeta,
  getLocalTodayISO,
} from '../utils/currency';

export default function WalletsView({
  state,
  displayCurrency,
  t,
  onSaveAccount,
  onDeleteAccount,
  onRecordTransfer,
  onDeleteTransfer,
  onUpdateCryptoPrice,
  onRefreshRates,
  refreshing,
}) {
  const { accounts, transfers, liveRates } = state;

  const [showAccForm, setShowAccForm] = useState(false);
  const [editingAcc, setEditingAcc] = useState(null);
  const [accForm, setAccForm] = useState({
    name: '',
    type: 'bank',
    currency: 'USD',
    balance: '',
    customSymbol: '',
  });

  const [trForm, setTrForm] = useState({
    date: getLocalTodayISO(),
    fromAccountId: accounts[0]?.id || '',
    toAccountId: accounts[1]?.id || '',
    fromAmount: '',
    toAmount: '',
    note: '',
  });
  const [trError, setTrError] = useState('');

  useEffect(() => {
    setTrForm((prev) => {
      const fromValid = accounts.some((a) => a.id === prev.fromAccountId);
      const toValid = accounts.some((a) => a.id === prev.toAccountId);
      const nextFrom = fromValid ? prev.fromAccountId : accounts[0]?.id || '';
      const nextTo = toValid
        ? prev.toAccountId
        : accounts.find((a) => a.id !== nextFrom)?.id || accounts[1]?.id || '';
      if (nextFrom === prev.fromAccountId && nextTo === prev.toAccountId) return prev;
      return { ...prev, fromAccountId: nextFrom, toAccountId: nextTo };
    });
  }, [accounts]);

  const toDisp = (usd) => convertFromUsd(usd, displayCurrency, liveRates);

  const fiatAccounts = accounts.filter((a) => a.type !== 'crypto' && getAssetMeta(a.currency).kind !== 'crypto');
  const cryptoAccounts = accounts.filter((a) => a.type === 'crypto' || getAssetMeta(a.currency).kind === 'crypto');

  const totalFiatUsd = fiatAccounts.reduce((s, a) => s + convertToUsd(a.balance, a.currency, liveRates), 0);
  const totalCryptoUsd = cryptoAccounts.reduce((s, a) => s + convertToUsd(a.balance, a.currency, liveRates), 0);

  function openNewAccount() {
    setEditingAcc(null);
    setAccForm({ name: '', type: 'bank', currency: 'USD', balance: '', customSymbol: '' });
    setShowAccForm(true);
  }

  function openEditAccount(acc) {
    setEditingAcc(acc);
    const isKnown = ALL_ASSETS.some((x) => x.code === acc.currency);
    setAccForm({
      name: acc.name,
      type: acc.type,
      currency: isKnown ? acc.currency : 'CUSTOM',
      balance: String(acc.balance),
      customSymbol: isKnown ? '' : acc.currency,
    });
    setShowAccForm(true);
  }

  function submitAccount(e) {
    e.preventDefault();
    const assetCode =
      accForm.currency === 'CUSTOM'
        ? accForm.customSymbol.trim().toUpperCase() || 'TOKEN'
        : accForm.currency;
    onSaveAccount({
      id: editingAcc ? editingAcc.id : `acc-${Date.now()}`,
      name: accForm.name.trim() || `${assetCode} Wallet`,
      type: accForm.type,
      currency: assetCode,
      balance: Number(accForm.balance) || 0,
    });
    setShowAccForm(false);
  }

  const fromAccObj = accounts.find((a) => a.id === trForm.fromAccountId) || null;
  const toAccObj = accounts.find((a) => a.id === trForm.toAccountId) || null;
  const isSameCurrencyTransfer = Boolean(
    fromAccObj && toAccObj && fromAccObj.currency === toAccObj.currency
  );

  function estimateReceivedAmount(fromAmtStr, fromAcc, toAcc) {
    const amt = Number(fromAmtStr);
    if (!amt || amt <= 0 || !fromAcc || !toAcc) return '';
    if (fromAcc.currency === toAcc.currency) return String(amt);
    const usd = convertToUsd(amt, fromAcc.currency, liveRates, 'parallel');
    const target = convertUsdToAsset(usd, toAcc.currency, liveRates, 'parallel');
    return target > 0 ? String(Number(target.toFixed(4))) : '';
  }

  function handleFromAmountChange(val) {
    setTrForm((prev) => ({
      ...prev,
      fromAmount: val,
      toAmount: isSameCurrencyTransfer
        ? val
        : estimateReceivedAmount(val, fromAccObj, toAccObj),
    }));
  }

  function handleTransferAccountChange(field, nextId) {
    setTrForm((prev) => {
      const nextFromId = field === 'fromAccountId' ? nextId : prev.fromAccountId;
      const nextToId = field === 'toAccountId' ? nextId : prev.toAccountId;
      const fAcc = accounts.find((a) => a.id === nextFromId);
      const tAcc = accounts.find((a) => a.id === nextToId);
      const nextToAmt =
        prev.fromAmount && fAcc && tAcc
          ? estimateReceivedAmount(prev.fromAmount, fAcc, tAcc)
          : prev.toAmount;
      return {
        ...prev,
        [field]: nextId,
        toAmount: nextToAmt,
      };
    });
  }

  function submitTransfer(e) {
    e.preventDefault();
    setTrError('');
    const fromAcc = accounts.find((a) => a.id === trForm.fromAccountId);
    const toAcc = accounts.find((a) => a.id === trForm.toAccountId);
    const fromAmt = Number(trForm.fromAmount);
    const sameCur = fromAcc && toAcc && fromAcc.currency === toAcc.currency;
    const toAmt = sameCur ? fromAmt : Number(trForm.toAmount);
    if (!fromAcc || !toAcc) {
      setTrError(t('trErrBoth'));
      return;
    }
    if (fromAcc.id === toAcc.id) {
      setTrError(t('trErrSame'));
      return;
    }
    if (!fromAmt || fromAmt <= 0 || !toAmt || toAmt <= 0) {
      setTrError(t('trErrPositive'));
      return;
    }

    onRecordTransfer({
      id: `tr-${Date.now()}`,
      date: trForm.date || getLocalTodayISO(),
      fromAccountId: fromAcc.id,
      toAccountId: toAcc.id,
      fromAmount: fromAmt,
      fromCurrency: fromAcc.currency,
      toAmount: toAmt,
      toCurrency: toAcc.currency,
      note: trForm.note.trim() || `${fromAcc.name} → ${toAcc.name}`,
    });
    setTrForm((prev) => ({ ...prev, fromAmount: '', toAmount: '', note: '' }));
  }

  function renderIcon(type) {
    if (type === 'crypto') return <Coins size={18} color="var(--warning)" />;
    if (type === 'card') return <CreditCard size={18} color="var(--accent)" />;
    if (type === 'cash') return <Banknote size={18} color="var(--success)" />;
    return <Landmark size={18} color="var(--primary)" />;
  }

  return (
    <div>
      {/* Net Worth Summary Banner */}
      <div className="kpi-grid-3">
        <div className="kpi-card">
          <div className="kpi-label">{t('netWorth')}</div>
          <div className="kpi-value">{formatMoney(toDisp(totalFiatUsd + totalCryptoUsd), displayCurrency)}</div>
          <div className="kpi-sub">{accounts.length} {t('walletsCountSub')}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">{t('fiatTotal')}</div>
          <div className="kpi-value">{formatMoney(toDisp(totalFiatUsd), displayCurrency)}</div>
          <div className="kpi-sub">{fiatAccounts.length} {t('fiatCountSub')}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">{t('cryptoTotal')}</div>
          <div className="kpi-value">{formatMoney(toDisp(totalCryptoUsd), displayCurrency)}</div>
          <div className="kpi-sub">{cryptoAccounts.length} {t('cryptoCountSub')}</div>
        </div>
      </div>

      {/* Live Crypto Prices Strip */}
      <div className="card" style={{ marginBottom: 16 }}>
        <div className="card-header">
          <h3 className="card-title"><Coins size={17} color="var(--warning)" /> {t('cryptoPricesTitle')} (USD)</h3>
          <button className="btn btn-sm" onClick={onRefreshRates} disabled={refreshing}>
            <RefreshCw size={13} /> {refreshing ? t('updatingRates') : t('refreshRates')}
          </button>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10 }}>
          {[
            ...CRYPTO_ASSETS,
            ...cryptoAccounts
              .filter((a) => !CRYPTO_ASSETS.some((c) => c.code === a.currency))
              .map((a) => ({ code: a.currency, flag: '🪙', name: `${a.currency} (Custom)` })),
          ].map((c) => (
            <div
              key={c.code}
              style={{
                padding: '10px 12px',
                borderRadius: 10,
                border: '1px solid var(--border)',
                background: 'var(--bg)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
              }}
            >
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>{c.flag} {c.code}</div>
                <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>{c.name}</div>
              </div>
              <input
                type="number"
                step="any"
                className="input"
                style={{ width: 92, padding: '5px 8px', textAlign: 'right', fontWeight: 700 }}
                value={liveRates.cryptoUsd?.[c.code] ?? ''}
                placeholder="0.00"
                onChange={(e) => onUpdateCryptoPrice(c.code, Number(e.target.value) || 0)}
                title={`Edit ${c.code} price in USD`}
              />
            </div>
          ))}
        </div>
      </div>

      {/* Accounts List + Add Account */}
      <div className="card" style={{ marginBottom: 16 }}>
        <div className="card-header">
          <h3 className="card-title">{t('walletsTitle')}</h3>
          <button className="btn btn-primary btn-sm" onClick={openNewAccount}>
            <Plus size={14} /> {t('addAccount')}
          </button>
        </div>

        {showAccForm && (
          <form
            onSubmit={submitAccount}
            style={{
              padding: 14,
              marginBottom: 16,
              borderRadius: 12,
              background: 'var(--bg-subtle)',
              border: '1px solid var(--border)',
            }}
          >
            <div className="form-grid">
              <div className="field">
                <label>{t('accountName')}</label>
                <input
                  className="input"
                  placeholder="e.g. Banesco Bs, Revolut Spain EUR, XRP Vault"
                  value={accForm.name}
                  onChange={(e) => setAccForm({ ...accForm, name: e.target.value })}
                  required
                />
              </div>
              <div className="field">
                <label>{t('accountType')}</label>
                <select className="select" value={accForm.type} onChange={(e) => setAccForm({ ...accForm, type: e.target.value })}>
                  <option value="bank">{t('typeBank')}</option>
                  <option value="card">{t('typeCard')}</option>
                  <option value="cash">{t('typeCash')}</option>
                  <option value="crypto">{t('typeCrypto')}</option>
                </select>
              </div>
              <div className="field">
                <label>{t('asset')}</label>
                <select className="select" value={accForm.currency} onChange={(e) => setAccForm({ ...accForm, currency: e.target.value })}>
                  {ALL_ASSETS.map((a) => (
                    <option key={a.code} value={a.code}>
                      {a.flag} {a.code} — {a.name}
                    </option>
                  ))}
                  <option value="CUSTOM">🪙 Custom Token / Currency...</option>
                </select>
              </div>
              {accForm.currency === 'CUSTOM' && (
                <div className="field">
                  <label>Custom Symbol (e.g. SOL, ADA)</label>
                  <input
                    className="input"
                    value={accForm.customSymbol}
                    onChange={(e) => setAccForm({ ...accForm, customSymbol: e.target.value })}
                    required
                  />
                </div>
              )}
              <div className="field">
                <label>{t('balance')}</label>
                <input
                  type="number"
                  step="any"
                  className="input"
                  placeholder="0.00"
                  value={accForm.balance}
                  onChange={(e) => setAccForm({ ...accForm, balance: e.target.value })}
                  required
                />
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 12 }}>
              <button type="button" className="btn btn-sm" onClick={() => setShowAccForm(false)}>{t('cancel')}</button>
              <button type="submit" className="btn btn-primary btn-sm">{t('saveAccount')}</button>
            </div>
          </form>
        )}

        <div className="grid-3" style={{ marginBottom: 0 }}>
          {accounts.map((acc) => {
            const usd = convertToUsd(acc.balance, acc.currency, liveRates);
            const meta = getAssetMeta(acc.currency);
            return (
              <div
                key={acc.id}
                style={{
                  border: '1px solid var(--border)',
                  borderRadius: 12,
                  padding: 14,
                  background: 'var(--bg)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1 }}>
                    {renderIcon(acc.type)}
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 700, fontSize: '0.92rem', overflowWrap: 'anywhere' }}>{acc.name}</div>
                      <span className="badge">{meta.flag} {acc.currency}</span>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                    <button className="btn btn-sm btn-icon" onClick={() => openEditAccount(acc)} title="Edit" aria-label="Edit account"><Pencil size={13} /></button>
                    <button className="btn btn-sm btn-icon btn-danger" onClick={() => onDeleteAccount(acc.id)} title="Delete" aria-label="Delete account"><Trash2 size={13} /></button>
                  </div>
                </div>
                <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.35rem', fontWeight: 700, letterSpacing: '-0.03em', fontVariantNumeric: 'tabular-nums', color: 'var(--text)' }}>
                  {formatMoney(acc.balance, acc.currency)}
                </div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.76rem', color: 'var(--accent)' }}>
                  ≈ {formatMoney(toDisp(usd), displayCurrency)}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Transfer / Currency Exchange Tool */}
      <div className="grid-2">
        <div className="card">
          <div className="card-header">
            <h3 className="card-title"><ArrowLeftRight size={17} color="var(--primary)" /> {t('transferExchange')}</h3>
          </div>
          <form onSubmit={submitTransfer} className="form-grid">
            <div className="field">
              <label>{t('fromAccount')}</label>
              <select
                className="select"
                value={trForm.fromAccountId}
                onChange={(e) => handleTransferAccountChange('fromAccountId', e.target.value)}
                required
              >
                <option value="">{t('selectPlaceholder')}</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.name} ({a.currency})</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>{t('toAccount')}</label>
              <select
                className="select"
                value={trForm.toAccountId}
                onChange={(e) => handleTransferAccountChange('toAccountId', e.target.value)}
                required
              >
                <option value="">{t('selectPlaceholder')}</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.name} ({a.currency})</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>{t('date')}</label>
              <input
                type="date"
                className="input"
                value={trForm.date}
                onChange={(e) => setTrForm({ ...trForm, date: e.target.value })}
              />
            </div>
            <div className="field">
              <label>
                {isSameCurrencyTransfer
                  ? `${t('transferAmount')} (${fromAccObj?.currency || ''})`
                  : `${t('fromAmount')} (${fromAccObj?.currency || ''})`}
              </label>
              <input
                type="number"
                step="any"
                className="input"
                placeholder="e.g. 200"
                value={trForm.fromAmount}
                onChange={(e) => handleFromAmountChange(e.target.value)}
                required
              />
            </div>
            {!isSameCurrencyTransfer && (
              <div className="field full">
                <label>{t('toAmount')} ({toAccObj?.currency || ''})</label>
                <input
                  type="number"
                  step="any"
                  className="input"
                  placeholder="e.g. 13600"
                  value={trForm.toAmount}
                  onChange={(e) => setTrForm({ ...trForm, toAmount: e.target.value })}
                  required
                />
              </div>
            )}
            <div className="field full">
              <label>{t('transferNote')}</label>
              <input
                className="input"
                placeholder="e.g. Moving savings, Sold USDT on Binance P2P, USD → EUR..."
                value={trForm.note}
                onChange={(e) => setTrForm({ ...trForm, note: e.target.value })}
              />
            </div>
            {trError && (
              <div className="field full" style={{ color: 'var(--danger)', fontSize: '0.8rem', fontWeight: 600 }}>
                {trError}
              </div>
            )}
            <div className="field full">
              <button type="submit" className="btn btn-primary">{t('executeTransfer')}</button>
            </div>
          </form>
        </div>

        <div className="card">
          <div className="card-header">
            <h3 className="card-title">{t('recentTransfers')}</h3>
          </div>
          {transfers.length === 0 ? (
            <p style={{ color: 'var(--text-muted)', fontSize: '0.86rem' }}>
              {t('noTransfersYet')}
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {transfers.slice(0, 8).map((tr) => (
                <div
                  key={tr.id}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 10,
                    border: '1px solid var(--border)',
                    background: 'var(--bg)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: 10,
                    alignItems: 'center',
                    fontSize: '0.84rem',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700 }}>
                      {formatMoney(tr.fromAmount, tr.fromCurrency)} → {formatMoney(tr.toAmount, tr.toCurrency)}
                    </div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                      {tr.date} · {tr.note}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    {tr.fromCurrency !== tr.toCurrency && (
                      <span className="badge badge-primary">
                        {(tr.toAmount / (tr.fromAmount || 1)).toFixed(2)}x
                      </span>
                    )}
                    {onDeleteTransfer && (
                      <button
                        type="button"
                        className="btn btn-sm btn-icon btn-danger"
                        onClick={() => onDeleteTransfer(tr.id)}
                        title="Delete & reverse balances"
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
