import { useState } from 'react'
import { MODEL_OPTIONS, StemModel } from '../types'

interface FileEntry {
  path: string
  name: string
  model: StemModel
}

interface BatchImportModalProps {
  files: string[]
  defaultModel: StemModel
  onConfirm: (entries: { path: string; model: StemModel }[]) => void
  onCancel: () => void
}

export default function BatchImportModal({
  files,
  defaultModel,
  onConfirm,
  onCancel,
}: BatchImportModalProps) {
  const [mode, setMode] = useState<'same' | 'individual'>('same')
  const [globalModel, setGlobalModel] = useState<StemModel>(defaultModel)
  const [perFile, setPerFile] = useState<FileEntry[]>(() =>
    files.map((f) => ({
      path: f,
      name: f.split(/[\\/]/).pop() ?? f,
      model: defaultModel,
    }))
  )

  function setFileModel(idx: number, model: StemModel) {
    setPerFile((prev) => prev.map((e, i) => (i === idx ? { ...e, model } : e)))
  }

  function handleConfirm() {
    if (mode === 'same') {
      onConfirm(perFile.map((e) => ({ path: e.path, model: globalModel })))
    } else {
      onConfirm(perFile.map((e) => ({ path: e.path, model: e.model })))
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      style={{ background: 'rgba(0,0,0,0.75)' }}
      onClick={onCancel}
    >
      <div
        className="w-[520px] max-h-[80vh] rounded-lg flex flex-col"
        style={{ background: '#1a1a1a', border: '1px solid #2a2a2a' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 pt-5 pb-3">
          <div>
            <h3 className="text-sm font-semibold" style={{ color: '#f0f0f0' }}>
              Import {files.length} Songs
            </h3>
            <p className="text-xs mt-0.5" style={{ color: '#6b6b6b' }}>
              Choose how to separate each file
            </p>
          </div>
          <button onClick={onCancel} className="text-xs px-1.5 py-0.5 rounded" style={{ color: '#6b6b6b' }}>
            ✕
          </button>
        </div>

        {/* Mode toggle */}
        <div className="px-5 pb-3 flex gap-2">
          {(['same', 'individual'] as const).map((m) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              className="px-3 py-1.5 rounded text-xs font-medium transition-colors"
              style={{
                background: mode === m ? '#3b82f6' : '#2a2a2a',
                color: mode === m ? '#fff' : '#9ca3af',
                border: '1px solid',
                borderColor: mode === m ? '#3b82f6' : '#2a2a2a',
              }}
            >
              {m === 'same' ? 'Same model for all' : 'Choose per song'}
            </button>
          ))}
        </div>

        {/* Global model picker */}
        {mode === 'same' && (
          <div className="px-5 pb-4 flex flex-col gap-1.5">
            {MODEL_OPTIONS.map((opt) => {
              const active = globalModel === opt.value
              return (
                <button
                  key={opt.value}
                  onClick={() => setGlobalModel(opt.value)}
                  className="text-left px-3.5 py-2 rounded-lg transition-colors"
                  style={{
                    background: '#0f0f0f',
                    border: active ? '1px solid #3b82f6' : '1px solid #2a2a2a',
                  }}
                >
                  <div className="text-xs font-medium" style={{ color: '#f0f0f0' }}>
                    {opt.label}
                  </div>
                  <div className="text-[11px] mt-0.5" style={{ color: '#6b6b6b' }}>
                    {opt.desc}
                  </div>
                </button>
              )
            })}
          </div>
        )}

        {/* Per-file list */}
        {mode === 'individual' && (
          <div className="px-5 pb-4 overflow-y-auto flex flex-col gap-3">
            {perFile.map((entry, idx) => (
              <div key={idx} className="flex flex-col gap-1.5">
                <p className="text-xs font-medium truncate" style={{ color: '#c0c0c0' }}>
                  {entry.name}
                </p>
                <div className="flex gap-1.5 flex-wrap">
                  {MODEL_OPTIONS.map((opt) => {
                    const active = entry.model === opt.value
                    return (
                      <button
                        key={opt.value}
                        onClick={() => setFileModel(idx, opt.value)}
                        className="px-2.5 py-1 rounded text-[11px] font-medium transition-colors"
                        style={{
                          background: active ? '#3b82f6' : '#2a2a2a',
                          color: active ? '#fff' : '#9ca3af',
                          border: '1px solid',
                          borderColor: active ? '#3b82f6' : '#2a2a2a',
                        }}
                      >
                        {opt.label}
                      </button>
                    )
                  })}
                </div>
                {idx < perFile.length - 1 && (
                  <div style={{ borderBottom: '1px solid #2a2a2a', marginTop: 2 }} />
                )}
              </div>
            ))}
          </div>
        )}

        {/* Footer */}
        <div
          className="flex items-center justify-end gap-2 px-5 py-3"
          style={{ borderTop: '1px solid #2a2a2a' }}
        >
          <button
            onClick={onCancel}
            className="px-3 py-1.5 rounded text-xs"
            style={{ color: '#9ca3af' }}
          >
            Cancel
          </button>
          <button
            onClick={handleConfirm}
            className="px-4 py-1.5 rounded text-xs font-medium"
            style={{ background: '#3b82f6', color: '#fff' }}
          >
            Import & Queue {files.length} Song{files.length > 1 ? 's' : ''}
          </button>
        </div>
      </div>
    </div>
  )
}

