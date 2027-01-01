// Física de la pelota: gravedad, rozamiento con el aire, efecto, piques en el
// césped, rebotes en vidrio y malla, red y salida por encima del cerramiento.
// No usa Three.js ni el DOM, así se puede probar con Node (test/sim.mjs).
//
// Ejes: x a lo ancho (-5..5), y hacia arriba, z a lo largo (-10..10).
// La red está en z = 0; el equipo 0 (el tuyo) juega en z < 0.

export const R = 0.0335;            // radio de la pelota (m)
export const GRAVITY = 9.81;
export const HALF_W = 5;
export const HALF_L = 10;
export const SERVICE_Z = 6.95;      // línea de saque, medida desde la red
export const FENCE = 2.5;           // alto del alambrado lateral (el reglamento dice 3 m)

const DRAG = 0.016;                 // arrastre cuadrático (1/m)
const SPIN_ACCEL = 4;               // caída extra con liftado, o sustentación con cortado, a 20 m/s
// e: cuánta velocidad devuelve. grip: cuánto agarra a la pelota (0, resbala como en hielo)
const TURF = { e: 0.76, grip: 0.3 };   // FIP: soltada desde 2,54 m rebota entre 1,35 y 1,45 m
const GLASS = { e: 0.78, grip: 0.2, turn: 5 };   // turn: cuánto más se nota el giro en el vidrio que en el aire
const SPIN_SPEED = 7;               // con efecto 1, a qué velocidad gira el borde de la pelota (m/s)
const SPIN_KEEP = 0.1;              // cuánto giro le queda después de picar o de pegar en el vidrio
const MESH = { e: 0.3, keep: 0.55, jitter: 1.4 };
const STEP = 1 / 240;
// La faja de la red. Si la pelota la toca con la parte de abajo, la roza: pierde velocidad, salta un poco y puede pasar
export const TAPE = {
  low: 0.25,      // desde qué altura es un roce: centro de la pelota sobre la faja, en radios. Más abajo, la red la frena
  soft: 0.6,      // cuánto empuja la faja: cede, así que menos que algo duro
};

export const netHeight = x => 0.88 + 0.04 * Math.min(1, (x / HALF_W) ** 2);
export const sideOf = z => (z < 0 ? 0 : 1);

// Cerramiento: fondos con 3 m de vidrio y malla hasta 4 m;
// laterales con vidrio escalonado (3 m y 2 m) y alambrado de 2,5 m en el centro.
export function wallAt(kind, along) {
  if (kind === 'back') return { glass: 3, top: 4 };
  const a = Math.abs(along);
  if (a >= 8) return { glass: 3, top: 4 };
  if (a >= 6) return { glass: 2, top: FENCE };
  return { glass: 0, top: FENCE };
}

export const createBall = () => ({ x: 0, y: 1, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, active: false, out: false, rolling: false });

// Vuelo libre durante h segundos, sin choques
export function fly(b, h) {
  const speed = Math.hypot(b.vx, b.vy, b.vz);
  const hs = Math.hypot(b.vx, b.vz);
  b.vx -= DRAG * speed * b.vx * h;
  b.vz -= DRAG * speed * b.vz * h;
  b.vy -= (GRAVITY + DRAG * speed * b.vy + SPIN_ACCEL * b.spin * hs / 20) * h;
  b.x += b.vx * h; b.y += b.vy * h; b.z += b.vz * h;
}

// Avanza dt segundos y agrega a `events` lo que pasó:
// floor (pique), wall (pared), net (red; con `over`, la rozó y pasó), cross (pasó la red), out (salió), stop (se frenó).
// `speed` es con cuánta velocidad chocó (m/s): lo usan el sonido y el dibujo, no las reglas.
export function stepBall(b, dt, events = [], rand = Math.random) {
  const n = Math.max(1, Math.ceil(dt / STEP - 1e-9));
  const h = dt / n;
  for (let i = 0; i < n && b.active; i++) {
    const pz = b.z;
    if (b.rolling) roll(b, h, events);
    else fly(b, h);
    if (!b.out) {
      net(b, pz, events);
      if (Math.abs(b.x) + R > HALF_W && b.vx * b.x > 0) wall(b, 'side', events, rand);
      if (Math.abs(b.z) + R > HALF_L && b.vz * b.z > 0) wall(b, 'back', events, rand);
    }
    if (b.y < R && b.vy < 0) floor(b, events);
    if (b.out && (Math.abs(b.x) > 14 || Math.abs(b.z) > 20)) b.active = false;
  }
  return events;
}

// A qué altura estaba la pelota justo sobre la red: el paso la deja un poco más allá
export const atNet = b => b.y - b.vy * b.z / b.vz;

function net(b, pz, events) {
  if ((pz < 0) === (b.z < 0) || Math.abs(b.x) > HALF_W) return;
  const dir = pz < 0 ? 1 : -1;   // hacia dónde va la pelota, y hacia dónde empuja a la red
  const over = (atNet(b) - netHeight(b.x)) / R;   // 1: pasa justo sin tocar
  if (over < 1 && over >= TAPE.low) {
    if (!b.blind) graze(b, over, dir, events);
    else events.push({ type: 'cross', to: sideOf(b.z) });
  } else if (over < 1) {
    const speed = Math.abs(b.vz);
    b.z = pz < 0 ? -R : R;
    b.vz *= -0.1; b.vx *= 0.3; b.vy = Math.min(b.vy, 0) * 0.3;
    b.spin = 0;
    events.push({ type: 'net', x: b.x, y: b.y, speed, dir });
  } else {
    events.push({ type: 'cross', to: sideOf(b.z) });
  }
}

// El roce empuja a la pelota hacia arriba y hacia atrás: mucho si le da de lleno, apenas si la acaricia
function graze(b, over, dir, events) {
  const up = over, back = Math.sqrt(1 - over * over);
  const into = b.vz * dir * back - b.vy * up;   // con cuánta velocidad se mete en la faja
  if (into > 0) {
    b.vz -= dir * back * into * TAPE.soft;
    b.vy += up * into * TAPE.soft;
    b.spin *= 0.3;
  }
  const passes = b.vz * dir > 0;
  if (!passes) b.z = -dir * R;   // muy bombeada: no le alcanza y vuelve a caer de su lado
  if (into > 0) events.push({ type: 'net', x: b.x, y: b.y, speed: into, dir, over: passes });
  if (passes) events.push({ type: 'cross', to: sideOf(b.z) });
}

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// Cuánta velocidad devuelve: un choque muy fuerte aplasta más la pelota y devuelve un poco menos
const bounce = (surface, impact) => surface.e + clamp((7 - impact) * 0.01, -0.01, 0.03);

// Cuánto frena una superficie a la pelota que la toca resbalando a `slip` m/s y choca a `impact`.
// Si llega de punta, agarra y pierde parte de la velocidad; si llega rasante, patina y casi no la pierde.
const rub = (surface, impact, slip) => Math.min(surface.grip * (1 + surface.e) * impact, 0.3 * slip);

// Contra el vidrio la liftada trepa y la cortada se cae. n: el eje que choca; a: el que va a lo largo de la pared
function glassBounce(b, n, a) {
  const hs = Math.hypot(b.vx, b.vz), impact = Math.abs(b[n]);
  const turn = clamp(b.spin * GLASS.turn, -1, 1) * SPIN_SPEED;
  const into = turn * impact / hs, along = turn * b[a] / hs;   // el giro, hacia la pared y a lo largo
  const slipY = b.vy - into, slip = Math.hypot(slipY, b[a]) || 1, k = rub(GLASS, impact, slip) / slip;
  b.vy -= k * slipY;
  b[a] -= k * b[a];
  b[n] *= -bounce(GLASS, impact);
  // Vuelve para el otro lado, pero sigue girando igual: la que iba liftada ahora va cortada
  const back = Math.hypot(b.vx, b.vz) || 1;
  b.spin = clamp((along * b[a] - (into + 1.5 * k * slipY) * Math.abs(b[n])) / back / SPIN_SPEED * SPIN_KEEP, -1, 1);
}

function wall(b, kind, events, rand) {
  const w = wallAt(kind, kind === 'side' ? b.z : b.x);
  const side = sideOf(b.z);
  if (b.y > w.top) { b.out = true; events.push({ type: 'out', side }); return; }
  const glass = b.y < w.glass;
  const [n, a] = kind === 'side' ? ['vx', 'vz'] : ['vz', 'vx'];
  const speed = Math.abs(b[n]);
  if (kind === 'side') b.x = Math.sign(b.x) * (HALF_W - R);
  else b.z = Math.sign(b.z) * (HALF_L - R);
  if (glass) glassBounce(b, n, a);
  else {
    // La malla devuelve poco y hacia cualquier lado: sólo se altera lo tangencial
    b[n] *= -MESH.e;
    b[a] = b[a] * MESH.keep + (rand() - 0.5) * MESH.jitter;
    b.vy = b.vy * MESH.keep + (rand() - 0.5) * MESH.jitter * 0.6;
    b.spin = 0;
  }
  events.push({ type: 'wall', side, glass, kind, speed });
}

function floor(b, events) {
  const inside = !b.out && Math.abs(b.x) <= HALF_W && Math.abs(b.z) <= HALF_L;
  const impact = -b.vy;
  b.y = R;
  if (impact < 0.6) {
    // Ya casi no pica: empieza a rodar
    b.vy = 0;
    if (!b.rolling) {
      b.rolling = true;
      if (inside) events.push({ type: 'floor', x: b.x, z: b.z, side: sideOf(b.z), soft: true, speed: impact });
    }
    return;
  }
  // El liftado sale hacia adelante y el cortado se frena. Un tiro rasante patina; uno que cae de punta se clava más
  const hs = Math.hypot(b.vx, b.vz), turn = b.spin * SPIN_SPEED, slip = hs - turn;
  const lost = Math.sign(slip) * rub(TURF, impact, Math.abs(slip));
  const keep = hs > 0 ? Math.max(0.1, 1 - lost / hs) : 0;
  b.vy = impact * bounce(TURF, impact);
  b.vx *= keep; b.vz *= keep;
  b.spin = clamp((turn + 1.5 * lost) / SPIN_SPEED * SPIN_KEEP, -1, 1);
  if (inside) events.push({ type: 'floor', x: b.x, z: b.z, side: sideOf(b.z), speed: impact });
}

function roll(b, h, events) {
  const k = Math.max(0, 1 - 2.5 * h);
  b.vx *= k; b.vz *= k; b.vy = 0; b.y = R;
  b.x += b.vx * h; b.z += b.vz * h;
  if (Math.hypot(b.vx, b.vz) < 0.25) {
    b.active = false;
    if (!b.out) events.push({ type: 'stop', x: b.x, z: b.z, side: sideOf(b.z) });
  }
}

// Trayectoria prevista sin el azar de la malla (para la IA y la marca de pique).
// Tampoco avisa que va a rozar la red (blind): eso sorprende a todos.
export function predict(ball, seconds = 2.6, dt = 1 / 60) {
  const b = { blind: true, ...ball }, path = [], ev = [];
  for (let t = dt; t <= seconds && b.active; t += dt) {
    ev.length = 0;
    stepBall(b, dt, ev, () => 0.5);
    path.push({
      t, x: b.x, y: b.y, z: b.z, vy: b.vy, out: b.out,
      floor: ev.some(e => e.type === 'floor'),
      wall: ev.some(e => e.type === 'wall'),
      net: ev.some(e => e.type === 'net'),
    });
  }
  return path;
}
