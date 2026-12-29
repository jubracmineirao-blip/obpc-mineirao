import {socialWhatsApp} from '../lib/social-contact'
import { useState } from 'react'
import QRCode from 'qrcode'
import { Copy, HeartHandshake, Pencil } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Collection, Feedback, Image, PageHeading } from '../components/ui'
import { useAuth } from '../auth/AuthProvider'
import { useRows, value } from '../lib/data'
import { staticPix } from '../lib/pix'

export function Contributions(){const [open,setOpen]=useState(false),[choice,setChoice]=useState("");const info=useRows("church_settings",{limit:1});const donation=socialWhatsApp(value(info.rows[0],"social_whatsapp"),"Olá, paz do senhor eu gostaria de fazer uma doação.");return <><section className="contributions-hero"><div className="contributions-hero-content"><span className="contributions-hero-icon" aria-hidden="true"><HeartHandshake size={28}/></span><PageHeading title="Contribuições"/><button className="button gold contributions-cta" onClick={()=>setOpen(!open)} aria-expanded={open}>CONTRIBUIR</button></div></section>{open&&<div className="button-row home-section contributions-options"><button className="button secondary" onClick={()=>setChoice("institutional_pix")}>OFERTA</button><button className="button secondary" onClick={()=>setChoice("donation_options")}>AÇÃO SOCIAL</button>{donation?<a className="button secondary" href={donation} target="_blank" rel="noopener noreferrer">DOAÇÃO</a>:<p>O contato oficial para doações está indisponível.</p>}</div>}{open&&choice&&<PixCard key={choice} table={choice}/>}</>}
function PixCard({table}:{table:string}) {
 const data=useRows(table,{limit:1,...(table==="donation_options"?{eq:["destination","Ação Social"] as [string,string]}:{})}),item=data.rows[0]
 const key=value(item,'pix_key'),auth=useAuth()
 const [amount,setAmount]=useState('')
 const [generated,setGenerated]=useState<{code:string;image:string}>()
 const [notice,setNotice]=useState<{text:string;error:boolean}>()
 const [busy,setBusy]=useState(false)
 const suggestions=value(item,'suggested_amounts').split(',').map(Number).filter(n=>Number.isFinite(n)&&n>0)
 async function copy(text:string) {
  setNotice(undefined)
  try{await navigator.clipboard.writeText(text);setNotice({text:'Copiado com sucesso!',error:false})}
  catch{setNotice({text:'Não foi possível copiar. Selecione o texto e copie pelo dispositivo.',error:true})}
 }
 async function generate(){
  setBusy(true);setGenerated(undefined);setNotice(undefined)
  try{const code=staticPix(key,value(item,'recipient'),value(item,'merchant_city'),amount)
   const image=await QRCode.toDataURL(code,{width:360,margin:4,errorCorrectionLevel:'M'})
   setGenerated({code,image})
  }catch(error){setNotice({text:error instanceof Error?error.message:'Não foi possível gerar o código.',error:true})}
  finally{setBusy(false)}
 }
 return <><h2 className="home-section">{table==="donation_options"?"Ação Social":"Oferta"}</h2>
 {auth.managementMode&&auth.profile?.role==='admin'&&auth.profile.status==='approved'&&<Link className="button secondary" to={"/app/painel/"+table}><Pencil size={18}/> Editar PIX e QR Code</Link>}
 <Collection data={data} empty="As informações institucionais estão indisponíveis."><section className="panel stack pix-panel">
 <HeartHandshake size={32}/><h2>{value(item,'display_name')||value(item,'recipient')}</h2>
 {Boolean(item?.qr_url)&&<Image url={item.qr_url} className="pix-qr" alt="QR Code oficial da igreja"/>}
 <p>{value(item,table==='donation_options'?'description':'contribution_description')}</p>{table==="donation_options"&&value(item,"pix_email")&&<p>E-mail: {value(item,"pix_email")}</p>}{!key&&<Feedback>O PIX da Ação Social ainda não foi configurado pela gestão.</Feedback>}<p>Chave PIX</p><p className="pix-key">{key}</p>
 <button className="button gold" disabled={!key} onClick={()=>void copy(key)}><Copy size={20}/> Copiar chave PIX</button>
 <div className="button-row">{suggestions.map(n=><button key={n} className="button secondary" onClick={()=>{setAmount(n.toFixed(2));setGenerated(undefined)}}>R$ {n.toFixed(2).replace('.',',')}</button>)}</div>
 <label>Valor em reais<input inputMode="decimal" placeholder="0,00" value={amount} onChange={e=>{setAmount(e.target.value);setGenerated(undefined)}} maxLength={12}/></label>
 <button className="button primary" disabled={busy||!key} onClick={()=>void generate()}>{busy?'Gerando…':'Gerar PIX com este valor'}</button>
 {generated&&<><img src={generated.image} className="pix-qr" alt="QR Code PIX com o valor escolhido"/><label>PIX Copia e Cola<textarea aria-label="PIX Copia e Cola" readOnly value={generated.code} rows={4}/></label><button className="button gold" onClick={()=>void copy(generated.code)}>Copiar código PIX</button></>}
 {notice&&<Feedback error={notice.error}>{notice.text}</Feedback>}
 <p>PIX estático. O aplicativo prepara o código, mas não processa nem confirma pagamentos. Confira o beneficiário e o valor no aplicativo do banco.</p>
 </section></Collection></>
}
