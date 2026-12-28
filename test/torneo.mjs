// Prueba del modo torneo sin pantalla: arma cientos con resultados al azar y juega uno entero de verdad
// por modo: node test/torneo.mjs
import { champion, create, eliminated, knockout, load, lineupOf, myTeam, nextMatch, playsMine, record, simulate, table, GAMES } from '../src/tournament.js';
import { ROSTER } from '../src/roster.js';

function seeded(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let checks = 0, failed = 0;
function check(ok, what) {
  checks++;
  if (ok) return;
  if (++failed <= 10) console.log('  MAL:', what);
}
const copy = x => JSON.parse(JSON.stringify(x));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const RESULTS = [[3, 0], [3, 1], [4, 2], [4, 3]];

// Un torneo entero con resultados al azar
function play(mode, seed) {
  const rand = seeded(seed), yo = ROSTER[seed % ROSTER.length].id, t = create(mode, yo, rand);
  const where = `${mode} semilla ${seed}`;
  check(same(load(copy(t)), t), `${where}: recién armado, no vuelve igual`);
  const ids = t.equipos.flat();
  check(ids.length === ROSTER.length && new Set(ids).size === ids.length, `${where}: alguien repetido o afuera`);
  check(t.equipos[myTeam(t)][0] === yo, `${where}: no estás primero en tu equipo`);
  check(mode === '1v1' ? t.grupos.length === 2 && t.grupos.every(g => g.length === 3) : t.grupos.length === 1 && t.grupos[0].length === 3, `${where}: grupos`);
  check(same(t.partidos.map(p => p.ronda), mode === '1v1' ? [0, 0, 1, 1, 2, 2] : [0, 1, 2]), `${where}: rondas sin intercalar`);
  let out = false;
  for (let m; (m = nextMatch(t));) {
    check(new Set(lineupOf(t, m)).size === (mode === '1v1' ? 2 : 4), `${where}: jugador repetido en un partido`);
    check(!playsMine(t, m) || lineupOf(t, m)[0] === yo, `${where}: tu equipo no va primero`);
    check(!(out && playsMine(t, m)), `${where}: eliminado y con partido`);
    const score = RESULTS[Math.floor(rand() * RESULTS.length)];
    record(t, rand() < 0.5 ? score : [score[1], score[0]]);
    out = eliminated(t);
    check(same(load(copy(t)), t), `${where}: guardado y leído, cambió`);
  }
  const count = e => t.partidos.filter(p => p.etapa === e).length;
  check(same([count('grupo'), count('semi'), count('final')], mode === '1v1' ? [6, 2, 1] : [3, 0, 1]), `${where}: cantidad de partidos`);
  const pairs = t.partidos.filter(p => p.etapa === 'grupo').map(p => [...p.equipos].sort().join('-'));
  check(new Set(pairs).size === pairs.length, `${where}: cruce de grupo repetido`);
  const first = t.partidos.filter(p => p.etapa === (mode === '1v1' ? 'semi' : 'final')).map(p => [...p.equipos].sort());
  check(same(first, knockout(t).map(p => [...p].sort())), `${where}: cruces`);
  t.grupos.forEach((_, g) => {
    const rows = table(t, g);
    check(rows.every(r => r.J === 2), `${where}: jugados`);
    check(rows.every((r, i) => !i || rows[i - 1].G > r.G || (rows[i - 1].G === r.G && rows[i - 1].dif >= r.dif)), `${where}: orden de la tabla`);
  });
  check(champion(t) !== null && eliminated(t) === (champion(t) !== myTeam(t)), `${where}: campeón o eliminado`);
}

for (const mode of ['1v1', '2v2']) for (let seed = 0; seed < 300; seed++) play(mode, seed);

// Desempates en el grupo de 2v2 (tres equipos). winners: para cada cruce, quién gana y con cuántos games el otro
function group(sorteo, winners) {
  const t = create('2v2', ROSTER[0].id, seeded(1));
  t.sorteo = sorteo;
  for (let m; (m = nextMatch(t)) && m.etapa === 'grupo';) {
    const [winner, loserGames] = winners[[...m.equipos].sort().join('')];
    record(t, m.equipos[0] === winner ? [3, loserGames] : [loserGames, 3]);
  }
  return table(t, 0).map(r => r.equipo);
}
// Triple empate en todo: manda el sorteo
const cycle = { '01': [0, 1], '12': [1, 1], '02': [2, 1] };
check(same(group([2, 0, 1], cycle), [2, 0, 1]), 'triple empate: no salió por sorteo');
check(same(group([1, 2, 0], cycle), [1, 2, 0]), 'triple empate: no salió por sorteo (2)');
// Triple empate en ganados: manda la diferencia de games
check(same(group([0, 1, 2], { '01': [0, 2], '12': [1, 0], '02': [2, 2] }), [1, 0, 2]), 'no mandó la diferencia de games');
// Empate de dos en ganados y diferencia: el partido entre ellos gana al sorteo
{
  const t = create('2v2', ROSTER[0].id, seeded(1));
  t.sorteo = [1, 0, 2];
  t.partidos = [
    { etapa: 'grupo', grupo: 0, equipos: [0, 1], games: [3, 1], ganador: 0 },
    { etapa: 'grupo', grupo: 0, equipos: [1, 2], games: [3, 0], ganador: 1 },
    { etapa: 'grupo', grupo: 0, equipos: [2, 0], games: [3, 2], ganador: 2 },
  ];
  // 0: 1 ganado y +1; 1: 1 ganado y +1; 2: 1 ganado y -2
  check(same(table(t, 0).map(r => r.equipo), [0, 1, 2]), 'empate de dos: no mandó el partido entre ellos');
}

// Datos rotos o viejos: se descartan sin error
const good = create('1v1', ROSTER[0].id, seeded(7));
record(good, [3, 1]);
const broken = [null, 5, 'x', {}, [], { ...good, modo: '3v3' }, { ...good, yo: 'nadie' }, { ...good, equipos: null },
  { ...good, sorteo: [0, 0, 1, 2, 3, 4] }, { ...good, grupos: [[0, 1, 2], [3, 4, 9]] }, { ...good, partidos: [] }, { ...good, partidos: 'x' }];
const edit = fn => { const t = copy(good); fn(t); broken.push(t); };
edit(t => { t.equipos[2] = ['nadie']; });
edit(t => { t.equipos[2] = t.equipos[3]; });
edit(t => { t.partidos[0].ganador = 99; });
edit(t => { t.partidos[0].games = [2, 2]; });
edit(t => { t.partidos[0].games = ['3', '1']; });
edit(t => { t.partidos[3].ganador = 0; });
edit(t => { t.partidos.push(t.partidos[0]); });
broken.forEach((data, i) => {
  let out = 'error';
  try { out = load(data); } catch { /* no tiene que pasar */ }
  check(out === null, `dato roto ${i} no se descartó`);
});

// Uno entero jugado de verdad por modo, avanzando de a tandas como en la pantalla
for (const mode of ['1v1', '2v2']) {
  const rand = seeded(11), t = create(mode, ROSTER[2].id, rand), start = performance.now();
  for (let m; (m = nextMatch(t));) {
    const step = simulate(lineupOf(t, m), rand);
    let games = null;
    while (!games) games = step(12);
    const [hi, lo] = [Math.max(...games), Math.min(...games)];
    check((hi === GAMES && hi - lo >= 2) || (hi === GAMES + 1 && (lo === 2 || lo === 3)), `${mode}: resultado raro ${games}`);
    record(t, games);
  }
  check(champion(t) !== null, `${mode}: sin campeón`);
  console.log(`${mode} jugado: ${t.partidos.map(p => p.games.join('-')).join(' ')} · campeón ${t.equipos[champion(t)].join(' y ')} · ${((performance.now() - start) / 1000).toFixed(1)} s`);
}

console.log(failed ? `${failed} de ${checks} comprobaciones MAL` : `Bien: ${checks} comprobaciones`);
process.exit(failed ? 1 : 0);
