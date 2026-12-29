import 'server-only';
import { createClient, type Client, type Row } from '@libsql/client';
import type { Snapshot } from '../prism/types.ts';

const clients = new Map<string, Client>();

function connect(url: string, authToken?: string): Client {
  let client = clients.get(url);
  if (!client) {
    client = createClient({ url, authToken, intMode: 'number' });
    clients.set(url, client);
  }
  return client;
}

/** A message that is safe to show on screen. */
export class SetupError extends Error {}

const plain = <T>(rows: Row[]) => rows.map((row) => ({ ...row })) as T[];

/** USD per AUD: Finance Pulse's latest rate when configured, otherwise the latest rate actually exchanged at. */
async function latestRate(prism: Client): Promise<Snapshot['fx']> {
  const url = process.env.FP_TURSO_URL;
  if (url) {
    try {
      const found = await connect(url, process.env.FP_TURSO_TOKEN).execute(
        `SELECT base_currency AS base, rate, as_of FROM fx_rates
         WHERE (base_currency = 'AUD' AND quote_currency = 'USD') OR (base_currency = 'USD' AND quote_currency = 'AUD')
         ORDER BY as_of DESC LIMIT 1`,
      );
      const row = found.rows[0];
      const rate = Number(row?.rate);
      if (row && rate > 0) {
        return { usdPerAud: row.base === 'AUD' ? rate : 1 / rate, asOf: String(row.as_of).slice(0, 10), from: 'Finance Pulse' };
      }
    } catch (error) {
      console.error('Finance Pulse rate not available', error);
    }
  }
  const found = await prism.execute(
    'SELECT usd_per_aud, move_date FROM v_funding WHERE usd_per_aud > 0 ORDER BY move_date DESC, movement_id DESC LIMIT 1',
  );
  const row = found.rows[0];
  return row ? { usdPerAud: Number(row.usd_per_aud), asOf: String(row.move_date), from: 'your latest exchange' } : null;
}

export async function loadSnapshot(): Promise<Snapshot> {
  const url = process.env.PRISM_TURSO_URL;
  if (!url) throw new SetupError('PRISM_TURSO_URL is not set.');
  const db = connect(url, process.env.PRISM_TURSO_TOKEN);
  try {
    const [positions, trades, dividends, funding, plans, today] = await db.batch(
      [
        'SELECT * FROM v_open_positions ORDER BY value DESC',
        'SELECT * FROM v_closed_trades ORDER BY sold_date DESC, trade_id DESC',
        'SELECT * FROM v_dividends ORDER BY ex_date DESC, dividend_id DESC',
        'SELECT * FROM v_funding ORDER BY move_date DESC, movement_id DESC',
        'SELECT * FROM v_plans ORDER BY updated_at DESC',
        "SELECT date('now') AS today",
      ],
      'read',
    );
    return {
      today: String(today.rows[0].today),
      positions: plain(positions.rows),
      trades: plain(trades.rows),
      dividends: plain(dividends.rows),
      funding: plain(funding.rows),
      plans: plain(plans.rows),
      fx: await latestRate(db),
    };
  } catch (error) {
    if (/no such table: v_/.test(String(error))) {
      throw new SetupError('The Prism views are missing. Run prism_web_step1_views.sql on the Prism database first.');
    }
    throw error;
  }
}
