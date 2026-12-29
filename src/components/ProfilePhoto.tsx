import { useRef, useState } from 'react'
import { Camera, FileImage, Images } from 'lucide-react'
import { useAuth } from '../auth/AuthProvider'
import { database, errorMessage } from '../lib/supabase'
import { Avatar } from './Avatar'
import { Modal } from './Modal'
import { PhotoCrop } from './PhotoCrop'
import { Feedback } from './ui'

type Step = 'menu' | 'crop' | 'view'
const bucket = 'church-avatars'

export function ProfilePhoto() {
  const auth = useAuth()
  const profile = auth.profile!
  const [step,setStep] = useState<Step>()
  const [file,setFile] = useState<File>()
  const [error,setError] = useState('')
  const [notice,setNotice] = useState('')
  const [busy,setBusy] = useState(false)
  const picker = useRef<HTMLInputElement>(null)
  const deviceFiles = useRef<HTMLInputElement>(null)

  function pick(selected?: File) {
    if (!selected) return
    setError('')
    if (selected.size > 20 * 1024 * 1024 || (selected.type && !selected.type.startsWith('image/'))) {
      setError('Escolha uma fotografia de até 20 MB.')
      return
    }
    setFile(selected)
    setStep('crop')
  }
  async function commit({ blob, remove, show }: { blob?:Blob; remove?:boolean; show?:boolean }) {
    if (busy) return
    setBusy(true)
    setError('')
    setNotice('')
    const storage = database().storage.from(bucket)
    const old = profile.avatar_path
    let path = remove ? null : old
    let uploaded = false
    try {
      if (blob) {
        const extension = blob.type === 'image/webp' ? 'webp' : 'png'
        path = profile.id + '/' + crypto.randomUUID() + '.' + extension
        const { error } = await storage.upload(path,blob,{contentType:blob.type,cacheControl:'0'})
        if (error) throw error
        uploaded = true
      }
      const { error } = await database().rpc('save_own_avatar',{ picture:path, show_picture:show ?? profile.avatar_visible, expected_picture:old })
      if (error) {
        if (uploaded && path && /^[0-9A-Z]{5}$/.test(error.code ?? '')) await storage.remove([path])
        if (error.code === '40001') { auth.refresh(); setError('A foto mudou em outra sessão. Abra o perfil novamente.'); return }
        throw error
      }
      if (old && old !== path) {
        const cleanup = await storage.remove([old])
        if (cleanup.error) console.warn('Não foi possível remover o arquivo anterior da pasta privada.')
      }
      auth.refresh()
      setStep(undefined)
      setFile(undefined)
      setNotice(remove ? 'Foto removida.' : blob ? 'Foto de perfil atualizada.' : 'Preferência de privacidade salva.')
    } catch (failure) { setError(errorMessage(failure)) }
    finally { setBusy(false) }
  }

  return <section className="panel stack">
    <h2>Foto de perfil</h2>
    <button className="avatar-action" type="button" aria-label="Opções da foto de perfil" onClick={() => {setError('');setStep('menu')}}>
      <Avatar /><span><Camera size={20} aria-hidden="true" /> {profile.avatar_path ? 'Gerenciar foto' : 'Adicionar foto'}</span>
    </button>
    <p>A foto fica em armazenamento privado. Você pode ocultá-la ou removê-la a qualquer momento.</p>
    {notice && <Feedback>{notice}</Feedback>}
    <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" ref={picker} hidden onChange={(e) => {pick(e.target.files?.[0]);e.target.value=''}} />
    <input type="file" accept="image/png,image/jpeg,image/webp,image/avif" ref={deviceFiles} hidden onChange={(e) => {pick(e.target.files?.[0]);e.target.value=''}} />
    {step && <Modal title={step === 'crop' ? 'Editar fotografia' : step === 'view' ? 'Sua fotografia' : 'Opções da foto'} onClose={() => { if (!busy) setStep(undefined) }}>
      {error && <Feedback error>{error}</Feedback>}
      {step === 'menu' && <div className="stack">
        <button type="button" className="button secondary" onClick={() => picker.current?.click()}><Images size={18} /> Escolher da galeria</button>
        <small>Se o seletor do dispositivo oferecer o Google Fotos, você poderá escolhê-lo ali.</small>
        <button type="button" className="button secondary" onClick={() => deviceFiles.current?.click()}><FileImage size={18} /> Selecionar arquivos do dispositivo</button>
        {profile.avatar_path && <>
          <button type="button" className="button secondary" onClick={() => setStep('view')}>Visualizar foto</button>
          <button type="button" className="button secondary" onClick={() => picker.current?.click()}>Alterar foto</button>
          <label className="checkbox"><input type="checkbox" checked={profile.avatar_visible !== false} disabled={busy} onChange={(event) => void commit({show:event.target.checked})} /> Mostrar minha foto no meu aplicativo</label>
          <button type="button" className="button danger" disabled={busy} onClick={() => {
            if (window.confirm('Remover sua foto de perfil?')) void commit({remove:true})
          }}>Remover foto</button>
        </>}
      </div>}
      {step === 'crop' && file && <PhotoCrop file={file} busy={busy} save={(blob) => void commit({blob})} cancel={() => setStep('menu')} />}
      {step === 'view' && <div className="stack profile-photo-view">{auth.avatarUrl ? <img src={auth.avatarUrl} alt="Sua foto de perfil" /> : <Feedback>A foto não pôde ser carregada.</Feedback>}
        <button type="button" className="button secondary" onClick={() => setStep('menu')}>Voltar às opções</button></div>}
    </Modal>}
  </section>
}
