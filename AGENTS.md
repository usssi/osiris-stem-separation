# OSS — Project Context, Decisions & Future Roadmap

This file preserves key architectural decisions, user preferences, and planned features discussed across conversations for **OSS (Osiris Stem Separation)** so future sessions have full context.

---

## Identity & Preferences

- **App Name**: OSS — Osiris Stem Separation (local-first, open-source, Windows-first spiritual successor to Moises).
- **Author / Branding**: `ussi` (`https://ussi.dev`, GitHub: `usssi/osiris-stem-separation`, MIT license). Use `ussi` (not full name).
- **No Emojis**: Never use emojis in `README.md`, release notes, or UI; use clean SVG icons instead (e.g., SVG gear icon for Settings, red `X` on hover for project delete). The `PendingState` in `MainArea.tsx` uses a clean music SVG icon (not an emoji).
- **README Style**: Short, minimal, prioritizing the `OSS-win-x64.zip` release download.
- **Settings Credits**: Display `ussi.dev` link under the license and version in `src/components/SettingsModal.tsx`.
- **Current Version**: `v0.3.0` (tagged and released on GitHub).

---

## Tech Stack & Architecture

- **Shell**: Electron (`electron/main.ts`, `electron/preload.ts`, `electron/python.ts`, `electron/storage.ts`, `electron/database.ts`).
- **Frontend**: React + TypeScript + Vite + Tailwind CSS (`src/App.tsx`, `src/components/*`).
- **Audio & Waveforms**: Web Audio API (`src/audio/stemEngine.ts`) for sample-accurate multi-stem sync playback + `wavesurfer.js` (`src/components/StemRow.tsx`) for per-stem waveforms.
- **Backend**: Python FastAPI (`backend/`) running `demucs.api` (in-process, cached), `librosa`, `soundfile`, `torchaudio` (CUDA GPU on RTX 4060 with CPU fallback).
- **Database**: SQLite via `sql.js`.

---

## Decisions From Prior Conversations

- **Distribution & Packaging**:
  - Portable unpacked `.zip` (`OSS-win-x64.zip`) containing `OSS.exe` and supporting files, with `data/` stored next to `OSS.exe` for projects, stems, settings, and DB.
  - No NSIS installer, no single-file self-extracting `.exe`, and no `SHA256SUMS.txt`.
  - Automated via `.github/workflows/release.yml` using `electron-builder --win zip`.
  - App icon: `build/icon.ico` and `build/icon.png` (tracked in repo, referenced in `package.json` electron-builder config).
- **UI & Theme**:
  - Dark minimal palette (`#0f0f0f` background, `#1a1a1a` surface, `#2a2a2a` borders, `#3b82f6` blue accent).
  - Per-stem waveform colors (`STEM_COLORS` in `src/types.ts`).
  - Top-left branding: `OSS` / `Osiris Stem Separation`.
- **Single Import Flow**:
  - Single file drop/open → creates project in `pending` status → `PendingState` UI shown in `MainArea.tsx` with model selector buttons + "Start Separation" button. User explicitly starts separation.
  - Multiple files → `BatchImportModal.tsx` (choose model per song or one for all → auto-queue).
- **Separation & File Handling**:
  - Models: `htdemucs_ft` (4 stems, default), `htdemucs_6s` (6 stems: drums, bass, other, vocals, guitar, piano), `htdemucs` (2 stems: vocals, instrumental).
  - **Backend separation**: Uses `demucs.api.Separator` in-process (not subprocess). Model is **cached in GPU/RAM** between jobs — only reloaded when the model changes. This eliminates the cold-start stall at 5% for queued songs.
  - **Stem saving**: Uses `soundfile` directly from demucs output tensors (no temp folder). Format and depth are user-configurable.
  - **Metadata analysis** (`librosa` BPM + key): Runs **concurrently** with demucs inference via `asyncio.gather` in `backend/routes/separate.py` — no post-separation stall.
  - **Source files**: Copied into the project folder for self-containment.
  - **Re-separation**: Overwrites the existing separation for that project (clears `.wav` or `.mp3` from `stems/`).
  - **File naming nomenclature**: `(project or song name with artist) - (stem name) - (bpm) - (key).(ext)` for all separated and exported stem files. Extension matches the actual output format (`.wav` or `.mp3`).
- **Audio Output Format** (added v0.2.0):
  - Configurable in Settings: **WAV** (default) or **MP3**.
  - WAV bit depth: 16-bit, **24-bit** (default), or 32-bit float — stored as `wavDepth` in `AppSettings`.
  - MP3 bitrate: 192, 256, or **320 kbps** (default) — stored as `mp3Bitrate` in `AppSettings`.
  - Sent to backend with every separation job (`audio_format`, `wav_depth`, `mp3_bitrate` fields in `SeparateRequest`).
  - `AppSettings` in both `electron/storage.ts` and `src/types.ts` include `audioFormat`, `wavDepth`, `mp3Bitrate`. Defaults written to `settings.json` on first run via `DEFAULT_SETTINGS`.
- **Batch Import & Export**:
  - **Batch Import** (`BatchImportModal.tsx`): When multiple files are imported, let the user choose one model for all or a model per song; queue processing starts automatically after confirming.
  - **Batch Export** (`BatchExportModal.tsx`): Exports projects into folders named `<Project> - Stems - <BPM>bpm - <Key>/`. Projects start collapsed with an expand/collapse arrow and a single outer scrollbar. Export filename extension mirrors the actual stem file extension.

---

## Completed Features Log

| Version | Feature |
|---------|---------|
| v0.1.0 | Initial release: Electron shell, React UI, demucs separation, WaveSurfer waveforms, batch import/export, SQLite DB, portable zip release |
| v0.2.0 | Single import pending state (model selector UI before starting) |
| v0.2.0 | In-process demucs model caching (no subprocess, no cold-start per song) |
| v0.2.0 | Concurrent BPM/key metadata analysis (no post-separation stall) |
| v0.2.0 | Configurable audio output format: WAV 16/24/32-bit or MP3 192/256/320 kbps |
| v0.2.0 | App icon (`build/icon.ico`) integrated into electron-builder |
| v0.2.0 | `AGENTS.md` added to repo for session memory |
| v0.3.0 | Native stem drag-and-drop from `StemRow.tsx` to DAW/Desktop/Explorer via `webContents.startDrag` |
| v0.3.0 | Full export nomenclature & read-only metadata header in `MainArea.tsx` |
| v0.3.0 | Cleaned `.gitignore` encoding and `data/` exclusion |

---

## Planned Features (Future Reference)

### Progress Bar Smoothness
- Demucs `callback` fires per segment end. Progress is mapped `10% → 90%` during inference. If a song is very short or uses few segments, the bar may jump rather than animate smoothly. Future improvement: interpolate or add a time-based animation between reported segments.

### UI Polish
- Replace remaining text `✕` close buttons with clean SVG icons (per no-emoji rule).
- Sidebar project delete: red `X` SVG icon on hover (not emoji/text).

### Modular Multi-Model Stem-Separation Pipeline (Research & Design)
- **Goal**: Investigate and design a modular stem-separation pipeline that routes each stem or cleanup task to specialized models (e.g., **BS-RoFormer** / **Mel-Band RoFormer** for vocals or dereverb, **SCNet** or **HTDemucs** for drums, bass, and multi-track splits) with optional preprocessing and portable runtime export rather than relying on a single fixed model.
- Also evaluate newer, more advanced, or faster optional models (e.g. via `audio-separator` / ONNX / PyTorch) that can run locally on consumer GPUs (RTX 4060) or CPU.

### VST3 Plugin (DAW Integration)
- **Goal**: Convert/package OSS as a `.vst3` plugin usable directly inside any DAW (Ableton, FL Studio, Reaper, etc.).
- **Notes**: Likely requires a C++ / JUCE (or Rust `nih-plug`) VST3 host/UI wrapper communicating with the local separation engine (or embedded ONNX/LibTorch runtime) for offline/drag-out stem processing inside the DAW.


