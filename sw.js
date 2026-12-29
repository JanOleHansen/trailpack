// Bump CACHE whenever a file in SHELL changes, or installed apps keep the old copy.
const CACHE='trailpack-v3',DATA='trailpack-data';
const SHELL=['./','index.html','privacy.html','style.css','mobile.css','manifest.webmanifest',
 'icons/icon-192.png','icons/icon-512.png','icons/maskable-512.png','icons/apple-touch-icon.png',
 ...['ui','i18n','store','map','photos','gear','food','profile','trips','route','snap','extras','hikes','estimates','group','friends','app','account','security','auth','mobile','mobile-map','icons'].map(n=>`js/${n}.js`)];
const LEAFLET='https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/';
const LIBS=[...['leaflet.min.css','leaflet.min.js','images/layers.png','images/layers-2x.png'].map(f=>LEAFLET+f),
 'https://cdn.jsdelivr.net/npm/exifr@7.1.3/dist/lite.umd.js',
 'https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400;500;600;700&display=swap'];
const STATIC_HOSTS=['cdnjs.cloudflare.com','cdn.jsdelivr.net','fonts.googleapis.com','fonts.gstatic.com'];
const ROOT=new URL('./',self.location).pathname;
// signed-in reads that are worth having offline; searches and every non-GET always go to the network
const OFFLINE_API=/^api\/(state|groups|friends|hikes|photos)(\/|$)/;

self.addEventListener('install',e=>e.waitUntil((async()=>{
 const cache=await caches.open(CACHE);
 await cache.addAll(SHELL.map(u=>new Request(u,{cache:'reload'})));
 await Promise.allSettled(LIBS.map(u=>cache.add(u))); // a CDN hiccup must not block installing
 await self.skipWaiting()})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith('trailpack-')&&key!==CACHE&&key!==DATA)await caches.delete(key);
 await self.clients.claim()})()));

async function cacheFirst(request,key=request){
 const cache=await caches.open(CACHE),hit=await cache.match(key,{ignoreVary:true});
 if(hit)return hit;
 const response=await fetch(request);
 if(response.ok)cache.put(key,response.clone()).catch(()=>{});
 return response}

async function networkFirst(event){
 const cache=await caches.open(DATA),hit=await cache.match(event.request);
 const network=fetch(event.request).then(async response=>{
  if(response.status===401)await caches.delete(DATA);
  else if(response.ok)await cache.put(event.request,response.clone()).catch(()=>{});
  return response});
 event.waitUntil(network.catch(()=>{}));
 if(!hit)return network;
 // weak signal or a failing host: use the saved copy
 return Promise.race([network.then(r=>r.status>=500?hit:r),new Promise(done=>setTimeout(done,8000,hit))]).catch(()=>hit)}

self.addEventListener('fetch',e=>{
 const {request}=e,url=new URL(request.url);
 if(request.method!=='GET')return;
 if(url.origin!==self.location.origin){if(STATIC_HOSTS.includes(url.hostname))e.respondWith(cacheFirst(request));return}
 const path=url.pathname.slice(ROOT.length);
 if(path.startsWith('api/')){if(OFFLINE_API.test(path))e.respondWith(networkFirst(e));return}
 if(SHELL.includes(path||'./'))e.respondWith(cacheFirst(request,path||'./'))});
