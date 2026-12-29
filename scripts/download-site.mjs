import fs from 'node:fs/promises';
const pages=JSON.parse(await fs.readFile('public/importacao-site/manifest.json','utf8'));
for(let p=0;p<pages.length;p++){
 for(let i=0;i<pages[p].images.length;i++){
 const item=pages[p].images[i]; if(item.local)continue; const src=item.src.replace(/=w\d+$/, '=s0');
 let r=await fetch(src);if(!r.ok)r=await fetch(item.src);if(!r.ok){item.error='HTTP '+r.status;console.log('Indisponível',p,i,r.status);continue;}
 const type=r.headers.get('content-type');const ext=type?.includes('png')?'png':type?.includes('webp')?'webp':'jpg';
 const file=p+'-'+i+'.'+ext;await fs.writeFile('public/importacao-site/'+file,Buffer.from(await r.arrayBuffer()));item.local='/importacao-site/'+file;
 }
 console.log(p,pages[p].images.length);
 await fs.writeFile('public/importacao-site/manifest.json',JSON.stringify(pages,null,2));
}
await fs.writeFile('public/importacao-site/indice.html','<meta charset="utf-8"><style>body{font:14px sans-serif}section{display:flex;flex-wrap:wrap}figure{margin:8px;width:180px}img{width:180px;height:140px;object-fit:contain}</style>'+pages.map((p,n)=>'<h2>'+n+' '+p.title+'</h2><section>'+p.images.filter(i=>i.local).map((i,k)=>'<figure><img src="'+i.local+'"><figcaption>'+n+'-'+k+'</figcaption></figure>').join('')+'</section>').join(''));

