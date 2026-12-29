import { day, held, money, percent, plain, quantity, short, shortName, signed, signedMoney, signedPercent } from './format.ts';
import { GROUPS, dataView, planView, type Currency, type DataView, type Spec, type StockView, type CoverView } from './spec.ts';
import type { Dividend, Movement, Snapshot, Trade } from './types.ts';

export type Tone = 'gain' | 'loss' | '';
export type Cell = { text: string; tone?: Tone };
export type Row = { head: string; ticker?: string; cells: Cell[] };
export type Kpi = { label: string; value: string; tone?: Tone };
export type Chart =
  | { kind: 'bar'; signed: boolean; items: { label: string; ticker?: string; value: number; text: string }[] }
  | { kind: 'col'; signed: boolean; items: { label: string; value: number; text: string; short: string; below?: number; belowText?: string }[] }
  | { kind: 'line'; name: string; items: { label: string; value: number; text: string }[]; tick: (x: number) => string };
export type Reply = { label: string; to: Spec };
export type Display = {
  title: string; sub: string; kpis: Kpi[]; chart?: Chart; columns: string[]; rows: Row[]; note?: string;
  say: string; ask?: string; replies: Reply[]; groups?: { label: string; value: string }[];
};

const sum = <T,>(list: T[], of: (x: T) => number) => list.reduce((total, x) => total + of(x), 0);
const tone = (x: number): Tone => (x < 0 ? 'loss' : x > 0 ? 'gain' : '');
const plural = (n: number, one: string) => `${n.toLocaleString('en-GB')} ${one}${n === 1 ? '' : 's'}`;
const listOf = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const GROUP_LABEL: Record<string, string> = {
  stock: 'Stock', asset_type: 'Asset type', year: 'Year', quarter: 'Quarter', month: 'Month', time_held: 'Time held', each: 'Every entry',
};
const HELD: [string, (days: number) => boolean][] = [
  ['Same day', (d) => d < 1], ['Up to a week', (d) => d >= 1 && d <= 7], ['Up to 3 months', (d) => d > 7 && d <= 91],
  ['Up to a year', (d) => d > 91 && d <= 365], ['Over a year', (d) => d > 365],
];

/* ---------- Periods ---------- */
type Period = 'year' | 'quarter' | 'month';
const isPeriod = (g: string): g is Period => g === 'year' || g === 'quarter' || g === 'month';
const index = (iso: string, by: Period) => {
  const y = +iso.slice(0, 4), m = +iso.slice(5, 7) - 1;
  return by === 'year' ? y : by === 'quarter' ? y * 4 + Math.floor(m / 3) : y * 12 + m;
};
const periodLabel = (i: number, by: Period) =>
  by === 'year' ? String(i) : by === 'quarter' ? `Q${(i % 4) + 1} ${String(Math.floor(i / 4)).slice(2)}` : `${MONTHS[i % 12]} ${String(Math.floor(i / 12)).slice(2)}`;

/** Groups by period with no gaps, so a quiet quarter shows as empty instead of vanishing. */
function byPeriod<T>(list: T[], date: (x: T) => string, by: Period): [string, T[]][] {
  if (!list.length) return [];
  const all = list.map((x) => index(date(x), by));
  const from = Math.min(...all), to = Math.max(...all);
  return Array.from({ length: to - from + 1 }, (_, k) => [periodLabel(from + k, by), list.filter((_, n) => all[n] === from + k)]);
}
function groupBy<T>(list: T[], key: (x: T) => string): [string, T[]][] {
  const map = new Map<string, T[]>();
  for (const x of list) map.set(key(x), [...(map.get(key(x)) ?? []), x]);
  return [...map];
}

/* ---------- Currency ---------- */
export type Converter = { currency: Currency; of: (usd: number) => number; label: string };
export function converter(snap: Snapshot, wanted: Currency): Converter {
  if (wanted === 'AUD' && snap.fx) {
    const { usdPerAud, asOf } = snap.fx;
    return { currency: 'AUD', of: (usd) => usd / usdPerAud, label: `Australian dollars at ${usdPerAud.toFixed(4)}, the rate on ${day(asOf)}` };
  }
  return { currency: 'USD', of: (usd) => usd, label: 'US dollars' };
}

/** Long lists: the 12 largest, or the best 6 and worst 6 when some are losses. The table always has everything. */
function forChart<T>(sorted: T[], value: (x: T) => number, isSigned: boolean, what: string): { shown: T[]; note?: string } {
  if (sorted.length <= 12) return { shown: sorted };
  if (isSigned && sorted.some((x) => value(x) < 0) && sorted.some((x) => value(x) > 0)) {
    return { shown: [...sorted.slice(0, 6), ...sorted.slice(-6)], note: `Showing the first 6 and last 6 of ${sorted.length} ${what}. The table has them all.` };
  }
  return { shown: sorted.slice(0, 12), note: `Showing 12 of ${sorted.length} ${what}. The table has them all.` };
}
function order<T>(list: T[], value: (x: T) => number, spec: DataView): T[] {
  const sorted = spec.sort === 'time' ? list : [...list].sort((a, b) => (spec.sort === 'low' ? value(a) - value(b) : value(b) - value(a)));
  return spec.limit ? (spec.sort === 'time' && isPeriod(spec.groupBy) ? sorted.slice(-spec.limit) : sorted.slice(0, spec.limit)) : sorted;
}
const withPart = (spec: DataView, part: Partial<DataView>) => dataView(spec.source, { ...spec, sort: undefined, limit: null, ...part });
const groupsFor = (spec: DataView) =>
  (GROUPS[spec.source] as readonly string[])
    .filter((g) => !(spec.ticker && g === 'stock'))
    .map((g) => ({ label: GROUP_LABEL[g], value: g }));
const span = (dates: string[], year: number | null) => {
  if (year) return String(year);
  const years = dates.map((d) => d.slice(0, 4)).sort();
  return years.length ? (years[0] === years[years.length - 1] ? years[0] : `${years[0]} to ${years[years.length - 1]}`) : '';
};
const nothing = (title: string, sub: string, say: string, replies: Reply[]): Display => ({ title, sub, kpis: [], columns: [], rows: [], say, replies });

/* ---------- Holdings ---------- */
function holdings(spec: DataView, snap: Snapshot): Display {
  const c = converter(snap, spec.currency), all = snap.positions;
  if (!all.length) return nothing('Your holdings', '', 'You have no open positions.', []);
  const value = sum(all, (p) => p.value), cost = sum(all, (p) => p.cost), gain = value - cost;
  const overview: Kpi[] = [
    { label: 'Value', value: money(c.of(value), c.currency) },
    { label: 'Cost', value: money(c.of(cost), c.currency) },
    { label: 'Unrealised gain', value: signedMoney(c.of(gain), c.currency), tone: tone(gain) },
  ];

  if (spec.groupBy === 'asset_type') {
    const groups = groupBy(all, (p) => p.asset_type).map(([label, list]) => ({
      label, list, value: sum(list, (p) => p.value), gain: sum(list, (p) => p.gain), cost: sum(list, (p) => p.cost), days: sum(list, (p) => p.days_held) / list.length,
    }));
    const of = (g: (typeof groups)[number]) => (spec.measure === 'gain' ? g.gain : spec.measure === 'gain_pct' ? (g.gain / g.cost) * 100 : spec.measure === 'days_held' ? g.days : g.value);
    const sorted = order(groups, of, spec), top = [...groups].sort((a, b) => b.value - a.value)[0];
    return {
      title: spec.measure === 'value' ? 'How your money is spread' : 'Your holdings by asset type', sub: `By asset type, ${c.label}`, kpis: overview, groups: groupsFor(spec),
      chart: { kind: 'bar', signed: spec.measure.startsWith('gain'), items: sorted.map((g) => ({ label: g.label, value: of(g), text: spec.measure === 'value' ? percent((g.value / value) * 100) : spec.measure === 'gain' ? signed(c.of(g.gain)) : spec.measure === 'gain_pct' ? signedPercent((g.gain / g.cost) * 100) : held(Math.round(g.days)) })) },
      columns: ['Asset type', 'Holdings', 'Value', 'Share', 'Gain or loss'],
      rows: sorted.map((g) => ({ head: g.label, cells: [{ text: String(g.list.length) }, { text: plain(c.of(g.value)) }, { text: percent((g.value / value) * 100) }, { text: signed(c.of(g.gain)), tone: tone(g.gain) }] })),
      say: `${top.label} is your largest group, at ${percent((top.value / value) * 100)} of the portfolio.`,
      replies: [{ label: 'By stock', to: withPart(spec, { groupBy: 'stock' }) }, { label: 'What drove the gain', to: withPart(spec, { groupBy: 'stock', measure: 'gain' }) }],
    };
  }

  const key = { value: 'value', gain: 'gain', gain_pct: 'gain_pct', days_held: 'days_held' }[spec.measure] as 'value';
  const sorted = order(all, (p) => p[key], spec);
  const best = [...all].sort((a, b) => b[key] - a[key])[0], down = all.filter((p) => p.gain < 0);
  const text = (p: (typeof all)[number]) => (key === 'value' ? percent(p.weight_pct) : spec.measure === 'gain' ? signed(c.of(p.gain)) : spec.measure === 'gain_pct' ? signedPercent(p.gain_pct) : held(p.days_held));
  const belowCost = down.length ? `${listOf(down.map((p) => p.ticker))} ${down.length === 1 ? 'is' : 'are'} below cost.` : 'None of your holdings is below cost.';
  return {
    title: { value: 'How your money is spread', gain: 'What drove the gain', gain_pct: 'Your holdings, ranked by gain', days_held: 'How long you have held each stock' }[spec.measure]!,
    sub: `${{ value: 'Share of portfolio value', gain: 'Gain or loss not yet sold', gain_pct: 'Change since purchase', days_held: 'Since the position was opened' }[spec.measure]}, by stock, ${c.label}`,
    kpis: overview, groups: groupsFor(spec),
    chart: { kind: 'bar', signed: spec.measure.startsWith('gain'), items: sorted.map((p) => ({ label: p.ticker, ticker: p.ticker, value: p[key], text: text(p) })) },
    columns: ['Stock', 'Shares', 'Average cost', 'Price', 'Value', 'Share', 'Gain or loss', 'Change', 'Held'],
    rows: sorted.map((p) => ({ head: p.ticker, ticker: p.ticker, cells: [
      { text: quantity(p.shares) }, { text: plain(c.of(p.avg_cost), 2) }, { text: plain(c.of(p.price), 2) }, { text: plain(c.of(p.value)) }, { text: percent(p.weight_pct) },
      { text: signed(c.of(p.gain)), tone: tone(p.gain) }, { text: signedPercent(p.gain_pct), tone: tone(p.gain) }, { text: held(p.days_held) },
    ] })),
    say: {
      value: `Your holdings are worth ${money(c.of(value), c.currency)}, ${money(Math.abs(c.of(gain)), c.currency)} ${gain < 0 ? 'less' : 'more'} than you paid. ${best.ticker} is the largest, at ${percent(best.weight_pct)}.`,
      gain: `${best.ticker} has added the most, ${money(c.of(best.gain), c.currency)}. ${belowCost}`,
      gain_pct: `${best.ticker} leads, ${best.gain < 0 ? 'down' : 'up'} ${percent(Math.abs(best.gain_pct))} since you bought it. ${belowCost}`,
      days_held: `You have held ${best.ticker} the longest, ${held(best.days_held).toLowerCase()}.`,
    }[spec.measure]!,
    ask: spec.measure === 'value' ? 'Shall I show what drove the gain, or group this by asset type?' : 'Select any stock to see everything about it.',
    replies: spec.measure === 'value'
      ? [{ label: 'What drove the gain', to: withPart(spec, { measure: 'gain' }) }, { label: 'By asset type', to: withPart(spec, { groupBy: 'asset_type' }) }]
      : [{ label: 'How my money is spread', to: withPart(spec, { measure: 'value' }) }, ...(spec.measure === 'gain_pct' ? [{ label: 'Gain in dollars', to: withPart(spec, { measure: 'gain' }) }] : [{ label: 'Gain in per cent', to: withPart(spec, { measure: 'gain_pct' }) }])],
  };
}

/* ---------- Closed trades ---------- */
const tally = (list: Trade[]) => {
  const won = list.filter((t) => t.profit > 0).length, lost = list.filter((t) => t.profit < 0).length;
  return { n: list.length, won, lost, rate: won + lost ? (won / (won + lost)) * 100 : 0, profit: sum(list, (t) => t.profit), proceeds: sum(list, (t) => t.proceeds) };
};
function trades(spec: DataView, snap: Snapshot): Display {
  const c = converter(snap, spec.currency);
  const list = snap.trades.filter((t) => (!spec.year || t.sold_year === spec.year) && (!spec.ticker || t.ticker === spec.ticker));
  const title = `${spec.measure === 'win_rate' ? 'Win rate on closed trades' : spec.measure === 'count' ? 'Number of closed trades' : spec.measure === 'proceeds' ? 'Sale proceeds' : 'Profit and loss on closed trades'}${spec.ticker ? `, ${spec.ticker}` : ''}`;
  const when = span(list.map((t) => t.sold_date), spec.year);
  if (!list.length) return nothing(title, when, `There are no closed trades${spec.ticker ? ` for ${spec.ticker}` : ''}${spec.year ? ` in ${spec.year}` : ''}.`, [{ label: 'All closed trades', to: dataView('trades', { currency: spec.currency }) }]);
  const all = tally(list);
  const kpis: Kpi[] = [
    { label: 'Profit before fees', value: signedMoney(c.of(all.profit), c.currency), tone: tone(all.profit) },
    { label: 'Won', value: `${all.won} of ${all.won + all.lost}` }, { label: 'Win rate', value: percent(all.rate) }, { label: 'Trades closed', value: all.n.toLocaleString('en-GB') },
  ];
  const result = `You closed ${plural(all.n, 'trade')}${spec.ticker ? ` in ${spec.ticker}` : ''}${spec.year ? ` in ${spec.year}` : ''}, ${all.profit < 0 ? 'losing' : 'making'} ${money(Math.abs(c.of(all.profit)), c.currency)} before fees.`;
  const narrow: Reply[] = [
    ...(spec.groupBy !== 'time_held' ? [{ label: 'Did holding longer help?', to: withPart(spec, { groupBy: 'time_held', measure: 'profit' }) }] : []),
    ...(spec.groupBy !== 'year' && !spec.year ? [{ label: 'By year', to: withPart(spec, { groupBy: 'year' }) }] : []),
    ...(spec.groupBy !== 'stock' && !spec.ticker ? [{ label: 'By stock', to: withPart(spec, { groupBy: 'stock' }) }] : []),
    ...(spec.groupBy !== 'each' ? [{ label: 'List every trade', to: withPart(spec, { groupBy: 'each' }) }] : []),
    ...(spec.year || spec.ticker ? [{ label: 'All closed trades', to: dataView('trades', { currency: spec.currency }) }] : []),
  ].slice(0, 3);

  if (spec.groupBy === 'each') {
    const rows = order(list, (t) => t.profit, spec), some = spec.limit && rows.length < list.length ? tally(rows) : null;
    return {
      title: spec.limit && spec.sort !== 'time' ? `Your ${plural(rows.length, spec.sort === 'low' ? 'worst trade' : 'best trade').replace(/^1 /, '')}${spec.ticker ? `, ${spec.ticker}` : ''}` : title,
      sub: `${some ? 'Single trades' : 'Every trade'}, ${when}, ${c.label}, before fees`,
      kpis: some ? [{ label: 'These trades', value: signedMoney(c.of(some.profit), c.currency), tone: tone(some.profit) }, { label: `All ${list.length} trades`, value: signedMoney(c.of(all.profit), c.currency), tone: tone(all.profit) }] : kpis, groups: groupsFor(spec),
      columns: ['Stock', 'Bought', 'Sold', 'Held', 'Quantity', 'Buy price', 'Sale price', 'Profit or loss'],
      rows: rows.map((t) => ({ head: t.ticker, ticker: t.ticker, cells: [{ text: day(t.bought_date) }, { text: day(t.sold_date) }, { text: held(t.days_held) }, { text: quantity(t.quantity) }, { text: plain(c.of(t.buy_price), 2) }, { text: plain(c.of(t.sale_price), 2) }, { text: signed(c.of(t.profit), 2), tone: tone(t.profit) }] })),
      say: some ? `Together these ${some.n} trades ${some.profit < 0 ? 'lost' : 'made'} ${money(Math.abs(c.of(some.profit)), c.currency)} before fees.` : result, replies: narrow,
    };
  }

  const period = isPeriod(spec.groupBy) ? spec.groupBy : null;
  const groups = (period ? byPeriod(list, (t) => t.sold_date, period) : spec.groupBy === 'time_held' ? HELD.map(([label, test]) => [label, list.filter((t) => test(t.days_held))] as [string, Trade[]]).filter(([, l]) => l.length) : groupBy(list, (t) => t.ticker))
    .map(([label, l]) => ({ label, ...tally(l) }));
  const of = (g: (typeof groups)[number]) => ({ profit: g.profit, win_rate: g.rate, count: g.n, proceeds: g.proceeds }[spec.measure]!);
  const text = (g: (typeof groups)[number]) => ({ profit: signed(c.of(g.profit)), win_rate: g.won + g.lost ? percent(g.rate, 0) : '–', count: String(g.n), proceeds: plain(c.of(g.proceeds)) }[spec.measure]!);
  const sorted = order(groups, of, spec.groupBy === 'time_held' ? { ...spec, sort: 'time' } : spec), isSigned = spec.measure === 'profit';
  const { shown, note } = period ? { shown: sorted, note: undefined } : forChart(sorted, of, isSigned, 'stocks');
  const ranked = [...groups].sort((a, b) => b.profit - a.profit), best = ranked[0], worst = ranked[ranked.length - 1];
  const isMoney = spec.measure === 'profit' || spec.measure === 'proceeds';
  return {
    title, sub: `By ${GROUP_LABEL[spec.groupBy].toLowerCase()}, ${when}${isMoney ? `, ${c.label}, before fees` : ''}`, kpis, groups: groupsFor(spec), note,
    chart: period
      ? { kind: 'col', signed: isSigned, items: shown.map((g) => ({ label: g.label, value: isMoney ? c.of(of(g)) : of(g), text: text(g), short: isMoney ? short(c.of(of(g))) : text(g) })) }
      : { kind: 'bar', signed: isSigned, items: shown.map((g) => ({ label: g.label, ticker: spec.groupBy === 'stock' ? g.label : undefined, value: of(g), text: text(g) })) },
    columns: [GROUP_LABEL[spec.groupBy], 'Trades', 'Won', 'Lost', 'Win rate', 'Profit or loss'],
    rows: sorted.map((g) => ({ head: g.label, ticker: spec.groupBy === 'stock' ? g.label : undefined, cells: [{ text: String(g.n) }, { text: String(g.won) }, { text: String(g.lost) }, { text: g.won + g.lost ? percent(g.rate, 0) : '–' }, { text: signed(c.of(g.profit)), tone: tone(g.profit) }] })),
    say: groups.length < 2 ? result
      : spec.groupBy === 'time_held' ? `Trades held ${best.label.toLowerCase()} made the most, ${money(c.of(best.profit), c.currency)} from ${plural(best.n, 'trade')}. ${worst.profit < 0 ? `Those held ${worst.label.toLowerCase()} lost ${money(Math.abs(c.of(worst.profit)), c.currency)} overall.` : 'Every group made money overall.'}`
      : `${result} ${period ? 'The best' : 'Your best'} ${GROUP_LABEL[spec.groupBy].toLowerCase()} was ${best.label} and the weakest was ${worst.label}.`,
    ask: spec.groupBy === 'stock' ? 'Would you like to see whether holding longer helped?' : undefined,
    replies: narrow,
  };
}

/* ---------- Dividends ---------- */
/** One stock is measured per share, so buying or selling part of it during the year does not distort its yield. */
const shareYield = (snap: Snapshot, p: Snapshot['positions'][number]) => {
  const mine = snap.dividends.filter((d) => d.in_last_12_months && d.ticker === p.ticker), perShare = sum(mine, (d) => d.per_share);
  return { paid: sum(mine, (d) => d.amount), perShare, cost: p.avg_cost ? (perShare / p.avg_cost) * 100 : 0, value: p.price ? (perShare / p.price) * 100 : 0 };
};
const yieldOn = (snap: Snapshot) => {
  const paid = sum(snap.dividends.filter((d) => d.in_last_12_months), (d) => d.amount);
  const mine = snap.positions;
  return { paid, cost: (paid / (sum(mine, (p) => p.cost) || Infinity)) * 100, value: (paid / (sum(mine, (p) => p.value) || Infinity)) * 100 };
};
export const nextDividend = (snap: Snapshot, ticker?: string): Dividend | undefined =>
  snap.dividends.filter((d) => d.state === 'Upcoming' && (!ticker || d.ticker === ticker)).sort((a, b) => a.ex_date.localeCompare(b.ex_date))[0];
const paidOn = (d: Dividend) => d.pay_date || d.ex_date;

function dividends(spec: DataView, snap: Snapshot): Display {
  const c = converter(snap, spec.currency);
  const suffix = spec.ticker ? `, ${spec.ticker}` : '';
  if (spec.measure === 'yield') {
    const total = yieldOn(snap), rows = order(snap.positions.map((p) => ({ p, y: shareYield(snap, p) })), (x) => x.y.cost, spec);
    const recent = snap.positions.filter((p) => p.days_held < 365).map((p) => p.ticker);
    if (!rows.length) return nothing('Dividend yield', '', 'You have no open positions.', []);
    return {
      title: 'Dividend yield by stock', sub: 'Dividends per share over the last 12 months, against your average cost',
      kpis: [{ label: 'Yield on cost', value: percent(total.cost, 2) }, { label: 'Yield on value', value: percent(total.value, 2) }, { label: 'Last 12 months', value: money(c.of(total.paid), c.currency) }],
      chart: { kind: 'bar', signed: false, items: rows.map(({ p, y }) => ({ label: p.ticker, ticker: p.ticker, value: y.cost, text: percent(y.cost, 2) })) },
      columns: ['Stock', 'Received in 12 months', 'Per share', 'Yield on cost', 'Yield on value'],
      rows: rows.map(({ p, y }) => ({ head: p.ticker, ticker: p.ticker, cells: [{ text: plain(c.of(y.paid), 2) }, { text: plain(c.of(y.perShare), 2) }, { text: percent(y.cost, 2) }, { text: percent(y.value, 2) }] })),
      note: recent.length ? `${listOf(recent)} ${recent.length === 1 ? 'was' : 'were'} bought within the last 12 months, so ${recent.length === 1 ? 'its yield looks' : 'their yields look'} lower than a full year would show.` : undefined,
      say: `Your holdings yielded ${percent(total.cost, 2)} on what you paid over the last 12 months. ${rows[0].p.ticker} is ${spec.sort === 'low' ? 'the lowest' : 'the highest'}, at ${percent(rows[0].y.cost, 2)}.`,
      replies: [{ label: 'What I have received', to: dataView('dividends', { currency: spec.currency }) }, { label: 'What is coming next', to: dataView('dividends', { state: 'due', groupBy: 'each', currency: spec.currency }) }],
    };
  }

  const inState = (d: Dividend) => spec.state === 'all' || (spec.state === 'received' ? d.state === 'Received' : d.state !== 'Received');
  const list = snap.dividends.filter((d) => inState(d) && (!spec.year || paidOn(d).startsWith(String(spec.year))) && (!spec.ticker || d.ticker === spec.ticker));
  const title = { received: 'Dividends received', due: 'Dividends coming next', all: 'All dividends' }[spec.state] + suffix;
  const due = snap.dividends.filter((d) => d.state !== 'Received'), next = nextDividend(snap);
  const base = dataView('dividends', { currency: spec.currency, ticker: spec.ticker });
  const replies: Reply[] = [
    ...(spec.state !== 'due' ? [{ label: 'What is coming next', to: { ...base, state: 'due' as const, groupBy: 'each', show: 'table' as const, sort: 'time' as const } }] : [{ label: 'What I have received', to: base }]),
    { label: 'Yield by stock', to: dataView('dividends', { measure: 'yield', currency: spec.currency }) },
    ...(spec.groupBy !== 'quarter' && spec.state !== 'due' ? [{ label: 'By quarter', to: { ...base, groupBy: 'quarter', sort: 'time' as const } }] : []),
  ];
  if (!list.length) return nothing(title, '', `There are no dividends to show${spec.ticker ? ` for ${spec.ticker}` : ''}${spec.year ? ` in ${spec.year}` : ''}.`, replies);
  const total = sum(list, (d) => d.amount), thisYear = snap.today.slice(0, 4), lastYear = String(+thisYear - 1);
  const received = snap.dividends.filter((d) => d.state === 'Received' && (!spec.ticker || d.ticker === spec.ticker));
  const inYear = (y: string) => sum(received.filter((d) => paidOn(d).startsWith(y)), (d) => d.amount);
  const kpis: Kpi[] = spec.state === 'due'
    ? [{ label: 'Expected', value: money(c.of(total), c.currency, 2) }, ...(next && !spec.ticker ? [{ label: 'Next ex-dividend date', value: `${day(next.ex_date).slice(0, -5)}, ${next.ticker}` }] : [])]
    : [{ label: spec.year ? `In ${spec.year}` : 'In total', value: money(c.of(total), c.currency) }, ...(spec.year ? [] : [{ label: `So far in ${thisYear}`, value: money(c.of(inYear(thisYear)), c.currency) }, { label: `In ${lastYear}`, value: money(c.of(inYear(lastYear)), c.currency) }])];
  const comingSay = `${plural(due.length, 'payment')} worth ${money(c.of(sum(due, (d) => d.amount)), c.currency)} ${due.length === 1 ? 'is' : 'are'} on the way.${next ? ` The next ex-dividend date is ${day(next.ex_date)}, for ${next.ticker}.` : ''}`;

  if (spec.groupBy === 'each') {
    const byDate = [...list].sort((a, b) => (spec.state === 'due' ? 1 : -1) * paidOn(a).localeCompare(paidOn(b)));
    const rows = order(byDate, (d) => d.amount, spec);
    return {
      title, sub: `Every payment, ${c.label}`, kpis, groups: spec.state === 'due' ? undefined : groupsFor(spec),
      columns: ['Stock', 'Ex-dividend date', 'Payment date', 'Per share', 'Shares', 'Amount', 'Status'],
      rows: rows.map((d) => ({ head: d.ticker, ticker: d.ticker, cells: [{ text: day(d.ex_date) }, { text: day(d.pay_date) }, { text: plain(c.of(d.per_share), 2) }, { text: quantity(d.shares) }, { text: plain(c.of(d.amount), 2) }, { text: d.state }] })),
      say: spec.state === 'due' && !spec.ticker ? comingSay : `${plural(list.length, 'payment')}, ${money(c.of(total), c.currency)} in total.`, replies,
    };
  }
  const period = isPeriod(spec.groupBy) ? spec.groupBy : null;
  const groups = (period ? byPeriod(list, paidOn, period) : groupBy(list, (d) => d.ticker)).map(([label, l]) => ({ label, n: l.length, amount: sum(l, (d) => d.amount) }));
  const sorted = order(groups, (g) => g.amount, spec), best = [...groups].sort((a, b) => b.amount - a.amount)[0];
  const { shown, note } = period ? { shown: sorted, note: undefined } : forChart(sorted, (g) => g.amount, false, 'stocks');
  return {
    title, sub: `By ${GROUP_LABEL[spec.groupBy].toLowerCase()}${period ? ' of payment' : ''}, ${span(list.map(paidOn), spec.year)}, ${c.label}`, kpis, groups: groupsFor(spec), note,
    chart: period
      ? { kind: 'col', signed: false, items: shown.map((g) => ({ label: g.label, value: c.of(g.amount), text: plain(c.of(g.amount)), short: short(c.of(g.amount)) })) }
      : { kind: 'bar', signed: false, items: shown.map((g) => ({ label: g.label, ticker: g.label, value: g.amount, text: plain(c.of(g.amount)) })) },
    columns: [GROUP_LABEL[spec.groupBy], 'Payments', 'Amount'],
    rows: sorted.map((g) => ({ head: g.label, ticker: period ? undefined : g.label, cells: [{ text: String(g.n) }, { text: plain(c.of(g.amount), 2) }] })),
    say: spec.year || spec.state !== 'received'
      ? `${plural(list.length, 'payment')}, ${money(c.of(total), c.currency)} in total. ${best.label} was the largest.`
      : `You have received ${money(c.of(inYear(thisYear)), c.currency)}${spec.ticker ? ` from ${spec.ticker}` : ''} so far in ${thisYear}, against ${money(c.of(inYear(lastYear)), c.currency)} in ${lastYear}.${period ? '' : ` ${best.label} has paid the most in total.`}`,
    ask: spec.state === 'received' && period ? 'Would you like to look at what is coming next, or at yield?' : undefined, replies,
  };
}

/* ---------- Funding (always in Australian dollars) ---------- */
function funding(spec: DataView, snap: Snapshot): Display {
  const list = snap.funding.filter((m) => !spec.year || m.move_date.startsWith(String(spec.year)));
  if (!list.length) return nothing('Money in and out', '', `There are no deposits or withdrawals${spec.year ? ` in ${spec.year}` : ''}.`, [{ label: 'All years', to: dataView('funding') }]);
  const flows = (l: Movement[]) => {
    const ins = l.filter((m) => m.direction === 'Deposit'), outs = l.filter((m) => m.direction === 'Withdrawal'), swapped = ins.filter((m) => m.was_exchanged);
    return {
      n: l.length, in: sum(ins, (m) => m.aud_amount), out: sum(outs, (m) => m.aud_amount), net: sum(l, (m) => m.aud_signed), usd: sum(l, (m) => m.usd_signed ?? 0),
      rate: swapped.length ? sum(swapped, (m) => m.usd_amount ?? 0) / sum(swapped, (m) => m.aud_amount) : null,
    };
  };
  const all = flows(list), when = span(list.map((m) => m.move_date), spec.year);
  const kpis: Kpi[] = [
    { label: 'Deposited', value: money(all.in, 'AUD') }, { label: 'Withdrawn', value: money(all.out, 'AUD') }, { label: 'Net funded', value: money(all.net, 'AUD') },
    { label: 'Net exchanged to USD', value: money(all.usd, 'USD') },
  ];
  const replies: Reply[] = [
    spec.measure === 'rate' ? { label: 'Back to amounts', to: withPart(spec, { measure: 'flows' }) } : { label: 'The exchange rates I got', to: withPart(spec, { measure: 'rate', groupBy: 'quarter' }) },
    ...(spec.groupBy !== 'year' && !spec.year ? [{ label: 'By year', to: withPart(spec, { groupBy: 'year' }) }] : []),
    { label: 'What it is worth now', to: dataView('holdings', { currency: 'AUD' }) },
  ];
  if (spec.groupBy === 'each') {
    const rows = order(list, (m) => m.aud_amount, spec);
    return {
      title: 'Every deposit and withdrawal', sub: `${when}, Australian dollars, with the US dollars exchanged`, kpis, groups: groupsFor(spec),
      columns: ['Date', 'Type', 'AUD', 'USD', 'Rate'],
      rows: rows.map((m) => ({ head: day(m.move_date), cells: [{ text: m.direction }, { text: signed(m.aud_signed, 2), tone: tone(m.aud_signed) }, { text: m.usd_signed == null ? 'Not exchanged' : signed(m.usd_signed, 2) }, { text: m.usd_per_aud ? m.usd_per_aud.toFixed(4) : '–' }] })),
      say: `${plural(list.length, 'movement')}, leaving ${money(all.net, 'AUD')} of your own money in.`, replies,
    };
  }
  const groups = byPeriod(list, (m) => m.move_date, spec.groupBy as Period).map(([label, l]) => ({ label, ...flows(l) }));
  const sorted = order(groups, (g) => (spec.measure === 'rate' ? g.rate ?? 0 : g.net), spec);
  const rates = sorted.filter((g) => g.rate != null) as ((typeof sorted)[number] & { rate: number })[];
  const isRate = spec.measure === 'rate' && rates.length > 0, best = [...rates].sort((a, b) => b.rate - a.rate)[0];
  return {
    title: isRate ? 'The exchange rate on your deposits' : spec.measure === 'net' ? 'Net money added' : 'Money in and out',
    sub: isRate ? `US dollars received for each Australian dollar, by ${spec.groupBy}, ${when}` : `By ${spec.groupBy}, ${when}, Australian dollars`,
    kpis: isRate && all.rate ? [{ label: 'Average, by amount', value: all.rate.toFixed(4) }, { label: 'Best', value: best.rate.toFixed(4) }, { label: 'Latest', value: rates[rates.length - 1].rate.toFixed(4) }] : kpis,
    groups: groupsFor(spec).filter((g) => !(isRate && g.value === 'each')),
    chart: isRate
      ? { kind: 'line', name: 'Rate', tick: (x) => x.toFixed(2), items: rates.map((g) => ({ label: g.label, value: g.rate, text: g.rate.toFixed(4) })) }
      : { kind: 'col', signed: spec.measure === 'net', items: sorted.map((g) => (spec.measure === 'net' ? { label: g.label, value: g.net, text: signed(g.net), short: short(g.net) } : { label: g.label, value: g.in, text: plain(g.in), short: short(g.in), below: g.out, belowText: g.out ? plain(g.out) : '' })) },
    columns: [GROUP_LABEL[spec.groupBy], 'Deposited', 'Withdrawn', 'Net', 'Net in USD', 'Deposit rate'],
    rows: sorted.map((g) => ({ head: g.label, cells: [{ text: plain(g.in) }, { text: g.out ? plain(g.out) : '–' }, { text: signed(g.net), tone: tone(g.net) }, { text: signed(g.usd) }, { text: g.rate ? g.rate.toFixed(4) : '–' }] })),
    note: spec.measure === 'rate' && !isRate ? 'No deposits were exchanged in this period, so there is no rate to show.' : undefined,
    say: isRate ? `Your average rate is ${all.rate?.toFixed(4) ?? 'not known'}. The best ${spec.groupBy} was ${best?.label ?? '–'}.` : `You have put in ${money(all.in, 'AUD')} and taken out ${money(all.out, 'AUD')}${spec.year ? ` in ${spec.year}` : ''}, so ${money(Math.abs(all.net), 'AUD')} ${all.net < 0 ? 'more came out than went in' : 'of your own money is in'}.`,
    ask: isRate ? undefined : 'Would you like to see the exchange rates you got?', replies,
  };
}

/* ---------- One stock ---------- */
function stock(spec: StockView, snap: Snapshot): Display {
  const c = converter(snap, spec.currency), t = spec.ticker;
  const p = snap.positions.find((x) => x.ticker === t), closed = snap.trades.filter((x) => x.ticker === t), divs = snap.dividends.filter((d) => d.ticker === t);
  const got = tally(closed), paid = sum(divs.filter((d) => d.state === 'Received'), (d) => d.amount), next = nextDividend(snap, t), plan = snap.plans.find((x) => x.ticker === t);
  const name = shortName(p?.name ?? divs[0]?.name ?? t);
  const rows: [string, string, Tone?][] = [
    ...(p ? [['Position', `${quantity(p.shares)} shares at ${plain(c.of(p.avg_cost), 2)}, now ${plain(c.of(p.price), 2)}`], ['Change since purchase', signedPercent(p.gain_pct), tone(p.gain)], ['Held since', `${day(p.opened_date)}, ${held(p.days_held)}`], ['Asset type', p.asset_type], ['Strategy', p.strategy]] as [string, string, Tone?][] : []),
    ['Closed trades', closed.length ? `${got.n}, won ${got.won}` : 'None'],
    ...(closed.length ? [['Profit on closed trades, before fees', signed(c.of(got.profit)), tone(got.profit)] as [string, string, Tone]] : []),
    ['Dividends received', paid ? plain(c.of(paid), 2) : 'None'],
    ...(next ? [['Next ex-dividend date', `${day(next.ex_date)}, ${plain(c.of(next.amount), 2)}`] as [string, string]] : []),
    ...(plan ? [['Your plan', `${plan.action} at ${plain(c.of(plan.target_price), 2)}, ${percent(plan.distance_pct)} away`] as [string, string]] : []),
  ];
  return {
    title: name, sub: `${t}, everything in one place, ${c.label}`,
    kpis: p ? [{ label: 'Value', value: money(c.of(p.value), c.currency) }, { label: 'Unrealised gain', value: signedMoney(c.of(p.gain), c.currency), tone: tone(p.gain) }, { label: 'Share of portfolio', value: percent(p.weight_pct) }]
      : [{ label: 'Profit before fees', value: signedMoney(c.of(got.profit), c.currency), tone: tone(got.profit) }, { label: 'Trades closed', value: String(got.n) }],
    columns: ['Item', 'Detail'], rows: rows.map(([head, text, tn]) => ({ head, cells: [{ text, tone: tn }] })),
    say: p ? `${name} is ${p.gain < 0 ? 'down' : 'up'} ${percent(Math.abs(p.gain_pct))} on what you paid and makes up ${percent(p.weight_pct)} of your portfolio.` : `You no longer hold ${t}. Its closed trades ${got.profit < 0 ? 'lost' : 'made'} ${money(Math.abs(c.of(got.profit)), c.currency)} before fees.`,
    replies: [
      ...(p ? [{ label: `Add to ${t}`, to: planView({ action: 'add', ticker: t }) }, { label: `Reduce ${t}`, to: planView({ action: 'reduce', ticker: t }) }] : []),
      ...(closed.length ? [{ label: 'Its closed trades', to: dataView('trades', { ticker: t, groupBy: 'each', currency: spec.currency }) }] : []),
      ...(divs.length ? [{ label: 'Its dividends', to: dataView('dividends', { ticker: t, groupBy: 'quarter', currency: spec.currency }) }] : []),
    ],
  };
}

/* ---------- Dividends against losses ---------- */
function cover(spec: CoverView, snap: Snapshot): Display {
  const c = converter(snap, spec.currency), y = String(spec.year);
  const got = sum(snap.dividends.filter((d) => d.state === 'Received' && paidOn(d).startsWith(y)), (d) => d.amount);
  const losses = groupBy(snap.trades.filter((t) => t.sold_year === spec.year && t.profit < 0), (t) => t.ticker).map(([label, l]) => ({ label, value: sum(l, (t) => t.profit) })).sort((a, b) => a.value - b.value);
  const lost = -sum(losses, (l) => l.value), left = got - lost, shown = losses.slice(0, 11);
  return {
    title: `Did dividends cover your losses in ${y}?`, sub: `Dividends received against losing trades, ${c.label}, before fees`,
    kpis: [{ label: 'Dividends', value: money(c.of(got), c.currency) }, { label: 'Losses', value: money(c.of(lost), c.currency) }, { label: left < 0 ? 'Shortfall' : 'Left over', value: money(Math.abs(c.of(left)), c.currency), tone: tone(left) }],
    chart: { kind: 'bar', signed: true, items: [{ label: 'Dividends', value: got, text: signed(c.of(got)) }, ...shown.map((l) => ({ label: l.label, ticker: l.label, value: l.value, text: signed(c.of(l.value)) }))] },
    note: losses.length > shown.length ? `Showing the ${shown.length} largest losses of ${losses.length}. The table has them all.` : undefined,
    columns: ['Item', 'Amount'],
    rows: [{ head: 'Dividends received', cells: [{ text: signed(c.of(got), 2), tone: tone(got) }] }, ...losses.map((l) => ({ head: l.label, ticker: l.label, cells: [{ text: signed(c.of(l.value), 2), tone: 'loss' as Tone }] }))],
    say: `${lost === 0 ? `You had no losing trades in ${y}.` : left >= 0 ? 'Yes.' : 'No.'} Dividends came to ${money(c.of(got), c.currency)} and losing trades to ${money(c.of(lost), c.currency)}. Winning trades are not counted here.`,
    replies: [{ label: `All ${y} trades`, to: dataView('trades', { year: spec.year, currency: spec.currency }) }, { label: 'The dividends', to: dataView('dividends', { currency: spec.currency }) }, { label: `Same for ${spec.year - 1}`, to: { ...spec, year: spec.year - 1 } }],
  };
}

export function evaluate(spec: Exclude<Spec, { kind: 'plan' }>, snap: Snapshot): Display {
  if (spec.kind === 'stock') return stock(spec, snap);
  if (spec.kind === 'cover') return cover(spec, snap);
  return { holdings, trades, dividends, funding }[spec.source](spec, snap);
}

export type Topic = 'pf' | 'ca' | 'dv' | 'op' | 'cl' | 'plan' | 'x';
export const TOPICS: Record<Topic, string> = { pf: 'Portfolio overview', ca: 'Cash movement', dv: 'Dividends', op: 'Open positions', cl: 'Closed trades', plan: 'Plan', x: 'Your question' };
export function topicOf(spec: Spec): Topic {
  if (spec.kind === 'plan') return 'plan';
  if (spec.kind === 'cover') return 'x';
  if (spec.kind === 'stock') return 'op';
  return spec.source === 'holdings' ? (spec.measure === 'value' || spec.measure === 'gain' ? 'pf' : 'op') : ({ trades: 'cl', dividends: 'dv', funding: 'ca' } as const)[spec.source];
}
export const START: Record<Exclude<Topic, 'x'>, Spec> = {
  pf: dataView('holdings'), ca: dataView('funding'), dv: dataView('dividends', { groupBy: 'quarter' }), op: dataView('holdings', { measure: 'gain_pct' }), cl: dataView('trades'), plan: planView(),
};
