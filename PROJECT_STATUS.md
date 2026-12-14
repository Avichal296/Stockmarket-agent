# Project status — 2026-12-14

## Local features implemented

- Responsive dashboard views for Overview, Stock Explorer, Research, Portfolio, Strategy Lab, Backtesting, Paper Trading, Risk, Audit, and Settings, with light/dark theme support.
- NSE daily market archive data with symbol/date validation and explicitly labeled EOD or demo fallback values; Socket.IO updates dashboard state. Optional Upstox V3 websocket adapter and profile check are implemented, but remain unconfigured until a fresh token is stored in `.env`.
- Quant indicators use deterministic code: SMA, EMA, RSI, MACD, Bollinger bands, ATR, volume average, daily return, and annualized volatility.
- Local eight-stage evidence workflow: market, technical, fundamentals, news, regime, bull, bear, and portfolio review, followed by a deterministic confidence rubric and risk gate. It returns NO_TRADE when inputs are demo/incomplete and does not require provider credits. It is rules-based, not an LLM/LangGraph workflow.
- Optional server-side Gemini/OpenAI narrative research endpoint remains separate; availability depends on provider quota and access.
- SMA strategy configurations can be saved and activated locally; the paper agent uses selected symbol, fast/slow averages, position allocation capped at 5%, and stop loss. With no selected strategy it evaluates supported symbols with the 10/20 SMA baseline.
- Historical backtesting uses dated NSE EOD candles, next-session open fills, transaction costs/slippage, benchmark comparison, drawdown, Sharpe, trade records, and no look-ahead signals.
- Paper broker supports persisted simulated holdings/orders, integer-paise accounting, cash/quantity/order caps, ten-position limit, 2% daily loss gate, 5% starting-capital drawdown gate, kill switch, and idempotency. The agent starts an immediate cycle and repeats hourly; state resumes after an API restart.
- Portfolio analytics show cash, holdings, P&L, concentration, and allocation. Performance/Audit screens show research decisions, agent decisions, strategy changes, and paper orders.
- PostgreSQL 16 and Redis 7 run through Docker Compose. PostgreSQL is bound to `127.0.0.1:55432`; Prisma schema and migrations are applied. API health confirms a live DB connection. Audit events, strategy config, paper account, and agent state are mirrored into a `LocalRecord` table while private `.local` JSON files remain the development fallback/source of truth.

## Verified in this workspace

- Local API at `http://localhost:4000` reports `database: connected`; web app at `http://localhost:3000` responds successfully.
- `pnpm typecheck`: pass across API, web, shared types, and database package.
- API tests: 16 pass across research workflow, quant indicators, backtesting, and paper broker risk/idempotency.
- `pnpm build`: previously passed before the final multi-view/database mirror additions; rerun after these edits before calling the build fully verified.
- Prisma migration `20261214000000_init` and `20261214130154_add_local_records`: applied to the local Docker PostgreSQL database.
- Historical backtest UI and API previously ran successfully on 100 NSE candles; the research endpoint now returns dated stages, evidence, risk outcome, and audit record.
- Paper account is pre-existing local data and currently has one simulated RELIANCE share. Existing account data was preserved.

## Not complete yet

- True LangGraph orchestration with LLM-powered specialist agents. The local no-credit workflow is deterministic and clearly labeled.
- Full relational multi-user runtime and auth/session ownership. Local JSON state is mirrored into PostgreSQL but is still the fallback/source of truth for the paper app.
- Live Upstox feed verification: no token is configured locally. The token shared in chat should be revoked/rotated before use.
- Live broker order placement/reconciliation: intentionally disabled. No buy/sell is sent.
- Full sector/correlation analysis, broad instrument universe, web component test suite, and cloud deployment.
- Landing/authentication/fundamentals coverage and the entire original production target still need further work.

## Run locally

```sh
docker compose up -d
pnpm install
pnpm dev
```

The database migration is already applied for this workspace. Run `pnpm --filter @investment-os/database db:generate` after Prisma schema edits. Store secrets only in the ignored local `.env`; never paste broker credentials into chat or screenshots.
