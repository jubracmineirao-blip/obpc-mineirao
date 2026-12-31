import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { Feedback, Image } from '../components/ui'
import { useRows, value, type Row } from '../lib/data'
import { shiftDay } from '../lib/events'
import { youtubePlaylistUrl, youtubeVideoUrl } from '../lib/worship-playlist'
import { churchInputTime, safeUrl } from '../lib/format'
import { galleryImages, galleryMediaAccept, imageAccept, isGalleryVideoPath, isPublicImageReference, publicImageReference, publicImages, uploadMedia } from '../lib/media'
import { database, errorMessage } from '../lib/supabase'
import type { Field, Module } from './modules'

type Values = Record<string, string | boolean | number | null>
type Option = { value: string; label: string }

function RelationField({ field, current, onChange, target, module, selected, onSelection }: {
  field: Field; current: string; onChange: (value: string) => void; target: string; module: Module;
  selected?: string[]; onSelection?: (users: string[]) => void
}) {
  const auth = useAuth()
  const admin = auth.profile?.role === 'admin'
  const relation = field.relation!
  const roster = relation.table === 'profiles' && !admin
  const scopedRelation = ['events','gallery','rehearsals','worship_songs','worship_playlists','department_programs'].includes(relation.table)
  const select = 'id,' + relation.label + (scopedRelation ? ',department_id' : '')
  const dataset = useRows(roster ? '' : relation.table, {
    order: relation.label, ascending: true, select,
    ...(relation.approved ? { eq: ['status', 'approved'] } : relation.activeWorship ? { eq: ['is_worship', true] } : {}),
  })
  const [directory, setDirectory] = useState<{ dept: string; entries: Option[]; failed: boolean }>()
  useEffect(() => {
    if (!roster || !target) return
    let active = true
    void database().rpc('department_directory', { dept: target }).then(({ data, error }) => {
      if (active) setDirectory({ dept: target, failed: Boolean(error), entries: ((data ?? []) as { user_id: string; full_name: string }[])
        .map((entry) => ({ value: entry.user_id, label: entry.full_name })) })
    })
    return () => { active = false }
  }, [roster, target])
  const allowed = auth.assignments.filter((item) => item.role !== 'member').map((item) => item.department_id)
  const options = roster ? (directory?.dept === target ? directory.entries : []) : dataset.rows
    .filter((row) => {
      if (relation.table === 'departments') return admin || allowed.includes(row.id)
      if (!scopedRelation) return true
      const owner = value(row,'department_id')
      if (target) return owner === target || (admin && relation.table === 'events' && !owner)
      return admin || allowed.includes(owner)
    })
    .map((row) => ({ value: row.id, label: value(row, relation.label) }))
  const needsDepartment = roster && !target && module.table === 'schedules'
  if (selected && onSelection) return <fieldset className="recipient-selection">
    <legend>Integrantes selecionados (opcional)</legend>
    {dataset.loading && <small>Carregando integrantes…</small>}
    {dataset.error && <small>{dataset.error}</small>}
    {options.map((option) => <label className="checkbox" key={option.value}>
      <input type="checkbox" checked={selected.includes(option.value)} onChange={(event) => onSelection(event.target.checked
        ? [...selected, option.value] : selected.filter((id) => id !== option.value))} />{option.label}
    </label>)}
  </fieldset>
  return <label>{field.label}<select required={field.required} value={current} onChange={(event) => onChange(event.target.value)}>
    <option value="">{needsDepartment ? 'Selecione primeiro o departamento' : field.required ? 'Selecione' : 'Nenhum'}</option>
    {current && !options.some((item) => item.value === current) && <option value={current}>Vínculo atual</option>}
    {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
  </select>{(dataset.error || (directory?.dept === target && directory.failed)) && <small>Não foi possível carregar as opções.</small>}</label>
}

export function Editor({ module, row, department, onSaved, defaults = {} }: { module: Module; row: Row | null; department?: string; onSaved: () => void; defaults?: Values }) {
  const auth = useAuth()
  const admin = auth.profile?.role === 'admin'
  const [values, setValues] = useState<Values>(() => Object.fromEntries(module.fields.map((field) => {
    const stored = field.name === 'department_id' && department ? department : row?.[field.name] ?? defaults[field.name]
    const initial = typeof stored === 'string' || typeof stored === 'number' || typeof stored === 'boolean'
      ? stored : field.defaultValue ?? (field.type === 'boolean' ? false : '')
    return [field.name, field.type === 'datetime-local' && initial ? churchInputTime(String(initial)) : field.type === 'time' ? String(initial).slice(0, 5) : initial]
  })))
  const [recipients, setRecipients] = useState<string[]>([])
  const [pendingImage, setPendingImage] = useState<Record<string, File>>({})
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const galleryPhoto = module.table === 'gallery_photos'
  function update(field: Field, val: string | boolean) {
    setValues((previous) => ({ ...previous, [field.name]: val, ...(module.table === 'schedules' && field.name === 'department_id' ? { user_id: '' } : {}) }))
  }
  function chooseImage(event: ChangeEvent<HTMLInputElement>, field: Field) {
    const file = event.target.files?.[0]
    setPendingImage((previous) => {
      const next = { ...previous }
      if (file) next[field.name] = file
      else delete next[field.name]
      return next
    })
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setNotice('')
    if (module.table === 'profiles' && (row?.status !== values.status || row?.role !== values.role || row?.prayer_access !== values.prayer_access) &&
      !window.confirm('Salvar a alteração de acesso deste integrante?')) return
    if (['institutional_pix','donation_options'].includes(module.table) && !window.confirm('Confirma que o beneficiário, a chave e o QR Code foram validados pela igreja?')) return
    if (Object.keys(pendingImage).length && !window.confirm('Confirma que a igreja autorizou o uso dos arquivos selecionados?')) return
    setBusy(true)
    const uploaded: { bucket: string; path: string }[] = []
    try {
      const payload: Values = {}
      for (const field of module.fields) {
        if (field.name === 'repeat_until') continue
        const val = values[field.name]
        const file = pendingImage[field.name]
        if (row && !Object.prototype.hasOwnProperty.call(row, field.name) && !file) continue
        if (file) {
          const bucket = galleryPhoto ? galleryImages : publicImages
          if (galleryPhoto && !values.gallery_id) throw new Error('Selecione o álbum antes de enviar a imagem.')
          const result = await uploadMedia(file, bucket, galleryPhoto ? String(values.gallery_id) : undefined)
          uploaded.push({ bucket, path: result.path })
          payload[field.name] = galleryPhoto ? null : publicImageReference(result.path)
          if (galleryPhoto) payload.storage_path = result.path
          continue
        }
        if (galleryPhoto && field.type === 'image' && row?.storage_path && !val) continue
        if (galleryPhoto && field.type === 'image' && val) payload.storage_path = null
        if ((field.type === 'image' || field.type === 'url') && val && !safeUrl(val) && !(field.type === 'image' && isPublicImageReference(String(val)))) throw new Error('Informe um link HTTPS ou uma referência copiada do gerenciador de imagens.')
        if (field.name === 'published_at' && !val) continue
        if (field.type === 'boolean') payload[field.name] = Boolean(val)
        else if (!val) payload[field.name] = val === 0 ? 0 : null
        else if (field.type === 'datetime-local') payload[field.name] = String(val) + ':00-03:00'
        else if (field.type === 'number' || field.name === 'weekday') payload[field.name] = Number(val)
        else payload[field.name] = String(val).trim() || null
      }
      if (module.table === 'worship_playlists' && payload.youtube_url) {
        const url = youtubePlaylistUrl(payload.youtube_url)
        if (!url) throw new Error('Informe o link de uma playlist oficial do YouTube.')
        payload.youtube_url = url
      }
      if(module.table === 'worship_videos'){const video=youtubeVideoUrl(payload.youtube_url);if(!video)throw new Error('Informe um vídeo individual do YouTube.');payload.youtube_url=video;if(!payload.title)payload.title='Vídeo do Louvor'}
      if (module.table === 'social_actions' && !payload.action_date && !payload.month_key) throw new Error('Informe a data da ação ou seu mês de referência.')
      if (module.table === 'social_campaigns' && values.starts_on && values.deadline && String(values.deadline) < String(values.starts_on)) throw new Error('O prazo da campanha precisa ser igual ou posterior à data de início.')
      if (module.table === 'agenda_recurrences') {
        const type = String(values.recurrence_type || '')
        const start = String(values.starts_on || '')
        const end = String(values.end_on || '')
        if (!['monthly_nth_weekday','annual_date','annual_month_weekday','annual_last_weekday','date_range'].includes(type)) throw new Error('Escolha como esta programação deve se repetir.')
        if (!start) throw new Error('Informe a primeira data da programação.')
        if (end && end < start) throw new Error('A data final precisa ser igual ou posterior à primeira data.')
        if (type === 'date_range' && !end) throw new Error('Informe o último dia desta programação.')
        if (!['annual_date','date_range'].includes(type) && (values.weekday === '' || values.weekday === null || values.weekday === undefined)) throw new Error('Escolha o dia da semana da programação.')
        if (type === 'monthly_nth_weekday' && !values.week_of_month) throw new Error('Escolha qual semana do mês deve receber a programação.')
      }
      if (module.table === 'notifications' && payload.department_id && (payload.user_id || recipients.length)) throw new Error('Selecione um departamento ou destinatários individuais.')
      const query = database().from(module.table)
      const insertions: Values[] = recipients.length ? recipients.map((user_id) => ({ ...payload, user_id })) : [payload]
      if (!row && module.table === 'events' && values.repeat_until) {
        const start = String(values.starts_at)
        const firstDay = start.slice(0,10)
        const until = String(values.repeat_until)
        if (until < firstDay || until > shiftDay(firstDay,182)) throw new Error('Informe um fim de repetição de até 26 semanas após o primeiro evento.')
        const series_id = crypto.randomUUID()
        insertions[0] = { ...payload, series_id }
        for (let day = shiftDay(firstDay,7); day <= until; day = shiftDay(day,7)) {
          insertions.push({ ...payload, series_id, starts_at: day + start.slice(10) + ':00-03:00' })
        }
      }
      const { error } = row
        ? await query.update(payload).eq('id', row.id).select('id').single()
        : await query.insert(insertions).select('id')
      if (error) {
        if (/^[0-9A-Z]{5}$/.test(error.code ?? '')) {
          await Promise.all(uploaded.map(({ bucket, path }) => database().storage.from(bucket).remove([path])))
        }
        throw error
      }
      if (galleryPhoto && row?.storage_path && uploaded.some((item) => item.bucket === galleryImages)) {
        const removed = await database().storage.from(galleryImages).remove([String(row.storage_path)])
        if (removed.error) setNotice('A nova foto foi salva, mas o arquivo anterior n?o p?de ser removido do armazenamento.')
      }
      onSaved()
    } catch (error) {
      setNotice(error instanceof Error ? error.message : errorMessage(error))
    } finally { setBusy(false) }
  }
  const socialEditor = ['social_actions','social_campaigns'].includes(module.table)
  return <form className={'panel stack editor' + (module.table === 'rehearsals' ? ' rehearsal-editor' : '') + (socialEditor ? ' social-editor' : '')} onSubmit={submit}>
    <h2>{row ? 'Editar' : 'Novo registro'} · {module.label}</h2>
    {module.table === 'rehearsals' && <div className="rehearsal-editor-intro"><strong>Planejamento do ensaio</strong><p>Defina quando e onde a equipe vai se reunir. Você também pode relacionar um louvor ou playlist; isso é opcional.</p></div>}
    {module.table === 'social_campaigns' && <div className="social-editor-intro"><strong>Organize uma campanha</strong><p>Preencha objetivo, período e informações práticas para a comunidade.</p></div>}
    {module.table === 'social_actions' && <div className="social-editor-intro"><strong>Registre uma ação social</strong><p>Use a data exata ou o mês de referência. O registro pode incluir resultado, foto e álbum relacionado.</p></div>}
    {module.table === 'agenda_recurrences' && <p className="muted">Cadastre uma regra uma vez. A agenda monta as datas futuras automaticamente. Para pausar a programação, edite a regra e desmarque “Regra ativa”.</p>}
    {module.table === 'profiles' && <p>{value(row ?? undefined,'email')}</p>}
    {module.table === 'institutional_pix' && <p>Configuração exclusiva das ofertas. O PIX da Ação Social é administrado separadamente.</p>}
    {['prayer_requests','community_requests'].includes(module.table) && <p className="prose-text">{value(row ?? undefined,'body')}</p>}
    <div className={module.table === 'rehearsals' ? 'rehearsal-editor-fields' : socialEditor ? 'social-editor-fields' : 'editor-fields'}>{module.fields.map((field) => {
      if ((row && field.name === 'repeat_until') || (department && field.name === 'department_id')) return null
      const current = values[field.name] ?? ''
      if (module.table === 'agenda_recurrences') {
        const recurrenceType = String(values.recurrence_type || '')
        if (field.name === 'weekday' && ['annual_date','date_range'].includes(recurrenceType)) return null
        if (field.name === 'week_of_month' && recurrenceType !== 'monthly_nth_weekday') return null
      }
      const id = 'field-' + field.name
      if (module.table === 'gallery_photos' && field.name === 'gallery_id' && defaults.gallery_id) return <label key={field.name}>Album atual<input value={String(defaults.gallery_title ?? 'Album selecionado')} readOnly /></label>
      if (field.relation) return <RelationField key={field.name} field={field} current={String(current)} onChange={(val) => update(field, val)} target={department || String(values.department_id ?? '')} module={module}
        {...(!row && module.table === 'notifications' && field.name === 'user_id' ? { selected: recipients, onSelection: setRecipients } : {})} />
      if (field.type === 'boolean') return <label key={field.name} className="checkbox"><input type="checkbox" checked={Boolean(current)} onChange={(event) => update(field,event.target.checked)} />{field.label}</label>
      if (field.type === 'textarea') return <label key={field.name}>{field.label}<textarea value={String(current)} onChange={(event) => update(field,event.target.value)} rows={4} maxLength={12000} required={field.required} /></label>
      if (field.type === 'select') return <label key={field.name}>{field.label}<select value={String(current)} onChange={(event) => update(field,event.target.value)} required={field.required}><option value="">Selecione</option>
        {field.options?.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
      if (field.type === 'image') return <div className="image-field stack" key={field.name}>
        <label htmlFor={id}>{galleryPhoto ? 'Foto ou vídeo · link HTTPS ou arquivo' : `${field.label} · link HTTPS ou referência`}</label>
        <input id={id} type="text" maxLength={2048} value={String(current)} onChange={(event) => update(field,event.target.value)} required={field.required && !pendingImage[field.name] && !row?.storage_path} />
        {(admin || galleryPhoto) && <label>{galleryPhoto ? 'Enviar foto ou vídeo do aparelho' : 'Enviar imagem pública'}<input type="file" accept={galleryPhoto ? galleryMediaAccept : imageAccept} onChange={(event) => chooseImage(event, field)} /></label>}
        {current && <Image url={current} className="editor-image-preview" alt={field.label} />}
        {(current || pendingImage[field.name]) && !field.required && <button type="button" className="button secondary" onClick={()=>{update(field,"");setPendingImage(previous=>{const next={...previous};delete next[field.name];return next})}}>Retirar imagem desta publicação</button>}
        {pendingImage[field.name] && <small>Arquivo selecionado: {pendingImage[field.name].name}. Clique em Salvar registro para publicar.</small>}
        {galleryPhoto && row?.storage_path ? <small>Há um {isGalleryVideoPath(row.storage_path) ? 'vídeo' : 'arquivo de imagem'} armazenado neste álbum.</small> : null}
        {galleryPhoto && <small>Vídeos: MP4, WebM ou MOV; até 50 MB. Fotos continuam limitadas a 5 MB.</small>}
      </div>
      const recurrenceType = module.table === 'agenda_recurrences' ? String(values.recurrence_type || '') : ''
      const agendaLabel = module.table === 'agenda_recurrences' && recurrenceType === 'date_range' && field.name === 'starts_on' ? 'Primeiro dia da programação'
        : module.table === 'agenda_recurrences' && recurrenceType === 'date_range' && field.name === 'end_on' ? 'Último dia da programação' : field.label
      const agendaHelp = module.table !== 'agenda_recurrences' ? ''
        : field.name === 'recurrence_type' ? 'Escolha se a regra se repete por semana do mês, por data anual ou por um período contínuo.'
        : field.name === 'starts_on' ? 'A regra só cria ocorrências a partir desta data.'
        : field.name === 'weekday' && recurrenceType === 'monthly_nth_weekday' ? 'Por exemplo: domingo para a reunião do 4º domingo de cada mês.'
        : field.name === 'weekday' && recurrenceType === 'annual_month_weekday' ? 'Serão incluídas todas as ocorrências deste dia da semana no mês definido pela primeira data.'
        : field.name === 'weekday' && recurrenceType === 'annual_last_weekday' ? 'Será incluída somente a última ocorrência deste dia da semana no mês definido pela primeira data.'
        : field.name === 'week_of_month' ? 'A opção 5ª semana só gera evento nos meses que realmente tenham esse dia pela quinta vez.'
        : field.name === 'start_time' ? 'Se o horário ainda não foi definido, deixe em branco. O evento aparecerá como horário a confirmar.'
        : field.name === 'end_on' && recurrenceType !== 'date_range' ? 'Opcional. Deixe em branco para manter a regra sem data de encerramento.'
        : field.name === 'end_on' ? 'Informe o último dia, incluindo-o na programação.'
        : field.name === 'active' ? 'Desative a regra para pausar novas ocorrências sem apagar o cadastro.' : ''
      const rehearsalHelp = module.table !== 'rehearsals' ? ''
        : field.name === 'starts_at' ? 'Informe a data e o horário local do ensaio.'
        : field.name === 'location' ? 'Exemplo: salão principal da igreja.'
        : field.name === 'responsible' ? 'Opcional. Identifique quem vai conduzir o ensaio.'
        : field.name === 'active_song_id' ? 'Opcional. Selecione o louvor que a equipe está preparando.'
        : field.name === 'playlist_id' ? 'Opcional. Vincule uma playlist publicada para consulta da equipe.' : ''
      return <label key={field.name}>{agendaLabel}<input type={field.type ?? 'text'} min={field.type === 'number' ? (field.name === 'progress_amount' || field.name === 'sort_order' ? 0 : 1) : undefined} maxLength={field.type === 'url' ? 2048 : 300}
        value={String(current)} onChange={(event) => update(field,event.target.value)} required={field.required} />{agendaHelp && <small className="muted">{agendaHelp}</small>}{rehearsalHelp && <small className="muted">{rehearsalHelp}</small>}</label>
    })}</div>
    {notice && <Feedback error>{notice}</Feedback>}
    <button className="button primary" disabled={busy}>{busy ? 'Salvando…' : 'Salvar registro'}</button>
  </form>
}
