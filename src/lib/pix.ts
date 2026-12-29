// BR Code estático: Manual de Padrões para Iniciação do Pix (Banco Central).
const ascii = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z0-9 $%*+\-./:]/g,'').trim()
const field = (id: string, text: string) => {
 if (text.length > 99) throw new Error('Informação PIX longa demais.')
 return id + String(text.length).padStart(2,'0') + text
}
export function crc16(text: string) {
 let crc = 0xffff
 for (const byte of new TextEncoder().encode(text)) {
  crc ^= byte << 8
  for (let bit=0;bit<8;bit++) crc = ((crc & 0x8000) ? (crc << 1) ^ 0x1021 : crc << 1) & 0xffff
 }
 return crc.toString(16).toUpperCase().padStart(4,'0')
}
export function staticPix(key: string, name: string, city: string, input: string) {
 if (!key.trim() || /[^\x21-\x7e]/.test(key) || key.length > 77) throw new Error('A chave PIX precisa ser conferida pela administração.')
 const merchant=ascii(name).slice(0,25), town=ascii(city).slice(0,15)
 if (!merchant || !town) throw new Error('Configure o nome e a cidade do beneficiário no painel.')
 const normalized=input.trim().replace(',','.')
 if (!/^\d{1,8}(\.\d{1,2})?$/.test(normalized) || Number(normalized)<=0) throw new Error('Informe um valor válido, com até duas casas decimais.')
 const payload=field('00','01')+field('26',field('00','br.gov.bcb.pix')+field('01',key.trim()))+field('52','0000')+field('53','986')+field('54',Number(normalized).toFixed(2))+field('58','BR')+field('59',merchant)+field('60',town)+field('62',field('05','***'))+'6304'
 return payload+crc16(payload)
}
