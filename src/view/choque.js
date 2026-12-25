// El festejo "choque los 5": el que lo tiene (festejo 'choque' en roster.js) y su compañero se juntan y chocan las palmas
// izquierdas (en la derecha está la pala). Sólo pasa en el dibujo: en game.js los jugadores no se mueven.
import * as THREE from 'three';
import { clamp01, smooth } from './moves.js';

const AWAY = 0.27, SIDE = 0.15;   // dónde se para cada uno: separado del punto del choque, y corrido a su derecha (m)
const SPEED = 4.2, PUSH = 22;     // cuánto corren para juntarse (m/s) y cuánto aceleran (m/s²)
const HIGH = 0.5;                 // el choque, por encima de los hombros (m): arriba de la cabeza
const COCK = 0.24, STRIKE = 0.16; // la mano espera atrás (m) y pega en este tiempo (s)
const OPEN = 0.12;                // y abierta hacia su costado, así no le queda delante de la cara (m)
const HOLD = 0.07;                // lo que dura el contacto (s)
const APART = 0.6;                // después del choque cada uno da un paso atrás (m)
const clamp = THREE.MathUtils.clamp;
const shoulderA = new THREE.Vector3(), shoulderB = new THREE.Vector3();
const scenes = new WeakMap();     // el choque en curso de cada partido

// Arma el encuentro: quiénes van, dónde se juntan y dónde se para cada uno
function plan(views, game) {
  if (game.singles || (game.state !== 'point' && game.state !== 'match') || !(game.last?.winner >= 0)) return null;
  if (game.state === 'point' && !game.last.info?.game) return null;
  const { winner } = game.last;
  const first = game.players.findIndex((p, i) => p.team === winner && views[i].festejo === 'choque');
  if (first < 0) return null;
  const second = game.players.findIndex((p, i) => i !== first && p.team === winner);
  const a = game.players[first], b = game.players[second];
  // Vos caminás menos, así la cámara no te pierde
  const share = a.human ? 0.3 : b.human ? 0.7 : 0.5;
  const x = clamp(a.x + (b.x - a.x) * share, -3.8, 3.8);
  const z = (winner === 0 ? -1 : 1) * clamp(Math.abs(a.z + (b.z - a.z) * share), 1, 9);
  const way = Math.sign(b.x - a.x) || 1;   // quedan enfrentados a lo ancho, para que se vea desde atrás
  const actors = [[first, way], [second, -way]].map(([i, dir]) => ({
    i, dir, x: game.players[i].x, z: game.players[i].z, vx: 0, vz: 0, yaw: game.players[i].yaw,
    spot: { x: x - dir * AWAY, z: z + dir * SIDE },
  }));
  return { actors, meet: new THREE.Vector3(x, 0, z), raise: 0, strike: 0, hit: null, time: game.timer, last: game.last };
}

// Antes de animar a los jugadores, en cada cuadro. Devuelve true en el momento en que chocan las manos.
// Deja en cada vista `actor` (dónde dibujarlo) y `five` (qué está haciendo).
// Van, levantan la mano, pegan, rebotan, se separan un paso mirando a la cámara y cada uno sigue con su festejo.
export function highFive(views, game, dt) {
  let scene = scenes.get(game);
  const over = (game.state === 'point' || game.state === 'match') && scene?.last === game.last;
  if (!over) {
    scene = game.timer > 0.25 || game.state === 'match' ? plan(views, game) : null;
    scenes.set(game, scene);
  }
  for (const v of views) v.actor = v.five = null;
  if (!scene) return false;

  // En el punto manda el reloj del partido (así la pausa lo frena); al terminar el partido, ese reloj se detiene
  const now = game.state === 'match' ? scene.time + dt : game.timer;
  const step = clamp(now - scene.time, 0, 0.1);
  scene.time = now;

  const since = scene.hit === null ? -1 : now - scene.hit;
  const leave = since > 0.3;                        // ya chocaron: cada uno para su lado
  let far = 0;
  for (const a of scene.actors) {
    // Mientras le falta camino a lo largo va más abierto, así no se rozan al cruzarse
    const wide = leave ? APART : Math.min(0.5, Math.abs(a.spot.z - a.z) * 0.6);
    const tx = a.spot.x - a.dir * wide, dx = tx - a.x, dz = a.spot.z - a.z, d = Math.hypot(dx, dz);
    const want = Math.min(leave ? 1.8 : SPEED, d * 9);
    const ax = (d > 0.01 ? dx / d * want : 0) - a.vx, az = (d > 0.01 ? dz / d * want : 0) - a.vz;
    const k = Math.min(1, PUSH * step / (Math.hypot(ax, az) || 1));
    a.vx += ax * k; a.vz += az * k;
    a.x += a.vx * step; a.z += a.vz * step;
    const face = a.dir * Math.PI / 2;
    // Caminando mira para donde va; para chocar, al compañero; después gira hacia la cámara (mirando a -z)
    a.yaw = since >= 0 ? face + smooth(0.3, 0.85, since) * Math.atan2(Math.sin(Math.PI - face), Math.cos(Math.PI - face))
      : d > 0.45 ? Math.atan2(a.vx, a.vz) : face;
    far = Math.max(far, d);
  }

  // Levantan la mano llegando, y recién pegan cuando están los dos en su lugar
  if (since < 0) {
    if (far < 0.3) scene.raise = Math.min(1, scene.raise + step / 0.22);
    // y ya girados uno hacia el otro (si no, el brazo cruza por donde no es)
    const facing = scene.actors.every(a => Math.cos(views[a.i].root.rotation.y - a.dir * Math.PI / 2) > 0.97);
    if (scene.raise >= 1 && far < 0.07 && (facing || scene.strike > 0)) scene.strike += step / STRIKE;
    const [a, b] = scene.actors;
    views[a.i].joints.lSh.getWorldPosition(shoulderA);
    views[b.i].joints.lSh.getWorldPosition(shoulderB);
    if (scene.raise < 1 || far >= 0.07) scene.meet.y = (shoulderA.y + shoulderB.y) / 2 + HIGH;
  }
  const clap = scene.hit === null && scene.strike >= 1;
  if (clap) scene.hit = now;

  // back: cuánto está la mano atrás del punto del choque (m); open: cuánto a su costado. Pega acelerando y rebota enseguida.
  const t = scene.hit === null ? -1 : now - scene.hit;
  const bounce = t < 0 ? 0 : 1 - (1 - clamp01((t - HOLD) / 0.16)) ** 2;
  const wait = 1 - Math.min(1, scene.strike) ** 2;
  const back = t < 0 ? COCK * wait : 0.17 * bounce, open = t < 0 ? OPEN * wait : 0.24 * bounce;
  const raise = t < 0 ? scene.raise : 1 - smooth(0.24, 0.4, t);
  const hop = t < 0 ? 0 : Math.sin(Math.PI * clamp01(t / 0.3));
  for (const [n, a] of scene.actors.entries()) {
    const v = views[a.i], p = game.players[a.i];
    v.actor = { ...p, x: a.x, z: a.z, vx: a.vx, vz: a.vz, yaw: a.yaw, swing: null, prep: null };
    v.five = {
      raise: smooth(0, 1, raise), arm: t < 0 ? smooth(0, 1, raise) : 1, hop, after: t > 0.4 ? t - 0.4 : null,
      then: n ? v.festejo : 'arriba',   // el primero es el dueño del choque
      // mirando a a.dir en x, su izquierda es -a.dir en z
      at: scene.meet.clone().add({ x: -a.dir * back, y: 0, z: -a.dir * open }),
      normal: new THREE.Vector3(a.dir, 0, 0),
    };
  }
  return clap;
}
