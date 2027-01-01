const VERSION = "firstmove-static-11";
const SCOPE = self.registration.scope;
const files = ["./","catalog.json","tree.json","manifest.webmanifest","pieces.svg","favicon.svg"].map(p=>new URL(p,SCOPE).href);
async function cacheOne(cache,url){
  const r=await fetch(url,{cache:"reload",credentials:"same-origin"});
  if(!r.ok||r.redirected) throw Error(url);
  await cache.put(url,r);
}
self.addEventListener("install",e=>e.waitUntil((async()=>{
  const c=await caches.open(VERSION);
  await Promise.all(files.map(p=>cacheOne(c,p)));
  await self.skipWaiting();
})()));
self.addEventListener("activate",e=>e.waitUntil((async()=>{
  for(const k of await caches.keys()) if(k.startsWith("firstmove-")&&k!==VERSION) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener("message",e=>{
  if(e.data?.type!=="warm") return;
  e.waitUntil((async()=>{
    try{
      const c=await caches.open(VERSION);
      const paths=(e.data.paths||[]).filter(p=>typeof p==="string"&&!p.includes(".."));
      await Promise.all(paths.map(async p=>{
        const url=new URL(p,location.origin).href;
        if(!(await c.match(url))) await cacheOne(c,url);
      }));
      await cacheOne(c,SCOPE);
      e.ports[0].postMessage(true);
    }catch{ e.ports[0].postMessage(false); }
  })());
});
self.addEventListener("fetch",e=>{
  const r=e.request,u=new URL(r.url);
  if(r.method!=="GET"||u.origin!==location.origin) return;
  if(r.mode==="navigate"){
    e.respondWith(fetch(r).catch(()=>caches.match(SCOPE,{ignoreVary:true})));
    return;
  }
  if(!u.href.startsWith(SCOPE)) return;
  e.respondWith((async()=>{
    const c=await caches.open(VERSION),hit=await c.match(r,{ignoreVary:true});
    if(hit) return hit;
    const res=await fetch(r);
    if(res.ok&&!res.redirected) await c.put(r,res.clone());
    return res;
  })());
});
