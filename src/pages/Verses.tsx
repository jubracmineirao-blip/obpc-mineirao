import { BibleReader } from '../components/BibleReader'
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { FavoriteButton } from '../components/Favorites'
import { Collection, External, Feedback, PageHeading } from '../components/ui'
import { useRows, value, type Row } from '../lib/data'
import { churchDate, formatDate } from '../lib/format'
import { bibleCredit, bibleLicense, useDailyVerse } from '../lib/daily-verse'

function VerseArt({ row }: { row: Row }) {
  const [notice,setNotice] = useState('')
  function download() {
    const canvas = document.createElement('canvas')
    canvas.width = 1080
    canvas.height = 1350
    const context = canvas.getContext('2d')
    if (!context) { setNotice('O navegador não conseguiu gerar a imagem.'); return }
    context.fillStyle = '#101e32'
    context.fillRect(0,0,1080,1350)
    context.fillStyle = '#e4bd70'
    context.font = '34px Georgia'
    context.fillText('OBPC Vila Mineirão',80,115)
    const body = value(row,'body')
    let font = 52
    let lines: string[] = []
    while (font >= 22) {
      context.font = font + 'px Georgia'
      lines = []
      let line = ''
      for (const word of body.split(/\s+/)) {
        if (line && context.measureText(line + ' ' + word).width > 900) { lines.push(line); line = word }
        else line += (line ? ' ' : '') + word
      }
      if (line) lines.push(line)
      if (lines.length * font * 1.35 <= 870) break
      font -= 3
    }
    if (font < 22) { setNotice('Este versículo é longo demais para a arte. Compartilhe o texto.'); return }
    context.fillStyle = '#fff'
    lines.forEach((line,index) => context.fillText(line,80,245 + index * font * 1.35,920))
    context.fillStyle = '#e4bd70'
    context.font = '38px Georgia'
    context.fillText(value(row,'reference'),80,1215,920)
    if (row.daily_position) {
      context.font = '22px Georgia'
      context.fillText(bibleCredit,80,1265,920)
      context.fillText(bibleLicense,80,1300,920)
    }
    canvas.toBlob((blob) => {
      if (!blob) { setNotice('Não foi possível gerar a imagem.'); return }
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = 'versiculo-obpc.png'
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url),1000)
      setNotice('Arte pronta para compartilhar.')
    },'image/png')
  }
  return <><button className="button secondary" onClick={download}>Baixar arte</button>{notice && <Feedback>{notice}</Feedback>}</>
}

export function VerseArchive() {
  const [params]=useSearchParams()
  const target=params.get("versiculo")
  const selected=useRows(target && /^[0-9a-f-]{36}$/i.test(target) ? "verses" : "",{eq:["id",target || ""],limit:1})
  const daily=useDailyVerse()
  const featured=daily.rows[0]
  return <>
    <PageHeading title="Versículo do dia" />
    {featured ? <section className="verse verse-archive-card">
      {featured.verse_date ? <p className="verse-date">{formatDate(value(featured,'verse_date'))}</p> : null}
      <blockquote>{value(featured,'body')}</blockquote><h2>{value(featured,'reference')}</h2>
      {featured.reflection ? <p className="prose-text">{value(featured,'reflection')}</p> : null}
      {featured.daily_position ? <External url={bibleLicense}>{bibleCredit}</External> : null}
      <div className="button-row verse-actions">

        <VerseArt row={featured} /><FavoriteButton kind="verse_id" id={featured.id} />
      </div>
    </section> : <Collection data={daily} empty="O versículo de hoje está indisponível."><span /></Collection>}
    {selected.rows[0] && selected.rows[0].id !== featured?.id && <section className="panel home-section stack"><h2>Versículo salvo</h2><h3>{value(selected.rows[0],"reference")}</h3><p>{value(selected.rows[0],"body")}</p><FavoriteButton kind="verse_id" id={selected.rows[0].id}/></section>}
    <BibleReader />
  </>
}
