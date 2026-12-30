import {usePreferences} from '../lib/preferences'
import {useEffect,useMemo,useRef,useState,type FormEvent} from 'react'
import {External,Feedback} from './ui'
import { BookOpen, ChevronDown, Search, X } from 'lucide-react'
import {bibleCredit,bibleLicense} from '../lib/daily-verse'
import {BibleVerseFavoriteButton} from './Favorites'
import {bibleEditions,getBibleEdition,validateBible,type BibleBook} from '../lib/bible-editions'
import './BibleBookPicker.css'
import './BibleVerseDividers.css'
export type {BibleBook} from '../lib/bible-editions'
const normalized=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim()

function BookPicker({ books,index,onChange }:{books:BibleBook[];index:number;onChange:(index:number)=>void}){
 const root=useRef<HTMLDivElement>(null)
 const [open,setOpen]=useState(false),[filter,setFilter]=useState('')
 useEffect(()=>{if(!open)return;const close=(event:PointerEvent)=>{if(!root.current?.contains(event.target as Node))setOpen(false)};document.addEventListener('pointerdown',close);return()=>document.removeEventListener('pointerdown',close)},[open])
 const query=normalized(filter)
 const sections=[{label:'Antigo Testamento',items:books.slice(0,39).map((book,i)=>({book,index:i}))},{label:'Novo Testamento',items:books.slice(39).map((book,i)=>({book,index:i+39}))}]
 const choose=(next:number)=>{onChange(next);setFilter('');setOpen(false)}
 return <div ref={root} className="bible-book-picker">
  <span className="bible-picker-label">Livro</span>
  <button type="button" className="bible-book-trigger" aria-haspopup="dialog" aria-expanded={open} onClick={()=>setOpen(!open)}><span><BookOpen size={18} aria-hidden="true" />{books[index]?.name}</span><ChevronDown size={18} aria-hidden="true"/></button>
  {open&&<div className="bible-book-popover" role="dialog" aria-label="Escolher livro da Bíblia">
   <label className="bible-book-search"><Search size={18} aria-hidden="true"/><span className="sr-only">Pesquisar um livro bíblico</span><input autoFocus type="search" placeholder="Pesquisar livro…" value={filter} onChange={event=>setFilter(event.target.value)} onKeyDown={event=>{if(event.key==='Escape'){setOpen(false);setFilter('')}}}/><button type="button" aria-label="Fechar seleção de livro" onClick={()=>{setOpen(false);setFilter('')}}><X size={17}/></button></label>
   <div className="bible-book-results">{sections.map(section=>{const items=section.items.filter(({book})=>normalized(book.name).includes(query));if(!items.length)return null;return <section className="bible-book-section" key={section.label}><h3>{section.label}</h3>{items.map(({book,index:bookIndex})=><button type="button" key={book.id} className={bookIndex===index?'is-current':''} aria-current={bookIndex===index?'true':undefined} onClick={()=>choose(bookIndex)}>{book.name}{bookIndex===index&&<span>Selecionado</span>}</button>)}</section>})}{query&&!sections.some(section=>section.items.some(({book})=>normalized(book.name).includes(query)))&&<p className="muted bible-book-empty">Nenhum livro encontrado.</p>}</div>
  </div>}
 </div>
}

export function BibleReader(){
 const preferences=usePreferences()
 const edition=preferences.bibleEdition || 'livre', size=Number(preferences.bibleSize || 20)
 const setEdition=(v:string)=>window.obpcPreferences.set('bibleEdition',v)
 const setSize=(v:number)=>window.obpcPreferences.set('bibleSize',String(v))
 const selected=getBibleEdition(edition)
 const [loaded,setLoaded]=useState<{edition:string;books:BibleBook[];error:string}>()
 const [retry,setRetry]=useState(0)
 const books=loaded?.edition===edition?loaded.books:[]
 const error=loaded?.edition===edition?loaded.error:''
 const [index,setIndex]=useState(0),[chapter,setChapter]=useState(1),[verse,setVerse]=useState(0)
 const [query,setQuery]=useState(''),[term,setTerm]=useState(''),[limit,setLimit]=useState(30),[message,setMessage]=useState(''),[searchOpen,setSearchOpen]=useState(false)
 useEffect(()=>{
  const controller=new AbortController();let timedOut=false
  setLoaded(undefined)
  if(!selected){setLoaded({edition,books:[],error:'Esta versão não está disponível para leitura.'});return}
  const timeout=window.setTimeout(()=>{timedOut=true;controller.abort()},30000)
  fetch(selected.file,{signal:controller.signal}).then(r=>{if(!r.ok)throw Error();return r.json()}).then(data=>{
   if(controller.signal.aborted)return
   validateBible(data);setLoaded({edition,books:data,error:''})
  }).catch(()=>{if(!controller.signal.aborted||timedOut)setLoaded({edition,books:[],error:'Não foi possível carregar '+selected.label+'. Tente novamente.'})}).finally(()=>window.clearTimeout(timeout))
  return()=>{window.clearTimeout(timeout);controller.abort()}
 },[retry,edition,selected])
 useEffect(()=>{const b=books[index];if(!b)return;if(chapter>b.chapters.length){setChapter(1);setVerse(0);setMessage('O capítulo selecionado não existe nesta edição.')}else if(verse>b.chapters[chapter-1].length){setVerse(0);setMessage('O versículo selecionado não existe nesta edição. Exibindo o capítulo completo.')}},[books,index,chapter,verse])
 const book=books[index]
 const results=useMemo(()=>{if(!term)return [];const needle=normalized(term);return books.flatMap((b,bi)=>b.chapters.flatMap((c,ci)=>c.flatMap((text,vi)=>normalized(text).includes(needle)?[{bi,ci,vi,text}]:[])))},[books,term])
 function go(b:number,c:number,v=0){setIndex(b);setChapter(c);setVerse(v);setTerm('');setMessage('')}
 useEffect(()=>{if(term)return;if(verse)document.getElementById('bible-verse-'+verse)?.scrollIntoView({block:'center'});else document.getElementById('bible-reading')?.scrollIntoView({block:'start'})},[index,chapter,verse,term])
 function search(e:FormEvent){e.preventDefault();setMessage('');setLimit(30);const q=normalized(query),match=/^(.*?)\s+(\d+)(?:\s*:\s*(\d+)|\s+(\d+))?$/.exec(q);const name=match?match[1].trim():q
 const aliases:Record<string,string>={gn:'Gênesis',ex:'Êxodo',lv:'Levítico',nm:'Números',dt:'Deuteronômio',js:'Josué',jz:'Juízes',rt:'Rute',sl:'Salmos',salmo:'Salmos',pv:'Provérbios',ec:'Eclesiastes',is:'Isaías',jr:'Jeremias',mt:'Mateus',mc:'Marcos',lc:'Lucas',jo:'João',at:'Atos',rm:'Romanos','1co':'1 Coríntios','2co':'2 Coríntios',gl:'Gálatas',ef:'Efésios',fp:'Filipenses',cl:'Colossenses',hb:'Hebreus',tg:'Tiago',ap:'Apocalipse'}
 const target=normalized(aliases[name.replace(/\s/g,'')]||name)
 const bi=books.findIndex(b=>normalized(b.name)===target||normalized(b.id)===name)
 if(bi>=0){const c=match?Number(match[2]):1,v=match?Number(match[3]||match[4]||0):0;if(c<1||c>books[bi].chapters.length||v>books[bi].chapters[c-1].length){setMessage('Esta referência não existe nesta edição.');return}go(bi,c,v);return}
 const matches=books.map((b,i)=>({b,i})).filter(({b})=>normalized(b.name).startsWith(q))
 if(matches.length===1){go(matches[0].i,1);return}
 setTerm(query.trim())
 }
 function step(change:number){if(!book)return;const c=chapter+change;if(c<1&&index>0)go(index-1,books[index-1].chapters.length);else if(c>book.chapters.length&&index<65)go(index+1,1);else if(c>=1&&c<=book.chapters.length)go(index,c)}
 return <section className="home-section stack bible-reader"><h2>Bíblia</h2><p className="bible-edition-note">Bíblia Livre</p>{error?<Feedback error>{error}<button className="text-button" onClick={()=>setRetry(retry+1)}>Tentar novamente</button></Feedback>:!book?<Feedback>Carregando Bíblia…</Feedback>:<>
 
 <div className="toolbar bible-controls"><BookPicker books={books} index={index} onChange={next=>go(next,1)}/>
 <label>Capítulo<select id="bible-chapter-select" aria-label="Capítulo" value={chapter} onChange={e=>go(index,Number(e.target.value))}>{book.chapters.map((_,i)=><option key={i} value={i+1}>{i+1}</option>)}</select></label>
 <label>Versículo<select aria-label="Versículo" value={verse} onChange={e=>go(index,chapter,Number(e.target.value))}>{book.chapters[chapter-1].map((_,i)=><option key={i} value={i+1}>{i+1}</option>)}</select></label><div className="bible-search-toggle">{searchOpen&&<form className="bible-search toolbar" role="search" onSubmit={search}><label>Pesquisar livro, referência ou texto<input autoFocus type="search" placeholder="João 3:16 ou uma palavra" value={query} onChange={e=>setQuery(e.target.value)} required/></label><button className="button primary">Pesquisar</button></form>}<button type="button" className="icon-button" aria-label={searchOpen?"Fechar pesquisa":"Pesquisar na Bíblia"} title="Pesquisar na Bíblia" aria-expanded={searchOpen} onClick={()=>{setSearchOpen(!searchOpen);setTerm("")}}>{searchOpen?<X size={22}/>:<Search size={22}/>}</button></div></div>
 {query.trim()&&<div className="bible-book-suggestions" aria-label="Sugestões de livros" aria-live="polite">{books.map((b,i)=>({b,i})).filter(({b})=>normalized(b.name).includes(normalized(query))).map(({b,i})=><button className="button secondary" key={b.id} onClick={()=>{go(i,1);setQuery("");document.getElementById("bible-chapter-select")?.focus()}}>{b.name}</button>)}</div>}{message&&<Feedback error>{message}</Feedback>}
 {term?<section className="stack" aria-label="Resultados da Bíblia"><h3>{results.length} resultados para “{term}”</h3>{results.slice(0,limit).map(r=><button className="panel bible-result" key={r.bi+'-'+r.ci+'-'+r.vi} onClick={()=>go(r.bi,r.ci+1,r.vi+1)}><strong>{books[r.bi].name} {r.ci+1}:{r.vi+1}</strong><span>{r.text}</span></button>)}{results.length>limit&&<button className="button secondary" onClick={()=>setLimit(limit+30)}>Ver mais resultados</button>}<button className="text-button" onClick={()=>setTerm('')}>Voltar à leitura</button></section>:<>
 <article id="bible-reading" data-edition={edition} className="panel bible-chapter" style={{fontSize:size}}><h3>{book.name} {chapter}</h3>{book.chapters[chapter-1].map((text,i)=><p id={'bible-verse-'+(i+1)} key={i} className={verse===i+1?'selected-verse':''}><sup>{i+1}</sup><span className="bible-verse-content"><span className="bible-verse-text">{text||<em>{edition==='livre'&&book.id==='MAR'?'O texto deste versículo está incluído no versículo 18 nesta edição.':'Esta edição não apresenta texto para este versículo.'} <a href={book.id==='MAR'?'https://ebible.org/porbr2018/MRK05.htm':edition==='livre'?'https://ebible.org/porbr2018/ACT28.htm':'https://ebible.org/poronbv/'} target="_blank" rel="noopener noreferrer">Consultar a fonte</a></em>}</span><BibleVerseFavoriteButton edition={edition} bookId={book.id} bookName={book.name} chapter={chapter} verse={i + 1} body={text || ''} /></span></p>)}</article>
 <div className="button-row bible-navigation"><button className="button secondary" disabled={index===0&&chapter===1} onClick={()=>step(-1)}>Capítulo anterior</button><button className="button primary" disabled={index===65&&chapter===book.chapters.length} onClick={()=>step(1)}>Próximo capítulo</button></div></>}
 </>}</section>
}

