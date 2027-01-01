// Golpes: cada tipo tiene su forma de trayectoria (velocidad, altura y efecto).
// solveShot calcula la velocidad inicial para que la pelota pique en el objetivo,
// usando la misma física del juego (con aire y efecto), y la sube si no pasa la red.
import { R, GRAVITY, fly, atNet, netHeight, predict } from './physics.js';

// depth: dónde pica, medido desde la red (m). spin: + liftado, - cortado.
export const SHOTS = {
  golpe:  { depth: [5.6, 8.4], speed: [16, 21], spin: 0.35 },                   // drive o volea
  globo:  { depth: [7.4, 9.0], apex: [4.6, 7.6], speed: [14, 18], spin: 0.1 },  // alto; si sale corto, se remata
  // El remate pica cerca de la red y sale disparado para arriba: puede irse por encima del fondo
  remate: { depth: [2.0, 4.5], speed: [22, 28], spin: 0 },
  dejada: { depth: [1.0, 2.2], speed: [6, 11], spin: -0.9 },                    // corta, se muere al picar
  // Volea o pelota cómoda cerca de la red: más rápida que un golpe desde el fondo
  ataque: { depth: [4.8, 8.0], speed: [17, 22], spin: 0.1 },
  saque:  { depth: [4.4, 6.3], speed: [12.5, 14.5], spin: 0.25 },               // de abajo, al cuadro cruzado
};

const MIN_CLEAR = 0.12;   // margen mínimo sobre la red (m)
const lerp = ([a, b], k) => a + (b - a) * k;

// Vuela hasta que la pelota baja al piso: dónde cae y con cuánto margen pasó la red
function flight(from, vx, vy, vz, spin) {
  const b = { x: from.x, y: from.y, z: from.z, vx, vy, vz, spin };
  let clear = Infinity, t = 0;
  while (t < 8) {
    const pz = b.z;
    fly(b, 1 / 240); t += 1 / 240;
    if ((pz < 0) !== (b.z < 0)) clear = atNet(b) - R - netHeight(b.x);
    if (b.y <= R && b.vy < 0) break;
  }
  return { x: b.x, z: b.z, t, clear };
}

// Velocidad inicial para ir desde `from` (la pelota) hasta `to` (el pique).
// k (0..1) elige dentro del rango de velocidad o altura de ese golpe.
// power multiplica la velocidad: sale de la potencia del jugador (src/roster.js).
export function solveShot(type, from, to, k = 0.5, power = 1) {
  const cfg = SHOTS[type];
  const dx = to.x - from.x, dz = to.z - from.z;
  const d = Math.max(0.5, Math.hypot(dx, dz)), ux = dx / d, uz = dz / d;
  const reach = (hs, vy) => {
    const f = flight(from, ux * hs, vy, uz * hs, cfg.spin);
    return { along: (f.x - from.x) * ux + (f.z - from.z) * uz, clear: f.clear };
  };
  const velocity = (hs, vy) => ({ vx: ux * hs, vy, vz: uz * hs, spin: cfg.spin });

  if (cfg.apex) {
    // Globo: se fija la altura máxima y se busca la velocidad horizontal
    for (let apex = lerp(cfg.apex, k), i = 0; i < 4; i++, apex += 1) {
      const vy = Math.sqrt(2 * GRAVITY * Math.max(0.5, apex - from.y));
      let lo = 0.5, hi = 30, r;
      for (let j = 0; j < 18; j++) {
        const mid = (lo + hi) / 2;
        r = reach(mid, vy);
        if (r.along < d) lo = mid; else hi = mid;
      }
      if (r.clear > MIN_CLEAR) return velocity((lo + hi) / 2, vy);
    }
  }

  // Resto: velocidad horizontal fija (se baja si no pasa la red) y se busca la vertical
  let hs = type === 'dejada' ? Math.min(cfg.speed[1], Math.max(cfg.speed[0], d * 0.85)) : lerp(cfg.speed, k) * power;
  let best = null;
  for (let i = 0; i < 7; i++, hs *= 0.88) {
    let lo = -0.8 * hs, hi = 0.75 * hs, r;
    for (let j = 0; j < 18; j++) {
      const mid = (lo + hi) / 2;
      r = reach(hs, mid);
      if (r.along < d) lo = mid; else hi = mid;
    }
    best = velocity(hs, (lo + hi) / 2);
    if (r.clear > MIN_CLEAR) return best;
  }
  return best;
}

// El mismo tiro, pero más alto o más bajo para que cruce la red justo a esa altura.
// over: centro de la pelota sobre la faja, en radios (menos de 1, la toca)
export function skimNet(from, v, over) {
  let lo = v.vy - 12, hi = v.vy + 12;
  for (let j = 0; j < 24; j++) {
    const mid = (lo + hi) / 2, { clear } = flight(from, v.vx, mid, v.vz, v.spin);
    if (clear === Infinity || clear < (over - 1) * R) lo = mid; else hi = mid;   // Infinity: picó antes de llegar
  }
  return { ...v, vy: (lo + hi) / 2 };
}

// Remate ganador: busca un pique que la saque de la cancha por arriba (por tres o por cuatro).
// Sólo sale si la pelota está alta y cerca de la red. Devuelve null si desde ahí no se puede.
export function winningSmash(from, dir, aim, power = 1) {
  const tries = [];
  for (const x of [aim * 3.5, Math.sign(aim || 1) * 4.2]) for (const k of [1, 0.3]) for (const depth of [2, 2.8, 3.6, 4.4, 5.2]) tries.push([x, depth, k]);
  for (const [x, depth, k] of tries) {
    const v = solveShot('remate', from, { x, y: R, z: dir * depth }, k, power);
    let bounces = 0;
    for (const p of predict({ ...from, ...v, active: true, out: false, rolling: false, blind: false }, 1.8)) {
      if (p.net || (bounces === 0 && p.wall)) break;
      if (p.floor && ++bounces > 1) break;
      if (p.out) { if (bounces === 1) return v; break; }
    }
  }
  return null;
}
