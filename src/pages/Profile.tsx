import { useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { Feedback, PageHeading } from '../components/ui'
import { useRows, value } from '../lib/data'
import { database, errorMessage } from '../lib/supabase'
import { genderOptions } from '../lib/profile'
import { BirthdayProfile } from '../components/BirthdayProfile'
import { ProfilePhoto } from '../components/ProfilePhoto'
import { disablePush } from '../lib/push'

export function Profile() {
  const auth = useAuth()
  if (auth.loading) return <Feedback>Carregando perfil…</Feedback>
  if (!auth.session) return <Navigate to="/entrar" replace />
  if (!auth.profile) return <Feedback error>Seu perfil ainda não está disponível.</Feedback>
  return <ProfileForm key={auth.profile.id} />
}

function ProfileForm() {
  const auth = useAuth()
  const profile = auth.profile!
  const navigate = useNavigate()
  const [busy, setBusy] = useState('')
  const [notice, setNotice] = useState<{ text: string; error: boolean }>()
  const dept = useRows('departments', { order: 'title', ascending: true })
  const ownDepartments = dept.rows.filter((row) => auth.assignments.some((item) => item.department_id === row.id))
  const requests = useRows('community_requests', { eq: ['kind','account_deletion'] })
  const pendingDeletion = requests.rows.some((row) => row.user_id === profile.id && row.status === 'pending')
  const profileNeedsCompletion = profile.status === 'approved' && (!profile.birth_date || !profile.avatar_path || !profile.phone || !profile.gender)

  async function run(key: string, success: string, action: () => Promise<void>) {
    if (busy) return
    setBusy(key)
    setNotice(undefined)
    try {
      await action()
      setNotice({ text: success, error: false })
    } catch (error) { setNotice({ text: error instanceof Error ? error.message : errorMessage(error), error: true }) }
    finally { setBusy('') }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    void run('profile','Perfil atualizado.',async () => {
      const phone = String(data.get('phone') ?? '').trim()
      if (!/^[+0-9 ()-]+$/.test(phone) || !/^\d{10,15}$/.test(phone.replace(/\D/g,''))) {
        throw new Error('Informe um telefone com DDD.')
      }
      const gender = String(data.get('gender') ?? '')
      if (!genderOptions.some((option) => option.value === gender)) throw new Error('Selecione uma opção de gênero.')
      const { error } = await database().rpc('save_personal_contact',{
        person_name:String(data.get('full_name')), person_phone:phone, person_gender:gender,
      })
      if (error) throw error
      auth.refresh()
    })
  }

  function password(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    void run('password','Senha alterada.',async () => {
      const next = String(data.get('password') ?? '')
      if (next !== String(data.get('confirmation') ?? '')) throw new Error('As senhas informadas precisam ser iguais.')
      const client = database().auth
      const verification = await client.signInWithPassword({ email: auth.session?.user.email ?? '', password: String(data.get('current')) })
      if (verification.error) throw verification.error
      const { error } = await client.updateUser({ password: next })
      if (error) throw error
      form.reset()
    })
  }

  return <>
    <PageHeading title="Meu perfil" />
    {profileNeedsCompletion && <section className="panel stack"><h2>Complete seu cadastro</h2><p>Para continuar usando o aplicativo, complete sua foto, data de nascimento, telefone e gênero.</p><Link className="button primary" to="/completar-perfil">Completar cadastro</Link></section>}
    <div className="settings-grid">
      <ProfilePhoto /><BirthdayProfile />
      <form className="panel stack" onSubmit={save}>
        <h2>Dados pessoais</h2>
        <p>{auth.session?.user.email}</p>
        <label>Nome completo<input name="full_name" defaultValue={profile.full_name} minLength={3} maxLength={140} required /></label>
        <label>Telefone<input name="phone" type="tel" required autoComplete="tel" maxLength={22} defaultValue={profile.phone ?? ''} /></label>
        <label>Gênero<select name="gender" defaultValue={profile.gender ?? ''} required><option value="" disabled>Selecione</option>{genderOptions.map(({ value, label }) => <option value={value} key={value}>{label}</option>)}</select></label>
        <button className="button primary" disabled={!!busy}>{busy === 'profile' ? 'Salvando…' : 'Salvar perfil'}</button>
      </form>
      <form className="panel stack" onSubmit={password}>
        <h2>Alterar senha</h2>
        <label>Senha atual<input type="password" name="current" required autoComplete="current-password" /></label>
        <label>Nova senha<input type="password" name="password" required minLength={8} maxLength={72} autoComplete="new-password" /></label>
        <label>Confirme a nova senha<input type="password" name="confirmation" required minLength={8} maxLength={72} autoComplete="new-password" /></label>
        <button className="button primary" disabled={!!busy}>Alterar senha</button>
      </form>
      <section className="panel stack">
        <h2>Participação</h2>
        {ownDepartments.length > 0 ? ownDepartments.map((row) => <Link key={row.id} className="text-button" to={'/app/departamentos/' + row.id}>{value(row,'title')}</Link>) : <p>Seu perfil ainda não tem vínculos com departamentos.</p>}
        {profile.status === 'approved' && <Link className="text-button" to="/app/notificacoes">Preferências de notificações</Link>}
      </section>
      <section className="panel stack">
        <h2>Sessões e privacidade</h2>
        <button className="button secondary" disabled={!!busy} onClick={() => void run('sessions','As outras sessões foram encerradas.',async () => {
          const { error } = await database().auth.signOut({ scope:'others' }); if (error) throw error
        })}>Encerrar outras sessões</button>
        <button className="button secondary" disabled={!!busy} onClick={() => void run('logout','Sessão encerrada.',async () => {
          await disablePush().catch(() => undefined)
          const { error } = await database().auth.signOut({ scope:'local' }); if (error) throw error
          navigate('/')
        })}>Sair</button>
        <button className="button danger" disabled={!!busy || pendingDeletion} onClick={() => {
          if (window.confirm('Enviar um pedido de exclusão da sua conta para análise da administração?')) void run('deletion','Solicitação de exclusão enviada.',async () => {
            const { error } = await database().from('community_requests').insert({ kind:'account_deletion', body:'Exclusão de conta solicitada pelo titular.' })
            if (error) throw error
            requests.refresh()
          })
        }}>{pendingDeletion ? 'Exclusão solicitada' : 'Solicitar exclusão da conta'}</button>
      </section>
    </div>
    {notice && <Feedback error={notice.error}>{notice.text}</Feedback>}
  </>
}



