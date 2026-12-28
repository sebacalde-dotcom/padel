// Modo torneo: el armado, los resultados, la tabla y los cruces. Sin DOM ni Three.js (como game.js).
// El estado es JSON puro: los jugadores van por id y los equipos, por su número en `equipos`.
//   { modo, yo, equipos, grupos, partidos: [{ etapa, grupo, ronda, equipos, games, ganador }], sorteo }
// En cada partido tu equipo va primero, así en la cancha siempre sos el jugador 0.
import { Game } from './game.js';
import { ROSTER, byId } from './roster.js';

export const GAMES = 3;                   // los partidos del torneo son cortos (a 3-3 se define 4-3)
const TEAM_SIZE = { '1v1': 1, '2v2': 2 };
const GROUPS = { '1v1': 2, '2v2': 1 };    // con dos grupos hay semifinales; con uno, directo la final
const MAX_SECONDS = 30 * 60;              // tope de juego de un partido de la compu, por si no termina

function shuffle(list, rand) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export const myTeam = t => t.equipos.findIndex(e => e.includes(t.yo));

export function create(modo, yo, rand = Math.random) {
  const ids = [yo, ...shuffle(ROSTER.map(p => p.id).filter(id => id !== yo), rand)];   // tu compañero sale al azar
  const size = TEAM_SIZE[modo], equipos = [];
  for (let i = 0; i + size <= ids.length; i += size) equipos.push(ids.slice(i, i + size));
  const numbers = equipos.map((_, i) => i), order = shuffle(numbers, rand);
  const grupos = Array.from({ length: GROUPS[modo] }, (_, g) => order.filter((_, i) => i % GROUPS[modo] === g));
  return assemble(modo, yo, equipos, grupos, shuffle(numbers, rand));
}

// Todos contra todos dentro de cada grupo, intercalando: la ronda 1 de cada grupo, la 2, la 3...
function assemble(modo, yo, equipos, grupos, sorteo) {
  const t = { modo, yo, equipos, grupos, partidos: [], sorteo };
  const rounds = grupos.map(roundRobin);
  for (let r = 0; r < Math.max(...rounds.map(x => x.length)); r++) {
    rounds.forEach((list, g) => (list[r] ?? []).forEach(pair => t.partidos.push(match(t, 'grupo', pair, g, r))));
  }
  return t;
}

// El método del círculo: uno queda fijo y los demás giran. Con impares, en cada ronda descansa uno.
function roundRobin(teams) {
  const a = teams.length % 2 ? [...teams, null] : [...teams];
  return Array.from({ length: a.length - 1 }, () => {
    const pairs = Array.from({ length: a.length / 2 }, (_, i) => [a[i], a[a.length - 1 - i]]).filter(p => !p.includes(null));
    a.splice(1, 0, a.pop());
    return pairs;
  });
}

function match(t, etapa, pair, grupo = null, ronda = null) {
  const equipos = pair[1] === myTeam(t) ? [pair[1], pair[0]] : [...pair];
  return { etapa, grupo, ronda, equipos, games: null, ganador: null };
}

export const nextMatch = t => t.partidos.find(p => p.ganador === null) ?? null;
export const playsMine = (t, m) => m.equipos.includes(myTeam(t));

// Los ids de la cancha, en el orden que pide Game
export const lineupOf = (t, m) => m.equipos.flatMap(e => t.equipos[e]);

// Anota el resultado del próximo partido. games va en el orden de sus equipos.
export function record(t, games) {
  const m = nextMatch(t);
  if (!m || games[0] === games[1]) throw new Error('Resultado inválido');
  m.games = [games[0], games[1]];
  m.ganador = m.equipos[games[0] > games[1] ? 0 : 1];
  if (!nextMatch(t)) advance(t);
}

// Terminada una etapa, arma la que sigue
function advance(t) {
  const { etapa } = t.partidos[t.partidos.length - 1];
  if (etapa === 'grupo') {
    const pairs = knockout(t);
    for (const pair of pairs) t.partidos.push(match(t, pairs.length > 1 ? 'semi' : 'final', pair));
  } else if (etapa === 'semi') {
    t.partidos.push(match(t, 'final', t.partidos.filter(p => p.etapa === 'semi').map(p => p.ganador)));
  }
}

// Quién cruza con quién después de los grupos: 1A-2B y 1B-2A, o los dos primeros si hay un grupo solo
export function knockout(t) {
  const [a, b] = t.grupos.map((_, g) => table(t, g).map(row => row.equipo));
  return b ? [[a[0], b[1]], [b[0], a[1]]] : [[a[0], a[1]]];
}

// Tabla del grupo g, ordenada: ganados; diferencia de games; el partido entre ellos (si los empatados
// son dos); y por último el sorteo que se hizo al armar el torneo
export function table(t, g) {
  const rows = t.grupos[g].map(equipo => ({ equipo, J: 0, G: 0, dif: 0 }));
  const played = t.partidos.filter(p => p.etapa === 'grupo' && p.grupo === g && p.ganador !== null);
  for (const p of played) {
    p.equipos.forEach((e, i) => {
      const row = rows.find(r => r.equipo === e);
      row.J++;
      row.G += p.ganador === e ? 1 : 0;
      row.dif += p.games[i] - p.games[1 - i];
    });
  }
  const tied = a => rows.filter(r => r.G === a.G && r.dif === a.dif).length;
  const between = (a, b) => {
    const p = played.find(p => p.equipos.includes(a.equipo) && p.equipos.includes(b.equipo));
    return p ? (p.ganador === a.equipo ? -1 : 1) : 0;
  };
  return rows.sort((a, b) => b.G - a.G || b.dif - a.dif || (tied(a) === 2 && between(a, b))
    || t.sorteo.indexOf(a.equipo) - t.sorteo.indexOf(b.equipo));
}

// El número del equipo campeón, o null si todavía no hay
export const champion = t => t.partidos.find(p => p.etapa === 'final')?.ganador ?? null;

// ¿Te quedaste afuera? Perdiste un cruce, o terminaron los grupos y no clasificaste
export function eliminated(t) {
  const cups = t.partidos.filter(p => p.etapa !== 'grupo'), me = myTeam(t);
  const mine = cups.filter(p => p.equipos.includes(me));
  return cups.length > 0 && (!mine.length || mine.some(p => p.ganador !== null && p.ganador !== me));
}

// Revisa lo que se leyó del almacenamiento: se rearma el torneo y se vuelven a anotar los resultados.
// Si algo no coincide (roto, o con jugadores que ya no están), devuelve null.
export function load(data) {
  try {
    const { modo, yo, equipos, grupos, sorteo, partidos } = data;
    if (!Object.hasOwn(TEAM_SIZE, modo) || !byId(yo)) return null;
    const size = TEAM_SIZE[modo], ids = equipos.flat(), numbers = equipos.map((_, i) => i).join();
    const isAll = list => [...list].sort((a, b) => a - b).join() === numbers && list.every(Number.isInteger);
    if (ids.length !== Math.floor(ROSTER.length / size) * size || new Set(ids).size !== ids.length || !ids.every(byId)) return null;
    if (!equipos.every(e => e.length === size) || !equipos.some(e => e[0] === yo)) return null;
    if (grupos.length !== GROUPS[modo] || !grupos.every(g => g.length >= 2) || !isAll(grupos.flat()) || !isAll(sorteo)) return null;
    const t = assemble(modo, yo, equipos, grupos, sorteo);
    for (const p of partidos) {
      if (p.games === null) break;
      if (!p.games.every(n => Number.isInteger(n) && n >= 0 && n <= GAMES + 1)) return null;
      record(t, p.games);
    }
    return JSON.stringify(t.partidos) === JSON.stringify(partidos) ? t : null;
  } catch {
    return null;
  }
}

// Un partido de la compu, jugado de verdad. Devuelve una función que avanza `ms` milisegundos de cálculo
// y da los games cuando termina (antes, null): así se puede hacer de a poco sin trabar la pantalla.
export function simulate(ids, rand = Math.random) {
  const game = new Game({ demo: true, games: GAMES, lineup: ids.map(byId), rand });
  let time = 0;
  return (ms = Infinity) => {
    const stop = performance.now() + ms;
    do {
      for (let i = 0; i < 20 && game.state !== 'match'; i++, time += 1 / 60) game.update(1 / 60);
      if (game.state === 'match') return [...game.score.games];
      if (time >= MAX_SECONDS) return leader(game.score, rand);
    } while (performance.now() < stop);
    return null;
  };
}

// Se acabó el tiempo: gana el que va mejor (games, después puntos y, si no, al azar)
function leader({ games, points }, rand) {
  const lead = games[0] - games[1] || points[0] - points[1] || rand() - 0.5;
  const result = [...games];
  if (result[0] === result[1]) result[lead > 0 ? 0 : 1]++;
  return result;
}
