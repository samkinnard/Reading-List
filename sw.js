/* The Reading Room – service worker (offline support).
   - index.html: network-first (new versions arrive when online), cache fallback offline.
   - Icon, manifest and fonts (stored in fonts/): cache-first.
   - Bump VERSION when you want to force-clear old caches. */
const VERSION="rr-3.1";   // change with each release so phones refresh their saved copy
const CORE=["./","./index.html","./apple-touch-icon.png","./manifest.webmanifest","./fonts/figtree.woff","./fonts/newsreader.woff"];

self.addEventListener("install",e=>{
  e.waitUntil((async()=>{
    const c=await caches.open(VERSION);
    await Promise.all(CORE.map(u=>c.add(new Request(u,{cache:"reload"})).catch(()=>{})));
    self.skipWaiting();
  })());
});
self.addEventListener("activate",e=>{
  e.waitUntil((async()=>{
    for(const k of await caches.keys())if(k!==VERSION)await caches.delete(k);
    await self.clients.claim();
  })());
});
// Only this app's own page (scope root or index.html). Other pages under the scope pass through,
// so they can never overwrite the cached app (matters if hosted at a user-site root).
const BASE=new URL("./",self.registration.scope).pathname;
function isPage(req,url){return url.origin===location.origin&&(url.pathname===BASE||url.pathname===BASE+"index.html")}
async function networkFirst(req){
  const c=await caches.open(VERSION);
  try{
    const ctrl=new AbortController(),t=setTimeout(()=>ctrl.abort(),6000);
    const res=await fetch(req,{signal:ctrl.signal,cache:"no-cache"});clearTimeout(t);
    if(res&&res.ok){c.put("./index.html",res.clone())}
    return res;
  }catch(err){
    return (await c.match("./index.html"))||(await c.match("./"))||Response.error();
  }
}
async function cacheFirst(req){
  const c=await caches.open(VERSION);
  const hit=await c.match(req.url,{ignoreVary:true});if(hit)return hit;
  try{
    const res=await fetch(req);
    if(res&&res.ok)c.put(req.url,res.clone());
    return res}
  catch(err){return hit||Response.error()}
}
self.addEventListener("fetch",e=>{
  const req=e.request;if(req.method!=="GET")return;
  const url=new URL(req.url);
  if(isPage(req,url)){e.respondWith(networkFirst(req));return}
  if(url.origin===location.origin&&(/\/fonts\/[^/]+\.(ttf|woff2?)$/.test(url.pathname)||/\/(apple-touch-icon\.png|manifest\.webmanifest)$/.test(url.pathname))){e.respondWith(cacheFirst(req));return}
  if(url.origin===location.origin)e.respondWith(fetch(req).catch(async()=>(await caches.match(req))||Response.error()));
});
