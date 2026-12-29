import {chromium} from 'playwright-core';
import fs from 'node:fs/promises';
const base='https://sites.google.com';
const first=base+'/view/obpc-vila-mineirao/obpc-vila-mineir%C3%A3o';
const browser=await chromium.launch({channel:'msedge',headless:true});
const page=await browser.newPage();
const results=[];const queue=[first];const seen=new Set();
await fs.mkdir('public/importacao-site',{recursive:true});
while(queue.length){
 const url=queue.shift();if(seen.has(decodeURI(url)))continue;seen.add(decodeURI(url));
 await page.goto(url,{waitUntil:'domcontentloaded',timeout:60000});
 const item=await page.evaluate(()=>({url:location.href,title:document.title,text:document.querySelector('main')?.innerText||document.body.innerText,
 links:[...document.querySelectorAll('a[href]')].map(a=>a.href),
 images:[...document.querySelectorAll('img')].map(i=>({src:i.src,alt:i.alt,context:i.closest('section')?.innerText||i.parentElement?.innerText||''})).filter(i=>(i.src.includes('googleusercontent') || i.src.includes('sitesv-images')))}));
 for(const l of item.links)if(l.startsWith('https://sites.google.com/view/obpc-vila-mineirao/'))queue.push(l.split('#')[0]);
 results.push(item);console.log(item.title,item.images.length);
 await fs.writeFile('public/importacao-site/manifest.json',JSON.stringify(results,null,2));
}
await browser.close();

