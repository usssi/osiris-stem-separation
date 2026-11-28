"""
Projects route — CRUD for project metadata over HTTP.
The SQLite DB lives in ~/Documents/OSS/oss.db.
"""

import os
import sqlite3
from pathlib import Path

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

router = APIRouter(prefix="/projects", tags=["projects"])

DB_PATH = Path.home() / "Documents" / "OSS" / "oss.db"


def get_conn():
    conn = sqlite3.connect(str(DB_PATH))
    conn.row_factory = sqlite3.Row
    return conn


@router.get("")
def list_projects():
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM projects ORDER BY created_at DESC"
        ).fetchall()
    return [dict(r) for r in rows]


@router.get("/{project_id}")
def get_project(project_id: str):
    with get_conn() as conn:
        row = conn.execute(
            "SELECT * FROM projects WHERE id = ?", (project_id,)
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Project not found")
        stems = conn.execute(
            "SELECT * FROM stems WHERE project_id = ?", (project_id,)
        ).fetchall()
    return {**dict(row), "stems": [dict(s) for s in stems]}

