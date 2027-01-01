// Vibraciones cortas del celular, para sentir los botones sin mirarlos. En iPhone el navegador no las permite: no pasa nada.
import { device } from './device.js';

// Milisegundos (vibra, pausa, vibra…)
const BUZZ = {
  press: 20,            // apretaste un golpe
  over: [25, 45, 25],   // te pasaste de fuerza
  hit: 40,              // le pegaste a la pelota (30 a 50, según la fuerza)
  smash: 75,            // le pegaste con un remate (65 a 85)
};

// force (0 a 1): con cuánta fuerza fue el golpe
export function buzz(name, force = null) {
  if (!device.touch) return;
  const ms = force === null ? BUZZ[name] : Math.round(BUZZ[name] - 10 + 20 * force);
  try { navigator.vibrate?.(ms); } catch { /* sin vibración se juega igual */ }
}
