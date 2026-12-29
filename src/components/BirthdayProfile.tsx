import { useState, type FormEvent } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { churchDate } from '../lib/format'
import { database, errorMessage } from '../lib/supabase'
import { Feedback } from './ui'

export function BirthdayProfile() {
  const auth = useAuth()
  const profile = auth.profile!
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{ text: string; error: boolean }>()

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setBusy(true)
    try {
      const birthday = String(form.get('birth_date') || '')
      if (birthday && birthday > churchDate()) throw new Error('Informe uma data de nascimento v\u00e1lida.')
      const { error } = await database().rpc('save_birthday', {
        birthday: birthday || null,
        contact_allowed: form.has('contact'),
        photo_allowed: form.has('photo'),
      })
      if (error) throw error
      auth.refresh()
      setNotice({ text: 'Informa\u00e7\u00f5es de anivers\u00e1rio atualizadas.', error: false })
    } catch (error) {
      setNotice({ text: error instanceof Error ? error.message : 'N\u00e3o foi poss\u00edvel salvar as prefer\u00eancias.', error: true })
    } finally {
      setBusy(false)
    }
  }

  return <form className="panel stack" onSubmit={save}>
    <h2>{'Anivers\u00e1rio e contato'}</h2>
    <p>{'A igreja utiliza dia e m\u00eas para lembrar seu anivers\u00e1rio e organizar a entrega de presentes. A data completa fica dispon\u00edvel para voc\u00ea e a administra\u00e7\u00e3o autorizada.'}</p>
    <label>Data de nascimento<input type="date" lang="pt-BR" name="birth_date" required max={churchDate()} defaultValue={profile.birth_date || ''} /></label>
    <label className="checkbox"><input type="checkbox" name="contact" defaultChecked={profile.allow_secretary_contact} />{' Autorizo contato por telefone ou WhatsApp pela secretaria'}</label>
    <label className="checkbox"><input type="checkbox" name="photo" defaultChecked={profile.share_photo_with_secretary} />{' Autorizo minha foto na \u00e1rea privada da secretaria'}</label>
    <button className="button primary" disabled={busy}>{busy ? 'Salvando\u2026' : 'Salvar anivers\u00e1rio e prefer\u00eancias'}</button>
    {notice && <Feedback error={notice.error}>{notice.text}</Feedback>}
  </form>
}