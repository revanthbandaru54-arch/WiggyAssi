import React from 'react'
import ReactDOM from 'react-dom/client'
import './styles/index.css'
import './styles/animations.css'
import { Dashboard } from './components/Dashboard'
import { SetupWizard } from './components/SetupWizard'
import { WidgetOverlay } from './components/WidgetOverlay'

const hash = window.location.hash
const isWidgetRoute = hash === '#widget'
const isSetupRoute = hash === '#setup'

if (isWidgetRoute) {
  document.documentElement.classList.add('mode-widget')
  document.body.classList.add('mode-widget')
} else {
  document.body.classList.add('mode-dashboard')
  if (isSetupRoute) {
    document.documentElement.dataset.theme = 'dark'
    document.documentElement.classList.add('dark')
  }
}

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    {isWidgetRoute ? <WidgetOverlay /> : isSetupRoute ? <SetupWizard /> : <Dashboard />}
  </React.StrictMode>
)
