import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { RotateCcw, RotateCw } from 'lucide-react'
import { Feedback } from './ui'

const clamp = (n: number, min: number, max: number) => Math.min(max,Math.max(min,n))
type Transform = { scale:number; angle:number; x:number; y:number }
const start: Transform = { scale:1,angle:0,x:0,y:0 }

function draw(canvas: HTMLCanvasElement, image: HTMLImageElement, transform: Transform) {
  const context = canvas.getContext('2d')
  if (!context) return false
  const size = canvas.width
  const swapped = transform.angle % 180 !== 0
  const width = swapped ? image.naturalHeight : image.naturalWidth
  const height = swapped ? image.naturalWidth : image.naturalHeight
  const scale = size / Math.min(width,height) * transform.scale
  const maxX = (width * scale - size) / 2
  const maxY = (height * scale - size) / 2
  context.clearRect(0,0,size,size)
  context.save()
  context.beginPath()
  context.arc(size/2,size/2,size/2,0,Math.PI*2)
  context.clip()
  context.fillStyle = '#101e32'
  context.fillRect(0,0,size,size)
  context.translate(size/2 + transform.x*maxX/100,size/2 + transform.y*maxY/100)
  context.rotate(transform.angle*Math.PI/180)
  context.drawImage(image,-image.naturalWidth*scale/2,-image.naturalHeight*scale/2,image.naturalWidth*scale,image.naturalHeight*scale)
  context.restore()
  return true
}

export function PhotoCrop({ file, busy, save, cancel }: { file:File; busy:boolean; save:(blob:Blob) => void; cancel:() => void }) {
  const preview = useRef<HTMLCanvasElement>(null)
  const drag = useRef({ x:0,y:0, active:false })
  const [image,setImage] = useState<HTMLImageElement>()
  const [error,setError] = useState('')
  const [transform,setTransform] = useState(start)
  useEffect(() => {
    const url = URL.createObjectURL(file)
    const selected = new window.Image()
    let mounted = true
    selected.src = url
    void selected.decode().then(() => {
      if (mounted) setImage(selected)
    }).catch(() => {
      if (mounted) setError('Esta imagem não abriu no navegador. Tente uma foto JPG, PNG ou WebP.')
    })
    return () => { mounted = false; URL.revokeObjectURL(url) }
  },[file])
  useEffect(() => { if (preview.current && image) draw(preview.current,image,transform) },[image,transform])

  function position(event: PointerEvent<HTMLCanvasElement>) {
    if (!drag.current.active) return
    const dx = event.clientX - drag.current.x
    const dy = event.clientY - drag.current.y
    drag.current = {x:event.clientX,y:event.clientY,active:true}
    setTransform((state) => ({...state,x:clamp(state.x + dx*.8,-100,100),y:clamp(state.y + dy*.8,-100,100)}))
  }
  function confirm() {
    if (!image) return
    const canvas = document.createElement('canvas')
    canvas.width = 640
    canvas.height = 640
    if (!draw(canvas,image,transform)) { setError('Não foi possível preparar a foto.'); return }
    canvas.toBlob((result) => {
      if (result) save(result)
      else setError('Não foi possível preparar a foto.')
    },'image/webp',.88)
  }
  return <div className="stack">
    <canvas ref={preview} width={320} height={320} className="crop-preview" aria-label="Prévia circular da foto"
      onPointerDown={(event) => { drag.current = { x:event.clientX,y:event.clientY,active:true }; event.currentTarget.setPointerCapture(event.pointerId) }}
      onPointerMove={position} onPointerUp={() => { drag.current.active = false }} onPointerCancel={() => { drag.current.active = false }} />
    {!image && !error && <Feedback>Preparando prévia…</Feedback>}
    {error && <Feedback error>{error}</Feedback>}
    {image && <>
      <div className="button-row">
        <button type="button" className="button secondary" onClick={() => setTransform(s=>({...s,angle:(s.angle+270)%360,x:0,y:0}))}><RotateCcw size={18} /> Girar à esquerda</button>
        <button type="button" className="button secondary" onClick={() => setTransform(s=>({...s,angle:(s.angle+90)%360,x:0,y:0}))}><RotateCw size={18} /> Girar à direita</button>
      </div>
      <label>Zoom<input type="range" min="1" max="4" step=".05" value={transform.scale} onChange={(event) => setTransform(s=>({...s,scale:Number(event.target.value)}))} /></label>
      <label>Posição horizontal<input type="range" min="-100" max="100" value={transform.x} onChange={(event) => setTransform(s=>({...s,x:Number(event.target.value)}))} /></label>
      <label>Posição vertical<input type="range" min="-100" max="100" value={transform.y} onChange={(event) => setTransform(s=>({...s,y:Number(event.target.value)}))} /></label>
    </>}
    <div className="button-row"><button type="button" className="button gold" disabled={busy || !image} onClick={confirm}>{busy ? 'Salvando…' : 'Salvar foto'}</button>
      <button type="button" className="button secondary" disabled={busy} onClick={cancel}>Cancelar</button></div>
  </div>
}
