# Prism Capital

A private web app for one share portfolio. Choose an option or ask in your own words, and it draws the view. It only reads the Prism database: trades, dividends and cash movements are still entered in the desktop app.

## Run it on your computer

1. Run `prism_web_step1_views.sql` once on the Prism database (Turso console).
2. Copy `.env.example` to `.env.local` and fill it in.
3. `npm install`, then `npm run dev`, then open http://localhost:3000.

`npm test` checks the calculations. `npm run build` checks that it is ready to deploy.

## Where things are

| Folder | What it holds |
|---|---|
| `src/prism/spec.ts` | What a view can be. The buttons and the AI can only ask for these |
| `src/prism/engine.ts` | Turns a view into figures, charts, tables and sentences |
| `src/prism/rules.ts` | Understands simple questions when the AI is not available |
| `src/prism/plan.ts` | Add, reduce and new-stock calculations |
| `src/app/api/ask` | Sends the question to Claude and gets a view back. No holdings or amounts are sent |
| `src/server` | Database reading and sign-in |
| `src/ui/theme` | The glass theme. Colours are only in `tokens.css` |

## Rules worth keeping

- Funding is in Australian dollars, the base currency. Holdings, trades and dividends are in US dollars and can be shown in AUD at the latest rate.
- Realised profit is before fees.
- Dividends count as received on the payment date.
- Without `APP_PASSWORD` or `VERCEL_LOGIN_ONLY=yes`, the deployed app shows nothing.
