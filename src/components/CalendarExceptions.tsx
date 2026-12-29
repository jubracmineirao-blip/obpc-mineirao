import {useState} from 'react'
import {Editor} from '../admin/Editor'
import {modules} from '../admin/modules'
import {type Row,notifyContentChange,value} from '../lib/data'
import {database,errorMessage} from '../lib/supabase'
import {Feedback} from './ui'
export function CalendarExceptions({day,rows,exceptions}:{day:string;rows:Row[];exceptions:Row[]}){
 const [editing,setEditing]=useState<Row|null|undefined>(),[error,setError]=useState('')
 const module={...modules.find(m=>m.table==='calendar_exceptions')!,fields:modules.find(m=>m.table==='calendar_exceptions')!.fields.map(f=>f.name==='occurrence_id'?{...f,type:'select' as const,options:[{value:'*',label:'Toda a programação deste dia'},...rows.map(r=>({value:r.id,label:value(r,'title')}))]}:f)}
 async function restore(id:string){if(!window.confirm('Restaurar a programação removendo esta exceção?'))return;const r=await database().from('calendar_exceptions').delete().eq('id',id).select('id').single();if(r.error)setError(errorMessage(r.error));else notifyContentChange('calendar_exceptions')}
 return <div className="stack"><button className="button secondary" onClick={()=>setEditing(editing===undefined?null:undefined)}>Cancelar programação / publicar aviso</button>{editing!==undefined&&<Editor key={day+(editing?.id||'new')} module={module} row={editing} defaults={{exception_date:day,occurrence_id:'*',title:'Programação cancelada'}} onSaved={()=>{setEditing(undefined);notifyContentChange('calendar_exceptions')}}/>}{exceptions.map(e=><div key={e.id}><strong>{value(e,'title')}</strong><div className="button-row"><button className="text-button" onClick={()=>setEditing(e)}>Editar aviso</button><button className="text-button" onClick={()=>void restore(e.id)}>Restaurar programação</button></div></div>)}{error&&<Feedback error>{error}</Feedback>}</div>
}