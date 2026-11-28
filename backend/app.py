"""
OSS FastAPI application factory
"""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from routes.health import router as health_router
from routes.separate import router as separate_router
from routes.projects import router as projects_router


def create_app() -> FastAPI:
    app = FastAPI(
        title="OSS — Osiris Stem Separation",
        version="0.1.0",
        docs_url="/docs",
    )

    # Allow requests from Electron renderer (file:// or localhost:5173 in dev)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(health_router)
    app.include_router(separate_router)
    app.include_router(projects_router)

    return app

