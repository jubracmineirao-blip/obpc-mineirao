import { lazy, Suspense, useState, type FormEvent, type ReactNode } from 'react'
import { Settings2 } from 'lucide-react'
import { useAuth } from '../auth/AuthProvider'
import { modules } from '../admin/modules'
import { database, errorMessage } from '../lib/supabase'
import { notifyContentChange, value, type Row } from '../lib/data'
import { Feedback } from './ui'

const ModulePanel = lazy(() => import('../admin/Admin').then(({ ModulePanel }) => ({ default:ModulePanel })))

export function useManagement(department?: string) {
  const { profile, assignments, managementMode } = useAuth()
  const admin = managementMode && profile?.status === 'approved' && profile.role === 'admin'
  const manager = managementMode && profile?.status === 'approved' && assignments.some((item) =>
    item.department_id === department && item.role !== 'member')
  return { admin, allowed:admin || manager }
}

export function InlineManagement({ department, tables, children, title = 'Gerenciar conteúdo', recordFilter, defaults, adminWithoutMode = false, createOnOpen = false }: {
  department?: string; tables: string[]; children?: ReactNode; title?: string; recordFilter?: [string,string]; defaults?: Record<string,string|number|boolean|null>; adminWithoutMode?: boolean; createOnOpen?: boolean
}) {
  const auth = useAuth()
  const { allowed } = useManagement(department)
  const adminAllowed = adminWithoutMode && auth.profile?.status === 'approved' && auth.profile.role === 'admin'
  const [open,setOpen] = useState(false)
  const [selected,setSelected] = useState('')
  if (!allowed && !adminAllowed) return null
  const options = tables.flatMap((table) => modules.find((item) => item.table === table) ?? [])
  const module = options.length === 1 ? options[0] : options.find((item) => item.table === selected)
  return <details id="gestao-departamento" className="panel inline-management" onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary><Settings2 size={20} aria-hidden="true" /> {title}</summary>
    {open && <div className="stack management-content">
      {children}
      {options.length > 1 && <label>O que deseja editar?
        <select aria-label="O que deseja editar?" value={selected} onChange={(event) => setSelected(event.target.value)}>
          <option value="">Escolha uma opção</option>
          {options.map((item) => <option value={item.table} key={item.table}>{item.label}</option>)}
        </select>
      </label>}
      {module && <Suspense fallback={<Feedback>Carregando opções de gestão…</Feedback>}>
        <ModulePanel key={module.table + department + (recordFilter?.[1] ?? '')} module={module} department={department} recordFilter={recordFilter} defaults={defaults} createOnOpen={createOnOpen} />
      </Suspense>}
    </div>}
  </details>
}

export function DepartmentDetails({ row }: { row: Row }) {
  const [busy,setBusy] = useState(false)
  const [status,setStatus] = useState<{ text:string; error:boolean }>()
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setBusy(true)
    setStatus(undefined)
    try {
      const { error } = await database().rpc('save_department_details',{
        target:row.id,
        summary:String(form.get('summary') ?? '').trim() || null,
        published_contact:String(form.get('contact') ?? '').trim() || null,
        picture:String(form.get('picture') ?? '').trim() || null,
      })
      if (error) throw error
      notifyContentChange('departments')
      setStatus({ text:'Informações do departamento salvas.',error:false })
    } catch (error) { setStatus({ text:errorMessage(error),error:true }) }
    finally { setBusy(false) }
  }
  return <form className="stack" onSubmit={save}>
    <h2>Informações públicas</h2>
    <label>Descrição<textarea name="summary" rows={3} maxLength={6000} defaultValue={value(row,'description')} /></label>
    <label>Link de contato<input name="contact" type="url" defaultValue={value(row,'contact_url')} /></label>
    <label>Link HTTPS do logotipo ou imagem oficial<input name="picture" defaultValue={value(row,'image_url')} /></label>
    <button type="submit" className="button primary" disabled={busy}>{busy ? 'Salvando…' : 'Salvar informações'}</button>
    {status && <Feedback error={status.error}>{status.text}</Feedback>}
  </form>
}
