# Northstar — Investment Research & Paper Trading OS

A risk-aware local platform for Indian equities with Overview, Stock Explorer, Research, Portfolio, Strategy Lab, Backtesting, Paper Trading, Risk, Audit, and Settings workspaces. Market views use NSE end-of-day data when available, with clearly labeled demo fixtures as fallback. Trading is paper-only; this build does not place live broker orders.

## Architecture

- `apps/web`: Next.js, React, TypeScript, Tailwind CSS, Framer Motion, TanStack Query-ready frontend.
- `apps/api`: Express REST API, Zod validation, rate limiting, security headers and Socket.IO market, portfolio, paper order, decision, and agent events. NSE data is end-of-day. An optional Upstox Market Data Feed V3 websocket can provide live quotes after a fresh access token is configured locally.
- `services/ai-engine`: FastAPI provider boundary. Research reports unavailable until real provider and sourced inputs are configured.
- `packages/database`: PostgreSQL Prisma schema with Decimal financial fields.
- `packages/shared-types`: cross-service data contracts.
- `docker-compose.yml`: local PostgreSQL and Redis.

## Prerequisites and setup

Node.js 22+, pnpm 9+, Python 3.11+, and Docker Compose are recommended.

```sh
cp .env.example .env
pnpm install
```

Start local PostgreSQL and Redis with `docker compose up -d`; PostgreSQL binds only to `127.0.0.1:55432` to avoid conflicting with other local databases. Apply migrations with `set -a; source .env; pnpm --filter @investment-os/database db:migrate`. For optional AI narrative research, add `GEMINI_API_KEY` or `OPENAI_API_KEY` in `.env`. The Research Centre's local eight-stage specialist workflow runs without API credits; it is transparent, deterministic analysis rather than a LangGraph LLM system. NSE daily EOD candles are loaded from official NSE archives. For structured fundamentals, add a Fincrux API key; its free plan has a daily request limit. News headlines come from publisher-attributed RSS results. These sources are cached locally and their date/provider is shown. To enable Upstox quotes, create a fresh access token through Upstox and store it as `UPSTOX_ACCESS_TOKEN` in the root `.env`, then restart the API. Never paste broker tokens into chat, source code, or screenshots. The dashboard reports feed status and keeps EOD/demo labels when no fresh feed tick is available. Secrets stay on the API server. Provider quotas depend on the provider account.

Start the API and dashboard in separate terminals using `pnpm --filter @investment-os/api dev` and `pnpm --filter @investment-os/web dev`. The dashboard is at `http://localhost:3000`; API health is at `http://localhost:4000/health`.

An optional FastAPI service scaffold is not called by the main web app yet. The active evidence-analysis endpoint is in the Express API.

Prisma migrations are applied locally. Regenerate the client after schema edits with `pnpm --filter @investment-os/database db:generate`. The API health endpoint checks PostgreSQL; audit, strategy, paper-account, and agent records are mirrored to PostgreSQL `LocalRecord` while `.local` files remain the local fallback/source of truth. The full relational user/portfolio schema is not yet the runtime source of truth.

## Paper orders and data

Create a paper account with a starting balance you choose. The account tracks holdings, cash, realized/unrealized P&L, and order history in a private local state file. Orders validate the ₹1,00,000 per-order cap, available paper cash, sellable quantity, position count, daily loss, and drawdown. Supported quotes use NSE end-of-day data with fixtures as fallback. No intraday live feed is active until Upstox credentials are configured. Live execution is disabled.

The Paper Trading page includes an autonomous **paper-only**, rule-based agent. Start it to create a ₹1,00,000 simulated account when needed, scan immediately, and then scan hourly. It evaluates a 10/20 SMA crossover by default, or the selected saved SMA strategy, limits each entry to at most 5% of starting capital (up to ₹1,00,000 and available cash), and applies the configured stop loss. Decisions, same-day checks, account, and agent state are saved under `.local/`; PostgreSQL mirrors audit, strategy, and paper-state records in the local development environment. After an API restart, a previously started agent resumes. Emergency stop, 2% daily loss guard, 5% total drawdown guard, position limits, and idempotency apply to paper orders. This is deterministic rules code, not an LLM or LangGraph workflow, and never sends orders to Zerodha or Upstox.

Backtesting runs a long-only SMA crossover on dated NSE EOD candles, using next-session open fills, transaction costs, slippage, benchmark comparison, drawdown, and trade logs. The Strategy Lab saves configurations locally, selects one for paper-agent use, and sends saved settings into the backtester. Portfolio, Risk, Performance, and Audit screens read the local simulated ledger and append-only event history. These are local single-user records; the API has not yet moved all runtime state to the full relational schema. Historical simulation is not a forecast.

NSE official archives provide daily EOD quotes and history for supported symbols; fixture quotes are used as fallback. AI research prefers the configured Gemini API and includes available dated candles, computed technical indicators, filings, and publisher-attributed headlines. Headlines are not independently fact-checked; structured fundamentals require a Fincrux API key when an NSE filing is unavailable. Research is educational and never routes orders. Provider quota/model errors are shown in the Research screen. Configure no production secrets in frontend environment variables.

## Checks

Run `pnpm build`, `pnpm typecheck`, and `pnpm test`. CI currently covers install, typecheck, tests, and build. Services requiring external credentials are intentionally not simulated as connected. The Upstox feed and profile cannot be validated until a valid token is configured locally.

## Security and deployment status

The API includes baseline CORS, Helmet, request size limits, and IP rate limiting. Authentication/authorization, database-backed ownership boundaries, secret encryption, durable audit records, and production deployment are not implemented. Do not expose this development build publicly or use it to make financial decisions. Live broker execution is not available.
