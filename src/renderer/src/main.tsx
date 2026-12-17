import React from 'react'
import ReactDOM from 'react-dom/client'
import './styles/index.css'
import './styles/animations.css'
import { Dashboard } from './components/Dashboard'
import { WidgetOverlay } from './components/WidgetOverlay'

const isWidgetRoute = window.location.hash === '#widget'

if (isWidgetRoute) {
  document.documentElement.classList.add('mode-widget')
  document.body.classList.add('mode-widget')
} else {
  document.body.classList.add('mode-dashboard')
}

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    {isWidgetRoute ? <WidgetOverlay /> : <Dashboard />}
  </React.StrictMode>
)
