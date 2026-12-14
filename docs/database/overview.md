# Data model status

The PostgreSQL Prisma schema and initial migration define users, profiles, sessions, settings, stocks, candles, watchlists, portfolios, holdings, snapshots, strategies, backtests, agent runs, decisions, risk assessments, broker accounts, orders, trades, positions, execution logs, notifications, and audit logs. Financial quantities use PostgreSQL `Decimal`; historical candles carry a unique symbol/interval/timestamp key.

```mermaid
erDiagram
  User ||--o{ Portfolio : owns
  User ||--o{ Watchlist : owns
  User ||--o{ Session : authenticates
  Portfolio ||--o{ PortfolioHolding : contains
  Portfolio ||--o{ PortfolioSnapshot : records
  Stock ||--o{ MarketCandle : has
  Stock ||--o{ PortfolioHolding : held_as
  Portfolio ||--o{ Order : receives
  Order ||--o{ Trade : fills
  Order ||--o{ ExecutionLog : records
  Strategy ||--o{ StrategyVersion : versions
  Strategy ||--o{ Backtest : evaluates
  Backtest ||--o{ BacktestTrade : contains
  AgentRun ||--o{ AgentOutput : produces
  AgentRun ||--o{ InvestmentDecision : evaluates
  InvestmentDecision ||--o| RiskAssessment : gates
```

The local PostgreSQL migrations have been applied. Express health checks the database connection. For local single-user development, audit, saved strategies, agent state, and the paper account are mirrored into a `LocalRecord` table while private `.local` JSON files remain the fallback/source of truth. Authenticated user-owned portfolios, broker accounts, market candles, and the rest of the relational models are not yet wired as the runtime source of truth.
