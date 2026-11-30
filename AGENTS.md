# OSS — Project Context, Decisions & Future Roadmap

This file preserves key architectural decisions, user preferences, and planned features discussed across conversations for **OSS (Osiris Stem Separation)** so future sessions have full context.

---

## Identity & Preferences

- **App Name**: OSS — Osiris Stem Separation (local-first, open-source, Windows-first spiritual successor to Moises).
- **Author / Branding**: `ussi` (`https://ussi.dev`, GitHub: `usssi/osiris-stem-separation`, MIT license). Use `ussi` (not full name).
- **No Emojis**: Never use emojis in `README.md`, release notes, or UI; use clean SVG icons instead (e.g., SVG gear icon for Settings, red `X` on hover for project delete).
- **README Style**: Short, minimal, prioritizing the `OSS-win-x64.zip` release download.
- **Settings Credits**: Display `ussi.dev` link under the license and version in `src/components/SettingsModal.tsx`.

---

## Tech Stack & Architecture

- **Shell**: Electron (`electron/main.ts`, `electron/preload.ts`, `electron/python.ts`, `electron/storage.ts`, `electron/database.ts`).
- **Frontend**: React + TypeScript + Vite + Tailwind CSS (`src/App.tsx`, `src/components/*`).
- **Audio & Waveforms**: Web Audio API (`src/audio/stemEngine.ts`) for sample-accurate multi-stem sync playback + `wavesurfer.js` (`src/components/StemRow.tsx`) for per-stem waveforms.
- **Backend**: Python FastAPI (`backend/`) running `demucs`, `librosa`, `soundfile`, `torchaudio` (CUDA GPU on RTX 4060 with CPU fallback).
- **Database**: SQLite via `sql.js`.

---

## Decisions From Prior Conversations

- **Distribution & Packaging**:
  - Portable unpacked `.zip` (`OSS-win-x64.zip`) containing `OSS.exe` and supporting files, with `data/` stored next to `OSS.exe` for projects, stems, settings, and DB.
  - No NSIS installer, no single-file self-extracting `.exe`, and no `SHA256SUMS.txt`.
  - Automated via `.github/workflows/release.yml` using `electron-builder --win zip`.
- **UI & Theme**:
  - Dark minimal palette (`#0f0f0f` background, `#1a1a1a` surface, `#2a2a2a` borders, `#3b82f6` blue accent).
  - Per-stem waveform colors (`STEM_COLORS` in `src/types.ts`).
  - Top-left branding: `OSS` / `Osiris Stem Separation`.
- **Separation & File Handling**:
  - Models: `htdemucs_ft` (4 stems, default), `htdemucs_6s` (6 stems: drums, bass, other, vocals, guitar, piano), `htdemucs` (2 stems: vocals, instrumental).
  - **Source files**: Copied into the project folder for self-containment.
  - **Re-separation**: Overwrites the existing separation for that project.
  - **File naming nomenclature**: `(project or song name with artist) - (stem name) - (bpm) - (key)` for all separated and exported stem files.
- **Batch Import & Export**:
  - **Batch Import** (`BatchImportModal.tsx`): When multiple files are imported, let the user choose one model for all or a model per song; queue processing starts automatically after confirming.
  - **Batch Export** (`BatchExportModal.tsx`): Exports projects into folders named `<Project> - Stems - <BPM>bpm - <Key>/`. Projects start collapsed with an expand/collapse arrow and a single outer scrollbar.

---

## Planned Features (Future Reference)

### Native Drag-and-Drop Out from Stem Viewing Panel
- **Goal**: Allow clicking and dragging a stem from the stem viewing panel (`src/components/StemRow.tsx` inside `src/components/MainArea.tsx`) and dropping it directly onto any external target — Desktop, Windows Explorer folder, or directly into a DAW (e.g., Ableton, FL Studio, Reaper) — to copy the stem `.wav` file there.
- **Implementation Notes**:
  - Use Electron's native `webContents.startDrag({ file, icon })` in `electron/main.ts`, exposed via an IPC handler in `electron/preload.ts` (e.g., `startStemDrag(filePath: string)`).
  - Trigger `e.preventDefault()` + `window.electronAPI.startStemDrag(stem.filePath)` on `onDragStart` from a dedicated drag handle or stem label/header in `StemRow.tsx` (`draggable={true}`), keeping the WaveSurfer waveform area free for scrubbing/seeking interactions.

