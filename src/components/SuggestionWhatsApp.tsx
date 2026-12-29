import {useState,type FormEvent} from 'react'
import {useRows,value} from '../lib/data'
import {socialWhatsApp} from '../lib/social-contact'
export function SuggestionWhatsApp(){
 const [text,setText]=useState(''),[error,setError]=useState(''),[web,setWeb]=useState('')
 const info=useRows('church_settings',{limit:1})
 function submit(event:FormEvent){event.preventDefault();setError('');const message=text.trim();if(!message){setError('Escreva sua sugestão antes de enviar.');return}
 const url=socialWhatsApp(value(info.rows[0],'social_whatsapp'),message);if(!url){setError('O contato oficial ainda não está disponível. Tente novamente mais tarde.');return}
 const source=new URL(url),phone=source.hostname==='wa.me'?source.pathname.slice(1):source.searchParams.get('phone')||''
 const fallback=new URL('https://web.whatsapp.com/send');fallback.searchParams.set('phone',phone);fallback.searchParams.set('text',message);setWeb(fallback.href)
 window.open(url,'_blank','noopener,noreferrer')
 }
 return <form className="stack" onSubmit={submit}><h3>ENVIAR UMA SUGESTÃO</h3><label className="suggestion-field"><span className="sr-only">Sua sugestão</span><textarea aria-label="Sua sugestão" value={text} onChange={e=>{setText(e.target.value);setError('');setWeb('')}} maxLength={3000} rows={4}/></label><button className="button primary" disabled={info.loading}>ENVIAR</button>{error&&<p role="alert">{error}</p>}{web&&<p>Revise e confirme no WhatsApp. Se não abriu, <a href={web} target="_blank" rel="noopener noreferrer">abrir WhatsApp Web</a>.</p>}</form>
}
