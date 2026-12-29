import { useEffect, useRef, useState } from "react"
import { ChevronLeft, ChevronRight, X } from "lucide-react"
import { GalleryImage, GalleryVideo, Image } from "./ui"
import { InlineManagement } from "./InlineManagement"
import { useRows, type Row } from "../lib/data"
import { useAuth } from "../auth/AuthProvider"
import { isGalleryVideoPath } from "../lib/media"

type Photo = Row & { image_url?: string | null; storage_path?: string | null; caption?: string | null; sort_order?: number | string }

export function HomePhotoGallery() {
  const auth = useAuth()
  const albums = useRows("gallery", {
    eq: ["category", "Fotos da igreja"],
    order: "created_at", ascending: true, limit: 30, relatedOrder: "sort_order", relatedThenOrder: "created_at",
    select: "id,title,category,created_at,is_public,department_id,gallery_photos(id,image_url,storage_path,caption,sort_order,created_at)",
  })
  const managementAlbums = useRows("gallery", {
    eq: ["title", "Fotos da igreja"], order: "created_at", ascending: true, limit: 1,
    select: "id,title,category,is_public,department_id",
  })
  const rail = useRef<HTMLDivElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const [selected, setSelected] = useState<Photo | null>(null)
  const homeAlbum = albums.rows.find((album) => album.title === "Fotos da igreja" && album.category === "Fotos da igreja" && album.is_public === true && !album.department_id)
  const managedAlbum = managementAlbums.rows.find((album) => album.category === "Fotos da igreja" && album.is_public === true && !album.department_id)
  const photos = (Array.isArray(homeAlbum?.gallery_photos) ? homeAlbum.gallery_photos as Photo[] : [])
    .sort((a, b) => Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0))

  useEffect(() => {
    if (selected && !dialog.current?.open) dialog.current?.showModal()
    if (!selected && dialog.current?.open) dialog.current.close()
  }, [selected])

  const largePhoto = selected?.storage_path && isGalleryVideoPath(selected.storage_path)
    ? <GalleryVideo path={selected.storage_path} className="home-photo-large gallery-video" alt={selected.caption || "Vídeo da igreja"} />
    : selected?.storage_path
      ? <GalleryImage path={selected.storage_path} className="home-photo-large" alt={selected.caption || "Fotografia da igreja"} eager />
    : selected?.image_url
      ? <Image url={selected.image_url} className="home-photo-large" alt={selected.caption || "Fotografia da igreja"} eager />
      : null

  return <section className="home-section home-photo-gallery" aria-labelledby="home-photo-gallery-title">
    <div className="section-heading">
      <h2 id="home-photo-gallery-title">Fotos da igreja</h2>
      <div className="button-row">
        <button className="icon-button" type="button" aria-label={"Fotos anteriores"} onClick={() => rail.current?.scrollBy({ left: -340, behavior: "smooth" })}><ChevronLeft /></button>
        <button className="icon-button" type="button" aria-label={"Pr\u00f3ximas fotos"} onClick={() => rail.current?.scrollBy({ left: 340, behavior: "smooth" })}><ChevronRight /></button>
      </div>
    </div>
      {managedAlbum && auth.managementMode && auth.profile?.status === "approved" && auth.profile.role === "admin" && <InlineManagement tables={["gallery_photos"]} title={"Adicionar fotos ou vídeos"} createOnOpen recordFilter={["gallery_id", String(managedAlbum.id)]} defaults={{ gallery_id: String(managedAlbum.id), gallery_title: String(managedAlbum.title) }} />}
    {albums.loading ? <div className="panel skeleton-status" role="status"><span>{"Carregando fotos\u2026"}</span><i aria-hidden="true" /><i aria-hidden="true" /></div> : albums.error ? <p className="empty">{"N\u00e3o foi poss\u00edvel carregar as fotografias."}</p> : photos.length === 0 ? <p className="empty">Nenhuma fotografia da igreja foi publicada ainda.</p> :
      <div className="home-photo-strip" ref={rail} aria-label="Galeria horizontal de fotografias">
        {photos.map((photo, index) => isGalleryVideoPath(photo.storage_path) ? <div className="panel home-photo-card home-video-card" key={photo.id}>
          <GalleryVideo path={String(photo.storage_path)} className="home-photo-preview gallery-video" alt={photo.caption || "Vídeo da igreja"} />
          {photo.caption && <span className="home-photo-caption">{photo.caption}</span>}
        </div> : <button type="button" className="panel home-photo-card" key={photo.id} onClick={() => setSelected(photo)}>
          {photo.storage_path
            ? <GalleryImage path={photo.storage_path} className="home-photo-preview" alt={photo.caption || "Fotografia da igreja"} eager={index < 8} />
            : <Image url={photo.image_url} className="home-photo-preview" alt={photo.caption || "Fotografia da igreja"} eager={index < 8} />}
          {photo.caption && <span className="home-photo-caption">{photo.caption}</span>}
        </button>)}
      </div>}
    <dialog ref={dialog} className="photo-dialog home-photo-dialog" aria-label="Fotografia ampliada" onCancel={(event) => { event.preventDefault(); setSelected(null) }}>
      <header className="photo-toolbar"><span>{selected?.caption || "Fotografia da igreja"}</span><button type="button" className="icon-button" aria-label="Fechar foto" onClick={() => setSelected(null)}><X /></button></header>
      {largePhoto}
    </dialog>
  </section>
}
