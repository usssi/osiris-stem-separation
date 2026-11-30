export type ProjectStatus = 'pending' | 'processing' | 'ready' | 'error'
export type StemModel = 'htdemucs_ft' | 'htdemucs_6s' | 'htdemucs'
export type AudioFormat = 'wav' | 'mp3'
export type WavDepth = 16 | 24 | 32
export type Mp3Bitrate = 192 | 256 | 320
export type StemName =
  | 'drums'
  | 'bass'
  | 'other'
  | 'vocals'
  | 'guitar'
  | 'piano'
  | 'instrumental'

export interface Stem {
  id: string
  projectId: string
  name: StemName
  filePath: string
}

export interface Project {
  id: string
  title: string
  artist: string
  status: ProjectStatus
  model: StemModel
  bpm: number | null
  key: string | null
  sourcePath: string
  folderPath: string
  progress: number
  errorMsg: string | null
  createdAt: string
  updatedAt: string
  stems?: Stem[]
}

export interface AppSettings {
  defaultModel: StemModel
  preferGpu: boolean
  audioFormat: AudioFormat
  wavDepth: WavDepth
  mp3Bitrate: Mp3Bitrate
  theme: 'dark'
  sidebarWidth: number
}

export interface SystemHealth {
  status: string
  cuda_available: boolean
  device_name: string | null
}

export const STEM_COLORS: Record<StemName, string> = {
  drums: '#ef4444',
  bass: '#f59e0b',
  other: '#22c55e',
  vocals: '#3b82f6',
  guitar: '#a855f7',
  piano: '#ec4899',
  instrumental: '#14b8a6',
}

export const MODEL_LABELS: Record<StemModel, string> = {
  htdemucs_ft: '4 Stems (htdemucs_ft)',
  htdemucs_6s: '6 Stems (htdemucs_6s)',
  htdemucs: '2 Stems (htdemucs)',
}

export const MODEL_OPTIONS: { value: StemModel; label: string; desc: string }[] = [
  { value: 'htdemucs_ft', label: '4 Stems (htdemucs_ft)', desc: 'Drums, Bass, Other, Vocals · Highest quality' },
  { value: 'htdemucs_6s', label: '6 Stems (htdemucs_6s)', desc: 'Adds Guitar + Piano' },
  { value: 'htdemucs', label: '2 Stems (htdemucs)', desc: 'Vocals / Instrumental · Fast' },
]
