// Only public files of this app. No pair links, user records or Firebase responses.
const prefix='snow-holidays-app-shell-';
const files={"index.html":"09d9256602605e24f9edd578a1b170cb293b18b53d4d6320a346e1ceff80f96e","manifest.webmanifest":"5907b8816c748b91fb5748d513eed479e02f2bd2b36350e67c1ec6b45dbf9a97","icon-32.png":"b7a007d2391a0064438053a0e54b2ba38e861df49b1d3bf1116ee07655ff2f90","icon-180.png":"1e4b604c21d2830964ba42e23e4e8e7463a6b93cddfd49a1c8af4e780c607249","icon-192.png":"c5e72e4fd4dbdeb1c6c87dd037d490b1602b2be7b40f088f3cc7ed5447ec6bf1","icon-512.png":"22b389e60a0b13eb65f0d6df4b15962c9d8e8c1e880feebba10902cbc79d0a5d"};
const cacheName=prefix+'b8a496f8437cdfcab3a9';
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
 const file=path===root?'index.html':Object.keys(files).find(name=>path===urlFor(name));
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
