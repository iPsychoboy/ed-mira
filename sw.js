const C='ghaseel-v6', F=['./','index.html','style.css','app.js','extras.js','extras.css','qr.js','bg.png','cat3d.js','config.js','manifest.webmanifest','icon-180.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(F).then(()=>c.add('fonts.css').catch(()=>{}))).then(()=>skipWaiting())));
self.addEventListener('fetch',e=>{ if(e.request.method!=='GET'||!e.request.url.startsWith(location.origin))return;
  e.respondWith(fetch(e.request).then(r=>{if(r.ok){const x=r.clone();caches.open(C).then(c=>c.put(e.request,x))}return r}).catch(()=>caches.match(e.request)))});
