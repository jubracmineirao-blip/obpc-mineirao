import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {youtubeVideoUrl} from '../src/lib/worship-playlist.ts'
test('Bíblia: 66 livros, 1189 capítulos, texto fiel à fonte autorizada',()=>{
 const books=JSON.parse(fs.readFileSync('public/biblia/livre.json','utf8'))
 assert.equal(books.length,66);assert.equal(books.reduce((s,b)=>s+b.chapters.length,0),1189)
 assert.equal(books[0].name,'Gênesis');assert.equal(books[38].name,'Malaquias');assert.equal(books[39].name,'Mateus');assert.equal(books[65].name,'Apocalipse')
 const source=fs.readFileSync('public/biblia/fonte/porbr2018_vpl.txt','utf8')
 for(const line of source.split(/\r?\n/)){if(!line.trim())continue;const [,id,c,v,body]=/^(\w+) (\d+):(\d+) (.*)$/.exec(line);assert.equal(books.find(b=>b.id===id).chapters[+c-1][+v-1],body)}
 const empty=[];for(const b of books)for(const [c,ch] of b.chapters.entries())for(const [v,text] of ch.entries()){assert.equal(typeof text,'string');if(!text)empty.push(b.id+' '+(c+1)+':'+(v+1))}
 assert.deepEqual(empty,['MAR 5:19','ACT 28:29'])
})
test('Vídeos individuais aceitam apenas identificadores e hosts oficiais',()=>{
 assert.equal(youtubeVideoUrl('https://youtu.be/abcdefghijk'),'https://www.youtube.com/watch?v=abcdefghijk')
 assert.equal(youtubeVideoUrl('https://www.youtube.com/shorts/abcdefghijk'),'https://www.youtube.com/watch?v=abcdefghijk')
 for(const input of ['http://youtu.be/abcdefghijk','https://youtube.com.attacker.test/watch?v=abcdefghijk','https://user:secret@youtube.com/watch?v=abcdefghijk','https://www.youtube.com/playlist?list=PLtest123456'])assert.equal(youtubeVideoUrl(input),undefined)
})


test('ONBV: edição aberta completa e fiel ao VPL',()=>{const books=JSON.parse(fs.readFileSync('public/biblia/onbv.json','utf8'));assert.equal(books.length,66);assert.equal(books.reduce((n,b)=>n+b.chapters.length,0),1189);for(const line of fs.readFileSync('public/biblia/fonte/onbv/poronbv_vpl.txt','utf8').split(/\r?\n/)){if(!line.trim())continue;const [,id,c,v,text]=/^(\w+) (\d+):(\d+) (.*)$/.exec(line);assert.equal(books.find(b=>b.id===id).chapters[+c-1][+v-1],text)}assert.notEqual(books[42].chapters[2][15],JSON.parse(fs.readFileSync('public/biblia/livre.json','utf8'))[42].chapters[2][15])})
