/// <reference types="vite/client" />
import { JarvisAPI } from '@shared/types'

declare global {
  interface Window {
    jarvisAPI: JarvisAPI
  }
}

export {}
