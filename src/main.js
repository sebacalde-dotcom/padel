// Arranque: escena 3D, cámara, bucle de juego, controles, sonido y marcador.
import { options, notice, settings, teams, ranking, finish, Replay, confirmAction } from './extras.js';

import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Game } from './game.js';
import { GameCamera, CAMERAS } from './view/camera.js';
import { predict, sideOf } from './physics.js';
import { AMBIENCES, ambienceAt, parseHour } from './daytime.js';
import { buildCourt } from './view/court.js';
import { Reflections } from './view/reflections.js';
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
const replay = new Replay();
replay.reset();
const params = new URLSearchParams(location.search);
const demo = params.has('demo');

const SHIFT = 18;

// Los personajes tienen una versión detallada para la compu y una liviana para el celular (?liviano la fuerza)
const light = () => params.has('liviano') || device.touch || options.quality === 'low';
// En automático reservamos el modelo más detallado para tu jugador.
function loadLineup(players) {
  if (light() || options.quality !== 'auto') return loadModels(players, { light: light() });
  return Promise.all([loadModels(players.slice(0, 1)), loadModels(players.slice(1), { light: true })]);
}

const renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('game'), antialias: true });
// En pantallas de alta densidad duplicar la escala cuadruplica los píxeles.
// El presupuesto sólo afecta a la escena 3D, la interfaz sigue nítida.
// La pantalla del celular es chica: entra en el presupuesto aun con escala 2.
const qualityCap = () => Math.min(window.devicePixelRatio, options.quality === 'auto'
  ? Math.min(device.touch ? 2 : 1.5, Math.max(0.75, Math.sqrt((device.touch ? 1440000 : 2100000) / (innerWidth * innerHeight))))
  : ({low:1,mid:1.35,high:2})[options.quality] ?? 1);
let quality = qualityCap();
renderer.setPixelRatio(quality);
renderer.shadowMap.enabled = options.quality !== 'low';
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
  const next = forcedAmbience ?? (AMBIENCES.includes(options.time) ? options.time : ambienceAt(new Date(), testHour));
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
  glow = night && canGlow && !light() && options.quality === 'high' ? new Glow(renderer) : null;
  glow?.setSize(renderer.domElement.width, renderer.domElement.height);
}

// Los vidrios, los postes y las palas reflejan este estadio. La foto se saca al armar el partido, no al abrir el juego
const reflections = new Reflections(renderer, scene);
let reflected = null;
function reflect() {
  if (reflected !== ambience) {
    reflections.capture([court.ground, stadium.group, lights], light() ? 128 : 256);
    reflected = ambience;
  }
  reflections.apply();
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
    v.cap = Boolean(p.look.cap);
    scene.add(v.root);
    return v;
  });
  reflect();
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
let running = demo, paused = false;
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
  if (options.quality === 'auto' && quality > qualityCap()) {
    quality = qualityCap();
    renderer.setPixelRatio(quality);
  }
  renderer.setSize(w, h, false);
  glow?.setSize(renderer.domElement.width, renderer.domElement.height);
  // En el celular la cancha se corre a la izquierda (SHIFT unidades --u de style.css) y deja lugar a los botones
  view.resize(w / h, device.touch ? SHIFT * Math.min(h / 100, w * 0.0055) / w : 0);
  intro?.resize(w / h);
  hud.orientation(h > w);
  if (device.touch && h > w) pause();
}
addEventListener('resize', resize);
resize();
device.onTouch = () => {
  view.setPhone(true);
  hud.controls();
  quality = qualityCap();
  renderer.setPixelRatio(quality);
  resize();
};



let stride = 0;
let toMesh = false;   // ¿el saque que estás apuntando va a la malla?
function serveHint() {
  const mine = game.state === 'serve' && game.server.human;
  const [move, shot] = device.touch ? ['Palanca', 'GOLPE'] : ['Flechas', 'J'];
  hud.hint(!mine ? '' : game.serveAim && toMesh ? 'Ahí va a la malla y es falta: corré el círculo'
    : game.serveAim ? `${move}: mové el círculo · ${shot}: sacar (mantené para más fuerte)` : `${move}: movete de costado · ${shot}: elegir dónde sacar`);
}

// Cómo se apunta, una sola vez
function aimTip() {
  if (game.state === 'serve') return;
  const seen = device.touch ? 'pistaMantener' : 'pistaPotencia';
  try {
    if (localStorage.getItem(seen)) return;
    localStorage.setItem(seen, '1');
  } catch { /* sin almacenamiento: la pista sale cada vez */ }
  hud.tip(`Si te parás a la derecha de la pelota, va a la izquierda\nMantené ${device.touch ? 'GOLPE' : 'J'} para pegar más fuerte`);
}

// De la velocidad de un choque (m/s) a una fuerza de 0 a 1, entre uno suave y uno fuerte
const force = (speed, soft, hard) => Math.max(0, Math.min(1, (speed - soft) / (hard - soft)));

// Marca dónde va a picar la pelota que viene hacia tu campo
function markLanding() {
  const land = predict(game.ball, 3).find(p => p.floor);
  if (land && sideOf(land.z) === 0) ballView.showMarker(land.x, land.z);
}

// Cuánto sintió la paleta: cuenta la velocidad con la que sale la pelota y también con la que venía
const blow = e => (e.incoming ? 0.6 * e.speed + 0.7 * e.incoming : e.speed);

function handleEvents() {
  for (const e of game.events) {
    switch (e.type) {
      case 'hit': {
        const name = e.shot === 'remate' ? 'smash' : 'hit', k = force(blow(e), 7, 27);
        sound.play(name, k);
        if (e.player === 0 && !demo) buzz(name, k);
        ballView.hit(game.ball.vx, game.ball.vy, game.ball.vz, k);
        ballView.hideMarker();
        hud.hint('');
        if (e.shot === 'saque' && !demo) aimTip();
        if (e.team === 1) markLanding();
        break;
      }
      case 'floor': {
        const k = force(e.speed, 1, 11);
        sound.play('floor', k);
        ballView.hit(0, 1, 0, k);
        ballView.hideMarker();
        break;
      }
      case 'wall': {
        const k = force(e.speed, 1, 16);
        sound.play(e.glass ? 'glass' : 'mesh', k);
        ballView.hit(e.kind === 'side' ? 1 : 0, 0, e.kind === 'side' ? 0 : 1, k);
        if (e.glass && e.side === 0 && (e.kind === 'back' || game.ball.z < -6)) court.hitNear();
        break;
      }
      case 'net': {
        const k = force(e.speed, 1, 10);
        sound.play('net', k);
        court.netHit(e.x, e.y, e.dir, 0.25 + 0.75 * k);   // aun despacio, algo se mueve
        if (e.over && e.dir < 0 && game.state === 'rally') markLanding();   // la rozó y viene para tu lado: pica en otro lugar
        break;
      }
      case 'fault': hud.message('Falta', e.reason); break;
      case 'let': hud.message('Se repite el saque', 'Rozó la red'); break;
      case 'serve-ready':
        hud.tip('',0);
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
        if (!demo) finish(lineup,game.score.winner);
        button('endReview').hidden = !replay.last;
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
  if (me && running && !paused && game.state === 'rally') {
    const v = Math.hypot(me.vx,me.vz);
    stride = v>2 ? stride + v*dt : 0;
    if (stride>1.65) { sound.play('step'); stride=0; }
  }
  if (!paused) view.update(game, dt, views[0]?.root.position);
  court.nearWall(view.amount.value, paused ? 0 : dt);
  court.moveNet(paused ? 0 : dt);
  stadium.update(dt);
  if (intro) playIntro(dt);
  if (glow && !intro) glow.render(scene, camera);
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
let warmup = 2;
function playIntro(dt) {
  // Dibujamos detrás de la pantalla de carga antes de arrancar el reloj.
  if (!frozen && warmup > 0) {
    warmup--;
    intro.update(0, camera);
    return;
  }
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
  renderer.shadowMap.autoUpdate = true;
  renderer.setPixelRatio(quality);
  resize();
  showHome();
}

// En automático también contamos los cuadros lentos que el promedio disimula.
let slow = 0, frames = 0, slowRuns = 0, fastRuns = 0, skipped = 0;
let late = 0;
function adaptQuality(seconds) {
  if (seconds > 0.25) return;   // volvió de otra pestaña: no cuenta
  slow += seconds;
  if (seconds > 0.025) late++;
  if (++frames < 60) return;
  const auto = options.quality === 'auto';
  // En el celular sólo baja si no llega a 40 cuadros por segundo, y nunca de 1: menos se ve borroso
  const strict = auto && !device.touch;
  const minimum = strict && window.devicePixelRatio < 1.5 ? 0.75 : 1;   // en una pantalla muy nítida, menos de 1 se ve borroso
  const heavy = strict ? slow / frames > 0.019 || late >= 6 : slow / frames > 0.025;
  slowRuns = heavy ? slowRuns + 1 : 0;
  const overloaded = heavy && (!strict || slowRuns >= 2);   // un tirón suelto no baja la nitidez
  if (overloaded) {
    fastRuns=0;
    if (quality > minimum) {
      quality = Math.max(minimum, quality * (strict ? 0.9 : 0.8));
      renderer.setPixelRatio(quality);
      resize();
    } else if (glow) {   // ya no hay más nitidez para bajar: se saca el retoque de la imagen
      glow.dispose();
      glow = null;
      canGlow = false;
    }
  }
  if (!heavy && slow / frames < .0185 && (!auto || late <= 1)) {
    if (++fastRuns >= 6) {
      fastRuns=0;
      if (quality < qualityCap() && (!auto || game.state !== 'rally')) {
        quality=Math.min(qualityCap(),quality+.1);
        renderer.setPixelRatio(quality);
        resize();
      } else if (!canGlow && ambience==='noche' && !light() && options.quality==='high') {
        canGlow=true;
        glow=new Glow(renderer);
        resize();
      }
    }
  } else fastRuns=0;
  slow = frames = late = 0;
}

const clock = new THREE.Clock();
// ?fps muestra el promedio y el tiempo del cuadro en el percentil 95.
const sample = params.has('fps') ? [] : null;
renderer.setAnimationLoop(() => {
  const elapsed = clock.getDelta();
  // En los menús sólo se mueve el fondo 3D. La interfaz sigue a velocidad normal.
  // Al terminar el partido siguen los festejos: ahí también va a velocidad normal.
  const idle = !running && !intro && hud.current !== 'end';
  if ((paused || idle) && (skipped += elapsed) < (paused ? 0.2 : 1 / 15)) return;
  const frameTime = idle ? skipped : elapsed;
  skipped=0;
  if (paused) {
    if (glow) glow.render(scene,camera);
    else renderer.render(scene,camera);
    return;
  }
  const dt = Math.min(frameTime,.12);
  if (running && !paused) adaptQuality(elapsed);
  const controls = input.read();
  if (running && !paused) {
    const actions = demo ? {} : view.toCourt(controls);
    const steps = Math.max(1,Math.ceil(dt/.04));
    for(let step=0; step<steps && running; step++){
      game.update(dt/steps, actions);
      if (!demo) replay.record(game,dt/steps);
      actions.shot=null;
      handleEvents();
    }
  }
  draw(dt);
  if (sample && running && elapsed > 0 && elapsed < 0.25) {
    sample.push(elapsed * 1000);
    if (sample.length === 360) {
      sample.sort((a, b) => a - b);
      document.title = 'Padel Park · ' + (360000 / sample.reduce((a, b) => a + b)).toFixed(1) +
        ' FPS · p95 ' + sample[341].toFixed(1) + ' ms · ' + sample.filter(t => t > 25).length + ' lentos · ' + quality.toFixed(2);
      sample.length = 0;
    }
  }
});

// Pantallas
function pause() {
  if (!running || paused) return;
  paused = true;
  input.release();
  if(game.human) game.human.intent=null;
  document.getElementById('reviewBtn').hidden = !replay.last;
  hud.show('pause');
}
function resume() {
  if (device.touch && innerHeight>innerWidth) return;
  input.release();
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
  replay.reset();
  ballView.hideMarker();
  input.release();
  game.restart();
  running = true;
  paused = false;
  hud.show(null);
  hud.score(game.score, game.serveTeam);
  serveHint();
  aimTip();
  fullscreen();
  if(device.touch && innerHeight>innerWidth) pause();
}
// Elegiste jugador: se sortean los demás con el tragamonedas y, mientras, se bajan sólo los del partido
let choice = 0;
let selected;
async function choose(id,manual=null) {
  inCup = false;
  const mine = ++choice, players = manual ?? drawLineup(id, Math.random, menu.size), stopped = () => mine !== choice;   // eligió a otro mientras giraba
  sound.unlock();
  selected=players;
  hud.play('hidden');
  hud.show('vs');
  const ready = loadLineup(players);
  await menu.draw(players, ROSTER, portraits, name => sound.play(name), stopped, Boolean(manual));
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
hud.on('restartBtn', () => confirmAction('¿Reiniciar partido?',start));
function leave(next) {
  running=paused=false;
  input.release();
  hud.hint('');
  hud.tip('',0);
  game.serveAim=null;
  if(game.human) game.human.intent=null;
  hud.charge(null);
  ballView.hideMarker();
  next();
}
hud.on('exitBtn',()=>confirmAction('¿Salir al menú?',()=>leave(showHome)));
hud.on('reselectBtn',()=>confirmAction('¿Cambiar jugadores?',()=>leave(showSelect)));
hud.on('rankBtn',ranking);
hud.on('teamBtn',()=>teams(selected,players=>choose(players[0].id,players)));
for(const id of ['reviewBtn','endReview']) hud.on(id,()=>replay.play(lineup));
function updateSettings(key) {
  document.body.classList.toggle('noKeys',!options.keys);
  if(key==='time'||key==='quality'){
    quality=qualityCap();
    canGlow=true;
    renderer.shadowMap.enabled=options.quality!=='low';
    renderer.setPixelRatio(quality);
    ambience=null;
    setAmbience();
    if (views.length) reflect();
    resize();
  }
}
updateSettings();
for(const id of ['pauseSettings','settingsBtn']) hud.on(id,()=>settings(updateSettings));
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
  try { localStorage.setItem('torneo', JSON.stringify(cup)); } catch { notice('No se pudo guardar el torneo. No cierres la página.'); }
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
  await loadLineup(players);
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
hud.on('quitBtn',()=>confirmAction('¿Volver al torneo?',()=>leave(openCup)));
hud.on('nextBtn', openCup);
hud.on('newBtn', () => { menu.setKind('torneo'); showSelect(); });

// ?equipo=fer,tincho,jochi,gato fija las parejas (vos, compañero, rivales) y ?equipo=fer,tincho arma un 1 contra 1.
// Con un nombre mal escrito no se fija nada. Si no, con ?demo se sortean.
const named = (params.get('equipo') ?? '').split(',').map(byId);
const fixed = [2, 4].includes(named.length) && named.every(Boolean) ? named : null;
const size = MODES[params.get('modo')] ?? 4;   // la demo arranca en dobles
const first = fixed ?? (demo ? drawLineup(ROSTER[Math.floor(Math.random() * ROSTER.length)].id, Math.random, size) : null);
if (first) {
  await loadLineup(first);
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
  // El estadio está quieto y la pelota tiene su propia sombra de contacto.
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  renderer.setPixelRatio(Math.min(quality, 1));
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
