// Arranque: escena 3D, cámara, bucle de juego, controles, sonido y marcador.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Game } from './game.js';
import { GameCamera, CAMERAS } from './view/camera.js';
import { predict, sideOf } from './physics.js';
import { AMBIENCES, ambienceAt, parseHour } from './daytime.js';
import { buildCourt } from './view/court.js';
import { loadModels } from './view/model.js';
import { loadClips } from './view/clips.js';
import { buildStadium } from './view/stadium.js';
import { buildLights } from './view/lights.js';
import { Glow } from './view/glow.js';
import { makePlayer, animatePlayer, disposePlayer } from './view/players.js';
import { highFive } from './view/choque.js';
import { ROSTER, TEAM_KITS, byId, drawLineup, DEFAULT_HEIGHT } from './roster.js';
import { Menu, MODES } from './menu.js';
import { BallView } from './view/ball.js';
import { AimView } from './view/aim.js';
import { Intro } from './view/intro.js';
import { device } from './device.js';
import { Input } from './input.js';
import { Hud } from './hud.js';
import { Sound } from './sound.js';
import { buzz } from './vibration.js';
import { GAMES, champion, create, load, lineupOf, myTeam, nextMatch, playsMine, record, simulate } from './tournament.js';
import { renderChampion, renderTournament } from './tournament-view.js';

// ?demo: juegan los cuatro solos · ?warp=8: adelanta 8 s de partido (para capturas)
// ?hora=20:30: juega como si fuera esa hora · ?ambiente=dia|atardecer|noche: lo fija
const params = new URLSearchParams(location.search);
const demo = params.has('demo');

const SHIFT = 18;

// Los personajes tienen una versión detallada para la compu y una liviana para el celular (?liviano la fuerza)
const light = () => params.has('liviano') || device.touch;

const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('game'), antialias: true });
let quality = Math.min(window.devicePixelRatio, 2);
renderer.setPixelRatio(quality);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;

const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
const court = buildCourt(scene, renderer);

// Día, atardecer o noche, según la hora de Buenos Aires. Se decide al empezar cada partido y no cambia en el medio
const forcedAmbience = AMBIENCES.find(a => a === params.get('ambiente')), testHour = parseHour(params.get('hora'));
let ambience = null, lights = null, stadium = null;
let glow = null, canGlow = true;   // el retoque final de la imagen: sólo de noche y en la compu (en el celular costaría fluidez)
function setAmbience() {
  const next = forcedAmbience ?? ambienceAt(new Date(), testHour);
  if (next === ambience) return;
  ambience = next;
  if (lights) {
    scene.remove(lights);
    lights.traverse(o => { if (o.isLight) o.dispose(); });
    stadium.dispose();
  }
  const night = ambience === 'noche';
  lights = buildLights(scene, ambience, light());
  stadium = buildStadium(scene, ambience, light());
  court.setNight(night);
  ballView.setNight(night);
  glow?.dispose();
  glow = night && canGlow && !light() ? new Glow(renderer) : null;
  glow?.setSize(renderer.domElement.width, renderer.domElement.height);
}

// Los golpes grabados (son livianos). No se espera a que lleguen: mientras tanto, o si fallan, van las poses de moves.js
loadClips();

const game = new Game({ demo });
let views = [], lineup = [];

// lineup: [vos, compañero, rival, rival] o [vos, rival], tomados de ROSTER
function setLineup(players) {
  setAmbience();
  lineup = players;
  game.setLineup(players);
  views.forEach(disposePlayer);
  views = players.map((p, i) => {
    const v = makePlayer(p.look, { ...TEAM_KITS[game.players[i].team], ring: i === 0 && !demo }, p.height ?? DEFAULT_HEIGHT);
    v.festejo = p.festejo;
    scene.add(v.root);
    return v;
  });
  hud.names(players);
}
const ballView = new BallView(scene);
setAmbience();
const aimView = new AimView(scene);
let intro = null;   // la cinemática de entrada, mientras dura

// La cámara elegida se recuerda. ?camara=principal|cerca|tv la fija (para capturas)
const validCamera = id => (Object.hasOwn(CAMERAS, id) ? id : null);
const forced = validCamera(params.get('camara'));
function savedCamera() {
  try { return validCamera(localStorage.getItem('camara')); } catch { return null; }
}
const view = new GameCamera(forced ?? savedCamera() ?? 'principal', device.touch);
const camera = view.three;
const input = new Input();
const hud = new Hud();
const sound = new Sound();
hud.camera(CAMERAS[view.mode].name);

function nextCamera() {
  const ids = Object.keys(CAMERAS), id = ids[(ids.indexOf(view.mode) + 1) % ids.length];
  view.setMode(id);
  hud.camera(CAMERAS[id].name, true);
  if (forced) return;
  try { localStorage.setItem('camara', id); } catch { /* sin almacenamiento: no se recuerda */ }
}

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  glow?.setSize(renderer.domElement.width, renderer.domElement.height);
  // En el celular la cancha se corre a la izquierda (SHIFT unidades --u de style.css) y deja lugar a los botones
  view.resize(w / h, device.touch ? SHIFT * Math.min(h / 100, w * 0.0055) / w : 0);
  intro?.resize(w / h);
  hud.orientation(h > w);
}
addEventListener('resize', resize);
resize();
device.onTouch = () => { view.setPhone(true); hud.controls(); resize(); };

let running = demo, paused = false;

let toMesh = false;   // ¿el saque que estás apuntando va a la malla?
function serveHint() {
  const mine = game.state === 'serve' && game.server.human;
  const [move, shot] = device.touch ? ['Palanca', 'GOLPE'] : ['Flechas', 'J'];
  hud.hint(!mine ? '' : game.serveAim && toMesh ? 'Ahí va a la malla y es falta: corré el círculo'
    : game.serveAim ? `${move}: mové el círculo · ${shot}: sacar (mantené para más fuerte)` : `${move}: movete de costado · ${shot}: elegir dónde sacar`);
}

// Cómo se apunta, una sola vez
function aimTip() {
  const seen = device.touch ? 'pistaMantener' : 'pistaPotencia';
  try {
    if (localStorage.getItem(seen)) return;
    localStorage.setItem(seen, '1');
  } catch { /* sin almacenamiento: la pista sale cada vez */ }
  hud.tip(`Si te parás a la derecha de la pelota, va a la izquierda\nMantené ${device.touch ? 'GOLPE' : 'J'} para pegar más fuerte`);
}

function handleEvents() {
  for (const e of game.events) {
    switch (e.type) {
      case 'hit': {
        sound.play(e.shot === 'remate' ? 'smash' : 'hit');
        if (e.player === 0 && !demo) buzz(e.shot === 'remate' ? 'smash' : 'hit');
        ballView.hideMarker();
        hud.hint('');
        // Marca dónde va a picar la pelota que viene hacia tu campo
        const land = e.team === 1 && predict(game.ball, 3).find(p => p.floor);
        if (land && sideOf(land.z) === 0) ballView.showMarker(land.x, land.z);
        break;
      }
      case 'floor': sound.play('floor'); ballView.hideMarker(); break;
      case 'wall':
        sound.play(e.glass ? 'glass' : 'mesh');
        if (e.glass && e.side === 0 && (e.kind === 'back' || game.ball.z < -6)) court.hitNear();
        break;
      case 'net': sound.play('net'); break;
      case 'fault': hud.message('Falta', e.reason); break;
      case 'serve-ready':
        serveHint();
        if (e.second) hud.message('Segundo saque');
        break;
      case 'serve-aim': serveHint(); break;
      case 'point': {
        let sub = e.reason;
        if (e.info?.game) sub += e.info.team === 1 ? ' · Game rival' : game.singles ? ' · Game para vos' : ' · Game para ustedes';
        else if (e.info?.golden) sub += ' · era punto de oro';
        hud.message(e.winner < 0 ? 'Se repite' : e.winner === 0 ? '¡Punto!' : 'Punto rival', sub);
        if (e.winner >= 0) stadium.cheer(e.info?.game ? 1 : e.winner === 0 ? 0.7 : 0.35);   // el público está con vos
        if (e.winner >= 0) sound.play(e.winner === 0 ? 'win' : 'lose');
        break;
      }
      case 'match':
        running = false;
        if (inCup) { record(cup, game.score.games); saveCup(); }   // se anota ya, no al tocar el botón
        hud.end(game.score);
        break;
    }
  }
  hud.score(game.score, game.serveTeam);
}

const tmp = new THREE.Vector3();
let wasOver = false;   // ¿la carga ya estaba pasada en el cuadro anterior?
function draw(dt) {
  if (highFive(views, game, paused ? 0 : dt)) sound.play('clap');
  views.forEach((v, i) => animatePlayer(v, v.actor ?? game.players[i], dt, game));
  ballView.update(game.ball, views.length > 0 && (game.ball.active || game.state === 'serve'), dt);
  aimView.update(game.preview(), dt);
  if (toMesh !== Boolean(game.serveAim?.mesh)) {
    toMesh = !toMesh;
    if (game.serveAim) serveHint();
  }
  const charge = game.charging(), over = Boolean(charge?.over);
  hud.charge(charge);
  if (over && !wasOver) buzz('over');
  wasOver = over;
  const me = game.human;
  if (!paused) view.update(game, dt, views[0]?.root.position);
  court.nearWall(view.amount.value, paused ? 0 : dt);
  stadium.update(dt);
  if (intro) playIntro(dt);
  if (glow) glow.render(scene, intro?.camera ?? camera);
  else renderer.render(scene, intro?.camera ?? camera);
  if (me && views.length) {
    views[0].head.getWorldPosition(tmp);
    tmp.y += 0.35;
    tmp.project(camera);
    hud.tag((tmp.x + 1) / 2 * innerWidth, (1 - tmp.y) / 2 * innerHeight, running && !paused);
  }
  if (device.touch) hud.cover(running && !paused && !intro ? onScreen() : []);
}

// Dónde se ven los jugadores y la pelota, para traslucir el botón que los tape
function onScreen() {
  const w = innerWidth, h = innerHeight, { ball } = game;
  const boxes = lineup.map((p, i) => view.screenBox(views[i].root.position.x, 0, views[i].root.position.z, p.height ?? DEFAULT_HEIGHT, 0.35, w, h));
  if (ball.active || game.state === 'serve') boxes.push(view.screenBox(ball.x, ball.y - 0.1, ball.z, 0.2, 0.1, w, h));
  return boxes.filter(Boolean);
}

// Cinemática de entrada. ?intro=1.1 la deja congelada en ese segundo (para capturas)
const frozen = Number(params.get('intro')) || 0;
function playIntro(dt) {
  if (frozen) while (intro.time < frozen) intro.update(1 / 240, camera);
  else intro.update(intro.time ? dt : 1e-6, camera);   // el primer cuadro tarda en armarse: no cuenta
  if (intro.time > 0.001) hud.loaded();   // el primer cuadro ya se dibujó
  if (intro.landed) sound.play('boom');
  hud.title(intro.title);
  if (intro.done) endIntro();
}
function endIntro() {
  if (!intro) return;
  intro.dispose();
  intro = null;
  showHome();
}

// Si el dispositivo no llega a unos 40 cuadros por segundo, baja de a poco la nitidez para que siga fluido
let slow = 0, frames = 0;
function adaptQuality(seconds) {
  if (seconds > 0.25) return;   // volvió de otra pestaña: no cuenta
  slow += seconds;
  if (++frames < 90) return;
  if (slow / frames > 0.025) {
    if (quality > 1) {
      quality = Math.max(1, quality * 0.8);
      renderer.setPixelRatio(quality);
      resize();
    } else if (glow) {   // ya no hay más nitidez para bajar: se saca el retoque de la imagen
      glow.dispose();
      glow = null;
      canGlow = false;
    }
  }
  slow = frames = 0;
}

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const elapsed = clock.getDelta(), dt = Math.min(elapsed, 0.05);
  if (running && !paused) adaptQuality(elapsed);
  const controls = input.read();
  if (running && !paused) {
    game.update(dt, demo ? {} : view.toCourt(controls));
    handleEvents();
  }
  draw(dt);
});

// Pantallas
function pause() { if (running && !paused) { paused = true; input.release(); hud.show('pause'); } }
function resume() {
  if (game.serveAim) game.serveAim.charge = game.serveAim.power = null;   // si pausaste cargando el saque, no sale solo
  paused = false;
  hud.show(null);
}
// En el celular, pantalla completa y acostado. Hay que pedirlo apenas se toca un botón
function fullscreen() {
  if (!device.touch) return;
  document.documentElement.requestFullscreen?.()
    .then(() => screen.orientation?.lock?.('landscape'))
    .catch(() => { /* no todos los navegadores lo permiten */ });
}
function start() {
  setAmbience();   // en la revancha pudo haber cambiado la hora
  sound.unlock();
  game.score.target = inCup ? GAMES : 6;
  hud.tournament(inCup);
  game.restart();
  running = true;
  paused = false;
  hud.show(null);
  hud.score(game.score, game.serveTeam);
  serveHint();
  aimTip();
  fullscreen();
}
// Elegiste jugador: se sortean los demás con el tragamonedas y, mientras, se bajan sólo los del partido
let choice = 0;
async function choose(id) {
  inCup = false;
  const mine = ++choice, players = drawLineup(id, Math.random, menu.size), stopped = () => mine !== choice;   // eligió a otro mientras giraba
  sound.unlock();
  hud.play('hidden');
  hud.show('vs');
  const ready = loadModels(players, { light: light() });
  await menu.draw(players, ROSTER, portraits, name => sound.play(name), stopped);
  if (stopped()) return;
  hud.play('loading');
  await ready;
  if (stopped()) return;
  setLineup(players);
  hud.play('ready');
}
hud.on('playBtn', start);
hud.on('changeBtn', () => { choice++; showSelect(); });
hud.on('resumeBtn', resume);
hud.on('restartBtn', start);
hud.on('againBtn', start);
hud.on('menuBtn', () => { running = false; showSelect(); });
hud.on('pauseBtn', () => (paused ? resume() : pause()));
input.onPress = () => { if (device.touch && running && !paused) { sound.play('press'); buzz('press'); } };
input.onPause = () => (paused ? resume() : pause());
hud.on('camBtn', nextCamera);
input.onCamera = () => { if (!paused) nextCamera(); };
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

const portraits = Object.fromEntries(ROSTER.map(p => [p.id, `retratos/${p.id}.webp`]));   // se hacen con maqueta/retratos.html
const menu = new Menu(ROSTER, portraits, showSelect, pick, params.get('modo'));   // ?modo=1v1|2v2 fija el modo

// Torneo. Se guarda después de cada resultado; un partido a medio jugar arranca de cero.
// ?torneo=1v1|2v2&elegir=fer empieza uno directo y no guarda (salvo con &guardar)
const persist = !params.has('torneo') || params.has('guardar');
function savedCup() {
  try { return load(JSON.parse(localStorage.getItem('torneo'))); } catch { return null; }
}
function saveCup() {
  if (!persist) return;
  try { localStorage.setItem('torneo', JSON.stringify(cup)); } catch { /* sin almacenamiento: dura hasta recargar */ }
}
let cup = persist ? savedCup() : null;
let cupRun = 0;        // cambia al salir de la pantalla: así se abandona lo que se estaba haciendo
let inCup = false;     // el partido que se juega es del torneo
let chosen = null;     // el jugador elegido, mientras se confirma que se pisa el torneo en curso
const pending = () => Boolean(cup) && champion(cup) === null;
const button = id => document.getElementById(id);

// La primera pantalla: peloteo o torneo y, si quedó uno sin terminar, seguirlo
function showHome() {
  cupRun++;
  inCup = false;
  button('resumeTourneyBtn').hidden = !pending();
  hud.show('home');
}
function showSelect() {
  cupRun++;
  inCup = false;
  hud.show('select');
}
// Elegiste jugador: un partido suelto o un torneo nuevo, según lo que se eligió en la primera pantalla
function pick(id) {
  if (menu.kind !== 'torneo') return choose(id);
  if (!pending()) return newCup(menu.mode, id);
  chosen = id;
  hud.show('confirm');
}
function newCup(mode, id) {
  cup = create(mode, id);
  saveCup();
  openCup();
}
// La pantalla del torneo. Los partidos en los que no jugás se calculan acá, de a poco para no trabarla
async function openCup() {
  const mine = ++cupRun;
  choice++;
  running = paused = inCup = false;
  hud.hint('');
  if (champion(cup) === myTeam(cup)) return showChampion();
  hud.show('tourney');
  for (let m = nextMatch(cup); m && !playsMine(cup, m); m = nextMatch(cup)) {
    renderTournament(cup, { busy: true });
    const step = simulate(lineupOf(cup, m));
    let games = null;
    while (!games) {
      await new Promise(done => setTimeout(done));
      if (mine !== cupRun) return;
      games = step(12);
    }
    record(cup, games);
    saveCup();
  }
  renderTournament(cup);
  hud.focus(button('matchBtn'));
}
async function playCupMatch() {
  const m = nextMatch(cup);
  if (!m) return showChampion();
  const mine = ++cupRun, players = lineupOf(cup, m).map(byId);
  sound.unlock();
  fullscreen();
  renderTournament(cup, { loading: true });
  await loadModels(players, { light: light() });
  if (mine !== cupRun) return;
  setLineup(players);
  inCup = true;
  start();
}
function showChampion() {
  renderChampion(cup, portraits);
  hud.show('champ');
}
hud.on('resumeTourneyBtn', openCup);
hud.on('backBtn', showHome);
hud.on('cancelBtn', showSelect);
hud.on('replaceBtn', () => newCup(menu.mode, chosen));
hud.on('leaveBtn', showHome);
hud.on('matchBtn', playCupMatch);
hud.on('quitBtn', openCup);
hud.on('nextBtn', openCup);
hud.on('newBtn', () => { menu.setKind('torneo'); showSelect(); });

// ?equipo=fer,tincho,jochi,gato fija las parejas (vos, compañero, rivales) y ?equipo=fer,tincho arma un 1 contra 1.
// Con un nombre mal escrito no se fija nada. Si no, con ?demo se sortean.
const named = (params.get('equipo') ?? '').split(',').map(byId);
const fixed = [2, 4].includes(named.length) && named.every(Boolean) ? named : null;
const size = MODES[params.get('modo')] ?? 4;   // la demo arranca en dobles
const first = fixed ?? (demo ? drawLineup(ROSTER[Math.floor(Math.random() * ROSTER.length)].id, Math.random, size) : null);
if (first) {
  await loadModels(first, { light: light() });
  setLineup(first);
}
hud.score(game.score, game.serveTeam);
if (demo) {
  hud.show(null);
  const warp = Number(params.get('warp')) || 0;
  for (let i = 0; i < warp * 60; i++) game.update(1 / 60, {});
} else if (MODES[params.get('torneo')] && byId(params.get('elegir'))) {
  menu.setKind('torneo');
  newCup(params.get('torneo'), params.get('elegir'));
} else if (byId(params.get('elegir'))) {
  choose(params.get('elegir'));   // ?elegir=fer va directo al sorteo
} else if (!first && (frozen || !matchMedia('(prefers-reduced-motion: reduce)').matches)) {
  intro = new Intro(scene, light());
  resize();
  hud.show('intro');
  addEventListener('keydown', e => {
    if (!intro || !['Enter', 'Escape', ' '].includes(e.key)) return;
    e.preventDefault();   // si no, el mismo Enter elegiría el primer botón
    endIntro();
  });
  sound.unlock();   // sólo suena si el navegador lo permite sin haber tocado nada
} else {
  showHome();
}

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch(() => { /* sin modo offline */ });
}
