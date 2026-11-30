import { useState } from 'react'
import { Project, STEM_COLORS } from '../types'

interface BatchExportModalProps {
  projects: Project[]
  onClose: () => void
}

function buildFolderName(project: Project): string {
  const song = project.artist.trim()
    ? `${project.artist.trim()} - ${project.title.trim()}`
    : project.title.trim() || 'Untitled'
  const bpmPart = project.bpm ? `${Math.round(project.bpm)}bpm` : null
  const keyPart = project.key?.trim() ? project.key.trim().replace(/\s+/g, '') : null
  const parts = [song, 'Stems', bpmPart, keyPart].filter(Boolean)
  return parts.join(' - ').replace(/[<>:"/\\|?*\x00-\x1f]/g, '').replace(/\s+/g, ' ').trim()
}

function buildFilename(project: Project, stemName: string, filePath: string): string {
  const song = project.artist.trim()
    ? `${project.artist.trim()} - ${project.title.trim()}`
    : project.title.trim() || 'Untitled'
  const bpmPart = project.bpm ? `${Math.round(project.bpm)}bpm` : null
  const keyPart = project.key?.trim() ? project.key.trim().replace(/\s+/g, '') : null
  const raw = [song, stemName, bpmPart, keyPart].filter(Boolean).join(' - ')
  const extMatch = filePath.match(/\.[a-z0-9]+$/i)
  const ext = extMatch ? extMatch[0].toLowerCase() : '.wav'
  return `${raw.replace(/[<>:"/\\|?*\x00-\x1f]/g, '').replace(/\s+/g, ' ').trim()}${ext}`
}

export default function BatchExportModal({ projects, onClose }: BatchExportModalProps) {
  const readyProjects = projects.filter((p) => p.status === 'ready' && (p.stems?.length ?? 0) > 0)

  // Which projects are expanded (accordion)
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  // Which stems are selected per project
  const [selected, setSelected] = useState<Map<string, Set<string>>>(() => {
    const m = new Map<string, Set<string>>()
    for (const p of readyProjects) {
      m.set(p.id, new Set((p.stems ?? []).map((s) => s.id)))
    }
    return m
  })

  const [exporting, setExporting] = useState(false)
  const [results, setResults] = useState<{ title: string; count: number }[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  function toggleExpanded(pid: string) {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(pid)) next.delete(pid)
      else next.add(pid)
      return next
    })
  }

  function toggleAllStems(pid: string) {
    setSelected((prev) => {
      const m = new Map(prev)
      const proj = readyProjects.find((p) => p.id === pid)!
      const cur = m.get(pid) ?? new Set()
      if (cur.size === (proj.stems?.length ?? 0)) {
        m.set(pid, new Set())
      } else {
        m.set(pid, new Set((proj.stems ?? []).map((s) => s.id)))
      }
      return m
    })
  }

  function toggleStem(pid: string, sid: string) {
    setSelected((prev) => {
      const m = new Map(prev)
      const s = new Set(m.get(pid) ?? [])
      if (s.has(sid)) s.delete(sid)
      else s.add(sid)
      m.set(pid, s)
      return m
    })
  }

  async function handleExport() {
    if (!window.ossApi) return
    setError(null)

    const destRoot = await window.ossApi.openFolder()
    if (!destRoot) return

    setExporting(true)
    const exportResults: { title: string; count: number }[] = []

    try {
      for (const project of readyProjects) {
        const stemIds = selected.get(project.id)
        if (!stemIds || stemIds.size === 0) continue

        const chosenStems = (project.stems ?? [])
          .filter((s) => stemIds.has(s.id))
          .map((s) => ({ name: s.name, filePath: s.filePath }))

        if (chosenStems.length === 0) continue

        const folderName = buildFolderName(project)
        const destDir = `${destRoot}/${folderName}`

        const exported = await window.ossApi.exportStems({
          destDir,
          title: project.title,
          artist: project.artist,
          bpm: project.bpm,
          key: project.key,
          stems: chosenStems,
        })
        exportResults.push({ title: project.title || 'Untitled', count: exported.length })
      }
      setResults(exportResults)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed')
    } finally {
      setExporting(false)
    }
  }

  const totalSelected = Array.from(selected.values()).reduce((n, s) => n + s.size, 0)
  const projectsWithStems = readyProjects.filter((p) => (selected.get(p.id)?.size ?? 0) > 0).length

  if (readyProjects.length === 0) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center"
        style={{ background: 'rgba(0,0,0,0.75)' }}
        onClick={onClose}
      >
        <div
          className="w-[400px] rounded-lg p-6 flex flex-col gap-4 items-center"
          style={{ background: '#1a1a1a', border: '1px solid #2a2a2a' }}
          onClick={(e) => e.stopPropagation()}
        >
          <p className="text-sm" style={{ color: '#9ca3af' }}>No ready projects to export yet.</p>
          <button onClick={onClose} className="px-4 py-1.5 rounded text-xs" style={{ background: '#2a2a2a', color: '#f0f0f0' }}>
            Close
          </button>
        </div>
      </div>
    )
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      style={{ background: 'rgba(0,0,0,0.75)' }}
      onClick={onClose}
    >
      <div
        className="w-[560px] rounded-lg flex flex-col"
        style={{ background: '#1a1a1a', border: '1px solid #2a2a2a', maxHeight: '82vh' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header — fixed */}
        <div className="flex items-center justify-between px-5 pt-5 pb-3 shrink-0">
          <div>
            <h3 className="text-sm font-semibold" style={{ color: '#f0f0f0' }}>Batch Export</h3>
            <p className="text-xs mt-0.5" style={{ color: '#6b6b6b' }}>
              Each project exports to its own folder:{' '}
              <span style={{ color: '#9ca3af' }}>Artist - Title - Stems - BPM - Key</span>
            </p>
          </div>
          <button onClick={onClose} className="text-xs px-1.5 py-0.5 rounded" style={{ color: '#6b6b6b' }}>✕</button>
        </div>

        {/* Single scrollable list — one scrollbar for everything */}
        <div className="flex-1 overflow-y-auto px-5 pb-3" style={{ minHeight: 0 }}>
          <div className="flex flex-col gap-2">
            {readyProjects.map((project) => {
              const stemIds = selected.get(project.id) ?? new Set()
              const isExpanded = expanded.has(project.id)
              const allChecked = stemIds.size === (project.stems?.length ?? 0)
              const someChecked = stemIds.size > 0 && !allChecked
              const folderName = buildFolderName(project)

              return (
                <div
                  key={project.id}
                  className="rounded-lg overflow-hidden"
                  style={{ border: stemIds.size > 0 ? '1px solid #3b82f6' : '1px solid #2a2a2a' }}
                >
                  {/* Project header row */}
                  <div
                    className="flex items-center gap-3 px-3 py-2.5"
                    style={{ background: '#0f0f0f' }}
                  >
                    {/* Checkbox — select/deselect all stems */}
                    <input
                      type="checkbox"
                      checked={allChecked}
                      ref={(el) => { if (el) el.indeterminate = someChecked }}
                      onChange={() => toggleAllStems(project.id)}
                      className="accent-[#3b82f6] shrink-0 cursor-pointer"
                    />

                    {/* Title + folder path — clicking expands */}
                    <button
                      className="flex flex-col flex-1 min-w-0 text-left"
                      onClick={() => toggleExpanded(project.id)}
                    >
                      <span className="text-xs font-semibold truncate" style={{ color: '#f0f0f0' }}>
                        {project.title || 'Untitled'}
                        {project.artist && (
                          <span style={{ color: '#6b6b6b', fontWeight: 400 }}> — {project.artist}</span>
                        )}
                      </span>
                      <span className="text-[10px] truncate mt-0.5" style={{ color: '#4b5563' }}>
                        📁 {folderName}/
                      </span>
                    </button>

                    {/* Stem count badge */}
                    <span className="text-[10px] shrink-0" style={{ color: '#6b6b6b' }}>
                      {stemIds.size}/{project.stems?.length ?? 0}
                    </span>

                    {/* Chevron toggle */}
                    <button
                      onClick={() => toggleExpanded(project.id)}
                      className="shrink-0 p-1 rounded transition-colors hover:bg-white/5"
                      style={{ color: '#6b6b6b' }}
                    >
                      <svg
                        width="12" height="12" viewBox="0 0 24 24"
                        fill="none" stroke="currentColor" strokeWidth="2.5"
                        strokeLinecap="round" strokeLinejoin="round"
                        style={{
                          transform: isExpanded ? 'rotate(180deg)' : 'rotate(0deg)',
                          transition: 'transform 150ms ease',
                        }}
                      >
                        <polyline points="6 9 12 15 18 9" />
                      </svg>
                    </button>
                  </div>

                  {/* Stem rows — only shown when expanded */}
                  {isExpanded && (
                    <div
                      className="flex flex-col divide-y divide-[#2a2a2a]"
                      style={{ borderTop: '1px solid #2a2a2a' }}
                    >
                      {(project.stems ?? []).map((stem) => {
                        const checked = stemIds.has(stem.id)
                        return (
                          <label
                            key={stem.id}
                            className="flex items-center gap-3 px-4 py-1.5 cursor-pointer"
                            style={{ background: '#121212' }}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleStem(project.id, stem.id)}
                              className="accent-[#3b82f6]"
                            />
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ background: STEM_COLORS[stem.name] ?? '#3b82f6' }}
                            />
                            <span className="text-[11px] truncate flex-1" style={{ color: '#c0c0c0' }}>
                              {buildFilename(project, stem.name, stem.filePath)}
                            </span>
                          </label>
                        )
                      })}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </div>

        {/* Error / results — fixed */}
        {error && <div className="px-5 pb-2 text-xs text-red-400 shrink-0">{error}</div>}
        {results && (
          <div className="px-5 pb-2 text-xs text-green-400 shrink-0">
            {results.map((r) => (
              <div key={r.title}>✓ {r.title}: {r.count} stem{r.count === 1 ? '' : 's'}</div>
            ))}
          </div>
        )}

        {/* Footer — fixed */}
        <div
          className="flex items-center justify-between px-5 py-3 shrink-0"
          style={{ borderTop: '1px solid #2a2a2a' }}
        >
          <span className="text-xs" style={{ color: '#6b6b6b' }}>
            {totalSelected} stem{totalSelected === 1 ? '' : 's'} from {projectsWithStems} project{projectsWithStems === 1 ? '' : 's'}
          </span>
          <div className="flex gap-2">
            <button onClick={onClose} className="px-3 py-1.5 rounded text-xs" style={{ color: '#9ca3af' }}>
              {results ? 'Done' : 'Cancel'}
            </button>
            <button
              onClick={() => void handleExport()}
              disabled={exporting || totalSelected === 0}
              className="px-4 py-1.5 rounded text-xs font-medium disabled:opacity-40"
              style={{ background: '#3b82f6', color: '#fff' }}
            >
              {exporting ? 'Exporting…' : 'Choose Folder & Export'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
