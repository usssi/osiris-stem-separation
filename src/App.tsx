import { useCallback, useEffect, useRef, useState } from 'react'
import Sidebar from './components/Sidebar'
import MainArea from './components/MainArea'
import SettingsModal from './components/SettingsModal'
import BatchImportModal from './components/BatchImportModal'
import BatchExportModal from './components/BatchExportModal'
import { AppSettings, Project, Stem, StemModel, SystemHealth } from './types'
import { fetchHealth, startSeparationJob, subscribeJobProgress } from './api/backend'

const AUDIO_EXTENSIONS = new Set(['.mp3', '.wav', '.flac', '.aac', '.m4a'])

function isSupportedAudio(filePath: string): boolean {
  const dot = filePath.lastIndexOf('.')
  if (dot === -1) return false
  return AUDIO_EXTENSIONS.has(filePath.slice(dot).toLowerCase())
}

export default function App() {
  const [projects, setProjects] = useState<Project[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [health, setHealth] = useState<SystemHealth | null>(null)
  const [settings, setSettings] = useState<AppSettings>({
    defaultModel: 'htdemucs_ft',
    preferGpu: true,
    audioFormat: 'wav',
    wavDepth: 24,
    mp3Bitrate: 320,
    theme: 'dark',
    sidebarWidth: 240,
  })
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [batchImportFiles, setBatchImportFiles] = useState<string[] | null>(null)
  const [batchExportOpen, setBatchExportOpen] = useState(false)
  const [ossRoot, setOssRoot] = useState('')
  const [isDragging, setIsDragging] = useState(false)
  const unsubscribesRef = useRef<Map<string, () => void>>(new Map())

  // Dismiss drop overlay on Escape or window blur so it can never get stuck
  useEffect(() => {
    if (!isDragging) return
    const dismiss = () => setIsDragging(false)
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') dismiss()
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('blur', dismiss)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('blur', dismiss)
    }
  }, [isDragging])

  // Load initial projects, settings, and poll sidecar health until ready
  useEffect(() => {
    if (!window.ossApi) return

    window.ossApi.listProjects().then((loaded) => {
      setProjects(loaded)
      if (loaded.length > 0) setSelectedId(loaded[0].id)
    })

    window.ossApi.getSettings().then(setSettings)
    window.ossApi.getPaths().then((p) => setOssRoot(p.ossRoot))

    let active = true
    const pollHealth = async () => {
      const h = await fetchHealth()
      if (!active) return
      if (h) {
        setHealth(h)
      } else {
        setTimeout(pollHealth, 1500)
      }
    }
    pollHealth()

    return () => {
      active = false
      unsubscribesRef.current.forEach((unsub) => unsub())
      unsubscribesRef.current.clear()
    }
  }, [])

  const updateProjectLocal = useCallback((id: string, patch: Partial<Project>) => {
    setProjects((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)))
  }, [])

  // Core separation logic — works with a full project object (no state lookup needed)
  const separateProject = useCallback(
    async (target: Project, modelOverride?: StemModel) => {
      if (target.status === 'processing') return
      const projectId = target.id
      const model = modelOverride ?? target.model

      updateProjectLocal(projectId, { model, status: 'processing', progress: 0, errorMsg: null })
      await window.ossApi?.updateProject(projectId, { model, status: 'processing', progress: 0, errorMsg: null })

      try {
        const jobId = await startSeparationJob({
          project_id: projectId,
          source_path: target.sourcePath,
          output_folder: target.folderPath,
          model,
          prefer_gpu: settings.preferGpu,
          audio_format: settings.audioFormat ?? 'wav',
          wav_depth: settings.wavDepth ?? 24,
          mp3_bitrate: settings.mp3Bitrate ?? 320,
          title: target.title,
          artist: target.artist,
        })

        unsubscribesRef.current.get(projectId)?.()

        const unsub = subscribeJobProgress(jobId, async (event) => {
          if (event.type === 'queued') {
            updateProjectLocal(projectId, { status: 'processing', progress: 0 })
          } else if (event.type === 'progress') {
            updateProjectLocal(projectId, { status: 'processing', progress: event.value })
          } else if (event.type === 'complete') {
            const stems: Stem[] = event.stems.map((s) => ({
              id: crypto.randomUUID(),
              projectId,
              name: s.name,
              filePath: s.filePath,
            }))
            await window.ossApi?.setProjectStems(projectId, stems.map(({ id, name, filePath }) => ({ id, name, filePath })))
            await window.ossApi?.updateProject(projectId, { status: 'ready', progress: 100, bpm: event.bpm, key: event.key, errorMsg: null })
            updateProjectLocal(projectId, { status: 'ready', progress: 100, bpm: event.bpm, key: event.key, stems, errorMsg: null })
            unsubscribesRef.current.delete(projectId)
          } else if (event.type === 'error') {
            await window.ossApi?.updateProject(projectId, { status: 'error', errorMsg: event.message })
            updateProjectLocal(projectId, { status: 'error', errorMsg: event.message })
            unsubscribesRef.current.delete(projectId)
          }
        })

        unsubscribesRef.current.set(projectId, unsub)
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to start separation'
        await window.ossApi?.updateProject(projectId, { status: 'error', errorMsg: message })
        updateProjectLocal(projectId, { status: 'error', errorMsg: message })
      }
    },
    [settings.audioFormat, settings.mp3Bitrate, settings.preferGpu, settings.wavDepth, updateProjectLocal]
  )

  // Actually import files with their chosen models (called after modal confirm or single file)
  // Returns created projects so callers can immediately trigger separation
  const doImportFiles = useCallback(
    async (entries: { path: string; model: StemModel }[]): Promise<Project[]> => {
      if (!window.ossApi || entries.length === 0) return []
      const created: Project[] = []
      for (const entry of entries) {
        if (!isSupportedAudio(entry.path)) continue
        const proj = await window.ossApi.createProject({ sourcePath: entry.path, model: entry.model })
        created.push(proj)
      }
      if (created.length === 0) return []
      setProjects((prev) => [...created, ...prev])
      setSelectedId(created[0].id)
      return created
    },
    []
  )

  const handleAddFiles = useCallback(
    async (filePaths: string[]) => {
      const valid = filePaths.filter(isSupportedAudio)
      if (valid.length === 0) return
      if (valid.length === 1) {
        // Single file — import in pending state so user can choose model in MainArea
        await doImportFiles([{ path: valid[0], model: settings.defaultModel }])
      } else {
        // Multiple files — open batch import modal (separation triggered after confirm)
        setBatchImportFiles(valid)
      }
    },
    [doImportFiles, settings.defaultModel]
  )

  const handleBatchImportConfirm = useCallback(
    async (entries: { path: string; model: StemModel }[]) => {
      setBatchImportFiles(null)
      const created = await doImportFiles(entries)
      // Auto-start separation — created[i] corresponds to entries[i] by order
      for (let i = 0; i < created.length; i++) {
        const model = entries[i]?.model
        await separateProject(created[i], model)
      }
    },
    [doImportFiles, separateProject]
  )

  const handleOpenFilePicker = useCallback(async () => {
    if (!window.ossApi) return
    const files = await window.ossApi.openFiles()
    if (files.length > 0) {
      await handleAddFiles(files)
    }
  }, [handleAddFiles])

  const handleSeparate = useCallback(
    async (projectId: string, modelOverride?: StemModel) => {
      const target = projects.find((p) => p.id === projectId)
      if (!target) return
      await separateProject(target, modelOverride)
    },
    [projects, separateProject]
  )

  const handleModelChange = useCallback(
    async (projectId: string, model: StemModel) => {
      updateProjectLocal(projectId, { model })
      await window.ossApi?.updateProject(projectId, { model })
    },
    [updateProjectLocal]
  )

  const handleDeleteProject = useCallback(
    async (projectId: string, deleteFiles: boolean) => {
      unsubscribesRef.current.get(projectId)?.()
      unsubscribesRef.current.delete(projectId)

      await window.ossApi?.deleteProject(projectId, deleteFiles)
      setProjects((prev) => {
        const next = prev.filter((p) => p.id !== projectId)
        if (selectedId === projectId) {
          setSelectedId(next[0]?.id ?? null)
        }
        return next
      })
    },
    [selectedId]
  )

  const handleDrop = useCallback(
    async (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault()
      setIsDragging(false)
      if (!window.ossApi) return

      const files = Array.from(e.dataTransfer.files)
      const paths = files
        .map((f) => window.ossApi.getPathForFile(f))
        .filter(Boolean)
      await handleAddFiles(paths)
    },
    [handleAddFiles]
  )

  const handleSaveSettings = useCallback(async (next: AppSettings) => {
    setSettings(next)
    await window.ossApi?.saveSettings(next)
  }, [])

  const handleSidebarWidthChange = useCallback((w: number) => {
    setSettings((prev) => {
      const next = { ...prev, sidebarWidth: w }
      void window.ossApi?.saveSettings(next)
      return next
    })
  }, [])

  const selectedProject = projects.find((p) => p.id === selectedId) ?? null

  return (
    <div
      className="relative flex h-full w-full overflow-hidden"
      style={{ background: '#0f0f0f' }}
      onDragOver={(e) => {
        if ((window as { __ossStemDragging?: boolean }).__ossStemDragging) return
        if (!e.dataTransfer.types.includes('Files')) return
        e.preventDefault()
        setIsDragging(true)
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) {
          setIsDragging(false)
        }
      }}
      onDrop={handleDrop}
    >
      <Sidebar
        projects={projects}
        selectedId={selectedId}
        health={health}
        onSelect={setSelectedId}
        onAddSong={handleOpenFilePicker}
        onDeleteProject={handleDeleteProject}
        onOpenSettings={() => setSettingsOpen(true)}
        onBatchExport={() => setBatchExportOpen(true)}
        initialWidth={settings.sidebarWidth ?? 240}
        onWidthChange={handleSidebarWidthChange}
      />
      <MainArea
        project={selectedProject}
        health={health}
        onSeparate={handleSeparate}
        onModelChange={handleModelChange}
      />

      {isDragging && (
        <div
          onClick={() => setIsDragging(false)}
          className="absolute inset-0 z-50 flex flex-col items-center justify-center"
          style={{
            background: 'rgba(15, 15, 15, 0.85)',
            border: '2px dashed #3b82f6',
          }}
        >
          <p className="text-base font-semibold" style={{ color: '#f0f0f0' }}>
            Drop audio files to add
          </p>
          <p className="text-xs mt-1" style={{ color: '#6b6b6b' }}>
            MP3, WAV, FLAC, AAC, M4A
          </p>
        </div>
      )}

      {settingsOpen && (
        <SettingsModal
          settings={settings}
          health={health}
          ossRoot={ossRoot}
          onSave={(next) => void handleSaveSettings(next)}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {batchImportFiles && (
        <BatchImportModal
          files={batchImportFiles}
          defaultModel={settings.defaultModel}
          onConfirm={(entries) => void handleBatchImportConfirm(entries)}
          onCancel={() => setBatchImportFiles(null)}
        />
      )}

      {batchExportOpen && (
        <BatchExportModal
          projects={projects}
          onClose={() => setBatchExportOpen(false)}
        />
      )}
    </div>
  )
}
