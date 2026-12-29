export type BibleBook = { id: string; name: string; chapters: string[][] }

// Somente edições completas com fonte e autorização verificadas.
export const bibleEditions = [
 {id:'livre',label:'Bíblia Livre',title:'Bíblia Livre',file:'/biblia/livre.json'},
 {id:'onbv',label:'NBV — Nova Bíblia Viva (edição aberta 2007)',title:'Biblica® Open Nova Bíblia Viva™ — edição 2007',file:'/biblia/onbv.json'},
] as const
export function getBibleEdition(id:string) {
 return bibleEditions.find(edition=>edition.id===id)
}
const ids='GEN EXO LEV NUM DEU JOS JDG RUT 1SA 2SA 1KI 2KI 1CH 2CH EZR NEH EST JOB PSA PRO ECC SOL ISA JER LAM EZE DAN HOS JOE AMO OBA JON MIC NAH HAB ZEP HAG ZEC MAL MAT MAR LUK JOH ACT ROM 1CO 2CO GAL EPH PHI COL 1TH 2TH 1TI 2TI TIT PHM HEB JAM 1PE 2PE 1JO 2JO 3JO JUD REV'.split(' ')
const chapters=[50,40,27,36,34,24,21,4,31,24,22,25,29,36,10,13,10,42,150,31,12,8,66,52,5,48,12,14,3,9,1,4,7,3,3,3,2,14,4,28,16,24,21,28,16,16,13,6,6,4,4,5,3,6,4,3,1,13,5,5,3,5,1,1,1,22]
export function validateBible(data:unknown): asserts data is BibleBook[] {
 if(!Array.isArray(data)||data.length!==ids.length)throw Error('Edição incompleta')
 for(const [i,b] of data.entries()){
  if(!b||b.id!==ids[i]||typeof b.name!=='string'||!b.name.trim()||!Array.isArray(b.chapters)||b.chapters.length!==chapters[i])throw Error('Livros ou capítulos inválidos')
  for(const c of b.chapters)if(!Array.isArray(c)||!c.length||Array.from(c).some(v=>typeof v!=='string'))throw Error('Versículos inválidos')
 }
}
