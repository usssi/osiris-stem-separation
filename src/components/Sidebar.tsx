import { useCallback, useEffect, useRef, useState } from 'react'
import { Project, ProjectStatus, SystemHealth } from '../types'

const SIDEBAR_MIN = 120
const SIDEBAR_MAX = 420
const SIDEBAR_DEFAULT = 240

interface SidebarProps {
  projects: Project[]
  selectedId: string | null
  health: SystemHealth | null
  onSelect: (id: string) => void
  onAddSong: () => void
  onDeleteProject: (id: string, deleteFiles: boolean) => void
  onOpenSettings: () => void
  onBatchExport: () => void
  initialWidth?: number
  onWidthChange?: (width: number) => void
}

const STATUS_BADGE: Record<ProjectStatus, { label: string; className: string }> = {
  pending: { label: 'Pending', className: 'bg-[#2a2a2a] text-[#6b6b6b]' },
  processing: { label: 'Processing', className: 'bg-blue-900/40 text-blue-400' },
  ready: { label: 'Ready', className: 'bg-green-900/40 text-green-400' },
  error: { label: 'Error', className: 'bg-red-900/40 text-red-400' },
}

function AppTitle({ width }: { width: number }) {
  if (width >= 220) {
    return (
      <div className="flex items-center min-w-0">
        <span className="text-sm font-semibold tracking-wide shrink-0" style={{ color: '#f0f0f0' }}>OSS</span>
        <span className="ml-1.5 text-xs truncate" style={{ color: '#6b6b6b' }}>Osiris Stem Separation</span>
      </div>
    )
  }
  if (width >= 150) {
    return (
      <div className="flex items-center min-w-0">
        <span className="text-sm font-semibold tracking-wide shrink-0" style={{ color: '#f0f0f0' }}>OSS</span>
        <span className="ml-1.5 text-xs truncate" style={{ color: '#6b6b6b' }}>Osiris</span>
      </div>
    )
  }
  return (
    <span className="text-sm font-semibold tracking-wide" style={{ color: '#f0f0f0' }}>OSS</span>
  )
}

export default function Sidebar({
  projects,
  selectedId,
  health,
  onSelect,
  onAddSong,
  onDeleteProject,
  onOpenSettings,
  onBatchExport,
  initialWidth = SIDEBAR_DEFAULT,
  onWidthChange,
}: SidebarProps) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [width, setWidth] = useState(Math.max(SIDEBAR_MIN, Math.min(SIDEBAR_MAX, initialWidth)))
  const dragging = useRef(false)
  const startX = useRef(0)
  const startWidth = useRef(0)

  const confirmProject = projects.find((p) => p.id === confirmDeleteId) ?? null

  // Drag-to-resize
  const onMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault()
    dragging.current = true
    startX.current = e.clientX
    startWidth.current = width
  }, [width])

  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      if (!dragging.current) return
      const delta = e.clientX - startX.current
      const next = Math.max(SIDEBAR_MIN, Math.min(SIDEBAR_MAX, startWidth.current + delta))
      setWidth(next)
    }
    const onMouseUp = () => {
      if (!dragging.current) return
      dragging.current = false
      setWidth((w) => {
        onWidthChange?.(w)
        return w
      })
    }
    window.addEventListener('mousemove', onMouseMove)
    window.addEventListener('mouseup', onMouseUp)
    return () => {
      window.removeEventListener('mousemove', onMouseMove)
      window.removeEventListener('mouseup', onMouseUp)
    }
  }, [onWidthChange])

  return (
    <aside
      className="relative flex flex-col shrink-0 border-r"
      style={{ width, background: '#0f0f0f', borderColor: '#2a2a2a' }}
    >
      {/* App title / drag region */}
      <div
        className="drag-region flex items-center justify-between px-4 select-none"
        style={{ height: 52, borderBottom: '1px solid #2a2a2a' }}
      >
        <AppTitle width={width} />

        {/* GPU/CPU badge */}
        <span
          className="text-[10px] px-1.5 py-0.5 rounded shrink-0 ml-1"
          title={
            !health
              ? 'Connecting to Python engine...'
              : health.cuda_available
              ? `GPU: ${health.device_name}`
              : 'CPU mode (no CUDA GPU detected)'
          }
          style={{
            background: '#1a1a1a',
            color: !health ? '#6b6b6b' : health.cuda_available ? '#22c55e' : '#f59e0b',
            border: '1px solid #2a2a2a',
          }}
        >
          {!health ? '...' : health.cuda_available ? 'GPU' : 'CPU'}
        </span>
      </div>

      {/* Project list */}
      <div className="flex-1 overflow-y-auto py-2">
        {projects.length === 0 ? (
          <div className="px-4 py-8 text-center text-xs" style={{ color: '#6b6b6b' }}>
            No songs yet.
            <br />
            Drop an audio file or click <strong>+ Add Song</strong>.
          </div>
        ) : (
          projects.map((project) => {
            const badge = STATUS_BADGE[project.status]
            const isSelected = project.id === selectedId
            return (
              <div
                key={project.id}
                onClick={() => onSelect(project.id)}
                className="group relative w-full text-left px-4 py-3 flex flex-col gap-1 transition-colors cursor-pointer no-drag"
                style={{
                  background: isSelected ? '#1a1a1a' : 'transparent',
                  borderLeft: isSelected ? '2px solid #3b82f6' : '2px solid transparent',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="text-sm font-medium truncate"
                    style={{ color: isSelected ? '#f0f0f0' : '#c0c0c0' }}
                  >
                    {project.title || 'Untitled'}
                  </span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      setConfirmDeleteId(project.id)
                    }}
                    title="Delete project"
                    className="opacity-0 group-hover:opacity-100 p-1 rounded transition-opacity text-red-500 hover:text-red-400 hover:bg-red-500/10"
                  >
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round">
                      <line x1="18" y1="6" x2="6" y2="18" />
                      <line x1="6" y1="6" x2="18" y2="18" />
                    </svg>
                  </button>
                </div>

                {project.artist && (
                  <span className="text-xs truncate" style={{ color: '#6b6b6b' }}>
                    {project.artist}
                  </span>
                )}

                <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded self-start ${badge.className}`}>
                  {project.status === 'processing'
                    ? project.progress > 0
                      ? `Processing (${project.progress}%)`
                      : 'Queued...'
                    : badge.label}
                </span>
              </div>
            )
          })
        )}
      </div>

      {/* Bottom toolbar */}
      <div className="p-3 flex flex-col gap-2" style={{ borderTop: '1px solid #2a2a2a' }}>
        <div className="flex items-center gap-2">
          <button
            onClick={onAddSong}
            className="no-drag flex-1 py-2 rounded text-sm font-medium transition-colors"
            style={{ background: '#3b82f6', color: '#fff' }}
            onMouseEnter={(e) => (e.currentTarget.style.background = '#2563eb')}
            onMouseLeave={(e) => (e.currentTarget.style.background = '#3b82f6')}
          >
            + Add Song
          </button>
          <button
            onClick={onOpenSettings}
            title="Settings"
            className="no-drag w-9 h-9 rounded flex items-center justify-center transition-colors hover:text-[#f0f0f0]"
            style={{ background: '#1a1a1a', color: '#9ca3af', border: '1px solid #2a2a2a' }}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
          </button>
        </div>

        <button
          onClick={onBatchExport}
          className="no-drag w-full py-1.5 rounded text-xs font-medium transition-colors"
          style={{ background: '#1a1a1a', color: '#9ca3af', border: '1px solid #2a2a2a' }}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = '#2a2a2a'
            e.currentTarget.style.color = '#f0f0f0'
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = '#1a1a1a'
            e.currentTarget.style.color = '#9ca3af'
          }}
        >
          ↓ Batch Export
        </button>
      </div>

      {/* Resize handle — right edge */}
      <div
        onMouseDown={onMouseDown}
        className="absolute top-0 right-0 h-full"
        style={{
          width: 5,
          cursor: 'col-resize',
          zIndex: 10,
        }}
      />

      {/* Delete confirmation modal */}
      {confirmProject && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center"
          style={{ background: 'rgba(0, 0, 0, 0.7)' }}
          onClick={() => setConfirmDeleteId(null)}
        >
          <div
            className="w-80 rounded-lg p-5 flex flex-col gap-4"
            style={{ background: '#1a1a1a', border: '1px solid #2a2a2a' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <h3 className="text-sm font-semibold" style={{ color: '#f0f0f0' }}>
                Delete "{confirmProject.title}"?
              </h3>
              <p className="text-xs mt-1" style={{ color: '#6b6b6b' }}>
                Choose whether to remove only from the app or also delete its folder in Documents/OSS.
              </p>
            </div>
            <div className="flex flex-col gap-2">
              <button
                onClick={() => { onDeleteProject(confirmProject.id, true); setConfirmDeleteId(null) }}
                className="w-full py-1.5 rounded text-xs font-medium bg-red-600 text-white hover:bg-red-700"
              >
                Delete project & files
              </button>
              <button
                onClick={() => { onDeleteProject(confirmProject.id, false); setConfirmDeleteId(null) }}
                className="w-full py-1.5 rounded text-xs font-medium"
                style={{ background: '#2a2a2a', color: '#f0f0f0' }}
              >
                Remove from list (keep files)
              </button>
              <button
                onClick={() => setConfirmDeleteId(null)}
                className="w-full py-1.5 rounded text-xs"
                style={{ color: '#6b6b6b' }}
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </aside>
  )
}
