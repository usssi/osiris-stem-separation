/**
 * Synchronized multi-stem Web Audio API playback engine.
 * All stems share a single AudioContext and start/stop at the exact same sample time.
 */

export interface StemTrackState {
  id: string
  name: string
  url: string
  volume: number // 0..1
  muted: boolean
  solo: boolean
}

export class StemEngine {
  private ctx: AudioContext | null = null
  private masterGain: GainNode | null = null
  private buffers = new Map<string, AudioBuffer>()
  private sources = new Map<string, AudioBufferSourceNode>()
  private gains = new Map<string, GainNode>()
  private tracks = new Map<string, StemTrackState>()

  private _isPlaying = false
  private _duration = 0
  private _masterVolume = 1
  private _offset = 0 // playback position in seconds when paused/stopped
  private _startTime = 0 // ctx.currentTime when playback started
  private _rafId: number | null = null

  private onTimeUpdate?: (time: number) => void
  private onEnded?: () => void

  constructor(callbacks?: { onTimeUpdate?: (time: number) => void; onEnded?: () => void }) {
    this.onTimeUpdate = callbacks?.onTimeUpdate
    this.onEnded = callbacks?.onEnded
  }

  get isPlaying(): boolean {
    return this._isPlaying
  }

  get duration(): number {
    return this._duration
  }

  get currentTime(): number {
    if (!this._isPlaying || !this.ctx) return this._offset
    const elapsed = this.ctx.currentTime - this._startTime
    return Math.min(this._offset + elapsed, this._duration)
  }

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      this.ctx = new AudioContext()
      this.masterGain = this.ctx.createGain()
      this.masterGain.gain.value = this._masterVolume
      this.masterGain.connect(this.ctx.destination)
    }
    return this.ctx
  }

  async loadStems(tracks: StemTrackState[]): Promise<number> {
    this.stop()
    this.buffers.clear()
    this.tracks.clear()
    this.gains.clear()
    this._duration = 0
    this._offset = 0

    const ctx = this.ensureContext()

    await Promise.all(
      tracks.map(async (track) => {
        this.tracks.set(track.id, { ...track })
        const res = await fetch(track.url)
        if (!res.ok) throw new Error(`Failed to load ${track.name}: HTTP ${res.status}`)
        const arrayBuf = await res.arrayBuffer()
        const audioBuf = await ctx.decodeAudioData(arrayBuf)
        this.buffers.set(track.id, audioBuf)
        if (audioBuf.duration > this._duration) {
          this._duration = audioBuf.duration
        }
      })
    )

    return this._duration
  }

  private computeEffectiveGain(track: StemTrackState): number {
    const anySolo = Array.from(this.tracks.values()).some((t) => t.solo)
    if (track.muted) return 0
    if (anySolo && !track.solo) return 0
    return track.volume
  }

  private applyAllGains() {
    for (const [id, track] of this.tracks) {
      const gainNode = this.gains.get(id)
      if (gainNode && this.ctx) {
        gainNode.gain.setTargetAtTime(this.computeEffectiveGain(track), this.ctx.currentTime, 0.01)
      }
    }
  }

  updateTrack(id: string, patch: Partial<Pick<StemTrackState, 'volume' | 'muted' | 'solo'>>) {
    const existing = this.tracks.get(id)
    if (!existing) return
    this.tracks.set(id, { ...existing, ...patch })
    this.applyAllGains()
  }

  setMasterVolume(vol: number) {
    this._masterVolume = Math.max(0, Math.min(1, vol))
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this._masterVolume, this.ctx.currentTime, 0.01)
    }
  }

  async play() {
    if (this._isPlaying || this.buffers.size === 0) return
    const ctx = this.ensureContext()
    if (ctx.state === 'suspended') {
      await ctx.resume()
    }

    if (this._offset >= this._duration) {
      this._offset = 0
    }

    this.stopSources()
    const when = ctx.currentTime + 0.02
    this._startTime = when

    for (const [id, buffer] of this.buffers) {
      const track = this.tracks.get(id)
      if (!track || !this.masterGain) continue

      const source = ctx.createBufferSource()
      source.buffer = buffer

      const gain = ctx.createGain()
      gain.gain.value = this.computeEffectiveGain(track)

      source.connect(gain)
      gain.connect(this.masterGain)

      source.start(when, this._offset)
      this.sources.set(id, source)
      this.gains.set(id, gain)
    }

    this._isPlaying = true
    this.startTick()
  }

  pause() {
    if (!this._isPlaying) return
    this._offset = this.currentTime
    this.stopSources()
    this._isPlaying = false
    this.stopTick()
    this.onTimeUpdate?.(this._offset)
  }

  stop() {
    this.stopSources()
    this._isPlaying = false
    this._offset = 0
    this.stopTick()
    this.onTimeUpdate?.(0)
  }

  seek(timeSec: number) {
    const clamped = Math.max(0, Math.min(this._duration, timeSec))
    const wasPlaying = this._isPlaying
    if (wasPlaying) {
      this.stopSources()
      this._isPlaying = false
      this.stopTick()
    }
    this._offset = clamped
    this.onTimeUpdate?.(clamped)
    if (wasPlaying) {
      void this.play()
    }
  }

  private stopSources() {
    for (const source of this.sources.values()) {
      try {
        source.stop()
        source.disconnect()
      } catch {
        // already stopped
      }
    }
    this.sources.clear()
  }

  private startTick() {
    this.stopTick()
    const tick = () => {
      if (!this._isPlaying) return
      const t = this.currentTime
      this.onTimeUpdate?.(t)
      if (t >= this._duration && this._duration > 0) {
        this.stop()
        this.onEnded?.()
        return
      }
      this._rafId = requestAnimationFrame(tick)
    }
    this._rafId = requestAnimationFrame(tick)
  }

  private stopTick() {
    if (this._rafId !== null) {
      cancelAnimationFrame(this._rafId)
      this._rafId = null
    }
  }

  dispose() {
    this.stop()
    this.buffers.clear()
    this.tracks.clear()
    this.gains.clear()
    if (this.ctx) {
      void this.ctx.close()
      this.ctx = null
      this.masterGain = null
    }
  }
}

export function toMediaUrl(filePath: string): string {
  return `oss-media://local/?path=${encodeURIComponent(filePath)}`
}

