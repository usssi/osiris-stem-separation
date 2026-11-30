import { useEffect, useRef, useState, useCallback } from 'react'
import WaveSurfer from 'wavesurfer.js'
import { STEM_COLORS, Stem } from '../types'
import { toMediaUrl } from '../audio/stemEngine'

interface StemRowProps {
  stem: Stem
  volume: number
  muted: boolean
  solo: boolean
  effectivelyMuted: boolean
  currentTime: number
  duration: number
  onToggleMute: () => void
  onToggleSolo: () => void
  onVolumeChange: (vol: number) => void
  onSeek: (time: number) => void
}

export default function StemRow({
  stem,
  volume,
  muted,
  solo,
  effectivelyMuted,
  currentTime,
  duration,
  onToggleMute,
  onToggleSolo,
  onVolumeChange,
  onSeek,
}: StemRowProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const wsRef = useRef<WaveSurfer | null>(null)
  const onSeekRef = useRef(onSeek)
  onSeekRef.current = onSeek
  const [waveReady, setWaveReady] = useState(false)
  const [isDragging, setIsDragging] = useState(false)

  const stemColor = STEM_COLORS[stem.name] ?? '#3b82f6'

  const handleMouseDown = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (e.button !== 0) return
      e.preventDefault()

      const startX = e.clientX
      const startY = e.clientY
      let started = false

      const cleanup = () => {
        window.removeEventListener('mousemove', onMouseMove)
        window.removeEventListener('mouseup', onMouseUp)
      }

      const onMouseMove = (moveEvent: MouseEvent) => {
        if (started) return
        const dx = moveEvent.clientX - startX
        const dy = moveEvent.clientY - startY
        if (Math.hypot(dx, dy) < 5) return

        started = true
        cleanup()
        ;(window as { __ossStemDragging?: boolean }).__ossStemDragging = true
        setIsDragging(true)
        try {
          window.ossApi.startStemDrag(stem.filePath, stemColor)
        } finally {
          setIsDragging(false)
          setTimeout(() => {
            ;(window as { __ossStemDragging?: boolean }).__ossStemDragging = false
          }, 150)
        }
      }

      const onMouseUp = () => {
        cleanup()
      }

      window.addEventListener('mousemove', onMouseMove)
      window.addEventListener('mouseup', onMouseUp)
    },
    [stem.filePath, stemColor]
  )

  useEffect(() => {
    if (!containerRef.current) return
    setWaveReady(false)

    const ws = WaveSurfer.create({
      container: containerRef.current,
      url: toMediaUrl(stem.filePath),
      waveColor: `${stemColor}66`,
      progressColor: stemColor,
      cursorColor: '#3b82f6',
      cursorWidth: 1,
      height: 56,
      barWidth: 2,
      barGap: 1,
      barRadius: 2,
      normalize: true,
      interact: true,
    })

    ws.setVolume(0)

    ws.on('ready', () => {
      setWaveReady(true)
    })

    ws.on('interaction', (newTime: number) => {
      onSeekRef.current(newTime)
    })

    wsRef.current = ws

    return () => {
      ws.destroy()
      wsRef.current = null
    }
  }, [stem.filePath, stemColor])

  // Sync playhead position without triggering audio
  useEffect(() => {
    const ws = wsRef.current
    if (!ws || duration <= 0) return
    const wsDur = ws.getDuration()
    if (wsDur > 0 && Math.abs(ws.getCurrentTime() - currentTime) > 0.03) {
      ws.setTime(Math.min(currentTime, wsDur))
    }
  }, [currentTime, duration])

  return (
    <div
      className="flex items-center gap-4 px-4 py-2.5 rounded-lg transition-colors"
      style={{
        background: effectivelyMuted ? '#1e293b' : '#1a1a1a',
        border: isDragging
          ? '1px solid #3b82f6'
          : solo
            ? '1px solid #2563eb'
            : '1px solid #2a2a2a',
        opacity: effectivelyMuted && !solo ? 0.65 : 1,
        boxShadow: isDragging ? '0 0 0 2px #3b82f640' : undefined,
      }}
    >
      {/* Stem label — drag handle */}
      <div
        className="flex items-center gap-2 w-28 shrink-0 select-none"
        onMouseDown={handleMouseDown}
        style={{ cursor: isDragging ? 'grabbing' : 'grab' }}
        title={`Drag ${stem.name} stem to Desktop or DAW`}
      >
        {/* 6-dot grip icon */}
        <svg
          width="10"
          height="14"
          viewBox="0 0 10 14"
          fill="currentColor"
          className="shrink-0 transition-colors"
          style={{ color: isDragging ? '#3b82f6' : '#4b5563' }}
        >
          <circle cx="2" cy="2" r="1.2" />
          <circle cx="8" cy="2" r="1.2" />
          <circle cx="2" cy="7" r="1.2" />
          <circle cx="8" cy="7" r="1.2" />
          <circle cx="2" cy="12" r="1.2" />
          <circle cx="8" cy="12" r="1.2" />
        </svg>
        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: stemColor }} />
        <span className="text-sm font-medium capitalize truncate" style={{ color: '#f0f0f0' }}>
          {stem.name}
        </span>
      </div>

      {/* Waveform */}
      <div className="relative flex-1 min-w-0 h-[56px]">
        {!waveReady && (
          <div
            className="absolute inset-0 rounded animate-pulse"
            style={{ background: '#242424' }}
          />
        )}
        <div ref={containerRef} className="w-full h-full cursor-pointer" />
      </div>

      {/* Controls: M, S, Volume */}
      <div className="flex items-center gap-2 shrink-0">
        <button
          onClick={onToggleMute}
          title="Mute"
          className="w-7 h-7 rounded text-xs font-semibold transition-colors"
          style={{
            background: muted ? '#ef4444' : '#2a2a2a',
            color: muted ? '#fff' : '#9ca3af',
          }}
        >
          M
        </button>

        <button
          onClick={onToggleSolo}
          title="Solo"
          className="w-7 h-7 rounded text-xs font-semibold transition-colors"
          style={{
            background: solo ? '#2563eb' : '#2a2a2a',
            color: solo ? '#fff' : '#9ca3af',
          }}
        >
          S
        </button>

        <input
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={volume}
          onChange={(e) => onVolumeChange(parseFloat(e.target.value))}
          title={`Volume: ${Math.round(volume * 100)}%`}
          className="w-20 accent-[#3b82f6] cursor-pointer"
        />
      </div>
    </div>
  )
}

