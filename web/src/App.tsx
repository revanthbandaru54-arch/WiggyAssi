import React, { useEffect, useState } from 'react'
import { PersonaId } from './data/wiggyData'
import {
  loadProviderConfig,
  saveProviderConfig,
  WebProviderConfig
} from './utils/aiClient'
import { ArchitectureSection } from './components/ArchitectureSection'
import { CommandPalette } from './components/CommandPalette'
import { FeatureBento } from './components/FeatureBento'
import { Footer } from './components/Footer'
import { HeroSection } from './components/HeroSection'
import { AppView, Navbar } from './components/Navbar'
import { ProviderModal } from './components/ProviderModal'
import { VoiceExplorer } from './components/VoiceExplorer'
import { WebStudio } from './components/WebStudio'

export const App: React.FC = () => {
  const [view, setView] = useState<AppView>('overview')
  const [personaId, setPersonaId] = useState<PersonaId>('spidey')
  const [providerConfig, setProviderConfig] = useState<WebProviderConfig>(() =>
    loadProviderConfig()
  )
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [providerModalOpen, setProviderModalOpen] = useState(false)

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPaletteOpen((v) => !v)
      } else if (e.key === 'Escape') {
        setPaletteOpen(false)
        setProviderModalOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const handleSaveProvider = (next: WebProviderConfig): void => {
    setProviderConfig(next)
    saveProviderConfig(next)
  }

  return (
    <div className="min-h-screen bg-[#0A0A0B] text-zinc-100">
      <Navbar
        activeView={view}
        onChangeView={setView}
        onOpenCommandPalette={() => setPaletteOpen(true)}
      />

      {view === 'overview' ? (
        <main>
          <HeroSection onOpenStudio={() => setView('studio')} />
          <FeatureBento />
          <VoiceExplorer />
          <ArchitectureSection />
          <Footer />
        </main>
      ) : (
        <WebStudio
          providerConfig={providerConfig}
          selectedPersonaId={personaId}
          onSelectPersona={setPersonaId}
          onOpenProviderModal={() => setProviderModalOpen(true)}
        />
      )}

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onNavigate={setView}
        onSelectPersona={setPersonaId}
        onOpenProviderModal={() => setProviderModalOpen(true)}
      />

      <ProviderModal
        open={providerModalOpen}
        config={providerConfig}
        onClose={() => setProviderModalOpen(false)}
        onSave={handleSaveProvider}
      />
    </div>
  )
}
