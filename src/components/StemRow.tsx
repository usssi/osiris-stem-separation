import { useEffect, useRef, useState } from 'react'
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

  const stemColor = STEM_COLORS[stem.name] ?? '#3b82f6'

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
        border: solo ? '1px solid #2563eb' : '1px solid #2a2a2a',
        opacity: effectivelyMuted && !solo ? 0.65 : 1,
      }}
    >
      {/* Stem label */}
      <div className="flex items-center gap-2.5 w-28 shrink-0">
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

