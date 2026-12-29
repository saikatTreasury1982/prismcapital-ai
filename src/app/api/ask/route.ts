import Anthropic from '@anthropic-ai/sdk';
import { NextResponse } from 'next/server';

export const maxDuration = 30;

const MODEL = 'claude-haiku-5-5';
const text = (values: string[]) => ({ type: 'string', enum: values });

/** Empty text and 0 mean "not mentioned". The browser checks every field again before anything is drawn. */
const schema = {
  type: 'object',
  additionalProperties: false,
  properties: {
    kind: text(['view', 'stock', 'cover', 'plan', 'unknown']),
    source: text(['holdings', 'trades', 'dividends', 'funding']),
    measure: text(['value', 'gain', 'gain_pct', 'days_held', 'profit', 'win_rate', 'count', 'proceeds', 'amount', 'yield', 'flows', 'net', 'rate']),
    groupBy: text(['stock', 'asset_type', 'year', 'quarter', 'month', 'time_held', 'each']),
    year: { type: 'integer' },
    ticker: { type: 'string' },
    state: text(['received', 'due', 'all']),
    sort: text(['high', 'low', 'time']),
    limit: { type: 'integer' },
    show: text(['chart', 'table']),
    currency: text(['USD', 'AUD']),
    action: text(['choose', 'add', 'reduce', 'new']),
    percent: { type: 'number' },
    amount: { type: 'number' },
    price: { type: 'number' },
    into: { type: 'string' },
  },
  required: ['kind', 'source', 'measure', 'groupBy', 'year', 'ticker', 'state', 'sort', 'limit', 'show', 'currency', 'action', 'percent', 'amount', 'price', 'into'],
};

const instructions = `You turn one person's question about their own share portfolio into a view definition. You never answer the question, give figures or give advice: the app works out the figures and draws the view.

kind:
- view: any question about holdings, closed trades, dividends or funding.
- stock: how one company is doing overall ("how is Netflix doing"). Set ticker.
- cover: whether dividends covered trading losses in a year.
- plan: wants to buy, add, sell, trim, reduce or move money. action is add, reduce, new (a company described as new) or choose (no company named). percent = share of the holding to sell, amount = US dollars to invest, price = target price, into = ticker that receives the proceeds.
- unknown: anything else, including market forecasts and whether they should buy or sell.

source and its measures (first is the usual one):
- holdings (shares owned now): value = share of the portfolio; gain = unrealised dollars; gain_pct = change since purchase; days_held. groupBy stock or asset_type.
- trades (already sold): profit = realised profit or loss before fees; win_rate; count; proceeds. groupBy stock, year, quarter, month, time_held, or each for a list of single trades. "Best" or "worst" trades: each, with sort high or low and a limit.
- dividends: amount; yield (always by stock). state received = already paid, due = still to come, all = both. groupBy stock, year, quarter, month, each. Upcoming payments: state due, groupBy each.
- funding (deposits and withdrawals, always AUD): flows = in and out; net; rate = AUD to USD rate received. groupBy quarter, year, month, each.

Other fields: ticker = US exchange symbol for a named company, else empty. year = 0 unless one is stated or implied. limit = 0 unless a number of items is asked for. sort: high unless they ask for worst or lowest; time for periods and lists by date. show: chart unless they ask for a table or a list. currency: USD unless they ask for Australian dollars or AUD.

If the question only adjusts the current view ("by year", "only 2024", "in AUD", "as a table"), return the current view with just that change. Otherwise ignore the current view.`;

let client: Anthropic | undefined;

export async function POST(request: Request) {
  if (!process.env.ANTHROPIC_API_KEY) return NextResponse.json({ error: 'no-key' }, { status: 501 });
  const body = await request.json().catch(() => ({}));
  const question = String(body.question ?? '').trim().slice(0, 500);
  if (!question) return NextResponse.json({ error: 'empty' }, { status: 400 });

  try {
    client ??= new Anthropic({ timeout: 20_000, maxRetries: 1 });
    const today = new Date().toISOString().slice(0, 10);
    const answer = await client.messages.create({
      model: MODEL,
      max_tokens: 2000,
      system: instructions,
      output_config: { effort: 'low', format: { type: 'json_schema', schema } },
      messages: [{ role: 'user', content: `Today: ${today}\nCurrent view: ${JSON.stringify(body.current ?? null).slice(0, 600)}\nQuestion: ${question}` }],
    });
    const block = answer.content.find((part) => part.type === 'text');
    if (!block || block.type !== 'text') throw new Error(`No answer (${answer.stop_reason})`);
    return NextResponse.json({ spec: JSON.parse(block.text) }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('Question could not be read', error);
    return NextResponse.json({ error: 'ai-failed' }, { status: 502 });
  }
}
