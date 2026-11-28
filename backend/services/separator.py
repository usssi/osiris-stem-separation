"""
Stem separation service using demucs.
"""

import asyncio
import re
import shutil
import sys
from pathlib import Path
from typing import Callable, List, Dict

PCT_RE = re.compile(r"(\d+(?:\.\d+)?)%")


def resolve_device(prefer_gpu: bool) -> str:
    if not prefer_gpu:
        return "cpu"
    try:
        import torch
        return "cuda" if torch.cuda.is_available() else "cpu"
    except Exception:
        return "cpu"


async def run_separation(
    source_path: str,
    output_folder: str,
    model: str,
    prefer_gpu: bool,
    progress_callback: Callable[[int], None],
) -> List[Dict[str, str]]:
    """
    Run demucs on source_path and write stems directly into output_folder/stems/.
    Overwrites any existing stems in output_folder/stems/ (re-separate behavior).
    """
    out_root = Path(output_folder)
    stems_dir = out_root / "stems"
    tmp_dir = out_root / "_demucs_tmp"

    if tmp_dir.exists():
        shutil.rmtree(tmp_dir, ignore_errors=True)
    tmp_dir.mkdir(parents=True, exist_ok=True)
    stems_dir.mkdir(parents=True, exist_ok=True)

    device = resolve_device(prefer_gpu)
    cmd = [
        sys.executable,
        "-m",
        "demucs",
        "--name",
        model,
        "--device",
        device,
        "--out",
        str(tmp_dir),
    ]

    # 2-stem mode for base htdemucs (vocals / instrumental)
    if model == "htdemucs":
        cmd.extend(["--two-stems", "vocals"])

    cmd.append(source_path)

    process = await asyncio.create_subprocess_exec(
        *cmd,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
    )

    progress_callback(5)
    stderr_lines: List[str] = []
    last_pct = 5

    async def read_stderr():
        nonlocal last_pct
        assert process.stderr
        buffer = ""
        while True:
            chunk = await process.stderr.read(256)
            if not chunk:
                break
            buffer += chunk.decode("utf-8", errors="replace")
            parts = re.split(r"[\r\n]+", buffer)
            buffer = parts.pop()
            for part in parts:
                line = part.strip()
                if not line:
                    continue
                stderr_lines.append(line)
                match = PCT_RE.search(line)
                if match:
                    pct = int(float(match.group(1)))
                    # Map 0-100 demucs progress to 10-95 overall progress
                    mapped = min(10 + int(pct * 0.85), 95)
                    if mapped > last_pct:
                        last_pct = mapped
                        progress_callback(mapped)

    await asyncio.gather(read_stderr(), process.wait())

    if process.returncode != 0:
        shutil.rmtree(tmp_dir, ignore_errors=True)
        err = "\n".join(stderr_lines[-20:])
        raise RuntimeError(f"demucs failed (code {process.returncode}):\n{err}")

    # Clear previous stems before moving new ones in
    for old_file in stems_dir.glob("*.wav"):
        old_file.unlink()

    # Demucs writes to: tmp_dir/<model>/<track_stem>/*.wav
    produced_wavs = list(tmp_dir.rglob("*.wav"))
    if not produced_wavs:
        shutil.rmtree(tmp_dir, ignore_errors=True)
        raise RuntimeError("demucs completed but produced no .wav stems")

    stems: List[Dict[str, str]] = []
    for wav_path in sorted(produced_wavs):
        stem_name = wav_path.stem.lower()
        if stem_name == "no_vocals":
            stem_name = "instrumental"
        dest_path = stems_dir / f"{stem_name}.wav"
        shutil.move(str(wav_path), str(dest_path))
        stems.append({"name": stem_name, "filePath": str(dest_path)})

    shutil.rmtree(tmp_dir, ignore_errors=True)
    progress_callback(96)
    return stems
