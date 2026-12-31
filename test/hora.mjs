// Prueba cuándo es de día, atardecer o noche en Buenos Aires. Uso: node test/hora.mjs
import { ambienceAt, parseHour, sunTimes } from '../src/daytime.js';

let bad = 0;
const check = (ok, text) => { if (!ok) { bad++; console.log('MAL:', text); } };
const min = t => { const [h, m] = t.split(':'); return h * 60 + Number(m); };
const show = m => `${Math.floor(m / 60)}:${String(Math.round(m % 60)).padStart(2, '0')}`;

// El 31/12 lo informó Open-Meteo; los demás son horarios aproximados conocidos de la ciudad
for (const [day, rise, set, margin] of [['2026-12-31', '5:43', '20:09', 4], ['2026-06-21', '8:00', '17:50', 6], ['2026-03-21', '6:57', '19:02', 6], ['2026-09-21', '6:47', '18:52', 6]]) {
  const t = sunTimes(new Date(`${day}T12:00:00-03:00`));
  check(Math.abs(t.rise - min(rise)) <= margin && Math.abs(t.set - min(set)) <= margin, `${day}: sale ${show(t.rise)} y se pone ${show(t.set)}`);
}
// La fecha lleva su zona horaria: el resultado no depende de la del dispositivo
for (const [when, expected] of [
  ['2026-12-31T11:00:00-03:00', 'dia'], ['2026-12-31T19:30:00-03:00', 'atardecer'], ['2026-12-31T20:30:00-03:00', 'noche'],
  ['2026-12-31T02:00:00-03:00', 'noche'], ['2026-12-31T05:50:00-03:00', 'atardecer'], ['2026-12-31T23:59:00-03:00', 'noche'],
  ['2026-06-21T18:30:00-03:00', 'noche'], ['2026-06-21T17:30:00-03:00', 'atardecer'], ['2026-06-21T07:00:00-03:00', 'noche'], ['2026-06-21T13:00:00-03:00', 'dia'],
  ['2026-12-31T14:00:00Z', 'dia'], ['2027-01-01T01:00:00Z', 'noche'],
]) check(ambienceAt(new Date(when)) === expected, `${when} da ${ambienceAt(new Date(when))} y no ${expected}`);
// Todos los días del año pasan por los tres ambientes, en orden
for (let i = 0; i < 366; i++) {
  const day = new Date(Date.UTC(2028, 0, 1 + i, 15)), seen = [];
  for (let m = 0; m < 1440; m++) { const a = ambienceAt(day, m); if (seen.at(-1) !== a) seen.push(a); }
  check(seen.join() === 'noche,atardecer,dia,atardecer,noche', `${day.toISOString()}: ${seen}`);
}
check(parseHour('20:30') === 1230 && parseHour('7:05') === 425, 'parseHour');
for (const t of ['25:00', '12:60', 'hola', '', null]) check(parseHour(t) === null, `parseHour(${t})`);
console.log(bad ? `${bad} problemas` : 'Hora y ambiente: bien');
process.exit(bad ? 1 : 0);
