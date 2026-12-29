import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { BirthdayProfile } from '../components/BirthdayProfile'
import { ProfilePhoto } from '../components/ProfilePhoto'
import { Feedback } from '../components/ui'
import { genderOptions } from '../lib/profile'
import { database, errorMessage } from '../lib/supabase'

export function CompleteProfile() {
  const auth = useAuth()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<{ text: string; error: boolean }>()
  const profile = auth.profile
  const complete = Boolean(profile?.birth_date && profile.avatar_path && profile.phone && profile.gender)

  useEffect(() => {
    if (complete) navigate('/app', { replace: true })
  }, [complete, navigate])

  if (auth.loading) return <main className="auth-page"><Feedback>Carregando seus dados…</Feedback></main>
  if (!auth.session) return <Navigate to="/entrar" replace />
  if (!profile) return <main className="auth-page"><Feedback error>Não foi possível carregar seu cadastro. Entre novamente.</Feedback></main>
  if (profile.status !== 'approved') return <Navigate to="/app" replace />

  async function saveContact(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!profile) return
    const data = new FormData(event.currentTarget)
    const phone = String(data.get('phone') ?? '').trim()
    const gender = String(data.get('gender') ?? '')
    if (!/^\+?[0-9 ()-]+$/.test(phone) || !/^\d{10,15}$/.test(phone.replace(/\D/g, ''))) {
      setNotice({ text: 'Informe um telefone com DDD.', error: true })
      return
    }
    if (!genderOptions.some((option) => option.value === gender)) {
      setNotice({ text: 'Selecione uma opção de gênero.', error: true })
      return
    }
    setBusy(true)
    setNotice(undefined)
    try {
      const { error } = await database().rpc('save_personal_contact', {
        person_name: profile.full_name,
        person_phone: phone,
        person_gender: gender,
      })
      if (error) throw error
      auth.refresh()
      setNotice({ text: 'Telefone e gênero salvos.', error: false })
    } catch (error) {
      setNotice({ text: errorMessage(error), error: true })
    } finally { setBusy(false) }
  }

  return <main className="auth-page">
    <div className="auth-card stack profile-completion">
      <Link to="/" className="text-button">Sair do cadastro</Link>
      <h1>Complete seu cadastro</h1>
      <p>Antes de entrar no aplicativo, informe os dados abaixo. Você poderá atualizar seu perfil depois.</p>
      <ProfilePhoto />
      <BirthdayProfile />
      <form className="panel stack" onSubmit={saveContact}>
        <h2>Contato e identificação</h2>
        <label>Telefone com DDD<input name="phone" type="tel" autoComplete="tel" maxLength={22} defaultValue={profile.phone ?? ''} required /></label>
        <label>Gênero<select name="gender" defaultValue={profile.gender ?? ''} required><option value="" disabled>Selecione</option>{genderOptions.map(({ value, label }) => <option value={value} key={value}>{label}</option>)}</select></label>
        <button className="button primary" disabled={busy}>{busy ? 'Salvando…' : 'Salvar contato'}</button>
        {notice && <Feedback error={notice.error}>{notice.text}</Feedback>}
      </form>
      <p className="muted">O acesso ao aplicativo será liberado quando os quatro itens estiverem preenchidos: foto, data de nascimento, telefone e gênero.</p>
    </div>
  </main>
}
