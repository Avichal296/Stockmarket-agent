# Deployment notes

Current deployment support is local development only. `docker-compose.yml` defines PostgreSQL 16 and Redis 7. `docker compose config` validates the file; no cloud infrastructure or production deployment has been verified.

Before deployment, implement authentication/authorization, relational user-owned runtime storage, durable idempotency and audit logs, configured market/AI providers, secret storage, observability, backups, and automated security review. Local PostgreSQL and Redis have been started and Prisma migrations applied, but this is not production persistence. Live trading has no order adapter. Never enable execution by setting a frontend flag; the API is paper-only.
