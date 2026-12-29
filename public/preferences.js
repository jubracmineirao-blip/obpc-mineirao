(() => {
  const root = document.documentElement
  const system = matchMedia('(prefers-color-scheme: dark)')
  const keys = { theme: 'obpc-theme', font: 'obpc-font', motion: 'obpc-motion', bibleSize:'obpc-bible-size', bibleEdition:'obpc-bible-edition' }
  const options = { theme: ['system', 'light', 'dark'], font: ['standard', 'large', 'extra'], motion: ['system', 'reduced'], bibleSize:['20','24','28'], bibleEdition:['livre','onbv'] }

  function read(key) {
    try { return localStorage.getItem(key) } catch { return null }
  }

  let preferences = Object.fromEntries(Object.entries(options).map(([key, allowed]) => {
    const saved = read(keys[key])
    return [key, allowed.includes(saved) ? saved : allowed[0]]
  }))

  function apply() {
    root.dataset.theme = preferences.theme === 'system' ? (system.matches ? 'dark' : 'light') : preferences.theme
    root.dataset.font = preferences.font
    root.dataset.motion = preferences.motion
  }

  function update(key, value) {
    preferences = { ...preferences, [key]: value }
    apply()
    window.dispatchEvent(new Event('obpc-preferences'))
  }

  window.obpcPreferences = {
    get: () => preferences,
    set(key, value) {
      if (!options[key]?.includes(value)) return
      try { localStorage.setItem(keys[key], value) } catch {}
      update(key, value)
    },
  }

  system.addEventListener('change', apply)
  window.addEventListener('storage', (event) => {
    for (const [key, storageKey] of Object.entries(keys)) {
      if (event.key === storageKey || event.key === null) {
        update(key, options[key].includes(event.newValue) ? event.newValue : options[key][0])
      }
    }
  })
  apply()
})()
