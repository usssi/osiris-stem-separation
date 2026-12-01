# OSS — Osiris Stem Separation

> Open-source, local-first stem separation app for Windows. Built with Demucs, Electron, React, and FastAPI.

Built by [ussi](https://ussi.dev)

---

![OSS Screenshot](docs/screenshot.png)

## Download & Use

**[Download `OSS-win-x64.zip` (Latest Release)](https://github.com/usssi/osiris-stem-separation/releases/latest)**

1. Extract `OSS-win-x64.zip` anywhere.
2. Install Python prerequisites (once per machine — **Python 3.10 – 3.12** with the `py` launcher; Python 3.13+ is not supported by Demucs):
   ```bash
   # NVIDIA CUDA GPU (recommended)
   py -m pip install torch torchaudio --index-url https://download.pytorch.org/whl/cu121

   # Or CPU only:
   # py -m pip install torch torchaudio

   py -m pip install demucs librosa soundfile fastapi uvicorn websockets
   ```
   *(If you have multiple Python versions installed, target a compatible one explicitly, e.g. `py -3.12 -m pip ...`.)*
3. Run `OSS.exe`.
   - If Windows SmartScreen warns about an unsigned app, click **More info → Run anyway**.
   - Projects, stems, settings, and the database are stored in `data/` next to `OSS.exe`.

---

## Features

- **Local AI Separation**: 4-stem (`htdemucs_ft`), 6-stem (`htdemucs_6s` with guitar & piano), and 2-stem (`htdemucs` vocals/instrumental) via Demucs, with CUDA GPU acceleration and CPU fallback.
- **Multi-Track Player**: Sample-accurate Web Audio API playback, per-stem colored WaveSurfer.js waveforms, Mute (`M`), Solo (`S`), per-stem & master volume, scrubber, and `Space` play/pause.
- **BPM & Key Detection**: Automatic analysis via `librosa`, displayed as read-only pills in the song header.
- **Native Stem Drag-and-Drop**: Drag any stem directly from OSS onto your Desktop, Windows Explorer, or DAW (FL Studio, Ableton, Reaper). The file lands with its full export name (`Artist - Song - stem - BPM - Key.wav`).
- **Full Export Nomenclature**: Stems are saved and named as `Artist - Song - stem - BPM - Key.wav` immediately after separation.
- **Batch Import & Export**: Queue multiple songs with shared or per-song models; export individual or batched projects into `Artist - Title - Stems - BPM - Key/` folders.

---

## Build from Source

Requires **Node.js 18+** and **Python 3.10 – 3.12**.

```bash
git clone https://github.com/usssi/osiris-stem-separation.git
cd osiris-stem-separation
npm install
py -m pip install -r backend/requirements.txt

# Run in dev
npm run dev:electron

# Build release zip (release/OSS-win-x64.zip)
npm run dist:exe
```

---

## License

MIT — [LICENSE](LICENSE) · [ussi.dev](https://ussi.dev)
