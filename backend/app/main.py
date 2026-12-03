from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
import asyncio
import os
import logging
from fastapi import Request
from fastapi.responses import JSONResponse
from app.services.demo_simulation import RedisUnavailable

from app.api.routes import health
from app.api.routes import signals
from app.api.routes import predictions
from app.api.routes import demo_simulation


app = FastAPI(
    title="PREG-AI Backend",
    description="EHG-based pregnancy monitoring and preterm-risk assessment API",
    version="1.0.0"
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "https://preg-ai-beryl.vercel.app",
        "http://localhost:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
logger = logging.getLogger(__name__)
_demo_generator_task = None


@app.on_event("startup")
async def start_demo_generator():
    global _demo_generator_task
    from app.services import demo_simulation as sim
    if os.getenv("RENDER") and not os.getenv("DEMO_TOKEN_SECRET"):
        logger.error("Demo simulation disabled: set DEMO_TOKEN_SECRET on Render")
        return
    if (os.getenv("RENDER") or os.getenv("ENVIRONMENT", "").lower() == "production") and not os.getenv("REDIS_URL"):
        logger.error("Demo simulation disabled: set REDIS_URL to shared Redis")
        return
    if sim.REDIS_URL and not sim.is_distributed():
        logger.error("Demo simulation disabled: redis package or REDIS_URL is invalid")
        return
    try:
        if sim.is_distributed():
            await sim.verify_storage()
    except sim.RedisUnavailable:
        # Keep FastAPI and hardware endpoints available; the demo API reports 503
        # until Redis recovers, while the generator retries with backoff.
        logger.exception("Demo Redis is not reachable at startup; simulation will retry")
    _demo_generator_task = asyncio.create_task(sim.generator())


@app.on_event("shutdown")
async def stop_demo_generator():
    if _demo_generator_task:
        _demo_generator_task.cancel()
        try:
            await _demo_generator_task
        except asyncio.CancelledError:
            pass


@app.exception_handler(RedisUnavailable)
async def internal_error_handler(request: Request, exc: Exception):
    return JSONResponse(status_code=503, content={"detail": "Demo simulation storage is unavailable"})


app.include_router(
    health.router,
    prefix="/api"
)

app.include_router(
    signals.router,
    prefix="/api"
)

app.include_router(
    predictions.router,
    prefix="/api"
)
app.include_router(demo_simulation.router, prefix="/api")


@app.get("/")
def root():
    return {
        "project": "PREG-AI",
        "status": "running",
        "version": "1.0.0",
        "message": "PREG-AI backend is running successfully"
    }
