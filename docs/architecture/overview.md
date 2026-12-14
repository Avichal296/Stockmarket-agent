# Architecture (current build)

```mermaid
flowchart LR
  Browser[Next.js dashboard] -->|REST / Socket.IO| API[Express API]
  API --> Paper[Paper broker + server risk gate]
  API --> Quotes[Market provider interface / labeled demo fixtures]
  API -. planned .-> DB[(PostgreSQL + Prisma)]
  API -. planned .-> Redis[(Redis jobs/cache)]
  API -. planned .-> AI[FastAPI research service]
```

The web client never connects to a broker. Paper orders pass Zod validation and a server-side per-order notional ceiling. Live mode is not implemented and cannot be activated. The quote adapter currently returns fixed development fixtures, with explicit `DEMO_FIXTURE` source metadata; it is not a provider integration and must not be treated as market information.
