// Prueba que el golpe dependa de la velocidad con la que llega la pelota: node test/paleta.mjs
import assert from 'node:assert/strict';
import { Game, heaviness } from '../src/game.js';
import { ROSTER } from '../src/roster.js';

assert.equal(heaviness(11), 0);
assert.ok(heaviness(0) < 0 && heaviness(40) === 1);

// Muchos golpes iguales; sólo cambia a qué velocidad venía la pelota
function shots(incoming, shot) {
  let seed = 9, speed = 0, n = 0;
  const xs = [];
  const rand = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
  const game = new Game({ demo: true, rand, lineup: [ROSTER[0], ROSTER[1]] });
  for (let i = 0; i < 1500; i++) {
    const p = game.players[0];
    Object.assign(p, { x: 0, z: -4, vx: 0, vz: 0 });
    Object.assign(game.ball, { x: 0.3, y: 1.2, z: -3.8, vx: 0, vy: 0, vz: -incoming, spin: 0, active: true });
    game.exchange = 0; game.events.length = 0;
    game.hit(p, shot, 0);
    if (game.events.some(e => e.type === 'mishit')) continue;
    assert.equal(game.events.at(-1).incoming, incoming);
    const b = game.ball;
    speed += Math.hypot(b.vx, b.vz); n++; xs.push(Math.abs(b.vx / b.vz));
  }
  return { speed: speed / n, spread: xs.reduce((a, b) => a + b) / n };
}
const slow = shots(7, 'golpe'), usual = shots(11, 'golpe'), fast = shots(18, 'golpe');
assert.ok(slow.speed < usual.speed && usual.speed < fast.speed, 'la rápida sale más rápida');
assert.ok(fast.spread > usual.spread * 1.05, 'y más desviada');
console.log('Paleta: bien');
