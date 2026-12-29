/**
 * A view is only a definition: what to measure, how to group it, which part of the data, and how to show it.
 * Buttons and the AI both produce one of these. Nothing reaches the screen until normalise() has checked it.
 */
export const MEASURES = {
  holdings: ['value', 'gain', 'gain_pct', 'days_held'],
  trades: ['profit', 'win_rate', 'count', 'proceeds'],
  dividends: ['amount', 'yield'],
  funding: ['flows', 'net', 'rate'],
} as const;

export const GROUPS = {
  holdings: ['stock', 'asset_type'],
  trades: ['stock', 'year', 'quarter', 'month', 'time_held', 'each'],
  dividends: ['stock', 'year', 'quarter', 'month', 'each'],
  funding: ['quarter', 'year', 'month', 'each'],
} as const;

export type Source = keyof typeof MEASURES;
export type Currency = 'USD' | 'AUD';
export type Show = 'chart' | 'table';

export type DataView = {
  kind: 'view';
  source: Source;
  measure: string;
  groupBy: string;
  year: number | null;
  ticker: string | null;
  /** Dividends only: money already paid, money still to come, or both. */
  state: 'received' | 'due' | 'all';
  sort: 'high' | 'low' | 'time';
  limit: number | null;
  show: Show;
  currency: Currency;
};
export type StockView = { kind: 'stock'; ticker: string; currency: Currency };
export type CoverView = { kind: 'cover'; year: number; show: Show; currency: Currency };
export type PlanView = {
  kind: 'plan';
  action: 'choose' | 'add' | 'reduce' | 'new';
  ticker: string | null;
  percent: number | null;
  amount: number | null;
  price: number | null;
  into: string | null;
};
export type Spec = DataView | StockView | CoverView | PlanView;

const TIME = ['year', 'quarter', 'month'];

export function dataView(source: Source, part: Partial<DataView> = {}): DataView {
  const measure = part.measure ?? MEASURES[source][0];
  const groupBy = part.groupBy ?? GROUPS[source][0];
  return {
    kind: 'view', source, measure, groupBy, year: null, ticker: null, state: 'received', limit: null,
    show: groupBy === 'each' ? 'table' : 'chart', currency: source === 'funding' ? 'AUD' : 'USD', ...part,
    sort: part.sort ?? (TIME.includes(groupBy) || groupBy === 'each' ? 'time' : 'high'),
  };
}
export const planView = (part: Partial<PlanView> = {}): PlanView => ({
  kind: 'plan', action: 'choose', ticker: null, percent: null, amount: null, price: null, into: null, ...part,
});

const pick = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  allowed.includes(value as T) ? (value as T) : fallback;
const positive = (value: unknown): number | null => (Number(value) > 0 ? Number(value) : null);

/** Turns anything (the AI's answer, a saved view) into a view the app can draw, or null. Unknown tickers are refused. */
export function normalise(raw: unknown, known: { tickers: Set<string>; held: Set<string>; thisYear: number }): Spec | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const symbol = (value: unknown) => String(value ?? '').trim().toUpperCase() || null;
  const ticker = symbol(r.ticker);
  const currency = pick(r.currency, ['USD', 'AUD'] as const, 'USD');
  const show = pick(r.show, ['chart', 'table'] as const, 'chart');
  const year = Number(r.year) >= 2000 && Number(r.year) <= 2100 ? Number(r.year) : null;

  if (r.kind === 'stock') return ticker && known.tickers.has(ticker) ? { kind: 'stock', ticker, currency } : null;
  if (r.kind === 'cover') return { kind: 'cover', year: year ?? known.thisYear, show, currency };
  if (r.kind === 'plan') {
    const action = pick(r.action, ['choose', 'add', 'reduce', 'new'] as const, 'choose');
    const base = planView({ percent: positive(r.percent), amount: positive(r.amount), price: positive(r.price) });
    if (action === 'new') return { ...base, action, ticker };
    if (!ticker) return { ...base, action: 'choose' };
    if (!known.held.has(ticker)) return action === 'add' ? { ...base, action: 'new', ticker } : null;
    const into = symbol(r.into);
    return { ...base, action, ticker, into: into && into !== ticker && (known.held.has(into) || into === 'CASH') ? into : null };
  }
  if (r.kind !== 'view' || !(String(r.source) in MEASURES)) return null;
  if (ticker && !known.tickers.has(ticker)) return null;

  const source = r.source as Source;
  const measure = pick(r.measure as string, MEASURES[source] as readonly string[], MEASURES[source][0]);
  let groupBy = pick(r.groupBy as string, GROUPS[source] as readonly string[], GROUPS[source][0]);
  if (measure === 'yield') groupBy = 'stock';
  if (source === 'trades' && ticker && groupBy === 'stock') groupBy = 'each';
  return dataView(source, {
    measure, groupBy, year: measure === 'yield' || source === 'holdings' ? null : year,
    ticker: source === 'funding' || source === 'holdings' ? null : ticker,
    state: pick(r.state, ['received', 'due', 'all'] as const, 'received'),
    sort: r.sort === 'high' || r.sort === 'low' || r.sort === 'time' ? r.sort : undefined,
    limit: positive(r.limit) ? Math.min(50, Math.round(Number(r.limit))) : null,
    show: groupBy === 'each' ? 'table' : show,
    currency: source === 'funding' ? 'AUD' : currency,
  });
}
