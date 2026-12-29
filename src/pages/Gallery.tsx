import { useEffect, useRef, useState } from 'react'
import { ArrowRight, ChevronLeft, ChevronRight, Maximize, X, ZoomIn, ZoomOut } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { Collection, GalleryImage, GalleryVideo, Image, PageHeading } from '../components/ui'
import { InlineManagement } from '../components/InlineManagement'
import { useRows, value, type Row } from '../lib/data'
import { formatDate } from '../lib/format'
import { departmentAlbumName } from '../lib/department-images'
import { isGalleryVideoPath } from '../lib/media'

const categories = ['Cultos','Congressos','Eventos','Ação Social','Departamentos','Momentos especiais']
export function Gallery({ department }: { department?: string }) {
  const albumCoverClass = department ? 'album-card-image' : 'card-image'
  const [category,setCategory] = useState('')
  const [selectedDepartment,setDepartment] = useState('')
  const [event,setEvent] = useState('')
  const [year,setYear] = useState('')
  const [search,setSearch] = useState('')
  const [filtersOpen,setFiltersOpen] = useState(false)
  const [limit,setLimit] = useState(24)
  const departments = useRows(department || !filtersOpen ? '' : 'departments',{order:'title',ascending:true})
  const scopedDepartment = useRows(department ? 'departments' : '',{eq:['id',department || ''],limit:1})
  const isSocialDepartment = scopedDepartment.rows[0]?.is_social === true
  const departmentAlbumTitle = department && scopedDepartment.rows[0] ? departmentAlbumName(scopedDepartment.rows[0]) : ''
  const [socialYear,setSocialYear] = useState<'2026'|'2027'>('2026')
  const events = useRows(department || !filtersOpen ? '' : 'events',{order:'starts_at',limit:100})
  const albums = useRows('gallery',{ order:'album_date',limit,select:'*,events(title),gallery_photos(count),preview:gallery_photos(id,image_url,storage_path)',firstRelated:'preview',
    ...(department ? {eq:['department_id',department]} : {}) })
  const years = Array.from(new Set(albums.rows.map((row) => value(row,'album_date').slice(0,4)).filter(Boolean))).sort().reverse()
  const query = search.trim().toLocaleLowerCase('pt-BR')
  const filtered = albums.rows.filter((row) => (!category || row.category === category)
    && (!selectedDepartment || row.department_id === selectedDepartment) && (!event || row.event_id === event)
    && (!year || value(row,'album_date').startsWith(year))
    && (!query || value(row,'title').toLocaleLowerCase('pt-BR').includes(query)))
  return <>
    {!department && <><PageHeading title="Galeria de Fotos" />
      <InlineManagement tables={['gallery','gallery_photos']} title="Gerenciar galeria" />
      <details className="gallery-filters" onToggle={(event) => setFiltersOpen(event.currentTarget.open)}><summary>Filtros de álbuns</summary><div className="toolbar">
        <label>Pesquisar álbuns<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
        <label>Categoria<select value={category} onChange={(event) => setCategory(event.target.value)}><option value="">Todas</option>{categories.map((name) => <option key={name}>{name}</option>)}</select></label>
        <label>Ano<select value={year} onChange={(event) => setYear(event.target.value)}><option value="">Todos</option>{years.map((year) => <option key={year}>{year}</option>)}</select></label>
        <label>Departamento<select value={selectedDepartment} onChange={(event) => setDepartment(event.target.value)}><option value="">Todos</option>{departments.rows.map((row) => <option key={row.id} value={row.id}>{value(row,'title')}</option>)}</select></label>
        <label>Evento<select value={event} onChange={(event) => setEvent(event.target.value)}><option value="">Todos</option>{events.rows.map((row) => <option key={row.id} value={row.id}>{value(row,'title')}</option>)}</select></label>
      </div></details>
    </>}
    {isSocialDepartment && <div className="button-row social-gallery-years" role="group" aria-label="Ano das ações sociais">{(['2026','2027'] as const).map((year) => <button key={year} type="button" className={'button '+(socialYear===year?'primary':'secondary')} aria-pressed={socialYear===year} onClick={()=>setSocialYear(year)}>{year}</button>)}</div>}
    {isSocialDepartment && socialYear==='2027' ? <section className="panel social-gallery-coming"><p>Em breve.</p></section> : <Collection data={{...albums,rows:filtered}} empty="Nenhum álbum encontrado."><div className="cards">{filtered.map((row,index) => {
      const cover = (row.preview as Row[] | null)?.[0]
      const eventTitle = (row.events as {title?:string} | null)?.title
      return <Link className="panel record-card" to={'/app/galeria/' + row.id} key={row.id}>
        {row.image_url ? <Image url={row.image_url} className={albumCoverClass} eager={index<3} /> : cover?.storage_path && isGalleryVideoPath(cover.storage_path) ?
          <div className={albumCoverClass + ' album-video-preview'}>Vídeo no álbum</div> : cover?.storage_path ?
          <GalleryImage path={value(cover,'storage_path')} className={albumCoverClass} alt="" eager={index<3} /> : cover?.image_url ?
            <Image url={cover.image_url} className={albumCoverClass} eager={index<3} /> : <div className="album-cover-empty">Álbum sem capa</div>}
        <h3>{departmentAlbumTitle || eventTitle || value(row,'title')}</h3>
        {!department && eventTitle && eventTitle !== row.title && <p>{value(row,'title')}</p>}
        <p>{formatDate(value(row,'album_date')) || 'Data não informada'} · {(row.gallery_photos as {count:number}[] | null)?.[0]?.count ?? 0} itens</p><span className="text-button">Abrir álbum <ArrowRight size={16} aria-hidden="true" /></span>
      </Link>
    })}</div></Collection>}
    {(!isSocialDepartment || socialYear==='2026') && albums.rows.length === limit && limit < 120 && <button className="button secondary" onClick={() => setLimit(limit+24)}>Carregar mais álbuns</button>}
  </>
}

function Photo({ item, full = false, eager = false }: { item: Row; full?: boolean; eager?: boolean }) {
  const alt = value(item,'caption') || 'Fotografia do álbum'
  const className = full ? 'full-photo' : 'card-image'
  const path = value(item,'storage_path')
  if (path && isGalleryVideoPath(path)) return <GalleryVideo path={path} className={full ? 'full-photo gallery-video' : 'card-image gallery-video'} alt={alt} />
  return path ? <GalleryImage path={path} className={className} alt={alt} eager={eager || full} /> :
    <Image url={item.image_url} alt={alt} className={className} eager={eager || full} />
}

function Lightbox({ photos, initial, close }: { photos: Row[]; initial: number; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const touch = useRef(0)
  const [index,setIndex] = useState(initial)
  const [zoom,setZoom] = useState(1)
  const item = photos[index]
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal() },[])
  function move(step: number) {
    setZoom(1)
    setIndex((current) => (current + step + photos.length) % photos.length)
  }
  function fullscreen() {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined)
    else void ref.current?.requestFullscreen?.().catch(() => undefined)
  }
  return <dialog className="photo-dialog" ref={ref} aria-label="Visualizar foto" onCancel={(event) => {event.preventDefault();close()}}
    onKeyDown={(event) => {if (event.key === 'ArrowLeft') move(-1);if (event.key === 'ArrowRight') move(1)}}>
    <header className="photo-toolbar">
      <button className="icon-button" onClick={close} aria-label="Fechar foto" autoFocus><X /></button>
      <span role="status">{index + 1} de {photos.length}</span>
      <button className="icon-button" onClick={() => setZoom((value) => Math.max(1,value-.25))} aria-label="Diminuir zoom"><ZoomOut /></button>
      <button className="icon-button" onClick={() => setZoom((value) => Math.min(2,value+.25))} aria-label="Aumentar zoom"><ZoomIn /></button>
      {document.fullscreenEnabled && <button className="icon-button" onClick={fullscreen} aria-label="Alternar tela cheia"><Maximize /></button>}
    </header>
    <div className="photo-view" onTouchStart={(event) => { touch.current = event.touches[0]?.clientX ?? 0 }} onTouchEnd={(event) => {
      const delta = (event.changedTouches[0]?.clientX ?? touch.current) - touch.current
      if (zoom === 1 && Math.abs(delta) > 50) move(delta > 0 ? -1 : 1)
    }}>
      <div style={{ transform:'scale(' + zoom + ')' }} className="photo-frame"><Photo key={item.id} item={item} full /></div>
    </div>
    <footer className="photo-toolbar">
      <button className="icon-button" disabled={photos.length < 2} onClick={() => move(-1)} aria-label="Foto anterior"><ChevronLeft /></button>
      <span>{value(item,'caption')}</span>
      <button className="icon-button" disabled={photos.length < 2} onClick={() => move(1)} aria-label="Próxima foto"><ChevronRight /></button>
    </footer>
  </dialog>
}

export function Album() {
  const { id = '' } = useParams()
  const [selected,setSelected] = useState<number | null>(null)
  const [limit,setLimit] = useState(24)
  const albums = useRows('gallery',{eq:['id',id],limit:1})
  const photos = useRows('gallery_photos',{eq:['gallery_id',id],order:'sort_order',thenOrder:'created_at',ascending:true,limit})
  const item = albums.rows[0]
  const albumDepartment = useRows('departments',{eq:['id',value(item,'department_id')],limit:1,cachePublic:true})
  const displayTitle = item?.department_id && albumDepartment.rows[0] ? departmentAlbumName(albumDepartment.rows[0]) : value(item,'title')
  const isJubracAlbum = (value(item,'title') + ' ' + value(albumDepartment.rows[0],'title')).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().includes('jubrac')
  return <>
    <Link to={item?.department_id ? '/app/departamentos/' + value(item,'department_id') : '/app'} className="text-button"><ChevronLeft size={19} aria-hidden="true" /> Voltar</Link>
    <Collection data={albums} empty="Álbum não encontrado.">
      <PageHeading title={displayTitle}>{value(item,'description')}</PageHeading>
      {item?.department_id ? <InlineManagement department={value(item,'department_id')} tables={['gallery_photos']} title="Gerenciar fotos e vídeos deste álbum" recordFilter={['gallery_id',id]} defaults={{gallery_id:id,gallery_title:value(item,'title')}} /> : null}
      <Collection data={photos} empty="Este álbum ainda não contém fotos ou vídeos."><div className="cards home-section">{photos.rows.map((photo,index) =>
        <figure className="panel" key={photo.id}>
          {isGalleryVideoPath(photo.storage_path) ? <Photo item={photo} eager={index<4} /> : <button className="photo-open" type="button" onClick={() => setSelected(index)} aria-label={'Ampliar foto ' + (index + 1)}>
            <Photo item={photo} eager={index<4} />
          </button>}{photo.caption ? <figcaption>{value(photo,'caption')}</figcaption> : null}
        </figure>
      )}{isJubracAlbum && <figure className="panel stack jubrac-album-video"><figcaption>{"V\u00eddeo da JUBRAC"}</figcaption><iframe className="video" src="https://drive.google.com/file/d/1tOGvFRo4Bzw3te9py6ONir_c49U9Juv4/preview" title="V\u00eddeo do departamento JUBRAC" loading="lazy" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen /><iframe className="video" src="https://drive.google.com/file/d/1cP_B-tj9XtIzcuB3tuXoX8R1-wuAYG3u/preview" title="Video JUBRAC 2" loading="lazy" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen /><a className="text-button" href="https://drive.google.com/file/d/1tOGvFRo4Bzw3te9py6ONir_c49U9Juv4/view?usp=drive_link" target="_blank" rel="noopener noreferrer">Abrir no Google Drive</a><a className="text-button" href="https://drive.google.com/file/d/1cP_B-tj9XtIzcuB3tuXoX8R1-wuAYG3u/view?usp=drive_link" target="_blank" rel="noopener noreferrer">Abrir segundo video no Google Drive</a></figure>}</div></Collection>
      {photos.rows.length === limit && limit < 120 && <button className="button secondary" onClick={() => setLimit(limit+24)}>Carregar mais fotos</button>}
      {selected !== null && photos.rows[selected] && <Lightbox photos={photos.rows} initial={selected} close={() => setSelected(null)} />}
    </Collection>
  </>
}
