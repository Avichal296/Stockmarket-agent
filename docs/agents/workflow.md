# Local research and paper-agent workflow

## Evidence research workflow

`POST /api/agents/research` fetches the symbol's dated market, technical, filing, news, and paper-portfolio inputs, then runs a local deterministic analyst ensemble. It does not call a paid model and always returns the input source, data date, evidence, coverage gaps, heuristic confidence method, and deterministic risk result. Missing company fundamentals/news or a demo quote forces `NO_TRADE` for directional proposals. The output is stored in local audit history and mirrored to the local PostgreSQL `LocalRecord` table.

```mermaid
flowchart LR
  Data[Provider-labelled quote + dated candles] --> Market[Market research]
  Data --> Technical[Technical indicators]
  Data --> Fundamentals[Available filings]
  Data --> News[Linked headlines]
  Technical --> Regime[Measured symbol regime]
  Market --> Debate[Bull / bear thesis]
  Fundamentals --> Debate
  News --> Debate
  Regime --> Debate
  Debate --> Portfolio[Current paper holdings/cash]
  Portfolio --> Gate[Deterministic risk + source coverage gate]
  Gate --> Decision[BUY / SELL / HOLD / NO TRADE proposal]
  Decision --> Audit[Local append-only-style audit]
```

This is a transparent rules workflow, **not yet LangGraph or an LLM-powered specialist system**. Gemini/OpenAI narrative research is a separate optional endpoint and can fail when provider quota or model access is unavailable.

## Autonomous paper agent

The paper agent runs on explicit start, evaluates either the active saved SMA strategy or the default 10/20 SMA rule, and repeats hourly. It uses dated NSE EOD candles, a one-decision-per-symbol/session guard, a maximum 5% starting-capital entry budget, order/cash/position checks, a configured stop loss, a 2% daily-loss gate, a 5% total drawdown gate, and an emergency stop. All orders are simulated; the broker API never routes to Upstox or Zerodha.

Every cycle and paper order is written to `.local/audit-log.json` and mirrored to PostgreSQL when available. `.local` remains the local fallback/source of truth in this single-user development build.
