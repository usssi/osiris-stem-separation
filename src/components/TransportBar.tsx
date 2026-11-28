import { useState } from 'react'
import { MODEL_OPTIONS, StemModel } from '../types'

interface TransportBarProps {
  isPlaying: boolean
  isLoading: boolean
  currentTime: number
  duration: number
  masterVolume: number
  onPlayPause: () => void
  onStop: () => void
  onRewind: () => void
  onSeek: (time: number) => void
  onMasterVolumeChange: (vol: number) => void
  onExport: () => void
  onReseparate: (model: StemModel) => void
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00'
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
  return `${m}:${s.toString().padStart(2, '0')}`
}

export default function TransportBar({
  isPlaying,
  isLoading,
  currentTime,
  duration,
  masterVolume,
  onPlayPause,
  onStop,
  onRewind,
  onSeek,
  onMasterVolumeChange,
  onExport,
  onReseparate,
}: TransportBarProps) {
  const [resepOpen, setResepOpen] = useState(false)

  return (
    <footer
      className="shrink-0 flex items-center gap-4 px-6"
      style={{ height: 60, borderTop: '1px solid #2a2a2a', background: '#0f0f0f' }}
    >
      {/* Transport buttons */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          onClick={onRewind}
          disabled={isLoading}
          title="Rewind to start"
          className="w-8 h-8 rounded flex items-center justify-center text-xs transition-colors disabled:opacity-40"
          style={{ background: '#1a1a1a', color: '#f0f0f0', border: '1px solid #2a2a2a' }}
        >
          ⏮
        </button>

        <button
          onClick={onPlayPause}
          disabled={isLoading}
          title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
          className="w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold transition-colors disabled:opacity-40"
          style={{ background: '#3b82f6', color: '#fff' }}
        >
          {isPlaying ? '⏸' : '▶'}
        </button>

        <button
          onClick={onStop}
          disabled={isLoading}
          title="Stop"
          className="w-8 h-8 rounded flex items-center justify-center text-xs transition-colors disabled:opacity-40"
          style={{ background: '#1a1a1a', color: '#f0f0f0', border: '1px solid #2a2a2a' }}
        >
          ⏹
        </button>
      </div>

      {/* Timeline scrubber */}
      <div className="flex-1 flex items-center gap-3 min-w-0">
        <span className="text-xs tabular-nums w-10 text-right shrink-0" style={{ color: '#9ca3af' }}>
          {formatTime(currentTime)}
        </span>

        <input
          type="range"
          min={0}
          max={duration || 1}
          step={0.05}
          value={Math.min(currentTime, duration || 1)}
          disabled={isLoading || duration <= 0}
          onChange={(e) => onSeek(parseFloat(e.target.value))}
          className="flex-1 accent-[#3b82f6] cursor-pointer"
        />

        <span className="text-xs tabular-nums w-10 shrink-0" style={{ color: '#6b6b6b' }}>
          {formatTime(duration)}
        </span>
      </div>

      {/* Master volume */}
      <div className="flex items-center gap-2 shrink-0">
        <span className="text-xs" style={{ color: '#6b6b6b' }}>
          🔊
        </span>
        <input
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={masterVolume}
          onChange={(e) => onMasterVolumeChange(parseFloat(e.target.value))}
          title={`Master Volume: ${Math.round(masterVolume * 100)}%`}
          className="w-20 accent-[#3b82f6] cursor-pointer"
        />
      </div>

      {/* Export Stems */}
      <button
        onClick={onExport}
        className="shrink-0 px-3 py-1.5 rounded text-xs font-medium"
        style={{ background: '#3b82f6', color: '#fff' }}
      >
        Export Stems
      </button>

      {/* Re-separate */}
      <div className="relative shrink-0">
        <button
          onClick={() => setResepOpen((o) => !o)}
          className="px-3 py-1.5 rounded text-xs font-medium"
          style={{ background: '#1a1a1a', color: '#f0f0f0', border: '1px solid #2a2a2a' }}
        >
          Re-separate ▾
        </button>
        {resepOpen && (
          <div
            className="absolute right-0 bottom-11 w-64 rounded-lg py-1 shadow-xl z-40"
            style={{ background: '#1a1a1a', border: '1px solid #2a2a2a' }}
          >
            <div className="px-3 py-1.5 text-[10px] uppercase tracking-wider" style={{ color: '#6b6b6b' }}>
              Overwrite stems with model
            </div>
            {MODEL_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                onClick={() => {
                  setResepOpen(false)
                  onReseparate(opt.value)
                }}
                className="w-full text-left px-3 py-2 hover:bg-[#2a2a2a] flex flex-col"
              >
                <span className="text-xs font-medium" style={{ color: '#f0f0f0' }}>
                  {opt.label}
                </span>
                <span className="text-[11px]" style={{ color: '#6b6b6b' }}>
                  {opt.desc}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </footer>
  )
}

