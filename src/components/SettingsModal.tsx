import { AppSettings, AudioFormat, MODEL_OPTIONS, Mp3Bitrate, StemModel, SystemHealth, WavDepth } from '../types'

interface SettingsModalProps {
  settings: AppSettings
  health: SystemHealth | null
  ossRoot: string
  onSave: (next: AppSettings) => void
  onClose: () => void
}

export default function SettingsModal({
  settings,
  health,
  ossRoot,
  onSave,
  onClose,
}: SettingsModalProps) {
  function update(patch: Partial<AppSettings>) {
    onSave({ ...settings, ...patch })
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      style={{ background: 'rgba(0, 0, 0, 0.72)' }}
      onClick={onClose}
    >
      <div
        className="w-[460px] rounded-lg p-5 flex flex-col gap-5"
        style={{ background: '#1a1a1a', border: '1px solid #2a2a2a' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold" style={{ color: '#f0f0f0' }}>
            Settings
          </h3>
          <button
            onClick={onClose}
            className="text-xs px-1.5 py-0.5 rounded"
            style={{ color: '#6b6b6b' }}
          >
            ✕
          </button>
        </div>

        {/* Default Model */}
        <div className="flex flex-col gap-2">
          <label className="text-xs font-medium" style={{ color: '#d1d5db' }}>
            Default Separation Model
          </label>
          <select
            value={settings.defaultModel}
            onChange={(e) => update({ defaultModel: e.target.value as StemModel })}
            className="px-3 py-2 rounded text-xs outline-none"
            style={{
              background: '#0f0f0f',
              color: '#f0f0f0',
              border: '1px solid #2a2a2a',
            }}
          >
            {MODEL_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label} — {opt.desc}
              </option>
            ))}
          </select>
        </div>

        {/* Stem Output Format */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="text-xs font-medium" style={{ color: '#d1d5db' }}>
                Stem Output Format
              </div>
              <div className="text-[11px] mt-0.5" style={{ color: '#6b6b6b' }}>
                {settings.audioFormat === 'mp3'
                  ? 'Smaller files, fast to save'
                  : 'Lossless uncompressed audio'}
              </div>
            </div>
            <div className="flex rounded overflow-hidden" style={{ border: '1px solid #2a2a2a' }}>
              {(['wav', 'mp3'] as AudioFormat[]).map((fmt) => {
                const active = (settings.audioFormat ?? 'wav') === fmt
                return (
                  <button
                    key={fmt}
                    onClick={() => update({ audioFormat: fmt })}
                    className="px-3 py-1 text-xs font-medium uppercase transition-colors"
                    style={{
                      background: active ? '#3b82f6' : '#0f0f0f',
                      color: active ? '#fff' : '#9ca3af',
                    }}
                  >
                    {fmt}
                  </button>
                )
              })}
            </div>
          </div>

          {(settings.audioFormat ?? 'wav') === 'wav' ? (
            <div className="flex items-center justify-between gap-4 pt-1">
              <span className="text-[11px]" style={{ color: '#9ca3af' }}>
                WAV Bit Depth
              </span>
              <div className="flex rounded overflow-hidden" style={{ border: '1px solid #2a2a2a' }}>
                {([16, 24, 32] as WavDepth[]).map((depth) => {
                  const active = (settings.wavDepth ?? 24) === depth
                  return (
                    <button
                      key={depth}
                      onClick={() => update({ wavDepth: depth })}
                      className="px-2.5 py-1 text-[11px] font-medium transition-colors"
                      style={{
                        background: active ? '#3b82f6' : '#0f0f0f',
                        color: active ? '#fff' : '#9ca3af',
                      }}
                    >
                      {depth === 32 ? '32-bit float' : `${depth}-bit`}
                    </button>
                  )
                })}
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-4 pt-1">
              <span className="text-[11px]" style={{ color: '#9ca3af' }}>
                MP3 Bitrate
              </span>
              <div className="flex rounded overflow-hidden" style={{ border: '1px solid #2a2a2a' }}>
                {([192, 256, 320] as Mp3Bitrate[]).map((br) => {
                  const active = (settings.mp3Bitrate ?? 320) === br
                  return (
                    <button
                      key={br}
                      onClick={() => update({ mp3Bitrate: br })}
                      className="px-2.5 py-1 text-[11px] font-medium transition-colors"
                      style={{
                        background: active ? '#3b82f6' : '#0f0f0f',
                        color: active ? '#fff' : '#9ca3af',
                      }}
                    >
                      {br} kbps
                    </button>
                  )
                })}
              </div>
            </div>
          )}
        </div>

        {/* Hardware / GPU Preference */}
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="text-xs font-medium" style={{ color: '#d1d5db' }}>
              Use CUDA GPU acceleration
            </div>
            <div className="text-[11px] mt-0.5" style={{ color: '#6b6b6b' }}>
              {!health
                ? 'Checking hardware…'
                : health.cuda_available
                ? `Detected: ${health.device_name}`
                : 'No CUDA GPU detected (will use CPU)'}
            </div>
          </div>
          <button
            onClick={() => update({ preferGpu: !settings.preferGpu })}
            className="px-3 py-1 rounded text-xs font-medium transition-colors"
            style={{
              background: settings.preferGpu ? '#3b82f6' : '#2a2a2a',
              color: settings.preferGpu ? '#fff' : '#9ca3af',
            }}
          >
            {settings.preferGpu ? 'GPU' : 'CPU'}
          </button>
        </div>

        {/* Theme */}
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="text-xs font-medium" style={{ color: '#d1d5db' }}>
              Theme
            </div>
            <div className="text-[11px] mt-0.5" style={{ color: '#6b6b6b' }}>
              Dark minimal (only theme in v1)
            </div>
          </div>
          <span
            className="px-3 py-1 rounded text-xs"
            style={{ background: '#0f0f0f', color: '#6b6b6b', border: '1px solid #2a2a2a' }}
          >
            Dark
          </span>
        </div>

        {/* Storage & About */}
        <div
          className="pt-3 flex flex-col gap-1.5 text-[11px]"
          style={{ borderTop: '1px solid #2a2a2a', color: '#6b6b6b' }}
        >
          <div className="flex justify-between gap-2">
            <span>Projects folder</span>
            <span className="truncate max-w-[280px]" style={{ color: '#9ca3af' }}>
              {ossRoot || '~/Documents/OSS'}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span>OSS — Osiris Stem Separation</span>
            <span style={{ color: '#9ca3af' }}>v0.2.0 · MIT</span>
          </div>
          <div className="flex justify-between gap-2">
            <span>Credits</span>
            <a
              href="https://ussi.dev"
              target="_blank"
              rel="noreferrer"
              className="hover:underline"
              style={{ color: '#3b82f6' }}
            >
              ussi.dev
            </a>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded text-xs font-medium"
            style={{ background: '#3b82f6', color: '#fff' }}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  )
}

