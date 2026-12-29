import { InlineManagement } from '../components/InlineManagement'
import { SocialLinks } from '../components/PublicSocial'
import { PageHeading, Collection } from '../components/ui'
import { useRows } from '../lib/data'
import { ExternalLink } from 'lucide-react'
export function SocialNetworks() {const data = useRows('church_settings',{limit:1,cachePublic:true});return <><PageHeading title="Redes Sociais" /><InlineManagement tables={["church_settings"]} title="Editar redes sociais e imagens" /><Collection data={data} empty="Contatos ainda não publicados."><div className="social-page"><SocialLinks church={data.rows[0]} /><a className="button site-obpc-button" href="https://sites.google.com/view/obpc-vila-mineirao/obpc-vila-mineir%C3%A3o" target="_blank" rel="noopener noreferrer">SITE OBPC - MINEIRÃO <ExternalLink size={18} aria-hidden="true" /></a></div></Collection></>}
