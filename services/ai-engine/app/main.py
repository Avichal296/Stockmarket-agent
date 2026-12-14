from datetime import datetime, timezone
from fastapi import FastAPI
from pydantic import BaseModel, Field

app = FastAPI(title="Investment OS AI Engine", version="0.1.0")

class ResearchRequest(BaseModel):
    symbol: str = Field(min_length=1, max_length=20, pattern=r"^[A-Za-z0-9&.-]+$")

@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "provider": "unconfigured"}

@app.post("/v1/research")
def research(request: ResearchRequest) -> dict[str, str]:
    return {
        "symbol": request.symbol.upper(),
        "status": "unavailable",
        "message": "Configure an AI provider and sourced market data before research can run. No investment decision was generated.",
        "asOf": datetime.now(timezone.utc).isoformat(),
    }
