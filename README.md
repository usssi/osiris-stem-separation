# OSS — Osiris Stem Separation

> Open-source, locally-run, Windows-first stem separation app. Spiritual successor to [Moises](https://moises.ai) — no subscriptions, no cloud, no limits.

**Built by [ussi](https://ussi.dev)**

---

![OSS Screenshot](docs/screenshot.png)

## Download & Use (Windows Portable)

👉 **[Download the latest release (`OSS-win-x64.zip`)](https://github.com/usssi/osiris-stem-separation/releases/latest)**

1. **Extract** `OSS-win-x64.zip` anywhere you like.
2. **Install Python prerequisites** (once per machine — OSS uses your local Python for Demucs AI separation):
   - Install **Python 3.10+** (with the `py` launcher on Windows).
   - For NVIDIA CUDA GPU acceleration *(recommended)*:
     ```bash
     py -m pip install torch torchaudio --index-url https://download.pytorch.org/whl/cu121
     ```
     *(No NVIDIA GPU? Run `py -m pip install torch torchaudio` for CPU mode.)*
   - Install Demucs & audio libraries:
     ```bash
     py -m pip install demucs librosa soundfile fastapi uvicorn websockets
     ```
3. **Run `OSS.exe`** inside the extracted folder.
   - If Windows SmartScreen warns about an unsigned app, click **More info → Run anyway**.
   - All projects, separated stems, settings, and the database are saved in a `data/` folder right next to `OSS.exe`. Keep the folder together if you move it.

---

## What is OSS?

OSS uses Meta's [Demucs](https://github.com/facebookresearch/demucs) AI models to split any song into individual stems — drums, bass, vocals, guitar, piano — entirely on your machine. Everything runs locally: your audio never leaves your computer.

It's a full desktop app built with Electron + React + Python FastAPI, designed to feel like a proper DAW companion rather than a command-line tool.

---

## Features

### 🎵 Stem Separation
- **4 Stems** `htdemucs_ft` — Drums · Bass · Other · Vocals *(highest quality)*
- **6 Stems** `htdemucs_6s` — Adds Guitar + Piano
- **2 Stems** `htdemucs` — Vocals / Instrumental *(fastest)*
- NVIDIA CUDA GPU acceleration with automatic CPU fallback
- Sequential queue — multiple songs process one after another

### 🎚️ Multi-Track Playback
- Sample-accurate synchronized playback across all stems (Web Audio API)
- Per-stem colored waveforms (WaveSurfer.js)
- Mute (`M`), Solo (`S`), per-stem volume, master volume
- Scrubber, `Space` play/pause, stop & rewind

### 📊 Metadata
- Automatic BPM detection via `librosa`
- Automatic key detection (Krumhansl-Schmuckler key profiles)
- Inline click-to-edit title, artist, BPM, key

### 📦 Export
- **Single project**: exports stems to a named subfolder — `Artist - Title - Stems - 128bpm - Cmaj/`
- **Batch export**: export multiple projects at once, each into their own subfolder, with per-project stem selection
- Export filename: `Artist - Title - stem - 128bpm - Cmaj.wav`

### 🗂️ Project Management
- Drag & drop audio files or use the file picker
- **Batch import**: drop multiple files → choose same model for all, or pick per song → auto-queues separation
- Resizable sidebar with adaptive title
- Projects persisted in local SQLite database

---

## Stack

| Layer | Tech |
|---|---|
| Desktop shell | Electron 33 |
| UI | React 18 + TypeScript + Vite 5 + Tailwind CSS |
| Waveforms | WaveSurfer.js |
| Audio engine | Web Audio API |
| AI separation | Python FastAPI sidecar + Demucs (PyTorch) |
| BPM/Key | librosa |
| Database | sql.js (SQLite WASM) |
| IPC | Electron contextBridge + custom `oss-media://` protocol |

---

## Build from Source

If you want to develop or build `OSS-win-x64.zip` yourself:

### Prerequisites

- **Node.js** 18+ (tested on Node 24)
- **Python** 3.10+ with the `py` launcher (Windows)
- **NVIDIA GPU** optional — CPU works, just slower

### 1. Clone & install Node dependencies

```bash
git clone https://github.com/usssi/osiris-stem-separation.git
cd osiris-stem-separation
npm install
```

### 2. Install Python dependencies

For NVIDIA CUDA GPU acceleration, install PyTorch with CUDA first:

```bash
py -m pip install torch torchaudio --index-url https://download.pytorch.org/whl/cu121
```

Then the rest:

```bash
py -m pip install -r backend/requirements.txt
```

### 3. Run in development

```bash
npm run dev:electron
```

### 4. Build portable `.zip`

```bash
npm run dist:exe
# → release/OSS-win-x64.zip
```

---

## Project Layout

```
OSS/
├── electron/           ← Electron main process (TypeScript)
│   ├── main.ts         ← Window, oss-media:// protocol, IPC handlers
│   ├── preload.ts      ← Context-isolated bridge to renderer
│   ├── python.ts       ← Python FastAPI sidecar spawn/kill
│   ├── database.ts     ← SQLite persistence (sql.js)
│   └── storage.ts      ← Portable data/ folder + stem export logic
├── src/                ← React + TypeScript UI
│   ├── App.tsx         ← Root — project state, separation queue, drag/drop
│   ├── types.ts        ← Shared types + constants
│   ├── audio/
│   │   └── stemEngine.ts ← Synchronized Web Audio API engine
│   ├── api/
│   │   └── backend.ts  ← FastAPI client + WebSocket progress
│   └── components/
│       ├── Sidebar.tsx         ← Resizable project list
│       ├── MainArea.tsx        ← Song header + stem rows
│       ├── StemRow.tsx         ← WaveSurfer waveform + controls
│       ├── TransportBar.tsx    ← Playback controls
│       ├── ExportModal.tsx     ← Single project export
│       ├── BatchExportModal.tsx← Multi-project batch export
│       ├── BatchImportModal.tsx← Multi-file import with per-song model picker
│       └── SettingsModal.tsx   ← Default model, GPU pref
└── backend/            ← Python FastAPI sidecar
    ├── main.py
    ├── app.py
    ├── routes/         ← /health, /separate, /ws/progress/{job_id}
    └── services/       ← Demucs runner + librosa BPM/key analysis
```

---

## Data Location

In packaged builds, all projects, stems, settings, and the database live in a `data/` folder right next to `OSS.exe` (in development mode, `~/Documents/OSS/` is used):

```
OSS/ (next to OSS.exe)
└── data/
    ├── projects/
    │   └── Artist - Song Title/
    │       ├── project.json
    │       ├── original.mp3
    │       └── stems/
    │           ├── drums.wav
    │           ├── bass.wav
    │           ├── other.wav
    │           └── vocals.wav
    ├── settings.json
    └── oss.db
```

---

## Why local?

- **Privacy** — your audio never leaves your machine
- **No subscription** — run as many songs as your GPU can handle
- **Offline** — works without internet after setup
- **Quality** — same Demucs models used by professional tools

---

## License

MIT — see [LICENSE](LICENSE).

---

<p align="center">
  Built by <a href="https://ussi.dev">ussi</a>
</p>
