import { useSyncExternalStore } from 'react'

type Preferences = { theme: string; font: string; motion: string; bibleSize:string; bibleEdition:string }

declare global {
  interface Window {
    obpcPreferences: {
      get: () => Preferences
      set: (key: keyof Preferences, value: string) => void
    }
  }
}

function subscribe(update: () => void) {
  window.addEventListener('obpc-preferences', update)
  return () => window.removeEventListener('obpc-preferences', update)
}

export const usePreferences = () => useSyncExternalStore(subscribe, window.obpcPreferences.get)
