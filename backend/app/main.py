from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.config import settings
from app.database import close_db, connect_db
from app.routers import (
    analytics,
    auth,
    career,
    dashboard,
    entertainment,
    export,
    flashcards,
    gamification,
    heatmap,
    journal,
    movies,
    study,
    tasks,
)

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")
logger = logging.getLogger("lifeos")


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        await connect_db()
    except Exception as exc:
        logger.warning("Could not connect to MongoDB on startup: %s", exc)
    yield
    await close_db()


app = FastAPI(
    title="LifeOS 2027 API",
    description="Personal productivity and discipline management backend for LifeOS 2027",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list or ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logger.exception("Unhandled error on %s %s", request.method, request.url.path)
    return JSONResponse(status_code=500, content={"detail": "Internal server error"})


@app.get("/api/health")
async def health():
    return {"status": "ok", "app": "LifeOS 2027", "timezone": settings.TIMEZONE}


app.include_router(auth.router)
app.include_router(dashboard.router)
app.include_router(tasks.router)
app.include_router(study.router)
app.include_router(gamification.router)
app.include_router(heatmap.router)
app.include_router(analytics.router)
app.include_router(flashcards.router)
app.include_router(journal.router)
app.include_router(entertainment.router)
app.include_router(movies.router)
app.include_router(career.router)
app.include_router(export.router)
