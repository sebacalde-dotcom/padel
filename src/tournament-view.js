// Lo que se ve del torneo: las tablas, los resultados, qué te toca y la pantalla del campeón.
import { byId } from './roster.js';
import { champion, eliminated, knockout, myTeam, nextMatch, playsMine, table } from './tournament.js';

const $ = id => document.getElementById(id);
const MODE_NAMES = { '1v1': '1 vs 1', '2v2': '2 vs 2' };
const STAGES = { semi: 'Semifinal', final: 'Final' };
const names = (t, e) => t.equipos[e].map(id => byId(id).name).join(' y ');

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function groupTable(t, g) {
  const head = (text, label) => el('th', { scope: 'col', textContent: text, title: label, ariaLabel: label });
  const title = t.grupos.length > 1 ? `Grupo ${'AB'[g]}` : 'Posiciones';
  const rows = table(t, g).map(({ equipo, J, G, dif }, i) => {
    const mine = equipo === myTeam(t);
    const name = el('th', { scope: 'row', textContent: `${i + 1}. ${names(t, equipo)}${mine ? ' · vos' : ''}` });
    const row = el('tr', { className: mine ? 'me' : '' }, name,
      el('td', { textContent: J }), el('td', { textContent: G }), el('td', { textContent: dif > 0 ? `+${dif}` : dif }));
    return row;
  });
  return el('table', {},
    el('thead', {}, el('tr', {}, head(title, title), head('J', 'Jugados'), head('G', 'Ganados'), head('Dif', 'Diferencia de games'))),
    el('tbody', {}, ...rows));
}

// Una línea por partido. Los cruces que no se sabe quién juega van con su lugar (1.º A, ganador de semifinal)
function line(t, left, right, games = null, mine = false) {
  return el('li', { className: mine ? 'me' : '' },
    el('span', { textContent: left }), el('b', { textContent: games ? `${games[0]}-${games[1]}` : 'vs' }), el('span', { textContent: right }));
}

function stage(t, title, lines) {
  return [el('h3', { textContent: title }), el('ul', {}, ...lines)];
}

function fixtures(t) {
  const of = etapa => t.partidos.filter(p => p.etapa === etapa);
  const played = p => line(t, names(t, p.equipos[0]), names(t, p.equipos[1]), p.games, playsMine(t, p));
  const two = t.grupos.length > 1;
  const semis = of('semi').length ? of('semi').map(played) : two ? [line(t, '1.º A', '2.º B'), line(t, '1.º B', '2.º A')] : [];
  const final = of('final').length ? of('final').map(played)
    : [two ? line(t, 'Ganador semi 1', 'Ganador semi 2') : line(t, '1.º', '2.º')];
  return [
    ...stage(t, two ? 'Grupos' : 'Todos contra todos', of('grupo').map(played)),
    ...(two ? stage(t, 'Semifinales', semis) : []),
    ...stage(t, 'Final', final),
  ];
}

// Qué dice abajo. busy: se están jugando los otros; loading: bajan los personajes de tu partido
function status(t, busy) {
  const out = eliminated(t);
  if (busy) return out ? 'Quedaste afuera. Jugando los partidos que faltan…' : 'Jugando los otros partidos…';
  const m = nextMatch(t);
  if (!m) return champion(t) === myTeam(t) ? '¡Ganaste el torneo!' : 'Quedaste afuera.';
  const [mine, other] = m.equipos;
  const partner = t.equipos[mine].filter(id => id !== t.yo).map(id => ` con ${byId(id).name}`).join('');
  return `${STAGES[m.etapa] ? `${STAGES[m.etapa]} · ` : ''}Jugás${partner} contra ${names(t, other)}`;
}

export function renderTournament(t, { busy = false, loading = false } = {}) {
  $('tourneyTitle').textContent = `Torneo ${MODE_NAMES[t.modo]}`;
  $('tables').replaceChildren(...t.grupos.map((_, g) => groupTable(t, g)));
  $('fixtures').replaceChildren(...fixtures(t));
  const text = status(t, busy);
  if ($('tourneyStatus').textContent !== text) $('tourneyStatus').textContent = text;   // que no lo lea dos veces
  $('matchBtn').disabled = busy || loading;
  $('matchBtn').textContent = loading ? 'Cargando jugadores…' : !busy && !nextMatch(t) ? 'VER CAMPEÓN' : 'JUGAR';
}

export function renderChampion(t, portraits) {
  const team = champion(t), players = t.equipos[team].map(byId), mine = team === myTeam(t), pair = players.length > 1;
  $('champMode').textContent = `Torneo ${MODE_NAMES[t.modo]}`;
  $('champTitle').textContent = mine ? (pair ? '¡Ganaron el torneo!' : '¡Ganaste el torneo!')
    : `${pair ? 'Campeones' : 'Campeón'}: ${names(t, team)}`;
  $('champPair').replaceChildren(...players.map(p => {
    const card = el('figure', { className: 'mini' }, el('img', { alt: '', src: portraits[p.id] }),
      el('figcaption', { textContent: p.id === t.yo ? `Vos · ${p.name}` : p.name }));
    card.style.setProperty('--accent', `#${p.accent.toString(16).padStart(6, '0')}`);
    return card;
  }));
  $('champNote').textContent = mine ? '' : 'Te quedaste afuera. ¡La próxima es la tuya!';
}
