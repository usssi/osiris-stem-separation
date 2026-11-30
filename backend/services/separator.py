"""
Stem separation service using in-process demucs.api with model caching.
"""

import asyncio
import threading
import time
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional, Tuple

import numpy as np
import soundfile as sf
import torch

_WAV_SUBTYPES = {
    16: "PCM_16",
    24: "PCM_24",
    32: "FLOAT",
}

_MP3_COMPRESSION = {
    320: 0.0,
    256: 0.35,
    192: 0.65,
}

_cache_lock = threading.Lock()
_cached_key: Optional[Tuple[str, str]] = None
_cached_separator: Any = None
_active_cb: Optional[Callable[[dict], None]] = None


def _dispatch_cb(info: dict) -> None:
    cb = _active_cb
    if cb is not None:
        cb(info)


def resolve_device(prefer_gpu: bool) -> str:
    if not prefer_gpu:
        return "cpu"
    try:
        return "cuda" if torch.cuda.is_available() else "cpu"
    except Exception:
        return "cpu"


def _get_separator(model: str, device: str):
    global _cached_key, _cached_separator
    from demucs.api import Separator

    key = (model, device)
    with _cache_lock:
        if _cached_separator is not None and _cached_key == key:
            return _cached_separator

        if _cached_separator is not None:
            _cached_separator = None
            _cached_key = None
            if device == "cuda" and torch.cuda.is_available():
                torch.cuda.empty_cache()

        sep = Separator(
            model=model,
            device=device,
            progress=False,
            callback=_dispatch_cb,
        )
        _cached_separator = sep
        _cached_key = key
        return sep


def _save_stem(
    tensor: torch.Tensor,
    dest_path: Path,
    samplerate: int,
    audio_format: str,
    wav_depth: int,
    mp3_bitrate: int,
) -> None:
    audio_np: np.ndarray = (
        tensor.detach().clamp(-1.0, 1.0).cpu().numpy().T.astype(np.float32, copy=False)
    )
    if audio_format == "mp3":
        compression = _MP3_COMPRESSION.get(mp3_bitrate, 0.0)
        sf.write(
            str(dest_path),
            audio_np,
            samplerate,
            format="MP3",
            subtype="MPEG_LAYER_III",
            compression_level=compression,
        )
    else:
        subtype = _WAV_SUBTYPES.get(wav_depth, "PCM_24")
        sf.write(str(dest_path), audio_np, samplerate, format="WAV", subtype=subtype)


def _run_sync(
    source_path: str,
    output_folder: str,
    model: str,
    prefer_gpu: bool,
    audio_format: str,
    wav_depth: int,
    mp3_bitrate: int,
    emit_progress: Callable[[int], None],
) -> List[Dict[str, str]]:
    global _active_progress_cb
    global _active_cb

    t0 = time.perf_counter()
    stems_dir = Path(output_folder) / "stems"
    stems_dir.mkdir(parents=True, exist_ok=True)

    device = resolve_device(prefer_gpu)
    emit_progress(5)

    sep = _get_separator(model, device)
    t_load = time.perf_counter()

    last_pct = 10
    emit_progress(last_pct)

    def on_demucs_progress(info: dict) -> None:
        nonlocal last_pct
        if info.get("state") != "end":
            return
        models = max(int(info.get("models", 1)), 1)
        model_idx = int(info.get("model_idx_in_bag", 0))
        audio_len = max(int(info.get("audio_length", 1)), 1)
        seg_offset = int(info.get("segment_offset", 0))
        frac = min((model_idx + (seg_offset / audio_len)) / models, 1.0)
        mapped = min(10 + int(frac * 80), 90)
        if mapped > last_pct:
            last_pct = mapped
            emit_progress(mapped)

    _active_cb = on_demucs_progress
    try:
        origin, separated = sep.separate_audio_file(Path(source_path))
    finally:
        _active_cb = None

    t_infer = time.perf_counter()
    emit_progress(90)

    # Clear previous stems (.wav or .mp3)
    for pattern in ("*.wav", "*.mp3"):
        for old_file in stems_dir.glob(pattern):
            old_file.unlink()

    if model == "htdemucs":
        vocals = separated["vocals"]
        instrumental = origin.to(vocals.device) - vocals
        stem_items = [("instrumental", instrumental), ("vocals", vocals)]
    else:
        stem_items = sorted((k.lower(), v) for k, v in separated.items())

    ext = ".mp3" if audio_format == "mp3" else ".wav"
    stems: List[Dict[str, str]] = []
    total_stems = max(len(stem_items), 1)

    for idx, (stem_name, tensor) in enumerate(stem_items, start=1):
        dest_path = stems_dir / f"{stem_name}{ext}"
        _save_stem(
            tensor=tensor,
            dest_path=dest_path,
            samplerate=sep.samplerate,
            audio_format=audio_format,
            wav_depth=wav_depth,
            mp3_bitrate=mp3_bitrate,
        )
        stems.append({"name": stem_name, "filePath": str(dest_path)})
        emit_progress(min(90 + int((idx / total_stems) * 6), 96))

    t_save = time.perf_counter()
    print(
        f"[OSS separator] model={model} device={device} fmt={audio_format}/{wav_depth if audio_format == 'wav' else mp3_bitrate} "
        f"load={t_load - t0:.2f}s infer={t_infer - t_load:.2f}s save={t_save - t_infer:.2f}s total={t_save - t0:.2f}s",
        flush=True,
    )
    return stems


async def run_separation(
    source_path: str,
    output_folder: str,
    model: str,
    prefer_gpu: bool,
    progress_callback: Callable[[int], None],
    audio_format: str = "wav",
    wav_depth: int = 24,
    mp3_bitrate: int = 320,
) -> List[Dict[str, str]]:
    """Run demucs separation in a worker thread with model caching."""
    loop = asyncio.get_running_loop()

    def emit_progress(pct: int) -> None:
        loop.call_soon_threadsafe(progress_callback, pct)

    return await asyncio.to_thread(
        _run_sync,
        source_path,
        output_folder,
        model,
        prefer_gpu,
        audio_format,
        wav_depth,
        mp3_bitrate,
        emit_progress,
    )
