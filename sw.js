// Modo sin conexión: guarda la app (y Three.js la primera vez que se baja).
// Primero intenta la red, así se ven los cambios; si no hay conexión usa lo guardado.
const CACHE = 'padel-v27';
// Los modelos de modelos/ no van acá: pesan, y se guardan solos la primera vez que se usan
const APP = [
  './', 'index.html', 'style.css', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png',
  'src/main.js', 'src/game.js', 'src/physics.js', 'src/shots.js', 'src/power.js', 'src/rules.js', 'src/ai.js',
  'src/input.js', 'src/device.js', 'src/hud.js', 'src/sound.js', 'src/vibration.js', 'src/menu.js', 'src/roster.js', 'src/tournament.js', 'src/tournament-view.js',
  'src/daytime.js', 'src/view/lights.js', 'src/view/night.js', 'src/view/glow.js', 'src/view/court.js', 'src/view/stadium.js', 'src/view/camera.js', 'src/view/players.js', 'src/view/moves.js', 'src/view/hands.js', 'src/view/choque.js', 'src/view/ball.js', 'src/view/aim.js', 'src/view/character.js', 'src/view/model.js', 'src/view/clips.js', 'src/view/intro.js', 'src/errors.js',
  'movimientos/derecha.json', 'movimientos/reves.json', 'movimientos/volea-derecha.json', 'movimientos/volea-reves.json', 'movimientos/remate.json',
  'retratos/pajaro.webp', 'retratos/jochi.webp', 'retratos/paloma.webp', 'retratos/fer.webp', 'retratos/tincho.webp', 'retratos/gato.webp',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(APP)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request)
      .then(res => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(e.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true })),
  );
});
