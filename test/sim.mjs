// Juega partidos enteros sin pantalla (los cuatro manejados por la computadora)
// para revisar reglas, física, equilibrio y que el partido siempre termine: node test/sim.mjs
import { Game } from '../src/game.js';
import { ROSTER, byId, drawLineup } from '../src/roster.js';

// Azar con semilla, para que cada corrida sea repetible
function seeded(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const count = (obj, key) => { obj[key] = (obj[key] || 0) + 1; };
const names = lineup => lineup.length === 2
  ? `${lineup[0].name} contra ${lineup[1].name}`
  : `${lineup[0].name} y ${lineup[1].name} contra ${lineup[2].name} y ${lineup[3].name}`;
let failed = false;

// Juega un partido entero y devuelve las estadísticas
function play(lineup, rand, autopilot = false) {
  const game = new Game({ demo: !autopilot, rand, lineup });
  const me = autopilot ? game.human : null;
  const reasons = {}, shots = {}, rallies = [];
  let time = 0, rally = 0, faults = 0, mishits = 0, mine = 0, server = 0;

  while (game.state !== 'match' && time < 4 * 3600) {
    let input = {};
    if (me) {
      // "Humano" automático: va hacia la pelota y pega cuando la tiene cerca
      const b = game.ball;
      const dx = b.x - me.x, dz = Math.min(b.z, -0.5) - 0.3 - me.z, d = Math.hypot(dx, dz) || 1;
      input = { x: -dx / d, y: dz / d, shot: null };
      if (game.state === 'serve' && game.server === me && game.timer > 0.6) input.shot = 'golpe';
      if (game.state === 'rally' && b.z < 0 && Math.hypot(b.x - me.x, b.z - me.z) < 1.6) input.shot = b.y > 2 ? 'remate' : 'golpe';
    }
    const serving = game.serveTeam;
    game.update(1 / 60, input);
    time += 1 / 60;
    for (const e of game.events) {
      if (e.type === 'hit') { rally++; count(shots, e.shot); if (me && e.player === me.id) mine++; }
      if (e.type === 'mishit') mishits++;
      if (e.type === 'fault') { faults++; count(reasons, `Falta: ${e.reason}`); }
      if (e.type === 'point') { count(reasons, e.reason); rallies.push(rally); rally = 0; if (e.winner === serving) server++; }
    }
  }
  return { game, reasons, shots, rallies, time, faults, mishits, mine, server, done: game.state === 'match' };
}

for (const seed of [1, 2, 3]) {
  const rand = seeded(seed);
  const lineup = drawLineup(ROSTER[seed % ROSTER.length].id, rand);
  const r = play(lineup, rand);
  if (!r.done) failed = true;

  const puntos = r.rallies.length;
  const pct = n => `${Math.round((100 * n) / Math.max(1, puntos))}%`;
  const ganados = (r.reasons['Doble pique'] || 0) + (r.reasons['¡Salió por arriba!'] || 0);
  const red = r.reasons['No pasó la red'] || 0;
  const pared = r.reasons['Pegó en la pared sin picar'] || 0;
  const avg = r.rallies.reduce((a, b) => a + b, 0) / Math.max(1, puntos);

  console.log(`\nSemilla ${seed}: ${names(lineup)}`);
  console.log(`  ${r.done ? `ganó el equipo ${r.game.score.winner}` : 'NO TERMINÓ'} ${r.game.score.games.join('-')} · ${puntos} puntos en ${(r.time / 60).toFixed(1)} min`);
  console.log(`  golpes por punto: promedio ${avg.toFixed(1)}, máximo ${Math.max(...r.rallies)}`);
  console.log(`  puntos ganados con un buen golpe: ${ganados} (${pct(ganados)}) · a la red: ${red} (${pct(red)}) · a la pared: ${pared} (${pct(pared)})`);
  console.log(`  golpes: ${JSON.stringify(r.shots)} · pifias: ${r.mishits} · faltas de saque: ${r.faults}`);
}

// Las características tienen que notarse: los rápidos y precisos deberían ganar más seguido
console.log('\n¿Se notan las características? (mismo partido, 3 semillas)');
const duelo = ['gato', 'paloma', 'jochi', 'pajaro'].map(byId);
for (const seed of [11, 22, 33]) {
  const r = play(duelo, seeded(seed));
  console.log(`  ${names(duelo)} → ${r.game.score.games.join('-')}`);
  if (!r.done) failed = true;
}

// Un partido con el jugador 0 manejado por un "humano" automático, para probar controles y saque
{
  const rand = seeded(7);
  const lineup = drawLineup('tincho', rand);
  const r = play(lineup, rand, true);
  if (!r.done || r.mine === 0) failed = true;
  console.log(`\nCon humano automático (${names(lineup)}): ${r.done ? `terminó ${r.game.score.games.join('-')}` : 'NO TERMINÓ'}, ${r.rallies.length} puntos, ${r.mine} golpes tuyos`);
}

// Uno contra uno: cada jugador contra los dos que le siguen en la lista (12 partidos)
{
  let puntos = 0, golpes = 0, maximo = 0, buenos = 0, red = 0, pared = 0, saque = 0, minutos = 0;
  const ganados = Object.fromEntries(ROSTER.map(p => [p.name, 0]));
  for (const [i, a] of ROSTER.entries()) for (const step of [1, 2]) {
    const lineup = [a, ROSTER[(i + step) % ROSTER.length]];
    const r = play(lineup, seeded(100 * step + i));
    if (!r.done) { failed = true; continue; }
    puntos += r.rallies.length;
    golpes += r.rallies.reduce((x, y) => x + y, 0);
    maximo = Math.max(maximo, ...r.rallies);
    buenos += (r.reasons['Doble pique'] || 0) + (r.reasons['¡Salió por arriba!'] || 0);
    red += r.reasons['No pasó la red'] || 0;
    pared += r.reasons['Pegó en la pared sin picar'] || 0;
    saque += r.server;
    minutos += r.time / 60;
    ganados[lineup[r.game.score.winner].name]++;
  }
  const pct = n => `${Math.round((100 * n) / Math.max(1, puntos))}%`;
  console.log(`\n1 contra 1 (12 partidos, ${puntos} puntos, ${(minutos / 12).toFixed(1)} min por partido)`);
  console.log(`  golpes por punto: promedio ${(golpes / puntos).toFixed(1)}, máximo ${maximo}`);
  console.log(`  puntos ganados con un buen golpe: ${pct(buenos)} · a la red: ${pct(red)} · a la pared: ${pct(pared)} · ganados por el que saca: ${pct(saque)}`);
  console.log(`  partidos ganados (de 4): ${Object.entries(ganados).map(([n, g]) => `${n} ${g}`).join(', ')}`);

  const lineup = drawLineup('tincho', seeded(8), 2);
  const r = play(lineup, seeded(8), true);
  if (!r.done || r.mine === 0) failed = true;
  console.log(`\n1 contra 1 con humano automático (${names(lineup)}): ${r.done ? `terminó ${r.game.score.games.join('-')}` : 'NO TERMINÓ'}, ${r.rallies.length} puntos, ${r.mine} golpes tuyos`);
}

process.exit(failed ? 1 : 0);
