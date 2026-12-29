import { useEffect,useState,useCallback } from 'react'
import { database,errorMessage } from './supabase'
export function useRpc<T>(name:string,args:Record<string,unknown>,initial:T) {
 const key=JSON.stringify(args)
 const [version,setVersion]=useState(0)
 const [result,setResult]=useState<{key:string;data:T;error:string}>()
 const refresh=useCallback(()=>setVersion(v=>v+1),[])
 useEffect(()=>{
  let active=true
  void Promise.resolve(database().rpc(name,JSON.parse(key))).then(({data,error})=>{
   if(active) setResult({key,data:error?initial:data as T,error:error?errorMessage(error):''})
  }).catch(error=>{if(active)setResult({key,data:initial,error:errorMessage(error)})})
  return ()=>{active=false}
 },[name,key,version])
 return {data:result?.key===key?result.data:initial,error:result?.key===key?result.error:'',loading:result?.key!==key,refresh}
}
