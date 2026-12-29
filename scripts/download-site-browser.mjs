import fs from 'node:fs/promises';import {chromium} from 'playwright-core';
const pages=JSON.parse(await fs.readFile('public/importacao-site/manifest.json','utf8'));
const browser=await chromium.launch({channel:'msedge',headless:true});const page=await browser.newPage();
for(let p=0;p<pages.length;p++){
 const captured=new Map();const capture=r=>{if(r.url().includes('sitesv-images')&&r.ok())captured.set(r.url(),r.body().catch(()=>null))};page.on('response',capture);
 await page.goto(pages[p].url,{waitUntil:'networkidle',timeout:60000});
 await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));await page.waitForTimeout(1000);
 const images=await page.locator('img').evaluateAll(a=>a.map(i=>({src:i.src,alt:i.alt})).filter(i=>i.src.includes('sitesv-images')));
 for(let i=0;i<images.length;i++){const item=images[i];let body=await captured.get(item.src);if(!body){const r=await page.request.get(item.src);if(r.ok())body=await r.body();}
 if(body){const file=p+'-'+i+'.img';await fs.writeFile('public/importacao-site/'+file,body);item.local='/importacao-site/'+file;}else item.error='Imagem indisponível';
 }
 page.off('response',capture);pages[p].images=images;console.log(p,images.filter(i=>i.local).length+'/'+images.length);
 await fs.writeFile('public/importacao-site/manifest.json',JSON.stringify(pages,null,2));
}
await fs.writeFile('public/importacao-site/indice.html','<meta charset="utf-8"><style>body{font:14px sans-serif}section{display:flex;flex-wrap:wrap}figure{margin:8px;width:180px}img{width:180px;height:140px;object-fit:contain}</style>'+pages.map((p,n)=>'<h2>'+n+' '+p.title+'</h2><section>'+p.images.map((i,k)=>'<figure><img src="'+i.local+'"><figcaption>'+n+'-'+k+'</figcaption></figure>').join('')+'</section>').join(''));
await browser.close();

