import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'

export function Modal({ title, children, onClose }: { title:string; children:ReactNode; onClose:() => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => { if (!dialog.current?.open) dialog.current?.showModal() }, [])
  return <dialog className="app-dialog" aria-label={title} ref={dialog}
    onCancel={(event) => { event.preventDefault(); onClose() }}>
    <div className="section-heading"><h2>{title}</h2><button type="button" className="icon-button" aria-label="Fechar" onClick={onClose} autoFocus><X aria-hidden="true" /></button></div>
    {children}
  </dialog>
}
