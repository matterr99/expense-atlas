import * as XLSX from 'xlsx';
import { computeExpenseValues, convertToUsd, getLocalTodayISO } from './currency';

/**
 * Export full Expense Atlas state to a clean multi-sheet Excel (.xlsx) workbook.
 */
export function exportAtlasToExcel(state) {
  const wb = XLSX.utils.book_new();

  // 1. Expenses Sheet
  const expRows = state.expenses.map((e) => {
    const calc = computeExpenseValues(e, state.rateHistory, state.liveRates);
    const acc = state.accounts.find((a) => a.id === e.accountId);
    const trip = state.trips.find((t) => t.id === e.tripId);
    return {
      Type: e.type || 'expense',
      Date: e.date,
      Category: e.category,
      Description: e.description,
      AmountExpr: e.amountExpr,
      AmountNumeric: calc.numericAmount,
      Currency: e.currency,
      RateType: e.rateType || 'live',
      AppliedRate: calc.appliedRate || '',
      OfficialUSD: Number(calc.officialUsd.toFixed(2)),
      RealParallelUSD: Number(calc.realUsd.toFixed(2)),
      BrechaDiffUSD: Number(calc.brechaDiffUsd.toFixed(2)),
      Account: acc ? acc.name : '',
      Person: e.person || 'Home / General',
      Trip: trip ? trip.name : '',
      TaxDeductible: e.taxDeductible ? 'Yes' : '',
    };
  });
  const wsExp = XLSX.utils.json_to_sheet(expRows);
  XLSX.utils.book_append_sheet(wb, wsExp, 'Expenses');

  // 2. Wallets & Crypto Sheet
  const accRows = state.accounts.map((a) => ({
    Name: a.name,
    Type: a.type,
    Asset: a.currency,
    Balance: a.balance,
    ValueUSD: Number(convertToUsd(a.balance, a.currency, state.liveRates).toFixed(2)),
  }));
  const wsAcc = XLSX.utils.json_to_sheet(accRows);
  XLSX.utils.book_append_sheet(wb, wsAcc, 'Wallets & Crypto');

  // 3. Trips Sheet
  const tripRows = state.trips.map((t) => ({
    Name: t.name,
    Destination: t.destination,
    StartDate: t.startDate,
    EndDate: t.endDate,
    Currency: t.currency,
    Budget: t.budget,
  }));
  const wsTrips = XLSX.utils.json_to_sheet(tripRows);
  XLSX.utils.book_append_sheet(wb, wsTrips, 'Trips');

  // 4. Exchange Rates Sheet
  const rateRows = state.rateHistory.map((r) => ({
    Date: r.date,
    BCV_USD: r.bcvUsd,
    BCV_EUR: r.bcvEur,
    Parallel_USDT: r.parallelUsd,
    BrechaPct: r.bcvUsd > 0 ? Number((((r.parallelUsd - r.bcvUsd) / r.bcvUsd) * 100).toFixed(2)) : 0,
  }));
  const wsRates = XLSX.utils.json_to_sheet(rateRows);
  XLSX.utils.book_append_sheet(wb, wsRates, 'Exchange Rates');

  // 5. Person Summary Sheet (expenses only)
  const byPerson = {};
  state.expenses.forEach((e) => {
    if (e.type === 'income') return;
    const p = e.person || 'Home / General';
    const calc = computeExpenseValues(e, state.rateHistory, state.liveRates);
    if (!byPerson[p]) byPerson[p] = { Person: p, Count: 0, OfficialUSD: 0, RealParallelUSD: 0 };
    byPerson[p].Count += 1;
    byPerson[p].OfficialUSD += calc.officialUsd;
    byPerson[p].RealParallelUSD += calc.realUsd;
  });
  const personRows = Object.values(byPerson).map((r) => ({
    ...r,
    OfficialUSD: Number(r.OfficialUSD.toFixed(2)),
    RealParallelUSD: Number(r.RealParallelUSD.toFixed(2)),
  }));
  const wsPerson = XLSX.utils.json_to_sheet(personRows);
  XLSX.utils.book_append_sheet(wb, wsPerson, 'By Person');

  // 6. Transfers Sheet
  if (Array.isArray(state.transfers) && state.transfers.length > 0) {
    const trRows = state.transfers.map((tr) => {
      const fromAcc = state.accounts.find((a) => a.id === tr.fromAccountId);
      const toAcc = state.accounts.find((a) => a.id === tr.toAccountId);
      return {
        Date: tr.date,
        FromAccount: fromAcc ? fromAcc.name : tr.fromAccountId,
        FromAmount: tr.fromAmount,
        FromCurrency: tr.fromCurrency,
        ToAccount: toAcc ? toAcc.name : tr.toAccountId,
        ToAmount: tr.toAmount,
        ToCurrency: tr.toCurrency,
        Note: tr.note || '',
      };
    });
    const wsTransfers = XLSX.utils.json_to_sheet(trRows);
    XLSX.utils.book_append_sheet(wb, wsTransfers, 'Transfers');
  }

  const filename = `Expense-Atlas-${getLocalTodayISO()}.xlsx`;
  XLSX.writeFile(wb, filename);
}

/**
 * Export full state as a lossless JSON backup file.
 */
export function exportAtlasToJson(state) {
  const payload = {
    app: 'expense-atlas',
    version: 1,
    exportedAt: new Date().toISOString(),
    data: state,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `expense-atlas-backup-${getLocalTodayISO()}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

function normalizeExcelDate(raw) {
  if (!raw && raw !== 0) return getLocalTodayISO();
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return raw.toISOString().slice(0, 10);
  }
  if (typeof raw === 'number' && raw > 20000 && raw < 80000) {
    // Excel serial date (days since 1899-12-30)
    const utcMs = Math.round((raw - 25569) * 86400 * 1000);
    return new Date(utcMs).toISOString().slice(0, 10);
  }
  const s = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](20\d{2})$/);
  if (dmy) return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  return getLocalTodayISO();
}

/**
 * Import either:
 *  - Expense Atlas JSON backup
 *  - Legacy app-gastos initial-data.json format (expenses with montoBs / montoUsd / tasa / motivo / persona)
 *  - Excel (.xlsx) exported from Expense Atlas OR legacy app-gastos
 */
export async function importFileToAtlas(file) {
  const name = file.name.toLowerCase();

  if (name.endsWith('.json')) {
    const text = await file.text();
    const parsed = JSON.parse(text);

    // Expense Atlas native JSON backup
    if (parsed.app === 'expense-atlas' && parsed.data) {
      return { kind: 'full', state: parsed.data };
    }

    // Legacy app-gastos JSON format (initial-data.json or localStorage dump)
    if (Array.isArray(parsed.expenses)) {
      const migratedExpenses = parsed.expenses.map((e, idx) => {
        const hasBs = e.montoBs && String(e.montoBs).trim() !== '';
        return {
          id: e.id || `imp-${Date.now()}-${idx}`,
          date: e.fecha || e.date || getLocalTodayISO(),
          category: e.motivo || e.category || 'Other',
          description: e.descripcion || e.description || '',
          amountExpr: hasBs ? String(e.montoBs) : String(e.montoUsd || e.amountExpr || '0'),
          currency: hasBs ? 'VES' : e.currency || 'USD',
          rateType: hasBs ? 'custom' : 'live',
          customRate: hasBs ? Number(e.tasa) || '' : '',
          accountId: '',
          person: e.persona || e.person || 'Home / General',
          tripId: e.tripId || '',
        };
      });

      const migratedRates = (parsed.rates || []).map((r) => ({
        date: r.fecha || r.date,
        bcvUsd: Number(r.usd || r.bcvUsd) || 0,
        bcvEur: Number(r.eur || r.bcvEur) || 0,
        parallelUsd: Number(r.parallelUsd || r.paralelo || (r.usd ? Number(r.usd) * 1.15 : 0)),
      })).filter((r) => r.date && r.bcvUsd > 0);

      return {
        kind: 'partial',
        expenses: migratedExpenses,
        rateHistory: migratedRates,
        people: parsed.personas || parsed.people || [],
        categories: parsed.motivos || parsed.categories || [],
      };
    }

    throw new Error('Unrecognized JSON format.');
  }

  // Excel (.xlsx / .xls)
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const sheetName =
    wb.SheetNames.find((s) => /^expenses$/i.test(s)) ||
    wb.SheetNames.find((s) => /gastos/i.test(s)) ||
    wb.SheetNames[0];
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { defval: '' });

  const importedExpenses = rows
    .map((r, idx) => {
      // Expense Atlas format
      if (r.Date && (r.AmountExpr !== undefined || r.AmountNumeric !== undefined)) {
        return {
          id: `xlsx-${Date.now()}-${idx}`,
          type: String(r.Type || 'expense').toLowerCase() === 'income' ? 'income' : 'expense',
          date: normalizeExcelDate(r.Date),
          category: String(r.Category || 'Other'),
          description: String(r.Description || ''),
          amountExpr: String(r.AmountExpr || r.AmountNumeric || '0'),
          currency: String(r.Currency || 'USD'),
          rateType: String(r.RateType || 'live'),
          customRate: r.AppliedRate ? Number(r.AppliedRate) : '',
          accountId: '',
          person: String(r.Person || 'Home / General'),
          tripId: '',
          taxDeductible: String(r.TaxDeductible || '').toLowerCase() === 'yes',
        };
      }
      // Legacy app-gastos Excel columns (Fecha, Motivo, Descripcion, Monto Bs., Monto $, Tasa del dia, Persona)
      const fecha = r.Fecha || r.FECHA || '';
      const montoBs = r['Monto Bs.'] || r['Monto Bs'] || r['Monto (Bs)'] || r.Bs || '';
      const montoUsd = r['Monto $'] || r['Monto ($)'] || r.USD || '';
      if (!fecha && !montoBs && !montoUsd) return null;
      const hasBs = String(montoBs).trim() !== '';
      return {
        id: `xlsx-${Date.now()}-${idx}`,
        date: normalizeExcelDate(fecha),
        category: String(r.Motivo || r.MOTIVO || 'Other'),
        description: String(r.Descripcion || r.Descripción || r.DESCRIPCION || ''),
        amountExpr: hasBs ? String(montoBs) : String(montoUsd || '0'),
        currency: hasBs ? 'VES' : 'USD',
        rateType: hasBs ? 'custom' : 'live',
        customRate: Number(r.Tasa || r.TASA || r['Tasa del dia'] || r['Tasa del día'] || 0) || '',
        accountId: '',
        person: String(r.Persona || r.PERSONA || 'Home / General'),
        tripId: '',
      };
    })
    .filter(Boolean);

  return {
    kind: 'partial',
    expenses: importedExpenses,
  };
}
