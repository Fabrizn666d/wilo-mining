// Solo recursos estáticos. No almacena API, expedientes, cookies o HTML del ERP.
const CACHE='wilo-field-static-v10-1'
const SHELL=['/offline.html','/field.js','/vault.js','/offline-domain.js','/domain.js','/field.css','/manifest.webmanifest','/assets/inter.woff2','/assets/cerro.svg','/assets/field-192.png','/assets/field-512.png']
const paths=new Set(SHELL)
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(CACHE)
 for(const p of SHELL){
  const r=await fetch(p,{cache:'reload',redirect:'error',credentials:'same-origin'})
  const type=r.headers.get('content-type')||''
  if(!r.ok||r.redirected||p.endsWith('.js')&&!type.includes('javascript')||p.endsWith('.css')&&!type.includes('css')||p.endsWith('.html')&&!type.includes('html'))throw Error('No se pudo preparar '+p)
  if(p==='/offline.html'&&!(await r.clone().text()).includes('id="fieldRoot"'))throw Error('La libreta requiere acceso al sitio.')
  await cache.put(p,r)
 }
 await self.skipWaiting()
})()))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const name of await caches.keys())if(name.startsWith('wilo-field-static-')&&name!==CACHE)await caches.delete(name)
 await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
 const req=event.request,url=new URL(req.url)
 if(req.method!=='GET'||url.origin!==self.location.origin||url.search||!paths.has(url.pathname))return
 event.respondWith((async()=>{
  const cache=await caches.open(CACHE)
  const cached=await cache.match(url.pathname)
  return cached||fetch(req)
 })())
})

