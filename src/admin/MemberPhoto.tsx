export function MemberPhoto({name}:{path?:unknown;name:string}){return <span className="avatar" aria-hidden="true">{name.trim().slice(0,1).toLocaleUpperCase('pt-BR') || 'M'}</span>}
