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
const { sin, abs, PI } = Math;
const loose = { rSh: [-0.15, 0, -0.2], rEl: [-0.5, 0, 0], rHand: [0, 0, 0] };   // brazo de la pala suelto

export const FESTEJOS = {
  // Puño apretado, con el cuerpo metido en el gesto
  punio: t => {
    const pump = abs(sin(t * 8)) * smooth(2.4, 1.6, t);
    return { pose: { spine: [0.2 + 0.18 * pump, 0.35, 0], neck: [-0.15, 0, 0], ...loose, lSh: [-0.95 + 0.4 * pump, 0, 0.35], lEl: [-2.0 + 0.25 * pump, 0, 0] }, crouch: 0.03 + 0.09 * pump };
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

const LAMENTOS = [
  // Manos a la cabeza
  t => ({ pose: { spine: [0.1 + 0.15 * smooth(0.6, 1.4, t), 0, 0], neck: [0.3, 0.12 * sin(t * 3), 0], ...loose, lSh: [-2.35, 0, 0.75], lEl: [-2.15, 0, 0] }, crouch: 0.03 }),
  // Hombros caídos, diciendo que no
  t => ({ pose: { spine: [0.32, 0, 0], neck: [0.45, 0.4 * sin(t * 6) * smooth(1.6, 0.8, t), 0], rSh: [-0.25, 0, -0.08], rEl: [-0.15, 0, 0], rHand: [0, 0, 0], lSh: [-0.25, 0, 0.08], lEl: [-0.15, 0, 0] }, crouch: 0.05 }),
  // Mira la pala, como si tuviera la culpa
  t => ({ pose: { spine: [0.15, -0.1, 0], neck: [0.4, -0.25, 0], rSh: [-0.75, 0, -0.05], rEl: [-1.5, 0, 0], rHand: [-0.3, 0.5 * sin(t * 4), 0], lSh: [0.2, 0, 0.55], lEl: [-1.5, 0, 0] }, crouch: 0.02 }),
];

// En un punto común el gesto es corto y variado; en un game o en el partido, cada uno hace el suyo
export function reaction({ won, big, own, seed, t }) {
  if (!won) return LAMENTOS[seed % LAMENTOS.length](t);
  if (big) return (FESTEJOS[own] ?? FESTEJOS.brazos)(t);
  return FESTEJOS[seed % 3 === 0 ? 'brazos' : 'punio'](t);
}

// Un paso: cuánto avanzó el pie (-1 a 1) y cuánto está levantado (0 a 1), según la fase (0 a 1)
export function footstep(phase, duty) {
  const p = phase - Math.floor(phase);
  if (p < duty) return [1 - 2 * p / duty, 0];   // apoyado: se queda quieto en el piso mientras el cuerpo pasa
  const u = (p - duty) / (1 - duty);
  return [-1 + 2 * u * u * (3 - 2 * u), sin(PI * u ** 0.8)];
}
