// Only the two public files of this app. No pair links, user records or Firebase responses.
const prefix='snow-holidays-app-shell-';
const files={"index.html":"3c604d33dd82e4e7d4d676b33cb22e9382fe64b9b0f637840679a1965b620469","manifest.webmanifest":"f3924e6fd0b84478d209350f705a4f5b3470d0bb5b862896c647ce20572c1335"};
const cacheName=prefix+'caa4d64206b651c97384';
const root=self.registration.scope;
const urlFor=name=>new URL(name,root).href;
async function verified(name){
 const response=await fetch(urlFor(name),{cache:'no-store',redirect:'error',credentials:'omit'});
 if(response.status!==200||response.type!=='basic')throw Error('Shell unavailable');
 const bytes=await response.clone().arrayBuffer();
 const digest=await crypto.subtle.digest('SHA-256',bytes);
 const hex=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
 if(hex!==files[name])throw Error('Waiting for matching deployment');
 return response
}
let preparing=null;
async function prepare(){
 if(preparing)return preparing;
 preparing=(async()=>{
  const cache=await caches.open(cacheName);
  const missing=[];
  for(const name of Object.keys(files))if(!await cache.match(urlFor(name)))missing.push(name);
  const results=await Promise.all(missing.map(verified));
  for(const [i,name] of missing.entries())await cache.put(urlFor(name),results[i]);
 })();
 try{return await preparing}finally{preparing=null}
}
self.addEventListener('install',event=>event.waitUntil(prepare().then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const name of await caches.keys())if(name.startsWith(prefix)&&name!==cacheName)await caches.delete(name);
 await self.clients.claim()
})()));
self.addEventListener('message',event=>{
 if(event.data!=='snow-check'||!event.ports[0])return;
 event.waitUntil(prepare().then(()=>event.ports[0].postMessage(true),()=>event.ports[0].postMessage(false)))
});
self.addEventListener('fetch',event=>{
 const request=event.request;
 if(request.method!=='GET')return;
 const url=new URL(request.url);
 const path=url.origin+url.pathname;
 const file=path===root||path===urlFor('index.html')?'index.html':path===urlFor('manifest.webmanifest')?'manifest.webmanifest':null;
 if(!file)return;
 event.respondWith((async()=>{
  const hit=await caches.match(urlFor(file),{cacheName}).catch(()=>null);
  if(!hit)return fetch(request);
  if(!self.navigator.onLine||file!=='index.html')return hit;
  // First try the latest release. Do not replace the verified cache on navigation.
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),1700);
  try{
   const fresh=await fetch(request,{cache:'no-store',signal:controller.signal});
   return fresh.ok&&!fresh.redirected&&fresh.headers.get('Content-Type')?.includes('text/html')?fresh:hit
  }catch{return hit}finally{clearTimeout(timer)}
 })())
});
