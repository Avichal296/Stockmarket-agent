# API reference (implemented endpoints)

Base URL: `http://localhost:4000`. Responses are JSON. Rate limit: 120 requests per IP per minute. All symbols currently resolve only against labeled static development fixtures.

| Method | Route | Behavior |
|---|---|---|
| GET | `/health` | Process health and paper-only mode |
| GET | `/api/market/quotes?q=...` | Search demo fixture quotes; response includes `source: DEMO_FIXTURE` and `delayed: true` |
| GET | `/api/portfolio/summary` | Empty paper-mode summary with unavailable values until connected to persisted holdings |
| GET | `/api/trading/orders` | Current process-memory paper order list |
| POST | `/api/trading/orders` | Validate `{symbol, side, quantity}`, apply fixture lookup and ₹1 lakh notional limit, then simulate order result |

Example:

```json
{"symbol":"TCS","side":"BUY","quantity":1}
```

Successful demo paper responses use HTTP 201 and status `FILLED`. Unknown instruments or notional-limit violations return HTTP 422 with status `REJECTED`. Invalid request bodies return HTTP 400. These are simulations and do not create broker orders. Socket.IO pushes `market:update` fixture snapshots every ten seconds and sends initial `portfolio:update`, `orders:update`, and subsequent `order:status`/portfolio events. The quote values remain demo fixtures, not live market data. Live order placement, user authentication, pagination, and persistent trade records are not implemented.
