import React, { useEffect, useState } from 'react'
import {
  CheckCircle2,
  Cpu,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Loader2,
  RefreshCw,
  RotateCcw,
  Save,
  ShieldCheck,
  Sparkles,
  XCircle
} from 'lucide-react'
import {
  ConfigUpdatePatch,
  DEFAULT_SYSTEM_PROMPT,
  GEMINI_PRESET_MODELS,
  ProviderTestResult,
  ProviderType,
  PublicConfig
} from '@shared/types'

interface SettingsViewProps {
  config: PublicConfig
  onSaved: (config: PublicConfig) => void
}

export const SettingsView: React.FC<SettingsViewProps> = ({ config, onSaved }) => {
  const [activeProvider, setActiveProvider] = useState<ProviderType>(config.activeProvider)
  const [systemPrompt, setSystemPrompt] = useState(config.systemPrompt)

  // Gemini form state (raw key only sent when user edits it)
  const [geminiApiKey, setGeminiApiKey] = useState('')
  const [geminiKeyDirty, setGeminiKeyDirty] = useState(false)
  const [showGeminiKey, setShowGeminiKey] = useState(false)
  const [geminiModel, setGeminiModel] = useState(config.gemini.model)
  const [geminiCustomModel, setGeminiCustomModel] = useState(config.gemini.customModel)
  const [geminiModels, setGeminiModels] = useState<string[]>(config.gemini.availableModels)

  // Ollama form state
  const [ollamaUrl, setOllamaUrl] = useState(config.ollama.baseUrl)
  const [ollamaModel, setOllamaModel] = useState(config.ollama.model)
  const [ollamaModels, setOllamaModels] = useState<string[]>(config.ollama.availableModels)

  // Custom OpenAI-compatible form state
  const [customUrl, setCustomUrl] = useState(config.custom.baseUrl)
  const [customApiKey, setCustomApiKey] = useState('')
  const [customKeyDirty, setCustomKeyDirty] = useState(false)
  const [showCustomKey, setShowCustomKey] = useState(false)
  const [customModel, setCustomModel] = useState(config.custom.model)
  const [customModels, setCustomModels] = useState<string[]>(config.custom.availableModels)

  const [saving, setSaving] = useState(false)
  const [savedNotice, setSavedNotice] = useState<string | null>(null)
  const [testing, setTesting] = useState(false)
  const [testResult, setTestResult] = useState<ProviderTestResult | null>(null)
  const [refreshingProvider, setRefreshingProvider] = useState<ProviderType | null>(null)
  const [modelNotice, setModelNotice] = useState<string | null>(null)

  useEffect(() => {
    setActiveProvider(config.activeProvider)
    setSystemPrompt(config.systemPrompt)
    setGeminiModel(config.gemini.model)
    setGeminiCustomModel(config.gemini.customModel)
    setGeminiModels(config.gemini.availableModels)
    setOllamaUrl(config.ollama.baseUrl)
    setOllamaModel(config.ollama.model)
    setOllamaModels(config.ollama.availableModels)
    setCustomUrl(config.custom.baseUrl)
    setCustomModel(config.custom.model)
    setCustomModels(config.custom.availableModels)
  }, [config])

  const buildPatch = (overrideProvider?: ProviderType): ConfigUpdatePatch => {
    const patch: ConfigUpdatePatch = {
      activeProvider: overrideProvider ?? activeProvider,
      systemPrompt,
      gemini: {
        model: geminiModel,
        customModel: geminiCustomModel,
        availableModels: geminiModels
      },
      ollama: {
        baseUrl: ollamaUrl,
        model: ollamaModel,
        availableModels: ollamaModels
      },
      custom: {
        baseUrl: customUrl,
        model: customModel,
        availableModels: customModels
      }
    }
    if (geminiKeyDirty) {
      patch.gemini!.apiKey = geminiApiKey
    }
    if (customKeyDirty) {
      patch.custom!.apiKey = customApiKey
    }
    return patch
  }

  const handleProviderSelect = async (provider: ProviderType): Promise<void> => {
    setActiveProvider(provider)
    setTestResult(null)
    const res = await window.jarvisAPI.config.update({ activeProvider: provider })
    onSaved(res.config)
  }

  const handleSave = async (): Promise<void> => {
    setSaving(true)
    setSavedNotice(null)
    try {
      const res = await window.jarvisAPI.config.update(buildPatch())
      setGeminiKeyDirty(false)
      setGeminiApiKey('')
      setCustomKeyDirty(false)
      setCustomApiKey('')
      onSaved(res.config)
      setSavedNotice('Configuration saved securely on disk.')
      setTimeout(() => setSavedNotice(null), 2600)
    } finally {
      setSaving(false)
    }
  }

  const handleTestConnection = async (): Promise<void> => {
    setTesting(true)
    setTestResult(null)
    try {
      const res = await window.jarvisAPI.config.testConnection(buildPatch())
      setTestResult(res)
    } finally {
      setTesting(false)
    }
  }

  const handleRefreshModels = async (provider: ProviderType): Promise<void> => {
    setRefreshingProvider(provider)
    setModelNotice(null)
    try {
      const res = await window.jarvisAPI.config.listModels(provider, buildPatch(provider))
      if (!res.ok) {
        setModelNotice(res.error || 'Could not refresh model list.')
        return
      }
      if (provider === 'gemini') {
        setGeminiModels(res.models)
        setModelNotice(`Loaded ${res.models.length} Gemini models.`)
      } else if (provider === 'ollama') {
        setOllamaModels(res.models)
        if (res.models.length > 0 && !res.models.includes(ollamaModel)) {
          setOllamaModel(res.models[0])
        }
        setModelNotice(
          res.models.length > 0
            ? `Found ${res.models.length} local Ollama model(s).`
            : 'Ollama is running, but no models are pulled yet.'
        )
      } else {
        setCustomModels(res.models)
        if (res.models.length > 0 && !customModel.trim()) {
          setCustomModel(res.models[0])
        }
        setModelNotice(`Loaded ${res.models.length} endpoint models.`)
      }
    } finally {
      setRefreshingProvider(null)
    }
  }

  const mergedGeminiOptions = Array.from(
    new Set([...GEMINI_PRESET_MODELS.map((m) => m.id), ...geminiModels])
  )

  return (
    <div className="adrenalin-canvas h-full overflow-y-auto p-5">
      <div className="mx-auto max-w-4xl space-y-6">
        {/* Header & Security Badge */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-100">
              Providers &amp; API Keys
            </h2>
            <p className="text-xs text-slate-400">
              Switch the active brain powering both the Dashboard and Top-Right Widget immediately.
            </p>
          </div>
          <div
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] ${
              config.encryptionAvailable
                ? 'border-emerald-400/30 bg-emerald-500/10 text-emerald-300'
                : 'border-amber-400/30 bg-amber-500/10 text-amber-200'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>
              {config.encryptionAvailable
                ? 'Keys encrypted via Windows DPAPI (safeStorage)'
                : 'Local userData JSON storage'}
            </span>
          </div>
        </div>

        {/* Active Default Provider Selector */}
        <div className="grid grid-cols-3 gap-3">
          {(
            [
              {
                id: 'gemini',
                title: 'Google Gemini',
                desc: 'Cloud reasoning & native voice',
                icon: <Sparkles className="h-4 w-4 text-[#E11D48]" />
              },
              {
                id: 'ollama',
                title: 'Local Ollama',
                desc: '100% private local models',
                icon: <Cpu className="h-4 w-4 text-[#E11D48]" />
              },
              {
                id: 'custom',
                title: 'Custom / OpenAI',
                desc: 'LM Studio, Groq, vLLM, OmniRoute',
                icon: <Globe className="h-4 w-4 text-[#E11D48]" />
              }
            ] as const
          ).map((card) => {
            const selected = activeProvider === card.id
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => void handleProviderSelect(card.id)}
                className={`rounded-[4px] border p-4 text-left transition ${
                  selected
                    ? 'border-[#E11D48] bg-[#E11D48]/10 shadow-[0_0_24px_rgba(56,189,248,0.12)]'
                    : 'border-[var(--app-border)] bg-[var(--app-surface)] hover:border-[#E11D48]/40'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="rounded-lg bg-[#E11D48]/10 p-1.5">{card.icon}</div>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider ${
                      selected
                        ? 'bg-[#E11D48]/18 text-[#FB7185]'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {selected ? 'Active' : 'Select'}
                  </span>
                </div>
                <div className="mt-3 text-sm font-semibold text-slate-100">{card.title}</div>
                <div className="mt-0.5 text-xs text-slate-400">{card.desc}</div>
              </button>
            )
          })}
        </div>

        {/* Google Gemini Card */}
        <section className="adrenalin-card rounded-[6px] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-[#E11D48]" />
              <h3 className="text-sm font-semibold text-slate-100">Google Gemini</h3>
            </div>
            <button
              type="button"
              onClick={() => void handleRefreshModels('gemini')}
              disabled={refreshingProvider === 'gemini'}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[#E11D48]/10 px-3 py-1 text-xs text-[#FECDD3] transition hover:bg-[#E11D48]/18 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshingProvider === 'gemini' ? 'animate-spin' : ''}`}
              />
              <span>Refresh Models</span>
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1.5 flex items-center justify-between text-xs text-slate-400">
                <span>Gemini API Key</span>
                {config.gemini.hasApiKey && !geminiKeyDirty && (
                  <span className="font-mono text-[11px] text-emerald-400">
                    Saved: {config.gemini.apiKeyPreview}
                  </span>
                )}
              </label>
              <div className="flex items-center rounded-[4px] border border-[var(--app-border)] bg-[var(--app-surface-subtle)] px-3 py-2 focus-within:border-[#E11D48]/65">
                <input
                  type={showGeminiKey ? 'text' : 'password'}
                  value={geminiApiKey}
                  onChange={(e) => {
                    setGeminiApiKey(e.target.value)
                    setGeminiKeyDirty(true)
                  }}
                  placeholder={
                    config.gemini.hasApiKey
                      ? 'Saved securely (enter new key to replace)'
                      : 'AIzaSy...'
                  }
                  className="w-full bg-transparent font-mono text-xs text-slate-100 placeholder-slate-500 outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowGeminiKey((v) => !v)}
                  className="ml-2 text-slate-400 hover:text-[#FB7185]"
                >
                  {showGeminiKey ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs text-slate-400">Model Preset</label>
              <select
                value={geminiModel}
                onChange={(e) => setGeminiModel(e.target.value)}
                className="w-full rounded-[4px] border border-[var(--app-border)] bg-[var(--app-surface-subtle)] px-3 py-2 text-xs text-slate-100 outline-none focus:border-[#E11D48]/65"
              >
                {mergedGeminiOptions.map((id) => {
                  const preset = GEMINI_PRESET_MODELS.find((p) => p.id === id)
                  return (
                    <option key={id} value={id}>
                      {preset ? preset.label : id}
                    </option>
                  )
                })}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs text-slate-400">
              Custom Gemini Model ID Override (optional)
            </label>
            <input
              type="text"
              value={geminiCustomModel}
              onChange={(e) => setGeminiCustomModel(e.target.value)}
              placeholder="Leave blank to use selected preset above (e.g. gemini-2.5-flash)"
              className="w-full rounded-[4px] border border-[var(--app-border)] bg-[var(--app-surface-subtle)] px-3 py-2 font-mono text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-[#E11D48]/65"
            />
          </div>
        </section>

        {/* Local Ollama Card */}
        <section className="adrenalin-card rounded-[6px] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Cpu className="h-4 w-4 text-[#E11D48]" />
              <h3 className="text-sm font-semibold text-slate-100">Local Ollama</h3>
            </div>
            <button
              type="button"
              onClick={() => void handleRefreshModels('ollama')}
              disabled={refreshingProvider === 'ollama'}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[#E11D48]/10 px-3 py-1 text-xs text-[#FECDD3] transition hover:bg-[#E11D48]/18 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshingProvider === 'ollama' ? 'animate-spin' : ''}`}
              />
              <span>Refresh Local Models</span>
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs text-slate-400">Ollama Base URL</label>
              <input
                type="text"
                value={ollamaUrl}
                onChange={(e) => setOllamaUrl(e.target.value)}
                placeholder="http://localhost:11434"
                className="w-full rounded-[4px] border border-[var(--app-border)] bg-[var(--app-surface-subtle)] px-3 py-2 font-mono text-xs text-slate-100 outline-none focus:border-[#E11D48]/65"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs text-slate-400">Installed Model</label>
              {ollamaModels.length > 0 ? (
                <select
                  value={ollamaModel}
                  onChange={(e) => setOllamaModel(e.target.value)}
                  className="w-full rounded-[4px] border border-[var(--app-border)] bg-[var(--app-surface-subtle)] px-3 py-2 font-mono text-xs text-slate-100 outline-none focus:border-[#E11D48]/65"
                >
                  {Array.from(new Set([ollamaModel, ...ollamaModels].filter(Boolean))).map(
                    (m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    )
                  )}
                </select>
              ) : (
                <input
                  type="text"
                  value={ollamaModel}
                  onChange={(e) => setOllamaModel(e.target.value)}
                  placeholder="llama3.2"
                  className="w-full rounded-[4px] border border-[var(--app-border)] bg-[var(--app-surface-subtle)] px-3 py-2 font-mono text-xs text-slate-100 outline-none focus:border-[#E11D48]/65"
                />
              )}
            </div>
          </div>
        </section>

        {/* Custom OpenAI-Compatible Card */}
        <section className="adrenalin-card rounded-[6px] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Globe className="h-4 w-4 text-[#E11D48]" />
              <h3 className="text-sm font-semibold text-slate-100">
                Custom / OpenAI-Compatible Endpoint
              </h3>
            </div>
            <button
              type="button"
              onClick={() => void handleRefreshModels('custom')}
              disabled={refreshingProvider === 'custom'}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--app-border)] bg-[#E11D48]/10 px-3 py-1 text-xs text-[#FECDD3] transition hover:bg-[#E11D48]/18 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshingProvider === 'custom' ? 'animate-spin' : ''}`}
              />
              <span>Fetch Models</span>
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div>
              <label className="mb-1.5 block text-xs text-slate-400">Base URL</label>
              <input
                type="text"
                value={customUrl}
                onChange={(e) => setCustomUrl(e.target.value)}
                placeholder="http://localhost:1234/v1"
                className="w-full rounded-[4px] border border-[var(--app-border)] bg-[var(--app-surface-subtle)] px-3 py-2 font-mono text-xs text-slate-100 outline-none focus:border-[#E11D48]/65"
              />
            </div>

            <div>
              <label className="mb-1.5 flex items-center justify-between text-xs text-slate-400">
                <span>API Key (optional)</span>
                {config.custom.hasApiKey && !customKeyDirty && (
                  <span className="font-mono text-[10px] text-emerald-400">
                    {config.custom.apiKeyPreview}
                  </span>
                )}
              </label>
              <div className="flex items-center rounded-[4px] border border-[var(--app-border)] bg-[var(--app-surface-subtle)] px-3 py-2 focus-within:border-[#E11D48]/65">
                <input
                  type={showCustomKey ? 'text' : 'password'}
                  value={customApiKey}
                  onChange={(e) => {
                    setCustomApiKey(e.target.value)
                    setCustomKeyDirty(true)
                  }}
                  placeholder={config.custom.hasApiKey ? 'Saved securely' : 'Optional bearer token'}
                  className="w-full bg-transparent font-mono text-xs text-slate-100 placeholder-slate-500 outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowCustomKey((v) => !v)}
                  className="ml-2 text-slate-400 hover:text-[#FB7185]"
                >
                  {showCustomKey ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs text-slate-400">Model Name</label>
              <input
                type="text"
                list="custom-model-suggestions"
                value={customModel}
                onChange={(e) => setCustomModel(e.target.value)}
                placeholder="e.g. llama-3.3-70b-versatile"
                className="w-full rounded-[4px] border border-[var(--app-border)] bg-[var(--app-surface-subtle)] px-3 py-2 font-mono text-xs text-slate-100 outline-none focus:border-[#E11D48]/65"
              />
              <datalist id="custom-model-suggestions">
                {customModels.map((m) => (
                  <option key={m} value={m} />
                ))}
              </datalist>
            </div>
          </div>
        </section>

        {/* System Prompt */}
        <section className="adrenalin-card rounded-[6px] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-100">
              JARVIS Persona / System Prompt
            </h3>
            <button
              type="button"
              onClick={() => setSystemPrompt(DEFAULT_SYSTEM_PROMPT)}
              className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-[#FB7185]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset Default</span>
            </button>
          </div>
          <textarea
            rows={3}
            value={systemPrompt}
            onChange={(e) => setSystemPrompt(e.target.value)}
            className="w-full rounded-[4px] border border-[var(--app-border)] bg-[var(--app-surface-subtle)] p-3 text-xs leading-relaxed text-slate-200 outline-none focus:border-[#E11D48]/65"
          />
        </section>

        {/* Action Bar + Connection Feedback */}
        {modelNotice && (
          <div className="rounded-[4px] border border-[var(--app-border-strong)] bg-[#E11D48]/10 px-4 py-2 text-xs text-[#FECDD3]">
            {modelNotice}
          </div>
        )}

        {testResult && (
          <div
            className={`flex items-center justify-between rounded-[4px] border px-4 py-3 text-xs ${
              testResult.ok
                ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-200'
                : 'border-rose-400/35 bg-rose-500/10 text-rose-200'
            }`}
          >
            <div className="flex items-center gap-2">
              {testResult.ok ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
              ) : (
                <XCircle className="h-4 w-4 text-rose-400 shrink-0" />
              )}
              <span>{testResult.message}</span>
            </div>
            <span className="font-mono text-[11px]">{testResult.latencyMs} ms</span>
          </div>
        )}

        <div className="flex items-center justify-between pb-4">
          <div className="text-xs text-emerald-300">{savedNotice}</div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => void handleTestConnection()}
              disabled={testing}
              className="inline-flex items-center gap-2 rounded-[4px] border border-[var(--app-border-strong)] bg-[var(--app-surface)] px-4 py-2 text-xs font-medium text-[#FECDD3] transition hover:border-[#E11D48]/65 hover:bg-[#131B2A] disabled:opacity-50"
            >
              {testing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Test Connection</span>
            </button>
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-[4px] bg-[#E11D48] px-4 py-2 text-xs font-semibold text-slate-950 transition hover:brightness-110 disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{saving ? 'Saving…' : 'Save Configuration'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
