// La potencia de tus golpes (0 a 1): cuánto se carga y qué le cambia al tiro.
// La usan game.js (el golpe y el óvalo) y el anillo de la pantalla. La compu no carga.
import { SHOTS } from './shots.js';

export const TAP = 0.18;    // apretar la tecla menos que esto es un toque: sale como sin potencia (s)
export const FULL = 0.8;    // manteniéndola esto, la carga está llena (s)

const clamp01 = v => Math.max(0, Math.min(1, v));

// Teclado: la potencia según cuánto se mantuvo apretada con una pelota viniendo. null: fue un toque
export const keyPower = seconds => (seconds < TAP ? null : clamp01((seconds - TAP) / (FULL - TAP)));

// Qué le hace la potencia a un tiro. null si no se cargó: el golpe sale como siempre.
//   over: cuánto se pasó de la zona buena (0..1) · speed, wild y risk: multiplican velocidad, desvío y pifia
//   extra: pifia que se suma · smash: chance de sacar un remate por arriba
export function charged(shot, power, ab) {
  if (power === null) return null;
  // La dejada no es fuerza sino largo: cargar de más no la castiga, y corta es más justa
  if (shot === 'dejada') return { power, good: 1, over: 0, speed: 1, wild: 1.3 - 0.6 * power, risk: 1, extra: 0.05 * (1 - power), smash: 0 };
  const good = ab.good, fill = Math.min(1, power / good), over = clamp01((power - good) / (1 - good));
  return {
    power, good, over,
    speed: 0.78 + 0.6 * power,
    wild: 0.7 + 0.3 * fill + 1.3 * over * ab.strain,
    risk: 0.6 + 0.4 * fill,
    extra: 0.3 * over * ab.strain,
    smash: clamp01(0.15 + power + 1.5 * (ab.power - 1)),
  };
}

// Dónde pica con potencia, a partir de dónde iba a picar (m desde la red). aimed: lo corto o largo se eligió con el dedo
export function chargedDepth(type, depth, ch, ab, aimed) {
  if (type === 'dejada') return 0.9 + 2.1 * ch.power + 0.3 * ab.clumsy;
  if (type === 'globo') return depth + 1.2 * (ch.power - 0.5) + 1.1 * ch.over;   // pasado se puede ir largo
  if (type === 'remate' || aimed) return depth;
  return depth + (SHOTS[type].depth[1] - depth) * 0.5 * ch.power;   // cuanto más fuerte, más profundo
}

// Hasta dónde puede caer (m desde la red): un globo pasado de fuerza se va por el fondo
export const maxDepth = (type, ch) => (ch && type === 'globo' ? 11 : 9.2);
