// Las poses: espera, golpes, festejos y lamentos. Sólo son datos; players.js las anima.
//
// Cada articulación es [x, y, z] en radianes. Con el brazo colgando en 0:
//   x negativo lo levanta hacia adelante; z lo abre hacia el costado (derecho: negativo, izquierdo: positivo);
//   y lo barre de atrás hacia adelante cuando está abierto (derecho: positivo va hacia adelante).
// En la espalda (spine), y negativo gira hacia la derecha del jugador.

// Espera: inclinado, con la pala adelante. La mano izquierda va sola al cuello de la pala.
export const READY = {
  spine: [0.32, 0, 0], neck: [0, 0, 0],
  rSh: [-0.55, 0, -0.18], rEl: [-1.15, 0, 0], rHand: [-0.55, 0, 0.35],
  lSh: [-0.6, 0, 0.25], lEl: [-1.2, 0, 0],
};
export const JOINTS = Object.keys(READY);

// Cada golpe en tres momentos: preparación, impacto y terminación.
// En el impacto el brazo se corrige para que la pala llegue a la pelota.
const SWINGS = {
  derecha: [
    { spine: [0.15, -1.0, 0], rSh: [0, -0.45, -1.15], rEl: [-0.9, 0, 0], rHand: [0.35, 0, -0.3], lSh: [-1.25, 0, 0.1], lEl: [-0.35, 0, 0] },
    { spine: [0.2, 0.05, 0], rSh: [0, 0.45, -1.05], rEl: [-0.35, 0, 0], rHand: [0, 0, 0], lSh: [-0.7, 0, 0.6], lEl: [-1.2, 0, 0] },
    { spine: [0.15, 0.85, 0], rSh: [-0.5, 1.2, -1.35], rEl: [-1.4, 0, 0], rHand: [-0.3, 0, 0], lSh: [-0.2, 0, 0.55], lEl: [-1.3, 0, 0] },
  ],
  reves: [
    { spine: [0.18, 1.05, 0], rSh: [-0.75, 0, 0.45], rEl: [-1.25, 0, 0], rHand: [0, 0, 0.5], lSh: [-0.6, 0, 0.35], lEl: [-1.1, 0, 0] },
    { spine: [0.2, 0.15, 0], rSh: [-1.0, 0, 0.35], rEl: [-0.3, 0, 0], rHand: [0, 0, 0], lSh: [0.1, 0, 0.5], lEl: [-0.8, 0, 0] },
    { spine: [0.1, -0.6, 0], rSh: [-0.2, 0.35, -1.6], rEl: [-0.25, 0, 0], rHand: [0, 0, -0.2], lSh: [0.6, 0, 0.55], lEl: [-0.4, 0, 0] },
  ],
  remate: [
    { spine: [-0.22, -0.75, 0], rSh: [0, -0.35, -1.65], rEl: [0, 0, -1.65], rHand: [0.9, 0, 0], lSh: [-2.6, 0, 0.15], lEl: [-0.15, 0, 0] },
    { spine: [0.05, 0.05, 0], rSh: [-2.85, 0, -0.2], rEl: [-0.15, 0, 0], rHand: [0, 0, 0], lSh: [-1.2, 0, 0.35], lEl: [-1.3, 0, 0] },
    { spine: [0.55, 0.55, 0], rSh: [-0.6, 0, 0.4], rEl: [-0.35, 0, 0], rHand: [-0.3, 0, 0], lSh: [-0.2, 0, 0.45], lEl: [-1.4, 0, 0] },
  ],
  globo: [
    { spine: [0.38, -0.8, 0], rSh: [0.45, 0, -0.65], rEl: [-0.35, 0, 0], rHand: [0.3, 0, 0], lSh: [-1.0, 0, 0.25], lEl: [-0.5, 0, 0] },
    { spine: [0.3, 0, 0], rSh: [-0.45, 0, -0.5], rEl: [-0.2, 0, 0], rHand: [0, 0, 0], lSh: [-0.5, 0, 0.5], lEl: [-1.0, 0, 0] },
    { spine: [-0.08, 0.4, 0], rSh: [-2.5, 0, -0.1], rEl: [-0.55, 0, 0], rHand: [-0.2, 0, 0], lSh: [-0.3, 0, 0.55], lEl: [-1.1, 0, 0] },
  ],
  dejada: [
    { spine: [0.3, -0.55, 0], rSh: [0, -0.1, -1.0], rEl: [-1.3, 0, 0], rHand: [0.4, 0, -0.2], lSh: [-0.9, 0, 0.3], lEl: [-0.8, 0, 0] },
    { spine: [0.35, -0.05, 0], rSh: [-0.6, 0.2, -0.6], rEl: [-0.5, 0, 0], rHand: [0.3, 0, 0], lSh: [-0.6, 0, 0.5], lEl: [-1.1, 0, 0] },
    { spine: [0.35, 0.2, 0], rSh: [-0.95, 0.2, -0.3], rEl: [-0.6, 0, 0], rHand: [0.5, 0, 0], lSh: [-0.5, 0, 0.5], lEl: [-1.1, 0, 0] },
  ],
  saque: [
    { spine: [0.25, -0.65, 0], rSh: [0.75, 0, -0.45], rEl: [-0.2, 0, 0], rHand: [0.3, 0, 0], lSh: [-0.7, 0, -0.1], lEl: [-0.5, 0, 0] },
    { spine: [0.28, 0, 0], rSh: [-0.35, 0, -0.4], rEl: [-0.2, 0, 0], rHand: [0, 0, 0], lSh: [-0.4, 0, 0.5], lEl: [-1.0, 0, 0] },
    { spine: [0.1, 0.6, 0], rSh: [-1.7, 0, 0.35], rEl: [-0.7, 0, 0], rHand: [-0.2, 0, 0], lSh: [-0.1, 0, 0.5], lEl: [-1.1, 0, 0] },
  ],
};

export const clamp01 = v => Math.max(0, Math.min(1, v));
export const smooth = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// Mezcla dos poses; lo que a una le falta sale de la espera
export function mix(a, b, k) {
  const out = {};
  for (const j of JOINTS) {
    const va = a[j] ?? READY[j], vb = b[j] ?? READY[j];
    out[j] = va.map((v, i) => v + (vb[i] - v) * k);
  }
  return out;
}

export const BACKSWING = 0.17;   // segundos desde el fondo de la preparación hasta el impacto

// t: segundos respecto del impacto (negativo: todavía no le pegó). short: volea, con gesto corto
export function swingPose(kind, side, t, short) {
  let [prep, hit, end] = SWINGS[kind === 'golpe' ? side : kind] ?? SWINGS.derecha;
  if (short) { prep = mix(hit, prep, 0.55); end = mix(hit, end, 0.45); }
  if (t < -BACKSWING) return mix(prep, prep, 0);
  if (t < 0) return mix(prep, hit, (1 + t / BACKSWING) ** 2);
  return mix(hit, end, 1 - (1 - clamp01(t / 0.2)) ** 2.5);
}

// ---------- Después del punto ----------
// Cada una recibe los segundos que pasaron y devuelve la pose más, si hace falta:
//   jump (salto, m), crouch (cuánto se agacha, m), sway (cadera al costado, m) y step (pasos en el lugar, 0 a 1)
//   l y r: la mano izquierda o la derecha van a un lugar del cuerpo ('cabeza', 'cintura' o 'pecho'); k: cuánto (0 a 1)
//   palm: hacia dónde mira la palma derecha (0 adelante) · lFront: la izquierda mira hacia adelante (0 a 1)
//   hunch: cuánto se adelantan los hombros y drop: cuánto caen (m)
const { sin, abs, PI } = Math;
const loose = { rSh: [-0.15, 0, -0.2], rEl: [-0.5, 0, 0], rHand: [0, 0, 0] };   // brazo de la pala suelto

export const FESTEJOS = {
  // Puño apretado contra el pecho (el izquierdo: en la derecha está la pala). Entra de golpe y tiembla cada vez menos;
  // después respira hondo y cada tanto vuelve a apretar.
  punio: t => {
    const again = t < 1.2 ? -1 : (t - 1.2) % 1.6;                           // los apretones que siguen
    const loosen = again < 0 ? 0 : smooth(0, 0.32, again) * (1 - smooth(0.34, 0.46, again));
    const pull = smooth(0.02, 0.17, t) - 0.3 * loosen;
    const squeeze = again < 0.46 ? 0 : sin((again - 0.46) * 55) * Math.exp(-(again - 0.46) * 6);
    const shake = sin(t * 62) * Math.exp(-t * 2.2) * smooth(0.12, 0.2, t) + 0.6 * squeeze;
    const air = sin(t * 3.6) * smooth(0.5, 1, t);                            // la respiración
    return {
      pose: { spine: [0.14 + 0.2 * pull + 0.025 * shake - 0.06 * air, 0.12 + 0.02 * shake + 0.05 * sin(t * 1.3), 0], neck: [0.1 + 0.24 * pull + 0.07 * air, -0.1 + 0.08 * sin(t * 1.3), 0.02 * shake], rSh: [0.2 + 0.05 * air, 0, -0.28 - 0.05 * air], rEl: [-0.45, 0, 0], rHand: [0, 0, 0], lSh: [-0.6, 0, 0.4], lEl: [-1.9, 0, 0] },
      l: { at: 'pecho', k: smooth(0, 0.12, t), pull, shake }, hunch: 0.06 * pull, drop: -0.012 * air, sway: 0.025 * sin(t * 1.3) * smooth(0.5, 1, t), crouch: 0.035 + 0.04 * pull + 0.006 * shake + 0.012 * air,
    };
  },
  // Puño que bombea, con la mano arriba: el de los puntos comunes para quien no tiene el puño cerrado modelado
  bombeo: t => {
    const pump = abs(sin(t * 8)) * smooth(2.4, 1.6, t);
    return { pose: { spine: [0.1 + 0.14 * pump, 0.3, 0], neck: [-0.15, 0, 0], ...loose, lSh: [-1.5 + 0.5 * pump, 0, 0.55], lEl: [-1.75 - 0.3 * pump, 0, 0] }, crouch: 0.03 + 0.08 * pump };
  },
  // Saltito con el brazo libre arriba (Paloma, después de chocar los 5)
  arriba: t => {
    const hop = abs(sin(t * 5)), up = smooth(0, 0.3, t);   // up: el primer salto entra de a poco
    return { pose: { spine: [-0.06, 0.18 * sin(t * 2.5), 0], neck: [-0.2, -0.12 * sin(t * 2.5), 0], rSh: [-0.35 - 0.2 * hop, 0, -0.4], rEl: [-1.1, 0, 0], rHand: [0, 0, 0], lSh: [-2.85, 0, 0.3 + 0.2 * hop], lEl: [-0.3 - 1.1 * (1 - hop), 0, 0] }, jump: 0.15 * hop * up, crouch: 0.03 + 0.08 * (1 - hop) };
  },
  // Saltos con los brazos arriba
  brazos: t => {
    const hop = abs(sin(t * 6.2));
    return { pose: { spine: [-0.08, 0, 0], neck: [-0.25, 0, 0], rSh: [-2.85, 0, -0.35 - 0.12 * hop], rEl: [-0.25, 0, 0], rHand: [0, 0, 0], lSh: [-2.85, 0, 0.35 + 0.12 * hop], lEl: [-0.25, 0, 0] }, jump: 0.24 * hop, crouch: 0.1 * (1 - hop) };
  },
  // Doble bíceps
  musculo: t => {
    const flex = 0.5 + 0.5 * sin(t * 7), turn = 0.35 * sin(t * 2.4);
    return { pose: { spine: [0.02, turn, 0], neck: [0, -turn, 0], rSh: [0, 0.15, -1.6], rEl: [0, 0, -1.75 - 0.35 * flex], rHand: [0, 0, 0], lSh: [0, -0.15, 1.6], lEl: [0, 0, 1.75 + 0.35 * flex] }, crouch: 0.06 + 0.05 * flex };
  },
  // Avioncito, corriendo en el lugar
  avion: t => {
    const tilt = 0.32 * sin(t * 3.2);
    return { pose: { spine: [0.3, 0, tilt], neck: [-0.25, 0, -tilt * 0.6], rSh: [0, 0, -1.5], rEl: [-0.05, 0, 0], rHand: [0, 0, 0], lSh: [0, 0, 1.5], lEl: [-0.05, 0, 0] }, step: 1, crouch: 0.05, sway: -tilt * 0.35 };
  },
  // Bailecito de cadera
  baile: t => {
    const s = sin(t * 7);
    return { pose: { spine: [0.05, 0.3 * s, -0.14 * s], neck: [0, -0.2 * s, 0.1 * s], rSh: [-1.15 + 0.45 * s, 0, -0.35], rEl: [-1.3, 0, 0], rHand: [0, 0, 0], lSh: [-1.15 - 0.45 * s, 0, 0.35], lEl: [-1.3, 0, 0] }, sway: 0.1 * s, crouch: 0.07 + 0.05 * abs(s) };
  },
  // Señala el cielo
  cielo: t => {
    const up = smooth(0.1, 0.5, t), beat = 0.08 * sin(t * 6);
    return { pose: { spine: [-0.12 * up, 0, 0], neck: [-0.5 * up, 0, 0], rSh: [-2.75 * up + beat, 0, -0.3], rEl: [-0.15, 0, 0], rHand: [0, 0, 0], lSh: [-2.75 * up - beat, 0, 0.3], lEl: [-0.1, 0, 0] }, crouch: 0.02 };
  },
};

export const LAMENTOS = [
  // Manos a la cabeza (la izquierda: en la derecha está la pala)
  { name: 'mano a la cabeza', move: t => ({ pose: { spine: [0.08 + 0.12 * smooth(0.6, 1.4, t), 0, 0], neck: [0.22, 0.12 * sin(t * 3), 0.05], ...loose, lSh: [-1.6, 0, 1], lEl: [-2.1, 0, 0] }, l: { at: 'cabeza', k: smooth(0, 0.45, t) }, crouch: 0.03 }) },
  // Hombros caídos, diciendo que no
  { name: 'hombros caídos', move: t => ({ pose: { spine: [0.32, 0, 0], neck: [0.45, 0.4 * sin(t * 6) * smooth(1.6, 0.8, t), 0], rSh: [-0.25, 0, -0.08], rEl: [-0.15, 0, 0], rHand: [0, 0, 0], lSh: [-0.25, 0, 0.08], lEl: [-0.15, 0, 0] }, crouch: 0.05 }) },
  // Mira la pala, como si tuviera la culpa
  { name: 'mira la pala', move: t => ({ pose: { spine: [0.15, -0.1, 0], neck: [0.4, -0.25, 0], rSh: [-0.75, 0, -0.05], rEl: [-1.5, 0, 0], rHand: [-0.3, 0.5 * sin(t * 4), 0], lSh: [0.2, 0, 0.55], lEl: [-1.5, 0, 0] }, crouch: 0.02 }) },
  // Manos a la cintura, con el peso en una pierna y resoplando
  { name: 'manos a la cintura', move: t => {
    const puff = sin(t * 4.2), k = smooth(0, 0.45, t);
    return { pose: { spine: [0.06 + 0.035 * puff, 0, -0.05], neck: [0.12 + 0.07 * puff, 0.1 * sin(t * 1.7), 0.04], rSh: [0.2, 0, -0.6], rEl: [-1.4, 0, 0], rHand: [0, 0, 0], lSh: [0.2, 0, 0.7], lEl: [-1.4, 0, 0] }, l: { at: 'cintura', k }, r: { at: 'cintura', k }, sway: 0.075 * k, crouch: 0.015 + 0.008 * puff };
  } },
  // Mira al cielo con los brazos algo abiertos: no puede ser
  { name: 'mirar al cielo', move: t => {
    const up = smooth(0, 0.4, t), drop = smooth(0.35, 0.9, t);
    return { pose: { spine: [-0.13 * up + 0.05 * drop, 0, 0], neck: [-0.75 * up, 0.14 * sin(t * 2.4) * drop, 0], rSh: [-0.22, 0, -0.62], rEl: [-0.3, 0, 0], rHand: [-0.2, 0, 0], lSh: [-0.22, 0, 0.62], lEl: [-0.3, 0, 0] }, palm: 0, lFront: up, hunch: -0.012 * drop, drop: 0.025 * drop, crouch: 0.03 + 0.02 * drop };
  } },
];

// Choque los 5, mientras van a buscar al compañero y levantan la mano (ver choque.js). raise: 0 caminando, 1 con la mano arriba
// hop: el saltito del rebote (0 a 1)
export function fiveReaction(raise, hop) {
  return { pose: { spine: [0.06 - 0.1 * raise, 0, 0], neck: [-0.12 * raise, 0, 0], rSh: [0.1, 0, -0.3], rEl: [-0.55, 0, 0], rHand: [0, 0, 0], lSh: [-0.2 - 0.9 * raise, 0, 0.35], lEl: [-0.6 - 1.4 * raise, 0, 0] }, jump: 0.07 * hop, crouch: 0.03 };
}

// Para que nadie quede como una estatua (al terminar el partido el gesto sigue): respira y cambia el peso de pierna
function alive(move, t) {
  const air = sin(t * 3) * smooth(0.6, 1.4, t), shift = sin(t * 1.15) * smooth(0.6, 1.4, t);
  const { pose } = move, add = (j, x, y, z) => pose[j] && [pose[j][0] + x, pose[j][1] + y, pose[j][2] + z];
  return {
    ...move,
    pose: { ...pose, spine: add('spine', 0.05 * air, 0.07 * shift, 0), neck: add('neck', -0.06 * air, 0.1 * sin(t * 1.7) * smooth(0.6, 1.4, t), 0), rSh: add('rSh', 0.07 * air, 0, -0.05 * air), lSh: add('lSh', 0.07 * air, 0, 0.05 * air) },
    sway: (move.sway ?? 0) + 0.025 * shift, crouch: (move.crouch ?? 0.04) + 0.012 * air,
  };
}
export const festejo = (name, t) => alive((FESTEJOS[name] ?? FESTEJOS.brazos)(t), t);
export const lamento = (i, t) => alive(LAMENTOS[i % LAMENTOS.length].move(t), t);

// En un punto común el gesto es corto y variado; en un game o en el partido, cada uno hace el suyo.
// El choque los 5 necesita compañero (lo maneja choque.js): solo, hace doble bíceps.
export function reaction({ won, big, own, seed, t }) {
  if (!won) return lamento(seed, t);
  if (big) return festejo(own === 'choque' ? 'musculo' : own, t);
  // El puño contra el pecho queda para Fer, que es el único con la mano que se cierra
  return festejo(seed % 3 === 0 ? 'brazos' : own === 'punio' ? 'punio' : 'bombeo', t);
}

// Un paso: cuánto avanzó el pie (-1 a 1) y cuánto está levantado (0 a 1), según la fase (0 a 1)
export function footstep(phase, duty) {
  const p = phase - Math.floor(phase);
  if (p < duty) return [1 - 2 * p / duty, 0, 0];
  const u = (p - duty) / (1 - duty);
  // El pie sigue hacia atrás al despegar y vuelve hacia el cuerpo antes
  // de aterrizar. Igualamos la velocidad horizontal al entrar y salir del apoyo.
  const sweep = 2 * (1 - duty) / duty;
  const go = -1 + 2 * u*u * (3 - 2*u) - sweep * u*(1-u)*(1-2*u);
  // Primero se recoge el talón, después se adelanta la rodilla y baja la punta.
  const arc = sin(PI * (u + .42*u*(1-u)));
  const up = arc*arc;
  return [go, up, up * (1.36 - 1.85*u)];
}
