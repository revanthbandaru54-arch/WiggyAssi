import React, { useState } from 'react'
import { X } from 'lucide-react'
import { WebProviderConfig, WebProviderMode } from '../utils/aiClient'

interface ProviderModalProps {
  open: boolean
  config: WebProviderConfig
  onClose: () => void
  onSave: (next: WebProviderConfig) => void
}

export const ProviderModal: React.FC<ProviderModalProps> = ({
  open,
  config,
  onClose,
  onSave
}) => {
  const [draft, setDraft] = useState<WebProviderConfig>(config)

  if (!open) return null

  const modes: Array<{ id: WebProviderMode; label: string; desc: string }> = [
    {
      id: 'demo',
      label: 'Interactive Demo',
      desc: 'Instant simulated responses with zero API key needed.'
    },
    {
      id: 'gemini',
      label: 'Google Gemini (BYOK)',
      desc: 'Calls generativelanguage.googleapis.com directly from your browser.'
    },
    {
      id: 'ollama',
      label: 'Local Ollama',
      desc: 'Connects to localhost:11434 for offline inference.'
    }
  ]

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 px-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-white/10 bg-[#121215] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold text-zinc-100">AI Provider Settings</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-1 text-xs text-zinc-400">
          Credentials stay strictly in your browser&apos;s localStorage.
        </p>

        <div className="mt-4 space-y-2">
          {modes.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setDraft((prev) => ({ ...prev, mode: m.id }))}
              className={`w-full rounded-xl border p-3 text-left transition ${
                draft.mode === m.id
                  ? 'border-[#6366F1]/50 bg-[#6366F1]/10'
                  : 'border-white/[0.08] bg-[#0A0A0B] hover:border-white/15'
              }`}
            >
              <div className="text-xs font-semibold text-zinc-100">{m.label}</div>
              <div className="mt-0.5 text-[11px] text-zinc-400">{m.desc}</div>
            </button>
          ))}
        </div>

        {draft.mode === 'gemini' && (
          <div className="mt-4 space-y-3">
            <div>
              <label className="mb-1 block text-xs text-zinc-400">Gemini API Key</label>
              <input
                type="password"
                value={draft.geminiApiKey}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, geminiApiKey: e.target.value }))
                }
                placeholder="AIza..."
                className="w-full rounded-lg border border-white/10 bg-[#0A0A0B] px-3 py-2 text-xs text-zinc-100 outline-none focus:border-[#6366F1]/60"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-zinc-400">Model ID</label>
              <input
                type="text"
                value={draft.geminiModel}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, geminiModel: e.target.value }))
                }
                className="w-full rounded-lg border border-white/10 bg-[#0A0A0B] px-3 py-2 font-mono text-xs text-zinc-100 outline-none focus:border-[#6366F1]/60"
              />
            </div>
          </div>
        )}

        {draft.mode === 'ollama' && (
          <div className="mt-4 space-y-3">
            <div>
              <label className="mb-1 block text-xs text-zinc-400">Ollama Base URL</label>
              <input
                type="text"
                value={draft.ollamaUrl}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, ollamaUrl: e.target.value }))
                }
                className="w-full rounded-lg border border-white/10 bg-[#0A0A0B] px-3 py-2 font-mono text-xs text-zinc-100 outline-none focus:border-[#6366F1]/60"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-zinc-400">Model Name</label>
              <input
                type="text"
                value={draft.ollamaModel}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, ollamaModel: e.target.value }))
                }
                className="w-full rounded-lg border border-white/10 bg-[#0A0A0B] px-3 py-2 font-mono text-xs text-zinc-100 outline-none focus:border-[#6366F1]/60"
              />
            </div>
          </div>
        )}

        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-white/10 px-4 py-2 text-xs text-zinc-300 hover:bg-white/[0.04]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onSave(draft)
              onClose()
            }}
            className="rounded-lg bg-[#6366F1] px-4 py-2 text-xs font-medium text-white hover:bg-[#818CF8]"
          >
            Save Provider
          </button>
        </div>
      </div>
    </div>
  )
}
