/* Break Fruit — service worker.
   Regras:
   - Código (HTML/JS/CSS/manifest/SVG): rede primeiro, cache só se estiver offline. Assim uma atualização
     publicada chega na hora, sem precisar subir o número do cache a cada correção.
   - Resto (sons, imagens): cache primeiro.
   - A instalação NÃO falha se um arquivo da lista estiver faltando (antes um 404 derrubava o SW inteiro). */
const CACHE_NAME='break-fruit-shell-v31';
const APP_FILES=['./','./index.html','./i18n.js','./loader.js','./audio-data.js','./share-card.js','./ranking.js','./narrator.js','./nickname-filter.js','./manifest.webmanifest','./break-fruit-icon.svg','./break-fruit-icon-192.png','./break-fruit-icon-512.png','./install-break-fruit.svg'];
const FONTS='break-fruit-fonts-v1';
const CODE=/\.(?:html|js|css|webmanifest|svg)$/i;

self.addEventListener('install',event=>{
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache=>Promise.allSettled(APP_FILES.map(f=>cache.add(f))))
      .then(()=>self.skipWaiting())
  );
});

self.addEventListener('activate',event=>{
  event.waitUntil(
    caches.keys()
      .then(keys=>Promise.all(keys.filter(k=>k.startsWith('break-fruit-shell-')&&k!==CACHE_NAME).map(k=>caches.delete(k))))
      .then(()=>self.clients.claim())
  );
});

self.addEventListener('fetch',event=>{
  const req=event.request,url=new URL(req.url);
  if(req.method!=='GET')return;
  if(url.origin!==self.location.origin){   // fontes do Google: guardadas na primeira visita online
    if(/^fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)){
      event.respondWith(caches.open(FONTS).then(async c=>{const hit=await c.match(req);const net=fetch(req).then(r=>{if(r&&(r.status===200||r.type==='opaque'))c.put(req,r.clone());return r}).catch(()=>null);return hit||(await net)||Response.error()}));
    }
    return;
  }
  if(req.headers.has('range'))return; // áudio/vídeo em pedaços: deixa o navegador resolver

  const isPage=req.mode==='navigate',isCode=isPage||CODE.test(url.pathname)||url.pathname.endsWith('/');
  if(isCode){
    event.respondWith(
      fetch(req,{cache:'no-cache'})
        .then(res=>{
          if(res.status===200){const copy=res.clone();caches.open(CACHE_NAME).then(c=>c.put(isPage?'./index.html':req,copy))}
          return res;
        })
        .catch(()=>caches.match(isPage?'./index.html':req).then(hit=>hit||Response.error()))
    );
    return;
  }
  event.respondWith(
    caches.match(req).then(hit=>hit||fetch(req).then(res=>{
      if(res.status===200){const copy=res.clone();caches.open(CACHE_NAME).then(c=>c.put(req,copy))}
      return res;
    }))
  );
});
