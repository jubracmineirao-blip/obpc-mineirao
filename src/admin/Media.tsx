import { useEffect, useState, type FormEvent } from 'react'
import { Feedback, CopyTextButton } from '../components/ui'
import { database, errorMessage } from '../lib/supabase'
import { documents, imageAccept, publicImageReference, publicImages, uploadMedia } from '../lib/media'

const categories = [{ id: publicImages, label:'Imagens públicas' }, { id: documents, label:'Documentos privados' }]

export function Media() {
  const [bucket, setBucket] = useState(publicImages)
  const [revision, setRevision] = useState(0)
  const [records, setRecords] = useState<{ bucket: string; names: string[]; error: string }>()
  const [notice, setNotice] = useState({ text: '', error: false })
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let active = true
    void database().storage.from(bucket).list('', { limit: 100, sortBy: { column:'created_at', order:'desc' } }).then(({ data, error }) => {
      if (active) setRecords({ bucket, names: (data ?? []).filter((row) => row.id).map((row) => row.name), error: error ? errorMessage(error) : '' })
    })
    return () => { active = false }
  }, [bucket, revision])
  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const file = new FormData(form).get('file')
    if (!(file instanceof File) || !file.name) return
    if (!window.confirm('Confirma que a igreja autorizou o uso deste arquivo?')) return
    setBusy(true)
    try {
      await uploadMedia(file,bucket)
      setNotice({ text:'Arquivo enviado.', error:false })
      setRevision((number) => number + 1)
      form.reset()
    } catch (error) { setNotice({ text:error instanceof Error ? error.message : errorMessage(error), error:true }) }
    finally { setBusy(false) }
  }
  async function remove(name: string) {
    if (!window.confirm('Excluir o arquivo? Conteúdos que usam esse arquivo podem perder a imagem.')) return
    const { error } = await database().storage.from(bucket).remove([name])
    if (error) setNotice({ text:errorMessage(error), error:true })
    else {
      setNotice({ text:'Arquivo removido.', error:false })
      setRevision((number) => number + 1)
    }
  }
  async function openDocument(name: string) {
    const { data, error } = await database().storage.from(documents).download(name)
    if (error) { setNotice({ text:errorMessage(error), error:true }); return }
    const url = URL.createObjectURL(data)
    const link = document.createElement('a')
    link.href = url
    link.download = name
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1500)
  }
  return <section className="stack"><h2>Arquivos e imagens</h2>
    <div className="toolbar">{categories.map(({ id,label }) => <button key={id} className={'button ' + (id === bucket ? 'primary' : 'secondary')} onClick={() => { setBucket(id); setNotice({ text:'',error:false }) }}>{label}</button>)}</div>
    <form className="panel stack" onSubmit={upload}>
      <label>{bucket === documents ? 'Documento PDF' : 'Imagem para publicação'}<input type="file" name="file" accept={bucket === documents ? 'application/pdf' : imageAccept} required /></label>
      <button className="button primary" disabled={busy}>{busy ? 'Enviando…' : 'Enviar arquivo'}</button>
    </form>
    {notice.text && <Feedback error={notice.error}>{notice.text}</Feedback>}
    {records?.bucket !== bucket ? <Feedback>Carregando…</Feedback> : records.error ? <Feedback error>{records.error}</Feedback> :
      !records.names.length ? <Feedback>Nenhum arquivo encontrado.</Feedback> : records.names.map((name) => <article className="panel admin-row" key={name}><p>{name}</p><div className="button-row">
        {bucket === documents ? <button className="button secondary" onClick={() => void openDocument(name)}>Baixar PDF</button> :
          <CopyTextButton text={publicImageReference(name)} label="Copiar referência" />}
        <button className="button danger" onClick={() => void remove(name)}>Excluir</button></div></article>)}
  </section>
}
