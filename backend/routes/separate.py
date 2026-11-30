"""
Stem separation route with sequential job queue.
POST /separate            — enqueues a job
WS   /ws/progress/{job_id} — streams progress back to the UI
"""

import asyncio
import os
import uuid
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, HTTPException, WebSocket, WebSocketDisconnect
from pydantic import BaseModel

from services.separator import run_separation
from services.metadata import analyze_audio

router = APIRouter(tags=["separate"])

jobs: Dict[str, Dict[str, Any]] = {}
progress_queues: Dict[str, asyncio.Queue] = {}
pending_job_queue: asyncio.Queue = asyncio.Queue()
_worker_task: Optional[asyncio.Task] = None


class SeparateRequest(BaseModel):
    project_id: str
    source_path: str
    output_folder: str
    model: str = "htdemucs_ft"
    prefer_gpu: bool = True
    audio_format: str = "wav"
    wav_depth: int = 24
    mp3_bitrate: int = 320
    title: str = ""
    artist: str = ""


class SeparateResponse(BaseModel):
    job_id: str
    project_id: str


def _ensure_worker():
    global _worker_task
    if _worker_task is None or _worker_task.done():
        _worker_task = asyncio.create_task(_queue_worker())


async def _queue_worker():
    while True:
        job_id, req, queue = await pending_job_queue.get()
        try:
            await _run_job(job_id, req, queue)
        finally:
            pending_job_queue.task_done()


def _emit(job_id: str, queue: asyncio.Queue, event: Dict[str, Any]):
    jobs[job_id]["last_event"] = event
    queue.put_nowait(event)


@router.post("/separate", response_model=SeparateResponse)
async def separate(req: SeparateRequest):
    if not os.path.exists(req.source_path):
        raise HTTPException(status_code=400, detail="Source file not found")

    _ensure_worker()

    job_id = str(uuid.uuid4())
    queue: asyncio.Queue = asyncio.Queue()
    progress_queues[job_id] = queue
    jobs[job_id] = {
        "project_id": req.project_id,
        "status": "queued",
        "progress": 0,
        "last_event": None,
    }

    _emit(job_id, queue, {"type": "queued"})
    await pending_job_queue.put((job_id, req, queue))

    return SeparateResponse(job_id=job_id, project_id=req.project_id)


async def _run_job(job_id: str, req: SeparateRequest, queue: asyncio.Queue):
    try:
        jobs[job_id]["status"] = "processing"
        _emit(job_id, queue, {"type": "progress", "value": 2})

        # Run stem separation and BPM/key metadata analysis concurrently
        sep_task = run_separation(
            source_path=req.source_path,
            output_folder=req.output_folder,
            model=req.model,
            prefer_gpu=req.prefer_gpu,
            audio_format=req.audio_format,
            wav_depth=req.wav_depth,
            mp3_bitrate=req.mp3_bitrate,
            progress_callback=lambda pct: _emit(
                job_id, queue, {"type": "progress", "value": pct}
            ),
        )
        meta_task = asyncio.to_thread(analyze_audio, req.source_path)

        stems, (bpm, key) = await asyncio.gather(sep_task, meta_task)

        jobs[job_id]["status"] = "complete"
        _emit(
            job_id,
            queue,
            {
                "type": "complete",
                "stems": stems,
                "bpm": bpm,
                "key": key,
            },
        )
    except Exception as e:
        jobs[job_id]["status"] = "error"
        _emit(job_id, queue, {"type": "error", "message": str(e)})


@router.websocket("/ws/progress/{job_id}")
async def ws_progress(websocket: WebSocket, job_id: str):
    await websocket.accept()

    if job_id not in progress_queues:
        # If the job already finished before WS connected, send its last event
        if job_id in jobs and jobs[job_id].get("last_event"):
            await websocket.send_json(jobs[job_id]["last_event"])
        else:
            await websocket.send_json({"type": "error", "message": "Job not found"})
        await websocket.close()
        return

    queue = progress_queues[job_id]

    try:
        while True:
            try:
                msg = await asyncio.wait_for(queue.get(), timeout=30.0)
                await websocket.send_json(msg)
                if msg["type"] in ("complete", "error"):
                    break
            except asyncio.TimeoutError:
                await websocket.send_json({"type": "ping"})
    except WebSocketDisconnect:
        pass
    finally:
        progress_queues.pop(job_id, None)
        await websocket.close()
