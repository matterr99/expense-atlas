/**
 * Anonymized, realistic demo dataset for friends testing Expense Atlas in the browser.
 * Showcases: Venezuela BCV vs. Parallel/USDT rates, Spain 2026 trip in EUR,
 * Bank accounts + Crypto wallets (USDT, BTC, ETH, XRP), split expenses, and recurring bills.
 */
export function buildDemoData() {
  const accounts = [
    { id: 'acc-bs', name: 'Banesco (VES)', type: 'bank', currency: 'VES', balance: 48500 },
    { id: 'acc-usd', name: 'US Checking (USD)', type: 'bank', currency: 'USD', balance: 2450 },
    { id: 'acc-eur', name: 'Revolut Travel (EUR)', type: 'card', currency: 'EUR', balance: 1320 },
    { id: 'acc-cash', name: 'Cash USD', type: 'cash', currency: 'USD', balance: 340 },
    { id: 'acc-usdt', name: 'Binance (USDT)', type: 'crypto', currency: 'USDT', balance: 1850 },
    { id: 'acc-btc', name: 'Hardware Wallet (BTC)', type: 'crypto', currency: 'BTC', balance: 0.042 },
    { id: 'acc-eth', name: 'Staking Wallet (ETH)', type: 'crypto', currency: 'ETH', balance: 0.45 },
    { id: 'acc-xrp', name: 'XRP Vault (XRP)', type: 'crypto', currency: 'XRP', balance: 850 },
  ];

  const trips = [
    {
      id: 'trip-spain',
      name: 'Spain 2026',
      emoji: '🇪🇸',
      destination: 'Madrid & Barcelona, Spain',
      startDate: '2026-11-10',
      endDate: '2026-11-24',
      currency: 'EUR',
      budget: 2200,
    },
  ];

  const rateHistory = [
    { date: '2026-09-01', bcvUsd: 46.2, bcvEur: 50.1, parallelUsd: 55.8 },
    { date: '2026-09-15', bcvUsd: 47.8, bcvEur: 51.9, parallelUsd: 58.2 },
    { date: '2026-10-01', bcvUsd: 49.5, bcvEur: 53.6, parallelUsd: 60.5 },
    { date: '2026-10-15', bcvUsd: 51.1, bcvEur: 55.4, parallelUsd: 63.0 },
    { date: '2026-11-01', bcvUsd: 53.0, bcvEur: 57.4, parallelUsd: 65.5 },
    { date: '2026-11-15', bcvUsd: 54.1, bcvEur: 58.5, parallelUsd: 67.2 },
    { date: '2026-11-28', bcvUsd: 54.5, bcvEur: 58.9, parallelUsd: 68.0 },
  ];

  const expenses = [
    // Sample Income entries (USD, EUR, Crypto)
    { id: 'inc-1', type: 'income', date: '2026-09-01', category: 'Salary / Freelance', description: 'Monthly remote engineering retainer', amountExpr: '2200', currency: 'USD', rateType: 'live', customRate: '', accountId: 'acc-usd', person: 'Me', tripId: '' },
    { id: 'inc-2', type: 'income', date: '2026-10-01', category: 'Salary / Freelance', description: 'Monthly remote engineering retainer', amountExpr: '2200', currency: 'USD', rateType: 'live', customRate: '', accountId: 'acc-usd', person: 'Me', tripId: '' },
    { id: 'inc-3', type: 'income', date: '2026-10-18', category: 'Crypto Profit', description: 'XRP / BTC partial profit take', amountExpr: '480', currency: 'USDT', rateType: 'live', customRate: '', accountId: 'acc-usdt', person: 'Me', tripId: '' },
    { id: 'inc-4', type: 'income', date: '2026-11-01', category: 'Salary / Freelance', description: 'Monthly remote engineering retainer', amountExpr: '2400', currency: 'USD', rateType: 'live', customRate: '', accountId: 'acc-usd', person: 'Me', tripId: '' },
    { id: 'inc-5', type: 'income', date: '2026-11-14', category: 'Freelance', description: 'EU consulting invoice', amountExpr: '650', currency: 'EUR', rateType: 'live', customRate: '', accountId: 'acc-eur', person: 'Me', tripId: '' },

    // Sample Tax Payment & Deductible Expense
    { id: 'tax-1', type: 'expense', date: '2026-10-12', category: 'Taxes / ISLR', description: 'Quarterly tax installment', amountExpr: '180', currency: 'USD', rateType: 'live', customRate: '', accountId: 'acc-usd', person: 'Me', tripId: '', taxDeductible: false },

    // September
    { id: 'd-1', date: '2026-09-04', category: 'Groceries', description: 'Supermarket weekly haul', amountExpr: '4850', currency: 'VES', rateType: 'bcvUsd', customRate: 46.2, parallelRateSnapshot: 55.8, accountId: 'acc-bs', person: 'Home / General', tripId: '' },
    { id: 'd-2', date: '2026-09-06', category: 'Internet', description: 'Fiber Internet monthly', amountExpr: '1848', currency: 'VES', rateType: 'bcvUsd', customRate: 46.2, parallelRateSnapshot: 55.8, accountId: 'acc-bs', person: 'Home / General', tripId: '' },
    { id: 'd-3', date: '2026-09-12', category: 'Dining', description: 'Coffee & brunch with friends', amountExpr: '1650', currency: 'VES', rateType: 'bcvEur', customRate: 50.1, parallelRateSnapshot: 55.8, accountId: 'acc-bs', person: 'Alex', tripId: '' },
    { id: 'd-4', date: '2026-09-18', category: 'Groceries', description: 'Fresh produce & butcher', amountExpr: '=2100+1450', currency: 'VES', rateType: 'bcvUsd', customRate: 47.8, parallelRateSnapshot: 58.2, accountId: 'acc-bs', person: 'Home / General', tripId: '' },
    { id: 'd-5', date: '2026-09-25', category: 'Subscriptions', description: 'Cloud & Music plans', amountExpr: '28', currency: 'USD', rateType: 'live', customRate: '', accountId: 'acc-usd', person: 'Me', tripId: '' },

    // October
    { id: 'd-6', date: '2026-10-03', category: 'Groceries', description: 'Monthly pantry stock-up', amountExpr: '=5200+1980', currency: 'VES', rateType: 'bcvUsd', customRate: 49.5, parallelRateSnapshot: 60.5, accountId: 'acc-bs', person: 'Home / General', tripId: '' },
    { id: 'd-7', date: '2026-10-05', category: 'Utilities', description: 'Electricity & Condo fee', amountExpr: '1980', currency: 'VES', rateType: 'bcvEur', customRate: 53.6, parallelRateSnapshot: 60.5, accountId: 'acc-bs', person: 'Home / General', tripId: '' },
    { id: 'd-8', date: '2026-10-09', category: 'Internet', description: 'Fiber Internet Oct', amountExpr: '1980', currency: 'VES', rateType: 'bcvUsd', customRate: 49.5, parallelRateSnapshot: 60.5, accountId: 'acc-bs', person: 'Home / General', tripId: '' },
    { id: 'd-9', date: '2026-10-14', category: 'Transport', description: 'Fuel & car service', amountExpr: '45', currency: 'USD', rateType: 'live', customRate: '', accountId: 'acc-cash', person: 'Me', tripId: '' },
    { id: 'd-10', date: '2026-10-19', category: 'Health', description: 'Pharmacy & vitamins', amountExpr: '2340', currency: 'VES', rateType: 'bcvUsd', customRate: 51.1, parallelRateSnapshot: 63.0, accountId: 'acc-bs', person: 'Parents', tripId: '', taxDeductible: true },
    { id: 'd-11', date: '2026-10-22', category: 'Flights', description: 'Flight booking MAD round-trip', amountExpr: '680', currency: 'EUR', rateType: 'live', customRate: '', accountId: 'acc-eur', person: 'Me', tripId: 'trip-spain' },
    { id: 'd-12', date: '2026-10-28', category: 'Dining', description: 'Pizza night (50% share)', amountExpr: '=2800/2', currency: 'VES', rateType: 'bcvUsd', customRate: 51.1, parallelRateSnapshot: 63.0, accountId: 'acc-bs', person: 'Partner', tripId: '' },

    // November (Venezuela + Spain 2026 Trip!)
    { id: 'd-13', date: '2026-11-02', category: 'Groceries', description: 'Weekly groceries before trip', amountExpr: '5890', currency: 'VES', rateType: 'bcvUsd', customRate: 53.0, parallelRateSnapshot: 65.5, accountId: 'acc-bs', person: 'Home / General', tripId: '' },
    { id: 'd-14', date: '2026-11-03', category: 'Internet', description: 'Fiber Internet Nov', amountExpr: '2120', currency: 'VES', rateType: 'bcvUsd', customRate: 53.0, parallelRateSnapshot: 65.5, accountId: 'acc-bs', person: 'Home / General', tripId: '' },
    { id: 'd-15', date: '2026-11-04', category: 'Utilities', description: 'Electricity & Condo Nov', amountExpr: '2010', currency: 'VES', rateType: 'bcvEur', customRate: 57.4, parallelRateSnapshot: 65.5, accountId: 'acc-bs', person: 'Home / General', tripId: '' },
    { id: 'd-16', date: '2026-11-06', category: 'Health', description: 'Travel insurance', amountExpr: '55', currency: 'USD', rateType: 'live', customRate: '', accountId: 'acc-usd', person: 'Me', tripId: 'trip-spain' },

    // Spain Trip expenses in EUR
    { id: 'd-17', date: '2026-11-11', category: 'Lodging', description: 'Boutique Hotel Madrid (4 nights)', amountExpr: '420', currency: 'EUR', rateType: 'live', customRate: '', accountId: 'acc-eur', person: 'Me', tripId: 'trip-spain' },
    { id: 'd-18', date: '2026-11-12', category: 'Dining', description: 'Tapas at Mercado de San Miguel', amountExpr: '=34.5+18.2', currency: 'EUR', rateType: 'live', customRate: '', accountId: 'acc-eur', person: 'Me', tripId: 'trip-spain' },
    { id: 'd-19', date: '2026-11-13', category: 'Transport', description: 'Metro card & AVE high-speed train to BCN', amountExpr: '92', currency: 'EUR', rateType: 'live', customRate: '', accountId: 'acc-eur', person: 'Me', tripId: 'trip-spain' },
    { id: 'd-20', date: '2026-11-15', category: 'Lodging', description: 'Airbnb Eixample Barcelona (4 nights)', amountExpr: '385', currency: 'EUR', rateType: 'live', customRate: '', accountId: 'acc-eur', person: 'Me', tripId: 'trip-spain' },
    { id: 'd-21', date: '2026-11-16', category: 'Activities', description: 'Sagrada Familia & Park Güell tickets', amountExpr: '54', currency: 'EUR', rateType: 'live', customRate: '', accountId: 'acc-eur', person: 'Partner', tripId: 'trip-spain' },
    { id: 'd-22', date: '2026-11-18', category: 'Dining', description: 'Paella by Barceloneta beach', amountExpr: '68', currency: 'EUR', rateType: 'live', customRate: '', accountId: 'acc-eur', person: 'Me', tripId: 'trip-spain' },
    { id: 'd-23', date: '2026-11-20', category: 'Shopping', description: 'Gifts & souvenirs in El Born', amountExpr: '85', currency: 'EUR', rateType: 'live', customRate: '', accountId: 'acc-eur', person: 'Parents', tripId: 'trip-spain' },

    // Back in Venezuela late Nov
    { id: 'd-24', date: '2026-11-26', category: 'Groceries', description: 'Restock fridge after trip', amountExpr: '=4320+1290', currency: 'VES', rateType: 'bcvUsd', customRate: 54.5, parallelRateSnapshot: 68.0, accountId: 'acc-bs', person: 'Home / General', tripId: '' },
    { id: 'd-25', date: '2026-11-27', category: 'Phone', description: 'Mobile data top-up', amountExpr: '950', currency: 'VES', rateType: 'bcvUsd', customRate: 54.5, parallelRateSnapshot: 68.0, accountId: 'acc-bs', person: 'Me', tripId: '' },
  ];

  const transfers = [
    {
      id: 'tr-1',
      date: '2026-11-01',
      fromAccountId: 'acc-usdt',
      toAccountId: 'acc-bs',
      fromAmount: 300,
      fromCurrency: 'USDT',
      toAmount: 19650,
      toCurrency: 'VES',
      note: 'Sold 300 USDT P2P @ 65.50 Bs/USDT',
    },
    {
      id: 'tr-2',
      date: '2026-11-08',
      fromAccountId: 'acc-usd',
      toAccountId: 'acc-eur',
      fromAmount: 1000,
      fromCurrency: 'USD',
      toAmount: 920,
      toCurrency: 'EUR',
      note: 'Funded Revolut EUR for Spain trip',
    },
  ];

  const budgets = [
    { category: 'Groceries', limitUsd: 260 },
    { category: 'Dining', limitUsd: 120 },
    { category: 'Utilities', limitUsd: 60 },
    { category: 'Internet', limitUsd: 45 },
    { category: 'Transport', limitUsd: 80 },
    { category: 'Health', limitUsd: 70 },
    { category: 'Phone', limitUsd: 25 },
  ];

  const recurringBills = [
    { id: 'bill-1', category: 'Internet', description: 'Fiber Internet', amount: 40, currency: 'USD', person: 'Home / General', paidMonths: ['2026-11'] },
    { id: 'bill-2', category: 'Utilities', description: 'Electricity & Condo', amount: 35, currency: 'USD', person: 'Home / General', paidMonths: ['2026-11'] },
    { id: 'bill-3', category: 'Phone', description: 'Mobile Plan Top-up', amount: 15, currency: 'USD', person: 'Me', paidMonths: ['2026-11'] },
    { id: 'bill-4', category: 'Subscriptions', description: 'Cloud & Music', amount: 28, currency: 'USD', person: 'Me', paidMonths: [] },
    { id: 'bill-5', category: 'Parents', description: 'Family Support', amount: 50, currency: 'USD', person: 'Parents', paidMonths: [] },
  ];

  const people = ['Home / General', 'Me', 'Partner', 'Parents', 'Alex'];
  const categories = [
    'Groceries',
    'Dining',
    'Utilities',
    'Internet',
    'Phone',
    'Transport',
    'Health',
    'Lodging',
    'Flights',
    'Activities',
    'Shopping',
    'Subscriptions',
    'Parents',
    'Other',
  ];

  return {
    accounts,
    trips,
    rateHistory,
    expenses,
    transfers,
    budgets,
    recurringBills,
    people,
    categories,
  };
}
