"""
Audio metadata analysis — BPM and key detection via librosa.
"""

from typing import Tuple, Optional
import numpy as np

# Krumhansl-Schmuckler key profiles
_MAJOR_PROFILE = np.array(
    [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88]
)
_MINOR_PROFILE = np.array(
    [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17]
)
_PITCH_CLASSES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]


def _estimate_key(chroma_mean: np.ndarray) -> str:
    best_score = -np.inf
    best_key = "C"

    for i, root in enumerate(_PITCH_CLASSES):
        maj_rot = np.roll(_MAJOR_PROFILE, i)
        min_rot = np.roll(_MINOR_PROFILE, i)

        maj_corr = float(np.corrcoef(chroma_mean, maj_rot)[0, 1])
        min_corr = float(np.corrcoef(chroma_mean, min_rot)[0, 1])

        if maj_corr > best_score:
            best_score = maj_corr
            best_key = root
        if min_corr > best_score:
            best_score = min_corr
            best_key = f"{root}m"

    return best_key


def analyze_audio(file_path: str) -> Tuple[Optional[float], Optional[str]]:
    """
    Returns (bpm, key) for the given audio file.
    Uses librosa for tempo and Krumhansl-Schmuckler chroma correlation for key.
    """
    try:
        import librosa

        y, sr = librosa.load(file_path, mono=True, duration=90)

        tempo, _ = librosa.beat.beat_track(y=y, sr=sr)
        tempo_val = float(np.atleast_1d(tempo)[0])
        bpm = float(np.round(tempo_val, 1)) if tempo_val > 0 else None

        chroma = librosa.feature.chroma_cqt(y=y, sr=sr)
        chroma_mean = chroma.mean(axis=1)
        key = _estimate_key(chroma_mean)

        return bpm, key

    except Exception as e:
        print(f"[OSS metadata] Analysis failed: {e}", flush=True)
        return None, None
