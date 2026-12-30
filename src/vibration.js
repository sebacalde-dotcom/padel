// Vibraciones cortas del celular, para sentir los botones sin mirarlos. En iPhone el navegador no las permite: no pasa nada.
import { device } from './device.js';

// Milisegundos (vibra, pausa, vibra…)
const BUZZ = {
  press: 20,            // apretaste un golpe
  over: [25, 45, 25],   // te pasaste de fuerza
  hit: 40,              // le pegaste a la pelota
  smash: 75,            // le pegaste con un remate
};

export function buzz(name) {
  if (!device.touch) return;
  try { navigator.vibrate?.(BUZZ[name]); } catch { /* sin vibración se juega igual */ }
}
