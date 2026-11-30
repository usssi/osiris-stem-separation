import { AudioFormat, Mp3Bitrate, StemModel, StemName, SystemHealth, WavDepth } from '../types'

const BASE_HTTP = 'http://127.0.0.1:8765'
const BASE_WS = 'ws://127.0.0.1:8765'

export async function fetchHealth(): Promise<SystemHealth | null> {
  try {
    const res = await fetch(`${BASE_HTTP}/health`)
    if (!res.ok) return null
    return (await res.json()) as SystemHealth
  } catch {
    return null
  }
}

export interface SeparatePayload {
  project_id: string
  source_path: string
  output_folder: string
  model: StemModel
  prefer_gpu: boolean
  audio_format: AudioFormat
  wav_depth: WavDepth
  mp3_bitrate: Mp3Bitrate
  title: string
  artist: string
}

export async function startSeparationJob(payload: SeparatePayload): Promise<string> {
  const res = await fetch(`${BASE_HTTP}/separate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  if (!res.ok) {
    const detail = await res.text()
    throw new Error(detail || `HTTP ${res.status}`)
  }
  const data = (await res.json()) as { job_id: string }
  return data.job_id
}

export type JobEvent =
  | { type: 'queued' }
  | { type: 'progress'; value: number }
  | { type: 'complete'; stems: { name: StemName; filePath: string }[]; bpm: number | null; key: string | null }
  | { type: 'error'; message: string }
  | { type: 'ping' }

export function subscribeJobProgress(
  jobId: string,
  onEvent: (event: JobEvent) => void
): () => void {
  const ws = new WebSocket(`${BASE_WS}/ws/progress/${jobId}`)

  ws.onmessage = (ev) => {
    try {
      const msg = JSON.parse(ev.data) as JobEvent
      if (msg.type !== 'ping') {
        onEvent(msg)
      }
    } catch {
      // ignore malformed messages
    }
  }

  ws.onerror = () => {
    onEvent({ type: 'error', message: 'Lost connection to separation worker' })
  }

  return () => {
    if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
      ws.close()
    }
  }
}

