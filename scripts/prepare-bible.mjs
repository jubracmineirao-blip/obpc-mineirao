
import fs from 'node:fs';
const source=fs.readFileSync('public/biblia/fonte/porbr2018_vpl.txt','utf8');
const names='Gênesis|Êxodo|Levítico|Números|Deuteronômio|Josué|Juízes|Rute|1 Samuel|2 Samuel|1 Reis|2 Reis|1 Crônicas|2 Crônicas|Esdras|Neemias|Ester|Jó|Salmos|Provérbios|Eclesiastes|Cantares|Isaías|Jeremias|Lamentações|Ezequiel|Daniel|Oseias|Joel|Amós|Obadias|Jonas|Miqueias|Naum|Habacuque|Sofonias|Ageu|Zacarias|Malaquias|Mateus|Marcos|Lucas|João|Atos|Romanos|1 Coríntios|2 Coríntios|Gálatas|Efésios|Filipenses|Colossenses|1 Tessalonicenses|2 Tessalonicenses|1 Timóteo|2 Timóteo|Tito|Filemom|Hebreus|Tiago|1 Pedro|2 Pedro|1 João|2 João|3 João|Judas|Apocalipse'.split('|');
const books=[];let count=0;
for(const line of source.split(/\r?\n/)){
 if(!line.trim())continue;
 const m=/^(\w+) (\d+):(\d+) (.*)$/.exec(line);if(!m)throw Error('Linha inválida');
 const [,id,c,v,text]=m;let b=books.find(b=>b.id===id);if(!b){b={id,name:names[books.length],chapters:[]};books.push(b)}
 b.chapters[+c-1]??=[];if(b.chapters[+c-1][+v-1]!==undefined)throw Error('Repetição');
 b.chapters[+c-1][+v-1]=text;count++;
}
// Na fonte VPL, Marcos 5:18 inclui também o texto do 19. Preservar sem dividir/recriar.
books.find(b=>b.id==='MAR').chapters[4][18]='';
if(books.length!==66)throw Error('Cânon incompleto');
for(const b of books)for(const ch of b.chapters)if(!ch||Object.keys(ch).length!==ch.length)throw Error('Lacuna '+b.id);
fs.writeFileSync('public/biblia/livre.json',JSON.stringify(books));
fs.writeFileSync('public/biblia/LICENCA.txt','Bíblia Livre — © 2018 Diego Santos, Mario Sérgio e Marco Teles.\nCreative Commons Atribuição 3.0 Brasil: https://creativecommons.org/licenses/by/3.0/br/\nFonte: https://ebible.org/porbr2018/copyright.htm\nDownload: https://ebible.org/Scriptures/porbr2018_vpl.zip em 24/12/2026.\nConversão VPL para JSON sem alterar o texto. Marcos 5:18 inclui 5:19 na fonte; Atos 28:29 aparece sem texto na edição. O leitor apresenta notas editoriais para esses casos.\n');
console.log({books:books.length,chapters:books.reduce((s,b)=>s+b.chapters.length,0),sourceLines:count});

