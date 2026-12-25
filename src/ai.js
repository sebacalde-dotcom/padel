// Jugadores que maneja la computadora: a dónde correr, qué golpe elegir y a dónde apuntar.
import { sideOf } from './physics.js';

export const SPEED = 4.6;   // velocidad corriendo (m/s)
export const REACH = 0.95;  // alcance con la pala (m)

// Hasta qué altura se llega con la pala: cerca de la red se salta para rematar
export const maxHeight = z => (Math.abs(z) < 6.5 ? 3.0 : 2.7);

// Mejor punto de la trayectoria para pegarle antes del segundo pique,
// según cuánto tarda en llegar un jugador parado en (px, pz)
export function findContact(path, team, ref, px, pz, speed = SPEED, reach = REACH) {
  let bounces = ref.bounces, best = null, offWall = false;
  for (const p of path) {
    if (p.floor && sideOf(p.z) === team) bounces++;
    // Si va directo a nuestra pared o afuera sin picar antes, es punto nuestro: se deja pasar
    if (bounces === 0 && sideOf(p.z) === team && (p.wall || p.out)) return null;
    if (bounces >= 2 || p.out) break;
    offWall ||= p.wall && sideOf(p.z) === team;
    if (sideOf(p.z) !== team || p.y < 0.3 || p.y > maxHeight(pz)) continue;
    if (ref.serve && bounces === 0) continue;
    const need = Math.max(0, Math.hypot(p.x - px, p.z - pz) - reach * 0.6) / speed;
    const late = need - p.t;
    // Llegar a tiempo pesa más; después, una altura cómoda (o alta, cerca de la red, para rematar) y cuanto antes
    const comfort = p.y > 1.9 && Math.abs(pz) < 6.5 ? 0.1 : Math.abs(p.y - 1.0);
    const score = (late > 0 ? 5 + late * 10 : 0) + comfort + p.t * 0.35;
    if (!best || score < best.score) best = { x: p.x, y: p.y, z: p.z, t: p.t, late, score, offWall };
  }
  return best;
}

// pressure: 0 si llegó cómodo, 1 si llegó corriendo a fondo. Las ganas de cada cosa salen de p.style (roster.js)
export function chooseShot(p, ball, rivals, rand, pressure = 0) {
  const fromNet = Math.abs(p.z), style = p.style;
  if (pressure > 0.6 && fromNet > 5 && rand() < style.globoApurado) return 'globo';   // apurado, levanta para acomodarse
  if (ball.y > 1.9 && fromNet < style.zonaRemate) return rand() < style.remate ? 'remate' : 'golpe';
  if (rivals.every(r => Math.abs(r.z) < 5.5) && rand() < style.globoRed) return 'globo';
  if (fromNet < style.dejadaDesde && pressure < 0.5 && rivals.every(r => Math.abs(r.z) > 5.8) && rand() < style.dejada) return 'dejada';
  if (fromNet > 7 && rand() < style.globoFondo) return 'globo';
  return 'golpe';
}

// Dirección a lo ancho (-1..1): lejos del rival más cercano a esa zona, con algo de azar.
// spread: a cuántos metros del medio cae un tiro con dirección 1 · noise: cuánto azar tiene la elección
export function chooseAim(rivals, rand, spread = 3.5, noise = 1.8) {
  let best = 0, bestScore = -Infinity;
  for (const a of [-0.85, -0.35, 0.35, 0.85]) {
    const gap = Math.min(...rivals.map(r => Math.abs(r.x - a * spread)));
    const s = gap + rand() * noise;
    if (s > bestScore) { bestScore = s; best = a; }
  }
  return best;
}

// De quién es la pelota: cuesta más ir a buscarla al lado del compañero. Gana el que tiene menos costo.
export const chaseCost = (contact, side) => contact.score + 0.9 * Math.max(0, -contact.x * side);

const PAIR_GAP = 2.6;   // separación a lo ancho que trata de mantener la pareja (m)

// Dónde esperar cuando no le toca ir a la pelota. atNet: su pareja domina la red; si no, defiende en el fondo.
// side: el lado que cubre ahora. mateX: hacia dónde va el compañero. ballX: la pareja acompaña a la pelota.
export function basePosition(p, atNet, side, mateX, ballX) {
  const sign = p.team === 0 ? -1 : 1;
  let x = side * 2.3 + ballX * 0.12;
  if (mateX * side > 1) x = -side * 1.6;                                      // le invadieron el lado: cubre el que quedó libre
  else if ((x - mateX) * side < PAIR_GAP) x = mateX + side * PAIR_GAP;        // si se le acerca, se abre
  return { x: Math.max(-4, Math.min(4, x)), z: sign * (atNet ? p.style.red : p.style.fondo) };
}

// Lo mismo en 1 contra 1: espera al medio, acompañando un poco a la pelota
export function singlesPosition(p, atNet, ballX) {
  return { x: Math.max(-4, Math.min(4, ballX * 0.25)), z: (p.team === 0 ? -1 : 1) * (atNet ? p.style.red : p.style.fondo) };
}

// Empujoncito para no encimarse con el compañero: sobre todo hacia adelante o atrás, así se cruzan sin chocar
export function avoidMate(p, mate) {
  const dx = p.x - mate.x, dz = p.z - mate.z, d = Math.hypot(dx, dz);
  const push = Math.max(0, 2 - d) * 3;
  if (!push) return { x: 0, z: 0 };
  const behind = Math.abs(dz) > 0.15 ? Math.sign(dz) : p.team === 0 ? -1 : 1;   // a la par: pasa por detrás
  return { x: dx / (d || 1) * push * 0.4, z: behind * push };
}
