# Northstar

### Investment Research & Autonomous Paper Trading Operating System

**Research intelligently. Decide rationally. Execute responsibly.**

![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js-000000?style=flat-square&logo=nextdotjs)
![Node.js](https://img.shields.io/badge/Node.js-339933?style=flat-square&logo=nodedotjs&logoColor=white)
![Python](https://img.shields.io/badge/Python-3776AB?style=flat-square&logo=python&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=flat-square&logo=postgresql&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-DC382D?style=flat-square&logo=redis&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-2D3748?style=flat-square&logo=prisma)
![Docker](https://img.shields.io/badge/Docker-2496ED?style=flat-square&logo=docker&logoColor=white)
![Turborepo](https://img.shields.io/badge/Turborepo-EF4444?style=flat-square&logo=turborepo)

> Northstar brings market intelligence, evidence-driven research, quantitative strategies, portfolio analytics, risk management, and autonomous paper execution into a unified investment workspace.

---

## Table of Contents

- Product Overview
- Problem Statement
- Core Capabilities
- System Architecture
- Technology Stack
- Monorepo Structure
- Market Data Pipeline
- Research Intelligence Engine
- Autonomous Trading Engine
- Risk Management
- Backtesting Architecture
- Portfolio Intelligence
- Database and Persistence
- API and Event Architecture
- Getting Started
- Environment Configuration
- Testing and CI
- Security
- Engineering Decisions
- Implementation Status
- Roadmap
- Disclaimer

---

## 1. Product Overview

Northstar is a risk-aware investment research and autonomous paper trading platform designed for the Indian equity market.

Unlike conventional stock dashboards that primarily display financial information, Northstar connects market research, strategy evaluation, portfolio intelligence, and simulated execution through a unified decision-making workflow.

The platform is designed around six core principles:

- **Research:** Transform market data into structured, actionable research.
- **Decide:** Evaluate opportunities using transparent evidence and quantitative rules.
- **Validate:** Test strategies against historical market conditions.
- **Execute:** Automate simulated orders through controlled execution workflows.
- **Protect:** Enforce independent risk management before execution.
- **Verify:** Maintain transparent decision, execution, and performance histories.

Northstar currently operates as a local, single-user development platform. All trading is simulated. Live broker order placement is intentionally disabled.

---

## 2. Problem Statement

Retail investors frequently encounter fragmented financial workflows:

| Existing Challenge | Northstar's Approach |
|---|---|
| Market information scattered across multiple platforms | Unified research and market workspace |
| Conflicting technical and fundamental signals | Structured specialist research workflow |
| Unexplained AI-generated recommendations | Evidence-backed research and transparent decision records |
| Unrealistic historical performance | Backtesting with execution costs and slippage |
| Decisions that ignore portfolio exposure | Portfolio-aware risk evaluation |
| Lack of execution accountability | Order history and audit events |
| Emotion-driven trading | Deterministic, rule-based paper execution |
| Unreliable market data | Provider attribution, freshness tracking, and labeled fallbacks |

Northstar addresses these problems by separating research intelligence, quantitative calculations, strategy evaluation, and order execution into independently controlled components.

---

## 3. Core Capabilities

### Market Intelligence

- Indian equity market exploration.
- NSE end-of-day historical market data.
- Interactive historical price analysis.
- Technical indicator calculations.
- Market data source attribution.
- Data freshness and provider status.
- Optional Upstox live market quote integration.
- Explicitly labeled development fixtures.

### Research Intelligence

- Eight-stage local specialist research workflow.
- Technical analysis using calculated indicators.
- Available company filings and fundamentals.
- Publisher-attributed financial news.
- Structured evidence analysis.
- Optional Gemini/OpenAI narrative research.
- Transparent research results.
- Explicit handling of unavailable or stale information.

### Portfolio Management

- Simulated account management.
- Holdings and available cash.
- Realized and unrealized profit and loss.
- Portfolio valuation.
- Position tracking.
- Historical portfolio performance.
- Risk and exposure monitoring.

### Strategy Lab

- Configurable SMA crossover strategies.
- Custom strategy parameters.
- Saved strategy configurations.
- Strategy selection for autonomous paper trading.
- Integrated historical backtesting.

### Backtesting

- Historical NSE candle-based simulations.
- Long-only SMA crossover strategy.
- Next-session open execution.
- Transaction cost modeling.
- Slippage modeling.
- Benchmark comparison.
- Drawdown analysis.
- Trade-by-trade execution history.

### Autonomous Paper Trading

- Automated market scanning.
- Scheduled strategy evaluation.
- Rule-based entry and exit decisions.
- Risk-controlled simulated execution.
- Configurable stop loss.
- Persistent agent state.
- Automatic agent recovery after API restart.
- Emergency stop mechanism.

### Risk and Audit

- Maximum order value.
- Daily loss protection.
- Maximum drawdown protection.
- Position limits.
- Available capital validation.
- Duplicate-order protection.
- Decision history.
- Execution event history.
- Local append-only audit records.

---

## 4. High-Level System Architecture

Northstar uses a modular Turborepo architecture with a Next.js presentation layer, Express application layer, market data integrations, quantitative strategy logic, and a local persistence layer.

The Python FastAPI service establishes a boundary for future independent AI and quantitative workloads.

```mermaid
flowchart TB
    U[Investor / User]

    subgraph Frontend["Presentation Layer"]
        WEB[Next.js Dashboard]
        UI[React Components]
        STATE[Client State and Data Fetching]
        CHART[Market and Portfolio Charts]
        WEB --> UI
        WEB --> STATE
        WEB --> CHART
    end

    subgraph Backend["Express Application Layer"]
        REST[REST API]
        SOCKET[Socket.IO Gateway]
        MARKET[Market Data Module]
        RESEARCH[Research Intelligence]
        PORTFOLIO[Portfolio Manager]
        STRATEGY[Strategy Lab]
        BACKTEST[Backtesting Engine]
        AGENT[Autonomous Paper Agent]
        RISK[Risk Engine]
        EXEC[Paper Execution Engine]
        AUDIT[Audit and Analytics]
    end

    subgraph Providers["External Data Providers"]
        NSE[NSE Official EOD Archives]
        UPSTOX[Optional Upstox Market Feed]
        FINCRUX[Optional Fincrux Fundamentals]
        RSS[Publisher RSS Headlines]
        LLM[Optional Gemini / OpenAI]
    end

    subgraph Persistence["Persistence Layer"]
        LOCAL[(Local State Files)]
        PG[(PostgreSQL / Prisma)]
        REDIS[(Redis Infrastructure)]
    end

    subgraph Future["Future Service Boundary"]
        PY[FastAPI AI Service Scaffold]
    end

    U --> WEB
    WEB <-->|HTTP / REST| REST
    WEB <-->|WebSocket Events| SOCKET

    REST --> MARKET
    REST --> RESEARCH
    REST --> PORTFOLIO
    REST --> STRATEGY
    REST --> BACKTEST
    REST --> AGENT
    REST --> AUDIT

    NSE --> MARKET
    UPSTOX -.-> MARKET
    FINCRUX -.-> RESEARCH
    RSS --> RESEARCH
    LLM -.-> RESEARCH

    MARKET --> RESEARCH
    MARKET --> BACKTEST
    MARKET --> AGENT
    STRATEGY --> BACKTEST
    STRATEGY --> AGENT

    AGENT --> RISK
    PORTFOLIO --> RISK
    RISK --> EXEC
    EXEC --> PORTFOLIO
    EXEC --> AUDIT

    MARKET --> SOCKET
    AGENT --> SOCKET
    EXEC --> SOCKET
    PORTFOLIO --> SOCKET

    PORTFOLIO --> LOCAL
    AGENT --> LOCAL
    STRATEGY --> LOCAL
    AUDIT --> LOCAL

    LOCAL -.->|Selected record mirroring| PG
    RESEARCH -.->|Planned integration| PY
```

**Architecture notes:**

- Solid lines represent active application paths described by the current implementation.
- Dashed lines represent optional integrations, persistence mirroring, or planned service connections.
- Redis is available in the local infrastructure but is not claimed as an active distributed job queue.
- The FastAPI scaffold is not currently called by the primary application.
- Local state files remain the runtime source of truth for simulated trading records.

---

## 5. Architectural Layers

| Layer | Responsibility |
|---|---|
| Presentation | Dashboard, charts, research, strategy configuration, and user interactions |
| API Gateway | Request validation, REST endpoints, security middleware, and event delivery |
| Market Intelligence | Market data ingestion, normalization, freshness tracking, and research inputs |
| Research Intelligence | Specialist analysis and optional AI-generated narratives |
| Strategy Engine | Strategy configuration and deterministic signal evaluation |
| Quantitative Engine | Indicators, historical simulation, and financial calculations |
| Risk Engine | Independent validation of proposed simulated orders |
| Execution Engine | Paper order processing and account state updates |
| Persistence | Local state, PostgreSQL record mirroring, and development infrastructure |
| Observability | Health checks, provider status, decision records, and audit events |

---

## 6. Technology Stack

### Frontend

| Technology | Purpose |
|---|---|
| Next.js | Application framework and routing |
| React | Component-based user interface |
| TypeScript | Type safety |
| Tailwind CSS | Responsive styling |
| Framer Motion | Interface animations and transitions |
| TanStack Query | Prepared client-side server-state integration |

### Backend

| Technology | Purpose |
|---|---|
| Node.js | Application runtime |
| Express.js | REST API and application services |
| TypeScript | Type-safe business logic |
| Zod | Request and schema validation |
| Socket.IO | Application event delivery |
| Helmet | HTTP security headers |
| Rate Limiting | Baseline API abuse protection |

### AI and Quantitative Infrastructure

| Technology | Purpose |
|---|---|
| Gemini | Optional AI narrative research |
| OpenAI | Optional alternative AI provider |
| FastAPI | Independent AI service scaffold |
| Python | Future quantitative and agent-service workloads |
| Deterministic TypeScript logic | Current technical analysis, strategy evaluation, and paper execution |

### Database and Infrastructure

| Technology | Purpose |
|---|---|
| PostgreSQL | Relational schema and selected record persistence |
| Prisma ORM | Database access and migrations |
| Redis | Local infrastructure for future caching and job processing |
| Docker Compose | Local development services |
| Turborepo | Monorepo task orchestration |
| pnpm | Workspace dependency management |
| GitHub Actions | Continuous integration |

---

## 7. Monorepo Structure

The following represents the logical repository organization and module boundaries. Internal filenames should be kept aligned with the actual implementation.

```text
northstar/
│
├── apps/
│   ├── web/                       # Next.js frontend
│   │   ├── app/                   # Application routes and layouts
│   │   ├── components/            # Reusable interface components
│   │   └── ...                    # Frontend utilities and features
│   │
│   └── api/                       # Express backend
│       ├── src/                   # Application source
│       │   ├── Market Data        # Market provider responsibilities
│       │   ├── Research           # Evidence analysis
│       │   ├── Portfolio          # Simulated account management
│       │   ├── Strategies         # Strategy configuration
│       │   ├── Backtesting        # Historical simulation
│       │   ├── Paper Trading      # Autonomous execution
│       │   ├── Risk               # Order validation
│       │   └── Audit              # Decision and execution history
│       └── ...
│
├── services/
│   └── ai-engine/                 # FastAPI service scaffold
│
├── packages/
│   ├── database/                  # Prisma schema and migrations
│   └── shared-types/              # Cross-service data contracts
│
├── .local/                        # Generated local runtime state
├── .github/                       # CI configuration
├── docker-compose.yml             # PostgreSQL and Redis
├── turbo.json                     # Monorepo task configuration
├── pnpm-workspace.yaml            # Workspace definitions
├── package.json                   # Root scripts
├── .env.example                   # Environment configuration template
└── README.md
```

The named backend responsibilities above describe logical modules rather than verified physical directory names.

---

## 8. Market Data Pipeline

Market data reliability is fundamental to the platform.

Northstar separates market data ingestion from research and execution so that downstream components can identify the origin and freshness of the information they consume.

### Supported Data Sources

| Provider | Data | Availability |
|---|---|---|
| NSE Official Archives | Historical OHLCV and EOD quotes | Primary source |
| Upstox Market Data Feed V3 | Live market quotes | Optional authenticated integration |
| Fincrux | Structured company fundamentals | API key required |
| Publisher RSS | Financial news headlines | Source-dependent |
| Local Fixtures | Development market data | Explicitly labeled fallback |

### Data Flow

```mermaid
flowchart TD
    A[NSE EOD Archives] --> E[Market Data Layer]
    B[Upstox Live Feed] -.-> E
    C[Development Fixtures] --> E

    E --> F[Data Normalization]
    F --> G[Provider and Timestamp Metadata]
    G --> H[Freshness and Availability Status]
    H --> I[Local Data Cache]

    I --> J[Stock Explorer]
    I --> K[Technical Analysis]
    I --> L[Backtesting Engine]
    I --> M[Paper Trading Agent]

    N[Company Filings] --> O[Research Inputs]
    P[Fincrux Fundamentals] -.-> O
    Q[Publisher RSS] --> O
    I --> O
    O --> R[Research Intelligence]
```

### Data Integrity Principles

- End-of-day data must never be represented as live intraday prices.
- Fixture data must remain explicitly distinguishable from provider data.
- Data source and timestamp information must accompany market views.
- Missing information must not be fabricated.
- Provider failures and quota limitations must remain visible to the user.
- Research results must distinguish observed data from generated interpretation.

---

## 9. Research Intelligence Architecture

Northstar uses a local eight-stage specialist research workflow to organize financial evidence.

The current workflow is deterministic and runs without LLM API credits. Optional Gemini or OpenAI integrations can generate narrative research using available sourced information.

The following diagram represents the conceptual research pipeline.

```mermaid
flowchart TD
    A[Stock Research Request] --> B[Collect Available Market Evidence]

    B --> C[Historical Candles]
    B --> D[Company Filings and Fundamentals]
    B --> E[Publisher News Headlines]

    C --> F[Technical Indicator Calculations]
    D --> G[Fundamental Evidence]
    E --> H[News Evidence]

    F --> I[Specialist Research Workflow]
    G --> I
    H --> I

    I --> J[Evidence Aggregation]
    J --> K[Research Report]

    J -.-> L[Optional Gemini / OpenAI Narrative]
    L -.-> K

    K --> M[Research Workspace]
    K --> N[Research History]
```

### Research Responsibilities

| Responsibility | Description |
|---|---|
| Market Evidence | Collect available dated market information |
| Technical Analysis | Interpret computed indicators and historical prices |
| Fundamental Evidence | Evaluate available filings and structured company information |
| News Evidence | Present publisher-attributed headlines |
| Specialist Evaluation | Organize evidence through the local workflow |
| Evidence Aggregation | Consolidate research findings |
| Narrative Generation | Optional AI-assisted explanation |
| Research Presentation | Display results and data limitations |

These responsibilities describe the conceptual research architecture, not eight independently deployed LLM agents.

### Separation of Research and Execution

Research reports never directly place orders.

The current autonomous trading agent uses deterministic strategy rules rather than LLM-generated recommendations.

This separation prevents generated financial narratives from bypassing quantitative execution controls.

### Planned Multi-Agent Evolution

Future development may introduce:

- LangGraph-based agent orchestration.
- Independent technical and fundamental agents.
- Market regime classification.
- Bull and Bear thesis generation.
- Evidence-based Judge Agent.
- Explicit BUY / SELL / HOLD / NO TRADE proposals.
- Portfolio-aware proposal evaluation.
- Independent deterministic risk approval.

These capabilities are architectural targets and are not represented as completed features.

---

## 10. Autonomous Paper Trading Engine

Northstar includes an autonomous paper-only trading agent that evaluates configurable SMA strategies and executes simulated orders.

The agent scans immediately after activation and subsequently runs on an hourly schedule.

### Execution Pipeline

```mermaid
flowchart TD
    A[Start Autonomous Agent] --> B[Load Paper Account]
    B --> C[Load Selected Strategy]
    C --> D[Fetch Market Data]
    D --> E[Calculate SMA Indicators]
    E --> F[Evaluate Entry and Exit Rules]

    F --> G{Trading Signal?}

    G -->|No| H[Record No Action]
    G -->|Yes| I[Calculate Proposed Order]

    I --> J[Independent Risk Validation]

    J --> K{Risk Checks Passed?}

    K -->|No| L[Reject Proposed Order]
    K -->|Yes| M[Paper Execution]

    M --> N[Update Cash and Holdings]
    N --> O[Update P&L]
    O --> P[Record Execution Event]

    H --> Q[Persist Agent State]
    L --> Q
    P --> Q

    Q --> R[Publish Application Events]
    R --> S[Wait for Next Scheduled Scan]
    S --> D
```

### Default Strategy

| Parameter | Default Behavior |
|---|---|
| Trading mode | Paper only |
| Initial capital | ₹1,00,000 when an account is created automatically |
| Strategy | SMA crossover |
| Fast SMA | 10 periods |
| Slow SMA | 20 periods |
| Scan frequency | Hourly |
| Entry allocation | Maximum 5% of starting capital |
| Maximum order value | ₹1,00,000 |
| Stop loss | Configured strategy value |
| Live broker execution | Disabled |

A saved SMA strategy can replace the default strategy.

### Agent Lifecycle

```mermaid
stateDiagram-v2
    [*] --> Stopped
    Stopped --> Running: Start Agent
    Running --> Evaluating: Scheduled Scan
    Evaluating --> Running: Scan Complete
    Running --> Stopped: Stop Agent
    Evaluating --> Stopped: Stop Agent
    Running --> Halted: Emergency Stop
    Evaluating --> Halted: Risk Guard / Emergency Stop
    Halted --> Stopped: Explicit Reset
```

This diagram describes the conceptual operational lifecycle. State names may differ from internal implementation identifiers.

### Recovery

Agent state and paper account information are persisted locally.

After an API restart, a previously active agent can resume its scheduled operation using its persisted state.

No real broker order is placed during recovery or normal execution.

---

## 11. Risk Management Architecture

The risk engine acts as an independent validation boundary between strategy decisions and simulated execution.

A generated signal does not automatically become an executed order.

```mermaid
flowchart TD
    A[Proposed Paper Order] --> B{Emergency Stop Active?}
    B -->|Yes| X[Reject Order]
    B -->|No| C{Duplicate Order?}

    C -->|Yes| X
    C -->|No| D{Order Value Valid?}

    D -->|No| X
    D -->|Yes| E{Daily Loss Within Limit?}

    E -->|No| X
    E -->|Yes| F{Drawdown Within Limit?}

    F -->|No| X
    F -->|Yes| G{Position Limits Valid?}

    G -->|No| X
    G -->|Yes| H{Cash or Sellable Quantity Valid?}

    H -->|No| X
    H -->|Yes| I[Approve Paper Order]

    I --> J[Simulated Execution]
    X --> K[Risk Rejection Record]
    J --> L[Execution History]
```

### Implemented Risk Controls

| Control | Purpose |
|---|---|
| ₹1,00,000 order cap | Restricts maximum simulated order value |
| 2% daily loss guard | Limits daily simulated losses |
| 5% total drawdown guard | Restricts cumulative account drawdown |
| Position limits | Restricts excessive open positions |
| Available cash validation | Prevents insufficient-fund purchases |
| Sellable quantity validation | Prevents selling unavailable holdings |
| Idempotency | Protects against duplicate order processing |
| Same-day checks | Restricts repeated strategy actions |
| Emergency stop | Halts automated paper trading |
| Strategy stop loss | Applies configured exit protection |

Risk controls reduce simulated exposure but do not guarantee loss prevention or future investment performance.

---

## 12. Backtesting Architecture

Northstar's backtesting engine evaluates long-only SMA crossover strategies against dated historical NSE candles.

Historical signals are evaluated before execution at the next available session's opening price.

This helps avoid using the same candle's closing information to assume an earlier execution.

```mermaid
flowchart LR
    A[Historical NSE Candles] --> C[Backtesting Engine]
    B[Saved Strategy Configuration] --> C

    C --> D[Calculate Indicators]
    D --> E[Generate Historical Signals]
    E --> F[Next Session Open Fill]
    F --> G[Apply Costs and Slippage]
    G --> H[Simulated Trade Ledger]
    H --> I[Performance Evaluation]

    I --> J[Equity Performance]
    I --> K[Drawdown]
    I --> L[Benchmark Comparison]
    I --> M[Trade History]
```

### Simulation Characteristics

- Long-only strategy evaluation.
- Configurable SMA parameters.
- Historical dated candles.
- Next-session open fills.
- Transaction costs.
- Slippage assumptions.
- Benchmark comparison.
- Drawdown analysis.
- Trade-by-trade records.

### Future Quantitative Enhancements

- Walk-forward validation.
- Out-of-sample evaluation.
- Market regime-aware strategy selection.
- Sharpe and Sortino ratios.
- Portfolio-level backtesting.
- Strategy parameter sensitivity analysis.
- Liquidity-aware execution simulation.
- Strategy health monitoring.

Historical simulation results are not predictions of future returns.

---

## 13. Portfolio Intelligence

The portfolio module consolidates simulated account information and execution results into a unified portfolio view.

```mermaid
flowchart TD
    A[Paper Account] --> D[Portfolio Manager]
    B[Executed Paper Orders] --> D
    C[Available Market Prices] --> D

    D --> E[Cash Balance]
    D --> F[Current Holdings]
    D --> G[Realized P&L]
    D --> H[Unrealized P&L]
    D --> I[Portfolio Valuation]

    E --> J[Portfolio Dashboard]
    F --> J
    G --> J
    H --> J
    I --> J

    D --> K[Risk Evaluation]
    D --> L[Performance History]
```

### Core Financial Relationships

**Portfolio equity**

```text
Portfolio Equity = Available Cash + Current Holdings Value
```

**Unrealized profit and loss**

```text
Unrealized P&L = (Current Price - Average Entry Price) × Quantity
```

**Realized profit and loss**

```text
Realized P&L = Exit Proceeds - Allocated Entry Cost - Applicable Charges
```

**Drawdown**

```text
Drawdown = (Peak Equity - Current Equity) / Peak Equity
```

These formulas describe the intended financial relationships. Cost-basis accounting and charge treatment should be verified against the implementation.

---

## 14. Database and Persistence Architecture

Northstar uses a hybrid persistence approach during local development.

### Current Runtime Persistence

```mermaid
flowchart LR
    A[Paper Trading Agent] --> F[(Local State)]
    B[Portfolio Manager] --> F
    C[Strategy Lab] --> F
    D[Audit Events] --> F

    F -.->|Selected record mirroring| G[(PostgreSQL LocalRecord)]

    H[Prisma ORM] --> G
    I[Health Endpoint] --> G

    J[Full Relational Schema] -.->|Future runtime migration| G
```

Local state currently stores operational paper account, agent, strategy, and audit information.

Selected records are mirrored into PostgreSQL through the `LocalRecord` model.

The complete relational schema is not yet the primary runtime source of truth.

### Target Relational Data Model

```mermaid
erDiagram
    USER ||--o{ PORTFOLIO : owns
    USER ||--o{ STRATEGY : configures
    USER ||--o{ RESEARCH_RUN : initiates

    PORTFOLIO ||--o{ HOLDING : contains
    PORTFOLIO ||--o{ PAPER_ORDER : submits
    PORTFOLIO ||--o{ PORTFOLIO_SNAPSHOT : records

    STOCK ||--o{ MARKET_CANDLE : has
    STOCK ||--o{ HOLDING : represents
    STOCK ||--o{ PAPER_ORDER : references
    STOCK ||--o{ RESEARCH_RUN : analyzed_in

    STRATEGY ||--o{ BACKTEST : evaluates
    STRATEGY ||--o{ AGENT_RUN : executes

    BACKTEST ||--o{ BACKTEST_TRADE : produces
    RESEARCH_RUN ||--o{ RESEARCH_EVIDENCE : contains

    AGENT_RUN ||--o{ DECISION : produces
    DECISION ||--o{ RISK_ASSESSMENT : receives
    DECISION ||--o{ PAPER_ORDER : proposes

    PAPER_ORDER ||--o{ EXECUTION_EVENT : generates
    PAPER_ORDER ||--o{ TRADE : fills
```

This ER diagram represents the target relational domain model, not a verified copy of the current Prisma schema.

### Database Design Principles

- Decimal financial fields.
- Explicit domain relationships.
- Unique order identifiers.
- Referential integrity.
- Indexed market and execution records.
- Consistent timestamps.
- Transactional account updates.
- Durable audit records.
- User-level ownership boundaries.

The last three requirements are priorities for the production persistence migration.

---

## 15. API and Event Architecture

The Express backend provides REST-based application access and Socket.IO event delivery.

### Logical API Domains

| Domain | Responsibility |
|---|---|
| Health | API and database availability |
| Market | Stock discovery, market prices, and historical data |
| Research | Evidence collection and research results |
| Portfolio | Account balances, holdings, and P&L |
| Strategies | Saved strategy configurations |
| Backtesting | Historical strategy evaluation |
| Paper Trading | Simulated orders and autonomous agent controls |
| Risk | Risk status and execution restrictions |
| Audit | Decision and execution records |
| Settings | Local configuration and provider status |

The confirmed health endpoint is:

```http
GET /health
```

Exact route paths for the remaining domains should be documented from the Express route definitions.

### Request Lifecycle

```mermaid
sequenceDiagram
    participant U as Dashboard
    participant A as Express API
    participant V as Validation
    participant S as Domain Service
    participant P as Persistence
    participant W as Socket.IO

    U->>A: HTTP Request
    A->>V: Validate Request
    V->>S: Validated Input
    S->>P: Read or Update State
    P-->>S: State Result
    S-->>A: Domain Response
    A-->>U: JSON Response

    opt Application State Changed
        S->>W: Publish Domain Event
        W-->>U: Application Update
    end
```

### Event Categories

- Market data updates.
- Portfolio changes.
- Paper order updates.
- Strategy decisions.
- Agent lifecycle updates.

These are logical event categories. Actual Socket.IO event identifiers should be documented from source code.

---

## 16. Application Workspaces

| Workspace | Purpose |
|---|---|
| Overview | Consolidated market and account overview |
| Stock Explorer | Stock discovery and historical price analysis |
| Research | Specialist evidence analysis and optional AI research |
| Portfolio | Holdings, cash, valuation, and P&L |
| Strategy Lab | Create and configure SMA strategies |
| Backtesting | Evaluate historical strategy behavior |
| Paper Trading | Manage simulated orders and autonomous execution |
| Risk | Monitor account risk and execution restrictions |
| Audit | Inspect decisions and execution history |
| Settings | Manage local configuration and provider status |

---

## 17. Getting Started

### Prerequisites

Ensure the following tools are installed:

- Node.js 22 or later.
- pnpm 9 or later.
- Python 3.11 or later for the optional FastAPI service.
- Docker and Docker Compose.

### Step 1 — Clone the Repository

```bash
git clone <repository-url>
cd northstar
```

Replace `<repository-url>` with the actual GitHub repository URL.

### Step 2 — Install Dependencies

```bash
pnpm install
```

### Step 3 — Configure Environment Variables

```bash
cp .env.example .env
```

Configure the database connection and optional provider credentials using the existing environment template.

### Step 4 — Start Infrastructure

```bash
docker compose up -d
```

Verify running containers:

```bash
docker compose ps
```

PostgreSQL is exposed locally on:

```text
127.0.0.1:55432
```

This avoids conflicts with other local PostgreSQL installations.

### Step 5 — Apply Database Migrations

```bash
set -a
source .env
pnpm --filter @investment-os/database db:migrate
set +a
```

Regenerate Prisma Client when necessary:

```bash
pnpm --filter @investment-os/database db:generate
```

### Step 6 — Start the Backend

In a separate terminal:

```bash
pnpm --filter @investment-os/api dev
```

### Step 7 — Start the Frontend

In another terminal:

```bash
pnpm --filter @investment-os/web dev
```

### Step 8 — Open Northstar

| Service | URL |
|---|---|
| Web Dashboard | http://localhost:3000 |
| API Health | http://localhost:4000/health |

Verify backend availability:

```bash
curl http://localhost:4000/health
```

---

## 18. Environment Configuration

Use `.env.example` as the authoritative configuration template.

| Variable | Purpose | Requirement |
|---|---|---|
| `DATABASE_URL` | PostgreSQL connection | Local database integration |
| `GEMINI_API_KEY` | Gemini narrative research | Optional |
| `OPENAI_API_KEY` | Alternative AI provider | Optional |
| `UPSTOX_ACCESS_TOKEN` | Authenticated market quote feed | Optional |

Structured fundamentals additionally require a Fincrux API key. Use the exact variable name defined by the repository's environment template.

### AI Provider Configuration

Northstar's local deterministic research workflow can operate without paid LLM credits.

Optional narrative research becomes available when a supported provider is configured and sufficient sourced inputs are available.

Provider quota, model, and availability errors are surfaced in the Research workspace.

### Upstox Market Data Configuration

1. Obtain a valid access token through the official Upstox authentication process.
2. Store the token in the root `.env`.
3. Restart the Express API.
4. Inspect market feed status in the dashboard.

A configured token does not guarantee an active feed. Northstar retains EOD or demo labels until a fresh market tick is available.

The integration is for market data only. Live order execution is unavailable.

---

## 19. Running the Paper Trading Workflow

1. Open the Paper Trading workspace.
2. Create a simulated account with a chosen starting balance.
3. Open Strategy Lab.
4. Configure or select an SMA strategy.
5. Run a historical backtest.
6. Review strategy performance and drawdown.
7. Select the strategy for autonomous paper trading.
8. Review applicable risk controls.
9. Start the autonomous agent.
10. Monitor decisions, orders, portfolio changes, and audit events.
11. Use the emergency stop when required.

The autonomous agent performs an immediate scan and then continues on its scheduled interval.

All balances, holdings, orders, and execution results are simulated.

---

## 20. Testing and Continuous Integration

Northstar includes workspace-level build, type checking, and test commands.

### Type Checking

```bash
pnpm typecheck
```

### Automated Tests

```bash
pnpm test
```

### Production Build

```bash
pnpm build
```

### Continuous Integration

```mermaid
flowchart LR
    A[Repository Changes] --> B[Install Dependencies]
    B --> C[Type Checking]
    C --> D[Automated Tests]
    D --> E[Application Build]
```

GitHub Actions currently covers dependency installation, type checking, tests, and application builds.

External provider integrations require valid credentials and are not represented as successfully connected without verification.

---

## 21. Security Architecture

Northstar currently implements baseline API security for local development.

### Implemented Controls

- CORS configuration.
- Helmet security headers.
- Request size restrictions.
- IP-based rate limiting.
- Request validation.
- Server-side provider credentials.
- Simulated order validation.
- Duplicate-order protection.
- Emergency stop.

### Production Security Requirements

The following must be completed before public deployment:

- Authentication and authorization.
- User-level data ownership.
- Database-backed session management.
- Encrypted provider credentials.
- Durable and tamper-resistant audit records.
- Transactional execution persistence.
- Secure production secret management.
- Operational monitoring and alerting.
- Dependency vulnerability scanning.
- Backup and disaster recovery procedures.

### Secret Management

Never commit:

- `.env` files containing credentials.
- Broker access tokens.
- LLM API keys.
- Database passwords.
- Private local account records.

Never expose provider credentials through frontend environment variables.

This development build must not be exposed publicly in its current state.

---

## 22. Deployment Architecture

### Current Local Development Topology

```mermaid
flowchart TB
    U[Local Browser] --> W[Next.js :3000]
    W --> A[Express API :4000]
    W <-->|Socket.IO| A

    A --> L[(Local Runtime State)]
    A --> P[(PostgreSQL :55432)]
    A --> E[External Data Providers]

    subgraph Docker["Docker Compose"]
        P
        R[(Redis)]
    end

    F[FastAPI Scaffold]
```

### Target Production Topology

```mermaid
flowchart TB
    U[Authenticated Users] --> CDN[CDN / HTTPS]
    CDN --> WEB[Next.js Web Application]
    WEB --> LB[Application Load Balancer]
    LB --> API[Express Application Service]

    API --> AI[Independent AI / Quant Service]
    API --> DB[(Managed PostgreSQL)]
    API --> CACHE[(Managed Redis)]
    CACHE --> WORKER[Background Workers]

    WORKER --> MARKET[Market Data Providers]
    WORKER --> DB
    AI --> LLM[AI Providers]

    API --> LOG[Monitoring and Audit Infrastructure]
    WORKER --> LOG
    AI --> LOG

    SECRETS[Secrets Manager] -.-> API
    SECRETS -.-> WORKER
    SECRETS -.-> AI
```

The production topology is a proposed architecture. It is not currently deployed.

---

## 23. Engineering Decisions

### Why Turborepo?

Turborepo provides a unified workspace for frontend, backend, shared contracts, database tooling, and future independent services.

It enables consistent dependency management and coordinated build workflows without requiring premature microservice complexity.

### Why Separate Research from Execution?

LLM-generated financial narratives can be incomplete or incorrect.

Northstar separates research interpretation from deterministic trading rules and independent risk validation.

### Why Deterministic Trading Logic?

Deterministic strategies are easier to reproduce, test, inspect, and backtest.

Given equivalent inputs and configuration, strategy behavior should be consistent.

### Why Paper Trading First?

Paper trading allows execution workflows, risk restrictions, portfolio calculations, and strategy behavior to be evaluated without placing real-money orders.

### Why Next-Session Open Backtesting?

A strategy that evaluates a completed daily candle should not assume an execution price from before that candle was available.

Next-session open execution provides a more defensible simulation assumption.

### Why Decimal Financial Fields?

Financial values require predictable precision. Decimal database fields establish a foundation for reliable monetary persistence.

### Why Local Persistence During Development?

Local state simplifies the initial single-user workflow and supports rapid iteration.

However, it introduces limitations around concurrency, durability, ownership, and transactional consistency. Migrating runtime state into PostgreSQL is a priority.

### Why Provider Attribution?

Market information is only useful when its origin, freshness, and availability are understood.

Northstar distinguishes EOD, optional live quotes, and development fixtures rather than presenting them as interchangeable.

---

## 24. Implementation Status

| Capability | Status |
|---|---|
| Turborepo monorepo | Implemented |
| Next.js application workspaces | Implemented |
| Express REST backend | Implemented |
| NSE EOD market data | Implemented |
| Labeled fixture fallback | Implemented |
| Local specialist research workflow | Implemented |
| Gemini/OpenAI narrative research | Optional configuration |
| Fincrux fundamentals | Optional configuration |
| Upstox live quote feed | Credential-dependent; not independently verified |
| Strategy Lab | Implemented |
| SMA backtesting | Implemented |
| Transaction cost and slippage modeling | Implemented |
| Simulated portfolio management | Implemented |
| Autonomous paper trading | Implemented |
| Scheduled market scanning | Implemented |
| Agent restart recovery | Implemented |
| Risk guards | Implemented |
| Emergency stop | Implemented |
| Local audit history | Implemented |
| Socket.IO event delivery | Implemented |
| PostgreSQL migrations | Implemented |
| PostgreSQL record mirroring | Implemented |
| Full relational runtime persistence | Pending |
| FastAPI service integration | Scaffold only |
| LangGraph multi-agent system | Planned |
| Redis-backed distributed workers | Planned |
| Multi-user authentication | Pending |
| Production deployment | Pending |
| Live broker order execution | Disabled / unavailable |

Implementation status reflects the current project documentation and should be updated following repository-level verification.

---

## 25. Development Roadmap

### Phase 1 — Research and Paper Trading Foundation

- Unified application workspaces.
- NSE market data.
- Specialist research workflow.
- SMA strategy configuration.
- Historical backtesting.
- Autonomous paper execution.
- Risk restrictions.
- Local audit history.

### Phase 2 — Production Data Foundation

- Migrate operational state to PostgreSQL.
- Introduce transactional order processing.
- Implement authentication and authorization.
- Add user-level data ownership.
- Introduce durable audit records.
- Implement Redis-backed background workers.

### Phase 3 — Advanced AI Intelligence

- Integrate FastAPI with the primary backend.
- Implement LangGraph workflows.
- Introduce specialized research agents.
- Add Bull/Bear evidence evaluation.
- Introduce structured decision proposals.
- Add portfolio-aware intelligence.
- Implement explicit NO TRADE decisions.

### Phase 4 — Quantitative Intelligence

- Additional technical indicators.
- Advanced strategy evaluation.
- Walk-forward validation.
- Out-of-sample testing.
- Market regime detection.
- Correlation and concentration analysis.
- Strategy health monitoring.
- What-if portfolio simulation.

### Phase 5 — Production Infrastructure

- Secure cloud deployment.
- Managed PostgreSQL and Redis.
- Encrypted secret management.
- Distributed background processing.
- Monitoring and alerting.
- Backup and recovery.
- Load and reliability testing.

### Phase 6 — Controlled Broker Integration

- Broker execution adapters.
- Explicit user authorization.
- Order reconciliation.
- Broker-specific permission validation.
- Independent execution risk controls.
- Applicable exchange and regulatory compliance review.

Live execution must remain disabled until all required technical, security, operational, and regulatory prerequisites have been satisfied.

---

## 26. Limitations

Northstar is currently a local development platform.

- The application is single-user.
- Live broker execution is unavailable.
- Market data may be delayed or unavailable.
- Development fixtures are not real market observations.
- Structured fundamentals depend on provider availability.
- News headlines are not independently fact-checked.
- AI narratives may contain errors.
- The autonomous agent uses deterministic SMA rules, not an LLM-based decision system.
- The FastAPI service is not integrated into the main runtime.
- Local files remain the primary operational persistence layer.
- Historical performance does not guarantee future results.
- Production authentication and deployment are incomplete.

---

## 27. Disclaimer

Northstar is an educational software engineering and investment research project.

It does not provide guaranteed investment returns, professional financial advice, or live broker execution.

All orders and account balances are simulated. Historical strategy performance is not indicative of future returns.

Market data, company information, and generated research may be incomplete, delayed, or inaccurate.

Do not use this development build to make real-money investment decisions.

---

## 28. Author

**Avichal Shrivastava**

Software Engineering · Full-Stack Development · Backend Systems · Applied AI

GitHub: [Avichal296](https://github.com/Avichal296)

---

### Northstar

**From market evidence to transparent, risk-aware execution.**

Built around the principle that financial automation should be explainable, testable, and accountable.
