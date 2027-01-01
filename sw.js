// Modo sin conexión: guarda la app (y Three.js la primera vez que se baja).
// Primero intenta la red, así se ven los cambios; si no hay conexión usa lo guardado.
const CACHE = 'padel-v50';
// Los modelos de modelos/ no van acá: pesan, y se guardan solos la primera vez que se usan
const APP = [
  'movimientos/pasos.js',
  'movimientos/defensa.js', 'src/view/defensa.js',
  './', 'index.html', 'style.css', 'park.css', 'icons/portada.svg', 'src/extras.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png',
  'src/main.js', 'src/game.js', 'src/physics.js', 'src/shots.js', 'src/power.js', 'src/rules.js', 'src/ai.js',
  'src/input.js', 'src/device.js', 'src/hud.js', 'src/sound.js', 'src/vibration.js', 'src/menu.js', 'src/roster.js', 'src/tournament.js', 'src/tournament-view.js',
  'src/daytime.js', 'src/view/lights.js', 'src/view/night.js', 'src/view/glow.js', 'src/view/court.js', 'src/view/reflections.js', 'src/view/stadium.js', 'src/view/camera.js', 'src/view/players.js', 'src/view/moves.js', 'src/view/hands.js', 'src/view/choque.js', 'src/view/ball.js', 'src/view/aim.js', 'src/view/character.js', 'src/view/model.js', 'src/view/clips.js', 'src/view/intro.js', 'src/errors.js',
  'movimientos/derecha.json', 'movimientos/reves.json', 'movimientos/volea-derecha.json', 'movimientos/volea-reves.json', 'movimientos/remate.json',
  'retratos/pajaro.webp', 'retratos/jochi.webp', 'retratos/paloma.webp', 'retratos/fer.webp', 'retratos/tincho.webp', 'retratos/gato.webp',
];

self.addEventListener('install', e => {
  e.waitUntil((async()=>{
    const cache=await caches.open(CACHE);
    await cache.addAll(APP);
    // Conserva los módulos verificados incluso en la primera instalación.
    const html=await (await cache.match('index.html')).text();
    const map=JSON.parse(html.match(/<script type="importmap">(.+?)<\/script>/)[1]);
    await Promise.allSettled(Object.entries(map.integrity).map(async ([url,integrity])=>{
      const res=await fetch(url,{integrity});
      if(res.ok) await cache.put(url,res);
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => /^padel-v\d+$/.test(k) && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const network=fetch(e.request);
  e.waitUntil(network.then(async res=>{
    if(res.ok) {
      const copy=res.clone();
      const cache=await caches.open(CACHE);
      await cache.put(e.request,copy);
    }
  }).catch(()=>{}));
  e.respondWith(network.catch(async()=>{
    const cache=await caches.open(CACHE);
    return await cache.match(e.request,{ignoreSearch:true}) || Response.error();
  }));
});
