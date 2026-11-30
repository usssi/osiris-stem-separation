import { useCallback, useEffect, useRef, useState } from 'react'
import { MODEL_LABELS, MODEL_OPTIONS, Project, StemModel, SystemHealth } from '../types'
import { StemEngine, toMediaUrl } from '../audio/stemEngine'
import StemRow from './StemRow'
import TransportBar from './TransportBar'
import ExportModal from './ExportModal'

interface MainAreaProps {
  project: Project | null
  health: SystemHealth | null
  onSeparate: (projectId: string, modelOverride?: StemModel) => void
  onModelChange: (projectId: string, model: StemModel) => void
  onUpdateMetadata: (
    projectId: string,
    patch: Partial<Pick<Project, 'title' | 'artist' | 'bpm' | 'key'>>
  ) => void
}

interface MixerState {
  volume: number
  muted: boolean
  solo: boolean
}

export default function MainArea({
  project,
  health,
  onSeparate,
  onModelChange,
  onUpdateMetadata,
}: MainAreaProps) {
  const engineRef = useRef<StemEngine | null>(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const [isLoadingAudio, setIsLoadingAudio] = useState(false)
  const [audioError, setAudioError] = useState<string | null>(null)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [masterVolume, setMasterVolume] = useState(1)
  const [mixer, setMixer] = useState<Record<string, MixerState>>({})
  const [exportOpen, setExportOpen] = useState(false)
  const [editingField, setEditingField] = useState<'title' | 'artist' | 'bpm' | 'key' | null>(null)
  const [draftValue, setDraftValue] = useState('')

  // Initialize StemEngine once
  useEffect(() => {
    const engine = new StemEngine({
      onTimeUpdate: (t) => setCurrentTime(t),
      onEnded: () => setIsPlaying(false),
    })
    engineRef.current = engine
    return () => {
      engine.dispose()
      engineRef.current = null
    }
  }, [])

  // Load stems into StemEngine whenever the active ready project or its stems change
  const stemsKey =
    project?.status === 'ready' && project.stems
      ? project.stems.map((s) => `${s.id}:${s.filePath}`).join('|')
      : ''

  useEffect(() => {
    const engine = engineRef.current
    if (!engine) return

    setIsPlaying(false)
    setCurrentTime(0)
    setDuration(0)
    setAudioError(null)

    if (project?.status !== 'ready' || !project.stems || project.stems.length === 0) {
      engine.stop()
      setMixer({})
      return
    }

    const initialMixer: Record<string, MixerState> = {}
    const tracks = project.stems.map((s) => {
      initialMixer[s.id] = { volume: 1, muted: false, solo: false }
      return {
        id: s.id,
        name: s.name,
        url: toMediaUrl(s.filePath),
        volume: 1,
        muted: false,
        solo: false,
      }
    })
    setMixer(initialMixer)

    let cancelled = false
    setIsLoadingAudio(true)
    engine
      .loadStems(tracks)
      .then((dur) => {
        if (!cancelled) {
          setDuration(dur)
          setIsLoadingAudio(false)
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setAudioError(err instanceof Error ? err.message : 'Failed to load stems')
          setIsLoadingAudio(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [project?.id, project?.status, stemsKey])

  const handlePlayPause = useCallback(async () => {
    const engine = engineRef.current
    if (!engine || isLoadingAudio || duration <= 0) return
    if (engine.isPlaying) {
      engine.pause()
      setIsPlaying(false)
    } else {
      await engine.play()
      setIsPlaying(true)
    }
  }, [isLoadingAudio, duration])

  const handleStop = useCallback(() => {
    engineRef.current?.stop()
    setIsPlaying(false)
    setCurrentTime(0)
  }, [])

  const handleRewind = useCallback(() => {
    engineRef.current?.seek(0)
    setCurrentTime(0)
  }, [])

  const handleSeek = useCallback((time: number) => {
    engineRef.current?.seek(time)
    setCurrentTime(time)
  }, [])

  const handleMasterVolumeChange = useCallback((vol: number) => {
    setMasterVolume(vol)
    engineRef.current?.setMasterVolume(vol)
  }, [])

  const updateStemMixer = useCallback(
    (stemId: string, patch: Partial<MixerState>) => {
      setMixer((prev) => {
        const cur = prev[stemId] ?? { volume: 1, muted: false, solo: false }
        const next = { ...cur, ...patch }
        engineRef.current?.updateTrack(stemId, next)
        return { ...prev, [stemId]: next }
      })
    },
    []
  )

  // Spacebar shortcut for Play/Pause
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== 'Space') return
      const tag = (e.target as HTMLElement)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'BUTTON') return
      if (project?.status === 'ready') {
        e.preventDefault()
        void handlePlayPause()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [project?.status, handlePlayPause])

  if (!project) {
    return (
      <div
        className="flex-1 flex flex-col items-center justify-center select-none"
        style={{ color: '#6b6b6b' }}
      >
        <div className="text-6xl mb-4 opacity-20">🎚</div>
        <p className="text-sm">Select a song from the sidebar</p>
        <p className="text-xs mt-1 opacity-60">or drag & drop an audio file anywhere</p>
      </div>
    )
  }

  const anySolo = Object.values(mixer).some((m) => m.solo)

  function startEdit(field: 'title' | 'artist' | 'bpm' | 'key', current: string) {
    setEditingField(field)
    setDraftValue(current)
  }

  function commitEdit() {
    if (!project || !editingField) return
    const val = draftValue.trim()
    if (editingField === 'title' && val) {
      onUpdateMetadata(project.id, { title: val })
    } else if (editingField === 'artist') {
      onUpdateMetadata(project.id, { artist: val })
    } else if (editingField === 'bpm') {
      const num = parseFloat(val)
      onUpdateMetadata(project.id, { bpm: Number.isFinite(num) && num > 0 ? num : null })
    } else if (editingField === 'key') {
      onUpdateMetadata(project.id, { key: val || null })
    }
    setEditingField(null)
  }

  return (
    <main className="flex-1 flex flex-col overflow-hidden" style={{ background: '#0f0f0f' }}>
      {/* Song header */}
      <header
        className="drag-region flex items-center gap-4 pl-6 pr-[152px] shrink-0"
        style={{ height: 52, borderBottom: '1px solid #2a2a2a', background: '#0f0f0f' }}
      >
        <div className="flex-1 min-w-0">
          <div className="flex items-baseline gap-2 truncate">
            {editingField === 'title' ? (
              <input
                autoFocus
                value={draftValue}
                onChange={(e) => setDraftValue(e.target.value)}
                onBlur={commitEdit}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitEdit()
                  if (e.key === 'Escape') setEditingField(null)
                }}
                className="no-drag text-sm font-semibold px-1.5 py-0.5 rounded bg-[#1a1a1a] text-[#f0f0f0] border border-[#3b82f6] outline-none"
              />
            ) : (
              <span
                onClick={() => startEdit('title', project.title)}
                title="Click to edit title"
                className="no-drag text-sm font-semibold truncate cursor-pointer hover:underline"
                style={{ color: '#f0f0f0' }}
              >
                {project.title}
              </span>
            )}

            {editingField === 'artist' ? (
              <input
                autoFocus
                value={draftValue}
                placeholder="Artist"
                onChange={(e) => setDraftValue(e.target.value)}
                onBlur={commitEdit}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commitEdit()
                  if (e.key === 'Escape') setEditingField(null)
                }}
                className="no-drag text-xs px-1.5 py-0.5 rounded bg-[#1a1a1a] text-[#f0f0f0] border border-[#3b82f6] outline-none w-36"
              />
            ) : (
              <span
                onClick={() => startEdit('artist', project.artist)}
                title="Click to edit artist"
                className="no-drag text-xs truncate cursor-pointer hover:underline"
                style={{ color: '#6b6b6b' }}
              >
                {project.artist || '+ Artist'}
              </span>
            )}
          </div>
        </div>

        {/* Metadata pills */}
        <div className="no-drag flex items-center gap-2 shrink-0">
          {health && !health.cuda_available && (
            <span
              className="text-xs px-2 py-0.5 rounded bg-amber-900/30 text-amber-400"
              style={{ border: '1px solid #78350f' }}
              title="No CUDA GPU detected — separation will run on CPU"
            >
              CPU Mode
            </span>
          )}

          {editingField === 'bpm' ? (
            <input
              autoFocus
              value={draftValue}
              placeholder="120"
              onChange={(e) => setDraftValue(e.target.value)}
              onBlur={commitEdit}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitEdit()
                if (e.key === 'Escape') setEditingField(null)
              }}
              className="text-xs px-2 py-0.5 rounded bg-[#1a1a1a] text-[#f0f0f0] border border-[#3b82f6] outline-none w-16"
            />
          ) : (
            <button
              onClick={() => startEdit('bpm', project.bpm ? String(Math.round(project.bpm)) : '')}
              title="Click to edit BPM"
              className="text-xs px-2 py-0.5 rounded hover:border-[#3b82f6]"
              style={{ background: '#1a1a1a', color: project.bpm ? '#d1d5db' : '#6b6b6b', border: '1px solid #2a2a2a' }}
            >
              {project.bpm ? `${Math.round(project.bpm)} BPM` : 'BPM —'}
            </button>
          )}

          {editingField === 'key' ? (
            <input
              autoFocus
              value={draftValue}
              placeholder="Am"
              onChange={(e) => setDraftValue(e.target.value)}
              onBlur={commitEdit}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitEdit()
                if (e.key === 'Escape') setEditingField(null)
              }}
              className="text-xs px-2 py-0.5 rounded bg-[#1a1a1a] text-[#f0f0f0] border border-[#3b82f6] outline-none w-16"
            />
          ) : (
            <button
              onClick={() => startEdit('key', project.key ?? '')}
              title="Click to edit Key"
              className="text-xs px-2 py-0.5 rounded hover:border-[#3b82f6]"
              style={{ background: '#1a1a1a', color: project.key ? '#d1d5db' : '#6b6b6b', border: '1px solid #2a2a2a' }}
            >
              {project.key ?? 'Key —'}
            </button>
          )}

          <span
            className="text-xs px-2 py-0.5 rounded"
            style={{ background: '#1a1a1a', color: '#3b82f6', border: '1px solid #2a2a2a' }}
          >
            {MODEL_LABELS[project.model]}
          </span>
        </div>
      </header>

      {/* Stems / state area */}
      <div className="flex-1 flex flex-col overflow-y-auto px-6 py-4 gap-2.5">
        {project.status === 'pending' && (
          <PendingState
            project={project}
            sidecarReady={Boolean(health)}
            onModelChange={(m) => onModelChange(project.id, m)}
            onSeparate={() => onSeparate(project.id)}
          />
        )}

        {project.status === 'processing' && <ProcessingState progress={project.progress} />}

        {project.status === 'ready' && (
          <>
            {audioError && (
              <div className="text-xs text-red-400 px-3 py-2 rounded bg-red-900/20">
                {audioError}
              </div>
            )}
            {(project.stems ?? []).map((stem) => {
              const state = mixer[stem.id] ?? { volume: 1, muted: false, solo: false }
              const effectivelyMuted = state.muted || (anySolo && !state.solo)
              return (
                <StemRow
                  key={stem.id}
                  stem={stem}
                  volume={state.volume}
                  muted={state.muted}
                  solo={state.solo}
                  effectivelyMuted={effectivelyMuted}
                  currentTime={currentTime}
                  duration={duration}
                  onToggleMute={() => updateStemMixer(stem.id, { muted: !state.muted })}
                  onToggleSolo={() => updateStemMixer(stem.id, { solo: !state.solo })}
                  onVolumeChange={(volume) => updateStemMixer(stem.id, { volume })}
                  onSeek={handleSeek}
                />
              )
            })}
          </>
        )}

        {project.status === 'error' && (
          <div className="flex flex-col items-center justify-center flex-1 gap-3">
            <div className="text-sm text-red-400 max-w-lg text-center whitespace-pre-wrap">
              {project.errorMsg ?? 'An error occurred.'}
            </div>
            <button
              onClick={() => onSeparate(project.id)}
              className="px-4 py-1.5 rounded text-xs font-medium"
              style={{ background: '#3b82f6', color: '#fff' }}
            >
              Retry Separation
            </button>
          </div>
        )}
      </div>

      {/* Transport bar */}
      {project.status === 'ready' ? (
        <TransportBar
          isPlaying={isPlaying}
          isLoading={isLoadingAudio}
          currentTime={currentTime}
          duration={duration}
          masterVolume={masterVolume}
          onPlayPause={() => void handlePlayPause()}
          onStop={handleStop}
          onRewind={handleRewind}
          onSeek={handleSeek}
          onMasterVolumeChange={handleMasterVolumeChange}
          onExport={() => setExportOpen(true)}
          onReseparate={(model) => onSeparate(project.id, model)}
        />
      ) : (
        <footer
          className="shrink-0 flex items-center px-6"
          style={{ height: 60, borderTop: '1px solid #2a2a2a', background: '#0f0f0f' }}
        />
      )}

      {exportOpen && project.status === 'ready' && (
        <ExportModal project={project} onClose={() => setExportOpen(false)} />
      )}
    </main>
  )
}

function PendingState({
  project,
  sidecarReady,
  onModelChange,
  onSeparate,
}: {
  project: Project
  sidecarReady: boolean
  onModelChange: (model: StemModel) => void
  onSeparate: () => void
}) {
  return (
    <div className="flex flex-col items-center justify-center flex-1 gap-5">
      <svg
        width="44"
        height="44"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="opacity-25"
        style={{ color: '#f0f0f0' }}
      >
        <path d="M9 18V5l12-2v13" />
        <circle cx="6" cy="18" r="3" />
        <circle cx="18" cy="16" r="3" />
      </svg>
      <div className="text-center">
        <p className="text-sm font-medium" style={{ color: '#f0f0f0' }}>
          Choose separation model
        </p>
        <p className="text-xs mt-1" style={{ color: '#6b6b6b' }}>
          Source copied to the local project folder
        </p>
      </div>

      <div className="flex flex-col gap-2 w-80">
        {MODEL_OPTIONS.map((opt) => {
          const active = project.model === opt.value
          return (
            <button
              key={opt.value}
              onClick={() => onModelChange(opt.value)}
              className="text-left px-3.5 py-2.5 rounded-lg transition-colors"
              style={{
                background: '#1a1a1a',
                border: active ? '1px solid #3b82f6' : '1px solid #2a2a2a',
              }}
            >
              <div className="text-xs font-medium" style={{ color: '#f0f0f0' }}>
                {opt.label}
              </div>
              <div className="text-[11px] mt-0.5" style={{ color: '#6b6b6b' }}>
                {opt.desc}
              </div>
            </button>
          )
        })}
      </div>

      <button
        onClick={onSeparate}
        disabled={!sidecarReady}
        className="px-6 py-2 rounded text-sm font-medium disabled:opacity-50"
        style={{ background: '#3b82f6', color: '#fff' }}
        onMouseEnter={(e) => {
          if (sidecarReady) e.currentTarget.style.background = '#2563eb'
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.background = '#3b82f6'
        }}
      >
        {sidecarReady ? 'Start Separation' : 'Starting Python engine...'}
      </button>
    </div>
  )
}

function ProcessingState({ progress }: { progress: number }) {
  return (
    <div className="flex flex-col items-center justify-center flex-1 gap-4">
      <p className="text-sm font-medium" style={{ color: '#f0f0f0' }}>
        {progress === 0 ? 'Queued for separation…' : `Separating stems… ${progress}%`}
      </p>
      <div className="w-64 h-1.5 rounded-full overflow-hidden" style={{ background: '#2a2a2a' }}>
        <div
          className="h-full rounded-full transition-all duration-300"
          style={{ width: `${Math.max(progress, 4)}%`, background: '#3b82f6' }}
        />
      </div>
    </div>
  )
}
