import { useState } from 'react'
import { Project, STEM_COLORS } from '../types'

interface ExportModalProps {
  project: Project
  onClose: () => void
}

function previewFilename(project: Project, stemName: string, filePath: string): string {
  const songLabel = project.artist.trim()
    ? `${project.artist.trim()} - ${project.title.trim()}`
    : project.title.trim() || 'Untitled'
  const bpmPart = project.bpm ? `${Math.round(project.bpm)}bpm` : null
  const keyPart = project.key?.trim() ? project.key.trim().replace(/\s+/g, '') : null
  const raw = [songLabel, stemName, bpmPart, keyPart].filter(Boolean).join(' - ')
  const extMatch = filePath.match(/\.[a-z0-9]+$/i)
  const ext = extMatch ? extMatch[0].toLowerCase() : '.wav'
  return `${raw.replace(/[<>:"/\\|?*\x00-\x1f]/g, '').replace(/\s+/g, ' ').trim()}${ext}`
}

function buildSubfolderName(project: Project): string {
  const song = project.artist.trim()
    ? `${project.artist.trim()} - ${project.title.trim()}`
    : project.title.trim() || 'Untitled'
  const bpmPart = project.bpm ? `${Math.round(project.bpm)}bpm` : null
  const keyPart = project.key?.trim() ? project.key.trim().replace(/\s+/g, '') : null
  const parts = [song, 'Stems', bpmPart, keyPart].filter(Boolean)
  return parts.join(' - ').replace(/[<>:"/\\|?*\x00-\x1f]/g, '').replace(/\s+/g, ' ').trim()
}

export default function ExportModal({ project, onClose }: ExportModalProps) {
  const stems = project.stems ?? []
  const [selectedIds, setSelectedIds] = useState<Set<string>>(
    () => new Set(stems.map((s) => s.id))
  )
  const [exporting, setExporting] = useState(false)
  const [exportedCount, setExportedCount] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)

  function toggleStem(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  async function handleExport() {
    if (!window.ossApi || selectedIds.size === 0) return
    setError(null)

    const baseDir = await window.ossApi.openFolder()
    if (!baseDir) return

    // Auto-create subfolder: Artist - Title - Stems - BPM - Key
    const subfolder = buildSubfolderName(project)
    const destDir = `${baseDir}/${subfolder}`

    setExporting(true)
    try {
      const chosenStems = stems
        .filter((s) => selectedIds.has(s.id))
        .map((s) => ({ name: s.name, filePath: s.filePath }))

      const exported = await window.ossApi.exportStems({
        destDir,
        title: project.title,
        artist: project.artist,
        bpm: project.bpm,
        key: project.key,
        stems: chosenStems,
      })
      setExportedCount(exported.length)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed')
    } finally {
      setExporting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      style={{ background: 'rgba(0, 0, 0, 0.72)' }}
      onClick={onClose}
    >
      <div
        className="w-[460px] rounded-lg p-5 flex flex-col gap-4"
        style={{ background: '#1a1a1a', border: '1px solid #2a2a2a' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold" style={{ color: '#f0f0f0' }}>
            Export Stems
          </h3>
          <button
            onClick={onClose}
            className="text-xs px-1.5 py-0.5 rounded"
            style={{ color: '#6b6b6b' }}
          >
            ✕
          </button>
        </div>

        <div className="flex flex-col gap-1.5 max-h-64 overflow-y-auto">
          {stems.map((stem) => {
            const checked = selectedIds.has(stem.id)
            return (
              <label
                key={stem.id}
                className="flex items-center gap-3 px-3 py-2 rounded cursor-pointer"
                style={{
                  background: '#0f0f0f',
                  border: checked ? '1px solid #3b82f6' : '1px solid #2a2a2a',
                }}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleStem(stem.id)}
                  className="accent-[#3b82f6]"
                />
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ background: STEM_COLORS[stem.name] ?? '#3b82f6' }}
                />
                <span className="text-xs truncate" style={{ color: '#f0f0f0' }}>
                  {previewFilename(project, stem.name, stem.filePath)}
                </span>
              </label>
            )
          })}
        </div>

        {error && <div className="text-xs text-red-400">{error}</div>}

        {exportedCount !== null && (
          <div className="text-xs text-green-400">
            Exported {exportedCount} stem{exportedCount === 1 ? '' : 's'} successfully.
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            onClick={onClose}
            className="px-3 py-1.5 rounded text-xs"
            style={{ color: '#9ca3af' }}
          >
            {exportedCount !== null ? 'Done' : 'Cancel'}
          </button>
          <button
            onClick={() => void handleExport()}
            disabled={exporting || selectedIds.size === 0}
            className="px-4 py-1.5 rounded text-xs font-medium disabled:opacity-40"
            style={{ background: '#3b82f6', color: '#fff' }}
          >
            {exporting ? 'Exporting…' : `Choose Folder & Export (${selectedIds.size})`}
          </button>
        </div>
      </div>
    </div>
  )
}

