import { Monitor, Moon, Sun } from 'lucide-react'
import { useId } from 'react'
import { usePreferences } from '../lib/preferences'

const themes = [
  { id:'light', label:'Claro', icon:Sun }, { id:'dark', label:'Escuro', icon:Moon },
  { id:'system', label:'Sistema (automático)', icon:Monitor },
] as const

export function PreferenceOptions({ onboarding = false }: { onboarding?:boolean }) {
  const preferences = usePreferences()
  const group = useId()
  const fontId = useId()
  const bibleSizeId = useId()
  return <>
    <section className="panel stack">
      <h2>Aparência</h2>
      <fieldset className="choice-group">
        <legend>Tema</legend>
        {themes.map(({ id,label,icon:Icon }) => <label className="preference-choice" key={id}>
          <Icon size={20} aria-hidden="true" /><span>{label}</span>
          <input type="radio" name={group + 'theme'} value={id} checked={preferences.theme === id} onChange={() => window.obpcPreferences.set('theme',id)} />
        </label>)}
      </fieldset>
    </section>
    <section className="panel stack">
      <h2>Acessibilidade</h2>
      <label htmlFor={fontId}>Tamanho do texto</label><select id={fontId} value={preferences.font} onChange={(event) => window.obpcPreferences.set('font',event.target.value)}>
        <option value="standard">Padrão (100%)</option><option value="large">Grande (115%)</option><option value="extra">Extra grande (130%)</option>
      </select>
      <label htmlFor={bibleSizeId}>Tamanho do texto da Bíblia</label><select id={bibleSizeId} value={preferences.bibleSize || "20"} onChange={event=>window.obpcPreferences.set("bibleSize",event.target.value)}><option value="20">Normal</option><option value="24">Grande</option><option value="28">Muito grande</option></select><p className="text-preview" style={{fontSize:Number(preferences.bibleSize||20)}}>Exemplo de leitura da Bíblia.</p>
      {onboarding ? <fieldset className="choice-group">
        <legend>Animações</legend>
        <label className="checkbox preference-choice"><input type="radio" name={group + 'motion'} checked={preferences.motion === 'system'} onChange={() => window.obpcPreferences.set('motion','system')} /> Animações normais</label>
        <label className="checkbox preference-choice"><input type="radio" name={group + 'motion'} checked={preferences.motion === 'reduced'} onChange={() => window.obpcPreferences.set('motion','reduced')} /> Animações reduzidas</label>
      </fieldset> : <label className="checkbox preference-choice"><input type="checkbox" checked={preferences.motion === 'reduced'} onChange={(event) => window.obpcPreferences.set('motion',event.target.checked ? 'reduced' : 'system')} /> Reduzir animações</label>}
    </section>
  </>
}
