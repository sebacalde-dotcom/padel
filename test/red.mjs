// Prueba el roce en la red y el saque que se repite: node test/red.mjs
import assert from 'node:assert/strict';
import { R, TAPE, createBall, stepBall, netHeight, predict } from '../src/physics.js';
import { solveShot, skimNet } from '../src/shots.js';
import { Referee } from '../src/rules.js';
import { Game } from '../src/game.js';
import { ROSTER } from '../src/roster.js';

// Una pelota a punto de cruzar la red, con el centro a `over` radios sobre la faja
const near = (over, v = {}) => ({ ...createBall(), x: 1, y: netHeight(1) + over * R, z: -0.001, vx: 0, vy: 0, vz: 14, active: true, ...v });
const cross = b => stepBall(b, 1 / 240, [], () => 0.5);

// Por arriba pasa limpia; más abajo, la roza y pierde velocidad; por debajo de la faja, no pasa
{
  const clean = near(1.2); assert.deepEqual(cross(clean).map(e => e.type), ['cross']);
  let last = Infinity;
  for (const over of [0.95, 0.8, 0.6, 0.4]) {
    const b = near(over), e = cross(b);
    assert.ok(e[0].type === 'net' && e[0].over && b.z > 0, `a ${over} tiene que pasar`);
    assert.ok(b.vz > 0 && b.vz < last && b.vy > 0, 'cuanto más la toca, más se frena');
    last = b.vz;
  }
  const low = near(TAPE.low - 0.1), e = cross(low);
  assert.ok(e[0].type === 'net' && !e[0].over && low.z < 0, 'más abajo no pasa');
  const lob = near(0.5, { vy: -12, vz: 1.5 }), f = cross(lob);
  assert.ok(f[0].type === 'net' && !f[0].over && lob.z < 0, 'una muy bombeada vuelve a caer de su lado');
  // La IA y la marca no saben de antemano que la va a rozar
  assert.ok(!predict(near(0.6)).some(p => p.net));
}

// El tiro a la altura de la faja la toca igual, vaya como vaya el juego de cuadros por segundo
for (const fps of [25, 47, 60, 144]) for (const over of [0.35, 0.9]) {
  const from = { x: 1, y: 0.85, z: -8 }, b = { ...createBall(), ...from, active: true, ...skimNet(from, solveShot('saque', from, { x: -2, y: R, z: 5.3 }), over) };
  let touched = false;
  for (let t = 0; t < 1.2; t += 1 / fps) touched ||= stepBall(b, 1 / fps, [], () => 0.5).some(e => e.type === 'net' && e.over);
  assert.ok(touched, `a ${fps} cuadros y altura ${over} tiene que rozarla`);
}

// El árbitro: rozó y entró, se repite; rozó y cayó afuera, es falta; sin roce, sigue
{
  const box = { x0: 0, x1: 5, z0: 0, z1: 6.95 };
  const serve = (...events) => { const ref = new Referee(); ref.startServe(0, box); return events.map(e => ref.judge(e)).at(-1); };
  const touch = { type: 'net', over: true }, good = { type: 'floor', side: 1, x: 2, z: 4 }, long = { ...good, z: 8 };
  assert.ok(serve(touch, good).let);
  assert.ok(serve(touch, long).fault);
  assert.equal(serve(good), null);
  // Peloteando, el roce no cambia nada
  const ref = new Referee(); ref.startServe(0, box); ref.judge(good); ref.hit(1); ref.judge(touch);
  assert.equal(ref.judge({ ...good, side: 0 }), null);
}

// En un partido: repetir no suma faltas ni puntos, y saca el mismo desde el mismo lado
{
  for (const faults of [0, 1]) {
    const game = new Game({ demo: true, rand: () => 0.5, lineup: ROSTER.slice(0, 4) });
    game.faults = faults;
    while (game.state === 'serve') game.update(1 / 60);
    const { server, pointNo } = game;
    game.ref.touched = true;
    let lets = 0;
    for (let i = 0; i < 300 && game.state !== 'serve'; i++) { game.update(1 / 60); lets += game.events.filter(e => e.type === 'let').length; }
    assert.equal(lets, 1);
    assert.deepEqual([game.state, game.server, game.pointNo, game.faults], ['serve', server, pointNo, faults]);
    assert.deepEqual(game.score.points, [0, 0]);
  }
}
console.log('Roce en la red y saque repetido: bien');
