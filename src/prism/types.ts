/** Rows exactly as the six Prism views return them. Money is in US dollars unless the name says otherwise. */
export type Position = {
  position_id: number; ticker: string; name: string; shares: number; avg_cost: number; price: number;
  cost: number; value: number; gain: number; gain_pct: number; weight_pct: number;
  opened_date: string; days_held: number; asset_class: string; asset_type: string; strategy: string;
  currency: string; updated_at: string;
};
export type Trade = {
  trade_id: number; ticker: string; bought_date: string; sold_date: string; sold_year: number; days_held: number;
  quantity: number; buy_price: number; sale_price: number; cost: number; proceeds: number; profit: number; result: string;
};
export type Dividend = {
  dividend_id: number; position_id: number; ticker: string; name: string; ex_date: string; pay_date: string;
  per_share: number; shares: number; amount: number; state: 'Received' | 'Awaiting payment' | 'Upcoming';
  in_last_12_months: number; still_held: number; currency: string;
};
export type Movement = {
  movement_id: number; move_date: string; direction: 'Deposit' | 'Withdrawal'; aud_amount: number; aud_signed: number;
  usd_amount: number | null; usd_signed: number | null; usd_per_aud: number | null; was_exchanged: number;
  period_from: string; period_to: string;
};
export type SavedPlan = {
  plan_id: number; ticker: string; name: string; action: 'Buy' | 'Sell'; shares: number; target_price: number;
  price: number; distance_pct: number; notes: string | null; updated_at: string;
};
export type Snapshot = {
  today: string;
  positions: Position[];
  trades: Trade[];
  dividends: Dividend[];
  funding: Movement[];
  plans: SavedPlan[];
  fx: { usdPerAud: number; asOf: string; from: string } | null;
};
