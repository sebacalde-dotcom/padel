// El partido: jugadores, pelota, saque, turnos y tanteo.
// No dibuja nada: main.js lo muestra en 3D y test/sim.mjs lo corre sin pantalla.
import { R, GRAVITY, HALF_W, SERVICE_Z, netHeight, sideOf, createBall, stepBall, predict } from './physics.js';
import { SHOTS, solveShot, winningSmash } from './shots.js';
import { TAP, keyPower, charged, chargedDepth, maxDepth } from './power.js';
import { Referee, Score } from './rules.js';
import { maxHeight, findContact, chooseShot, chooseAim, chaseCost, basePosition, singlesPosition, avoidMate } from './ai.js';
import { abilities, PROMEDIO, STYLES, teamStyle } from './roster.js';

const HUMAN_REACH = 1.28;  // un poco más de alcance para jugar con el dedo
const ASSIST = 2.5;        // ayuda (m/s) para acomodarse cuando apretás un golpe
// El golpe en marcha: desde que apretás hasta que le pegás
const INTENT_TIME = 0.4;   // dura al menos esto, haya o no una pelota para pegarle
const INTENT_MAX = 1.2;    // y como mucho esto, si viene una a la que llegás
// Con teclado el costado del tiro sale de dónde estás parado: con la pelota a esta distancia (m) a un lado, va bien esquinado
const SIDE_FULL = 0.8;
const STAND_BACK = 0.25;   // la ayuda te deja un poco más atrás que la pelota (m)
const DRAG_SMOOTH = 0.06;  // cuánto demora (s) la puntería en alcanzar al dedo
const AIM_DEPTH = [3.5, 8.8];                        // apuntando: de la más corta a la más larga (m desde la red)
const AIMED_DEPTH = ['golpe', 'ataque', 'globo'];    // golpes en los que se elige lo corto o largo
const SMASH_DEPTH = [2, 5.2];                        // dónde puede picar un remate
// Saque con teclado: te movés de costado, después movés el círculo y sacás
const SERVE_WALK = 3;                // a qué velocidad te movés antes de sacar (m/s)
const SERVE_ROOM = [0.4, 4.5];       // entre la línea del medio y la pared (m desde el medio)
const SERVE_AIM_SPEED = 3.2;         // a qué velocidad va el círculo (m/s)
const SERVE_AIM_DEPTH = [3, 6.7];    // de lo más corto a lo más largo que se puede apuntar (m desde la red)
const PATH_POINTS = 40;     // en cuántos puntos se parte la estela del tiro
const SWING_TIME = 0.75;   // lo que dura el gesto; el impacto es a los 0.15
// Lo que tarda de más el rival en leer cada golpe (s): el remate sorprende y la dejada engaña
const SURPRISE = { remate: 0.36, dejada: 0.25 };
const WRONG_FOOT = 0.05;   // y si la pelota va para el lado contrario al que corría

// Ajustes del 1 contra 1: cada uno cubre solo los 10 m de ancho. Valen igual para vos y para la computadora.
export const SINGLES = {
  speed: 1.25,     // multiplica la velocidad corriendo
  reaction: 0.75,  // multiplica lo que tarda en reaccionar al golpe rival
  spread: 2.4,     // hasta dónde se apunta a cada lado del medio (m); en dobles es 3,5
  aimNoise: 3.5,   // cuánto azar tiene la computadora al buscar el hueco (m); en dobles es 1,8
  risk: 1.1,       // multiplica la probabilidad de pifiar
  // Solo, cada diferencia entre jugadores se paga entera. Cuánto pesa cada una (en dobles pesan del todo):
  legs: 0.4,       // la velocidad
  punch: 0.25,     // la potencia
  touch: 0.1,      // la habilidad para colocar, controlar, leer la pared y elegir
  slips: 0.4,      // la habilidad para no pifiar
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const gauss = rand => (rand() + rand() + rand() - 1.5) / 1.5;   // aproximadamente normal, en [-1, 1]

// Teclado: parado a un lado de la pelota, va para el otro. dx: cuánto queda la pelota del jugador a lo ancho del mundo
const sideFrom = dx => clamp(dx / SIDE_FULL, -1, 1);

// Adónde te acerca la ayuda con teclado: acomoda la profundidad y, de costado, sólo lo que falta para llegar.
// Así no te cambia el lado que elegiste.
const assistSpot = (x, c, right) => ({
  x: x + Math.sign(c.x - x) * Math.max(0, Math.abs(c.x - x) - SIDE_FULL),
  z: c.z + right * STAND_BACK,
});

// Los jugadores en la cancha: 4 (dobles) o 2 (uno contra uno). El 0 sos vos.
// half: de qué mitad de la cancha es cada uno (x > 0 o x < 0).
function createPlayers(count, demo) {
  const seats = count === 2 ? [[0, 1], [1, 1]] : [[0, 1], [0, -1], [1, 1], [1, -1]];
  return seats.map(([team, half], id) => ({
    id, team, half, human: id === 0 && !demo,
    x: half * 2.3, z: team ? 7 : -7, vx: 0, vz: 0, yaw: team ? Math.PI : 0, swing: null, prep: null, intent: null, misjudge: { x: 0, z: 0 }, ab: abilities(), style: STYLES.equilibrado,
  }));
}

export class Game {
  constructor({ demo = false, rand = Math.random, games = 6, lineup = null } = {}) {
    this.rand = rand;
    this.demo = demo;
    this.players = createPlayers(lineup?.length ?? 4, demo);
    this.ball = createBall();
    this.ref = new Referee();
    this.score = new Score(games);
    this.events = [];
    this.chaser = [null, null];
    this.swapped = [false, false];   // ¿la pareja cambió de lado en este punto?
    this.atNet = [false, false];     // ¿qué pareja está ocupando la red?
    this.hitClock = 0;
    this.lateness = 0;   // demora extra, igual para todos, que se sortea en cada golpe
    this.exchange = 0;   // golpes que van en el punto
    this.offWall = false;   // ¿la pelota en juego ya rebotó en la pared del que la tiene que devolver?
    this.plan = [STYLES.equilibrado, STYLES.equilibrado];   // cómo sube o se queda cada pareja
    if (lineup) this.setLineup(lineup);
    this.restart();
  }

  get human() { return this.players.find(p => p.human); }

  get singles() { return this.players.length === 2; }

  // lineup: [vos, compañero, rival, rival] o [vos, rival], de src/roster.js. El modo sale de cuántos son.
  // Cada personaje juega según sus características, y de ahí sale lo difícil que está el partido.
  setLineup(lineup) {
    const changed = lineup.length !== this.players.length;
    if (changed) this.players = createPlayers(lineup.length, this.demo);
    lineup.forEach((p, i) => {
      const ab = abilities(p.stats);
      if (this.singles) {
        const usual = abilities(PROMEDIO), blend = { speed: 'legs', reaction: 'legs', reach: 'legs', power: 'punch', risk: 'slips', strain: 'slips' };
        for (const k in ab) ab[k] = usual[k] + (ab[k] - usual[k]) * SINGLES[blend[k] ?? 'touch'];
        ab.speed *= SINGLES.speed; ab.reaction *= SINGLES.reaction; ab.risk *= SINGLES.risk;
      }
      this.players[i].ab = ab;
      // Vos decidís lo tuyo: el estilo sólo lo usan los que maneja la compu
      this.players[i].style = (!this.players[i].human && STYLES[p.style]) || STYLES.equilibrado;
    });
    this.plan = [0, 1].map(team => teamStyle(this.players.filter(p => p.team === team).map(p => p.style)));
    if (changed && this.ball) this.restart();   // cambió el modo: se vuelve a armar el partido
  }

  restart() {
    this.score.reset();
    this.serveTeam = 0;
    this.servers = this.singles ? [0, 1] : [0, 2];   // quién saca en cada equipo; en dobles se alternan
    this.pointNo = 0;
    this.faults = 0;
    this.last = null;
    this.setupServe();
  }

  // Ubica a los jugadores para sacar. El primer punto de cada game se saca desde la derecha.
  setupServe() {
    const t = this.serveTeam, sgn = t === 0 ? -1 : 1;   // sgn: lado de la cancha del que saca
    const sx = this.pointNo % 2 === 0 ? sgn : -sgn;       // derecha de quien mira a la red = sgn
    const server = this.players[this.servers[t]];
    const mate = this.players.find(p => p.team === t && p !== server);
    const receiver = this.players.find(p => p.team !== t && (this.singles || p.half === -sx));
    const rmate = this.players.find(p => p.team !== t && p !== receiver);
    const put = (p, x, z) => Object.assign(p, { x, z, vx: 0, vz: 0, swing: null, prep: null, intent: null, yaw: p.team ? Math.PI : 0 });
    put(server, sx * 2.2, sgn * 8.3);
    if (mate) put(mate, -sx * 2.4, sgn * 3.6);
    put(receiver, -sx * 2.6, -sgn * 8.6);
    if (rmate) put(rmate, sx * 2.4, -sgn * 6.3);
    this.server = server;
    this.swapped = [false, false];
    // El que saca suele subir a la red (los defensores, no tanto)
    this.atNet = [0, 1].map(team => team === t && this.rand() < this.plan[team].subirAlSacar);
    this.exchange = 0;
    this.offWall = false;
    this.box = {
      x0: Math.min(0, -sx * HALF_W), x1: Math.max(0, -sx * HALF_W),
      z0: Math.min(0, -sgn * SERVICE_Z), z1: Math.max(0, -sgn * SERVICE_Z),
    };
    this.ref.live = false;
    Object.assign(this.ball, { active: false, out: false, rolling: false, vx: 0, vy: 0, vz: 0, spin: 0 });
    this.holdBall();
    this.state = 'serve';
    this.serveAim = null;
    this.timer = 0;
    this.events.push({ type: 'serve-ready', server: server.id, team: t, second: this.faults > 0 });
  }

  holdBall() {
    const s = this.server, sgn = s.team === 0 ? -1 : 1;
    Object.assign(this.ball, { x: s.x + sgn * 0.3, y: 0.95, z: s.z - sgn * 0.35 });
  }

  // input: { x, y } para moverte (-1..1, derecha y adelante en la cancha) y shot: golpe apretado en este cuadro.
  // Opcionales, siempre mirando a la red (derecha y larga positivas):
  //   source: con qué se apretó el golpe; con 'key' el costado sale de dónde estás parado
  //   side: para qué lado va el golpe si no apuntás (si falta, usa x)
  //   aim: { x, y } a dónde apuntás con el dedo
  //   power: 0..1, cuánta fuerza lleva el deslizamiento (null: un toque)
  //   hold: con 'key', la tecla del último golpe sigue apretada (carga potencia)
  //   drag: hay un dedo apoyado en un botón de golpe
  //   walk: la dirección viene de las flechas (sólo así te movés antes de sacar)
  update(dt, input = {}) {
    this.events.length = 0;
    if (this.state === 'match') return;
    this.timer += dt;
    this.hitClock += dt;
    const path = this.state === 'rally' && this.ball.active ? predict(this.ball) : null;
    this.movePlayers(dt, input, path);
    if (this.state === 'rally') this.keepApart(dt);
    this.tickSwings(dt, input);
    if (this.state === 'serve') this.serveLogic(dt, input);
    else if (this.state === 'rally') this.tryHits();

    for (const e of stepBall(this.ball, dt, [], this.rand)) {
      this.events.push(e);
      if (e.type === 'wall' && e.side !== this.ref.hitter) this.offWall = true;
      const res = this.state === 'rally' ? this.ref.judge(e) : null;
      if (res) res.fault ? this.onFault(res) : this.onPoint(res);
    }
    if (this.state === 'rally' && this.timer > 45) this.onPoint({ winner: -1, reason: 'Se repite el punto' });
    if (this.state === 'point' && this.timer > (this.last?.info?.game ? 3 : 1.9)) this.nextPoint();   // más tiempo para festejar un game
    if (this.state === 'fault' && this.timer > 1.3) this.setupServe();
  }

  // Lado que cubre ahora cada uno (x > 0 o x < 0)
  side(p) { return this.swapped[p.team] ? -p.half : p.half; }

  movePlayers(dt, input, path) {
    // Si te vas al otro lado, tu compañero te cubre el tuyo
    const me = this.human;
    if (me && me.x * me.half < -1) this.swapped[me.team] = true;
    if (me && me.x * me.half > 0.3) this.swapped[me.team] = false;
    const b = this.ball;
    for (const team of [0, 1]) {
      const mates = this.players.filter(p => p.team === team);
      const right = team === 0 ? -1 : 1;
      let contact = null, humanContact = null;
      const before = this.hitClock > dt * 1.5 ? this.chaser[team] : null;   // el que ya iba, sigue yendo
      this.chaser[team] = null;
      if (path && this.ref.live && this.ref.hitter !== team) {
        // Cada uno reacciona a su tiempo, según su velocidad
        const ready = mates.filter(p => this.hitClock > p.ab.reaction + this.lateness + (p.wrongFoot ? WRONG_FOOT : 0));
        const options = ready.map(p => ({ p, c: findContact(path, team, this.ref, p.x, p.z, p.ab.speed, p.ab.reach) })).filter(o => o.c);
        const mine = options.find(o => o.p.human);
        humanContact = mine?.c ?? null;
        if (mine && mine.c.x * this.side(mine.p) > -0.5) {
          this.chaser[team] = mine.p;   // la pelota va hacia tu mitad: es tuya
        } else {
          const cost = o => chaseCost(o.c, this.side(o.p)) - (o.p === before ? 0.4 : 0);
          const best = options.filter(o => !o.p.human).sort((a, c) => cost(a) - cost(c))[0];
          if (best) { this.chaser[team] = best.p; contact = best.c; }
        }
      }
      for (const p of mates) {
        if (p.human) {
          p.contact = humanContact;
          // ¿Viene una pelota que todavía no llegaste a leer?
          p.reading = this.ref.live && this.ref.hitter !== team && this.hitClock <= p.ab.reaction + this.lateness + (p.wrongFoot ? WRONG_FOOT : 0);
        }
        const coming = p.human ? humanContact : p === this.chaser[team] ? contact : null;
        p.prep = coming && this.prepare(p, coming, path);
        if (this.state === 'serve') {
          if (p.human && p === this.server) this.serveWalk(p, dt, input);
          else p.vx = p.vz = 0;
          continue;
        }
        let wantX = 0, wantZ = 0;
        const toward = (tx, tz, max, brake = 3.5) => {
          const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
          if (d < 0.03) return;
          const v = Math.min(max, d * brake);
          wantX += dx / d * v; wantZ += dz / d * v;
        };
        if (p.human) {
          const i = p.intent, c = humanContact;
          wantX = -(input.x || 0) * p.ab.speed;
          wantZ = (input.y || 0) * p.ab.speed;
          // La ayuda es sólo sobre el final, así apretar temprano no la estira
          if (i && c && c.t <= INTENT_TIME && Math.hypot(c.x - p.x, c.z - p.z) < 2.4) {
            const spot = i.keys ? assistSpot(p.x, c, right) : { x: c.x - right * 0.45, z: c.z + right * STAND_BACK };
            toward(spot.x, spot.z, ASSIST);
          }
          const n = Math.hypot(wantX, wantZ);
          if (n > p.ab.speed * 1.1) { wantX *= p.ab.speed * 1.1 / n; wantZ *= p.ab.speed * 1.1 / n; }
        } else if (p === this.chaser[team] && contact) {
          // Se para con la pelota a su derecha. Al principio calcula mal y corrige a medida que llega.
          const doubt = Math.min(1, contact.t / 0.7) * (contact.offWall ? p.ab.read : 1);   // con pared se nota quién la lee bien
          toward(contact.x - right * 0.45 + p.misjudge.x * doubt, contact.z + right * 0.25 + p.misjudge.z * doubt, p.ab.speed);
        } else if (this.state !== 'point') {   // terminado el punto se quedan festejando o lamentándose
          const mate = mates.find(q => q !== p), busy = mate && mate === this.chaser[team] && (contact ?? humanContact);
          const ballX = b.active ? b.x : 0;
          const base = mate
            ? basePosition(p, this.atNet[team] && !(busy && Math.abs(busy.z) > 6), this.side(p), busy ? busy.x - right * 0.45 : mate.x, ballX)
            : singlesPosition(p, this.atNet[team], ballX);
          toward(base.x, base.z, p.ab.speed * 0.8);
          const away = mate ? avoidMate(p, mate) : { x: 0, z: 0 };
          wantX += away.x; wantZ += away.z;
          const n = Math.hypot(wantX, wantZ);
          if (n > p.ab.speed) { wantX *= p.ab.speed / n; wantZ *= p.ab.speed / n; }
        }
        // Correr hacia el propio fondo es más lento que ir hacia la red
        if (wantZ * (team === 0 ? -1 : 1) > 0) wantZ *= p.human ? 0.8 : 0.65;
        const a = 28 * dt;
        p.vx += clamp(wantX - p.vx, -a, a);
        p.vz += clamp(wantZ - p.vz, -a, a);
        p.x = clamp(p.x + p.vx * dt, -4.75, 4.75);
        p.z = team === 0 ? clamp(p.z + p.vz * dt, -9.7, -0.35) : clamp(p.z + p.vz * dt, 0.35, 9.7);
        p.yaw = this.state === 'rally' ? Math.atan2(b.x - p.x, b.z - p.z) : (team ? Math.PI : 0);
      }
    }
  }

  // Cuándo y dónde le va a pegar, para que el dibujo prepare el golpe a tiempo. No cambia el juego.
  prepare(p, contact, path) {
    const right = p.team === 0 ? -1 : 1, reach = p.human ? HUMAN_REACH * 0.75 : p.ab.reach;
    let bounced = !this.ref.serve || this.ref.bounces > 0;
    for (const b of path) {
      if (b.t > 0.8) return null;
      bounced ||= b.floor;
      const k = p.human ? 0 : Math.min(1, b.t / Math.max(0.05, contact.t));   // dónde va a estar parado para entonces
      const px = p.x + (contact.x - right * 0.45 - p.x) * k, pz = p.z + (contact.z + right * 0.25 - p.z) * k;
      if (!bounced || sideOf(b.z) !== p.team || Math.hypot(b.x - px, b.z - pz) > reach || b.y < 0.2 || b.y > maxHeight(pz)) continue;
      const dx = (b.x - px) * right, before = p.prep?.side;
      const side = before && Math.abs(dx) < 0.35 ? before : dx >= 0 ? 'derecha' : 'reves';   // no cambia de lado por poco
      const high = b.y > 1.9 && Math.abs(p.z) < 6.5;
      return { t: b.t, x: b.x, y: b.y, z: b.z, side, kind: p.intent?.shot === 'remate' && !high ? 'golpe' : p.intent?.shot ?? (high ? 'remate' : 'golpe') };
    }
    return null;
  }

  // Dos compañeros no ocupan el mismo lugar: se corre el que no va a la pelota (a vos no te mueve nunca)
  keepApart(dt) {
    if (this.singles) return;
    for (const team of [0, 1]) {
      const [a, b] = this.players.filter(p => p.team === team);
      const p = b.human || (!a.human && this.chaser[team] === b) ? a : b, mate = p === a ? b : a;
      const dx = p.x - mate.x, dz = p.z - mate.z, d = Math.hypot(dx, dz), room = 0.95;
      if (d >= room) continue;
      const step = Math.min(room - d, 5 * dt), sign = team === 0 ? -1 : 1;
      p.x = clamp(p.x + (d > 0.01 ? dx / d : 0) * step, -4.75, 4.75);
      p.z = sign * clamp(sign * (p.z + (d > 0.01 ? dz / d : sign) * step), 0.35, 9.7);
    }
  }

  tickSwings(dt, input) {
    for (const p of this.players) {
      if (p.swing && (p.swing.t += dt) > SWING_TIME) p.swing = null;
    }
    const me = this.human;
    if (!me) return;
    if (this.state !== 'rally') { me.intent = null; return; }
    let i = me.intent;
    if (i && this.expired(i, input, me, dt)) i = me.intent = null;
    if (input.shot) {
      i = me.intent = {
        shot: input.shot, age: 0, side: -(input.side ?? input.x ?? 0),
        aim: null, goal: null,              // a dónde apuntás y hacia dónde se está corriendo eso
        keys: input.source === 'key',
        power: null, charge: 0, held: true,   // la fuerza, cuánto se cargó con la tecla y si sigue apretada
      };
      // Sin pelota cerca, el gesto se ve al apretar; si viene, lo prepara el dibujo con `prep`
      if (!me.swing && !me.contact && !me.reading) me.swing = { kind: input.shot, t: 0, side: this.swingSide(me) };
    }
    if (i) {
      this.updateAim(i, input, dt);
      this.updatePower(i, input, dt);
    }
  }

  // ¿Viene una pelota para tu pareja (o para vos)?
  coming(p) { return this.ref.live && this.ref.hitter !== p.team; }

  // ¿Se venció el golpe en marcha? Cargando con la tecla, o ya cargado y con la pelota en camino, no
  expired(i, input, me, dt) {
    i.age += dt;
    const holding = i.keys ? i.held && input.hold : input.drag;   // con el dedo apoyado, el golpe espera
    if (holding) i.age = Math.min(i.age, TAP);   // lo que dura se cuenta desde que la soltás
    if (holding || (i.power !== null && this.coming(me))) return false;
    // Sigue en marcha mientras venga una pelota a la que llegás pronto
    const soon = me.reading || Boolean(me.contact && me.contact.late <= 0.25 && me.contact.t <= INTENT_MAX - i.age);
    return i.age >= INTENT_MAX || (i.age >= INTENT_TIME && !soon);
  }

  // Con teclado se carga manteniendo la tecla, sólo mientras viene una pelota; con el dedo, lo dice el deslizamiento
  updatePower(i, input, dt) {
    if (!i.keys) {
      if (input.power != null) i.power = clamp(input.power, 0, 1);
      return;
    }
    i.held &&= Boolean(input.hold);
    if (!i.held || !this.coming(this.human)) return;
    i.charge += dt;
    i.power = keyPower(i.charge);
  }

  // Para el anillo de la pantalla: qué golpe se está cargando, cuánto y hasta dónde llega la zona buena
  charging() {
    const p = this.human, i = p?.intent;
    if (this.state === 'serve' && this.serveAim) {
      const ch = charged('saque', this.serveAim.power, p.ab);
      return ch ? { shot: 'golpe', power: ch.power, good: ch.good, over: ch.over > 0 } : null;
    }
    const ch = i && charged(i.shot, i.power, p.ab);
    return ch ? { shot: i.shot, power: ch.power, good: ch.good, over: ch.over > 0 } : null;
  }

  // Mueve la puntería de a poco hacia donde está el dedo
  updateAim(i, input, dt) {
    const from = () => ({ x: -i.side, y: 0 });   // arranca donde iba a ir sin apuntar
    if (input.aim) i.goal = { x: clamp(input.aim.x, -1, 1), y: clamp(input.aim.y, -1, 1) };
    if (i.goal) {
      i.aim ??= from();
      const k = 1 - Math.exp(-dt / DRAG_SMOOTH);
      for (const axis of ['x', 'y']) i.aim[axis] += (i.goal[axis] - i.aim[axis]) * k;
    }
  }

  // Cerca de la red y con la pelota a buena altura, el golpe es de ataque
  shotType(shot, z, height, pressure) {
    return shot === 'golpe' && Math.abs(z) < 5.5 && height > 0.8 && pressure < 0.7 ? 'ataque' : shot;
  }

  // Hasta dónde se apunta a cada lado del medio (m)
  get spread() { return this.singles ? SINGLES.spread : 3.5; }

  // Cuántos metros del medio se va un tiro, antes del desvío. aim: -1..1 a lo ancho del mundo
  wide(p, aim) { return aim * p.style.ancho * this.spread * p.ab.width; }

  // Apuntando: a cuántos metros de la red va. y: -1 la más corta, 0 la de siempre, 1 la más larga
  aimedDepth(type, y, ab) {
    const [lo, hi] = SHOTS[type].depth, mid = (lo + hi) / 2;
    const [short, long] = type === 'globo' ? [lo, hi] : AIM_DEPTH;
    const depth = y < 0 ? mid + y * (mid - short) : mid + y * (long - mid);
    return type === 'globo' ? depth - 0.1 * ab.clumsy : depth;   // sin toque, el globo queda corto
  }

  // Hasta dónde llega con la pala
  reachOf(p) { return p.human ? HUMAN_REACH + (p.ab.reach - abilities(PROMEDIO).reach) : p.ab.reach; }

  // Dónde va a picar el golpe, para mostrarlo: centro (x, z) y cuánto se puede desviar (rx, rz).
  // Sale de las mismas cuentas que hit(). No cuenta las pifias.
  // En la pantalla el círculo es sólo el del saque; en el peloteo, con el dedo, de acá sale la estela (aimPath).
  preview() {
    const p = this.human;
    if (p && this.state === 'serve' && this.serveAim) return this.servePreview(p);
    if (!p || this.state !== 'rally' || !this.ref.live || this.ref.hitter === p.team) return null;
    const i = p.intent;
    if (!i || i.keys) return null;
    const z = p.z, height = p.prep?.y ?? this.ball.y, side = i.aim ? -i.aim.x : i.side;
    const wanted = i.shot;
    const shot = wanted === 'remate' && height < 1.6 ? 'golpe' : wanted;
    const pressure = this.pressure(p), type = this.shotType(shot, z, height, pressure);
    const ch = charged(shot, i.power, p.ab), aimed = Boolean(i.aim) && AIMED_DEPTH.includes(type);
    const wild = p.ab.aim * (1 + pressure) * (ch?.wild ?? 1);
    let depth, range = 0;
    if (aimed) {
      depth = this.aimedDepth(type, i.aim.y, p.ab);
    } else {
      // Sin apuntar la profundidad es al azar: el óvalo cubre todo el rango
      const [lo, hi] = type === 'remate' ? SMASH_DEPTH : SHOTS[type].depth;
      depth = (lo + hi) / 2 + (type === 'dejada' ? 0.3 * p.ab.clumsy : type === 'globo' ? -0.1 * p.ab.clumsy : 0);
      range = (hi - lo) / 2;
    }
    if (ch) {
      const a = chargedDepth(type, depth - range, ch, p.ab, aimed), b = chargedDepth(type, depth + range, ch, p.ab, aimed);
      depth = (a + b) / 2;
      range = Math.abs(b - a) / 2;
    }
    return {
      x: clamp(this.wide(p, side), -4.6, 4.6),
      z: (p.team === 0 ? 1 : -1) * clamp(depth, 0.8, maxDepth(type, ch)),
      rx: wild, rz: range + wild * (type === 'dejada' ? 0.35 : 0.7),
      ...(ch && { heat: ch.over > 0 ? 'over' : 'good' }),
      type, speed: ch?.speed ?? 1, lift: ch ? clamp(ch.power - 0.1 * p.ab.clumsy, 0, 1) : 0.5,
    };
  }

  // Deslizando un botón: el camino que va a hacer la pelota, desde donde le vas a pegar hasta donde pica.
  // Es un tiro sin aire ni efecto: alcanza para mostrarlo y es liviano para el celular.
  aimPath() {
    const p = this.human;
    if (this.state !== 'rally' || !p?.intent?.aim) return null;
    const to = this.preview();
    if (!to) return null;
    const { apex, speed } = SHOTS[to.type], from = p.prep ?? { x: p.x, y: 1, z: p.z + 0.4 }, mid = ([a, b]) => (a + b) / 2;
    const dx = to.x - from.x, dz = to.z - from.z, fall = R - from.y;
    let time = Math.hypot(dx, dz) / (apex ? 1 : mid(speed) * p.ab.power * to.speed);
    if (apex) {
      const top = Math.max(0.5, apex[0] + (apex[1] - apex[0]) * to.lift - from.y);   // más fuerza, más alto
      time = Math.sqrt(2 * top / GRAVITY) + Math.sqrt(2 * (top - fall) / GRAVITY);
    }
    const height = t => from.y + (fall / time + GRAVITY * time / 2) * t - GRAVITY * t * t / 2;
    // Si así no pasa la red, va más alta y lenta, como hace solveShot
    const net = -from.z / dz;
    for (let i = 0; i < 12 && height(net * time) < netHeight(from.x + dx * net) + 0.15; i++) time *= 1.1;
    const points = Array.from({ length: PATH_POINTS }, (_, i) => {
      const f = i / (PATH_POINTS - 1);
      return [from.x + dx * f, height(f * time), from.z + dz * f];
    });
    return { points, over: to.heat === 'over' };
  }

  // Derecha o revés según de qué lado del jugador viene la pelota
  swingSide(p) {
    const right = p.team === 0 ? -1 : 1;
    return (this.ball.x - p.x) * right >= 0 ? 'derecha' : 'reves';
  }

  tryHits() {
    const b = this.ball;
    if (!this.ref.live || !b.active) return;
    for (const p of this.players) {
      if (!this.ref.canHit(p.team, b.z)) continue;
      const reach = this.reachOf(p);
      const dist = Math.hypot(b.x - p.x, b.z - p.z);
      if (dist > reach || b.y < 0.2 || b.y > maxHeight(p.z) + 0.05) continue;
      if (p.human) {
        if (!p.intent) continue;
        const shot = p.intent.shot === 'remate' && b.y < 1.6 ? 'golpe' : p.intent.shot;   // sin altura no hay remate
        const { aim, side, keys, power } = p.intent;
        this.hit(p, shot, aim ? -aim.x : keys ? sideFrom(b.x - p.x) : side, aim?.y, power);
        p.intent = null;
      } else {
        if (p !== this.chaser[p.team]) continue;
        if (b.y < 0.5 && b.vy > 0 && dist < reach * 0.8) continue;   // espera que suba un poco
        const rivals = this.players.filter(r => r.team !== p.team);
        const shot = chooseShot(p, b, rivals, this.rand, this.pressure(p));   // primero el golpe: el orden del azar importa
        const noise = this.singles ? SINGLES.aimNoise : 1.8;
        this.hit(p, shot, chooseAim(rivals, this.rand, this.spread, noise * p.ab.choice));
      }
      return;
    }
  }

  // Qué tan apurado llega: 0 si está parado, 1 si le pega corriendo a fondo
  pressure(p) { return clamp((Math.hypot(p.vx, p.vz) / p.ab.speed - 0.4) / 0.6, 0, 1); }

  // aim: -1..1 a lo ancho del mundo. long: corta o larga (-1..1), sólo si la persona apuntó.
  // strength: cuánta fuerza cargó la persona (0..1); null, ninguna
  hit(p, shot, aim, long, strength = null) {
    const b = this.ball, rand = this.rand, pressure = this.pressure(p), style = p.style;
    const type = this.shotType(shot, p.z, b.y, pressure);
    const ch = charged(shot, strength, p.ab);
    const cfg = SHOTS[type], wild = p.ab.aim * (1 + pressure) * (ch?.wild ?? 1), driving = shot === 'golpe';
    const dir = p.team === 0 ? 1 : -1;   // hacia el campo rival
    const incoming = Math.hypot(b.vx, b.vy, b.vz), fast = clamp((incoming - 12) / 6, 0, 1);
    const comfy = pressure < 0.2 && fast === 0 && b.y > 0.6;
    // Las mañas del estilo (vos jugás con el equilibrado, que no tiene ninguna)
    const angle = driving && style.angulo > 0 && rand() < style.angulo;
    const tempo = driving && style.ritmo > 0 && rand() < style.ritmo ? (rand() < 0.5 ? -1 : 1) : 0;
    const wide = angle ? Math.sign(aim || 1) * 1.25 * this.spread * p.ab.width : this.wide(p, aim);
    const tx = clamp(wide + gauss(rand) * wild, -4.6, 4.6);
    let deep = rand();
    if (driving) deep += (1 - deep) * style.profundo;
    let depth = angle ? 3.4 + 1.4 * deep : cfg.depth[0] + (cfg.depth[1] - cfg.depth[0]) * deep;
    // Sin toque, la dejada queda larga y el globo corto y bajo
    const aimed = long !== undefined && AIMED_DEPTH.includes(type);
    if (aimed) depth = this.aimedDepth(type, long, p.ab);
    else if (type === 'dejada') depth += 0.3 * p.ab.clumsy;
    else if (type === 'globo') depth -= 0.2 * p.ab.clumsy * rand();
    if (ch) depth = chargedDepth(type, depth, ch, p.ab, aimed);
    const tz = dir * clamp(depth + gauss(rand) * wild * (type === 'dejada' ? 0.35 : 0.7), 0.8, maxDepth(type, ch));
    let k = tempo ? (tempo + 1) / 2 : rand();
    if (type === 'globo') k = clamp(k * (1 - 0.25 * p.ab.clumsy) + 0.15 * (2 - p.ab.clumsy), 0, 1);
    let power = p.ab.power * (tempo < 0 ? 0.82 : 1);
    if (comfy && driving) power += style.contra * Math.max(0, p.ab.power - 1);
    if (ch) {   // la fuerza la elegís vos, dentro de lo que te da la potencia de tu jugador
      k = type === 'globo' ? clamp(ch.power - 0.1 * p.ab.clumsy, 0, 1) : 0.5;
      power *= ch.speed;
    }
    // Pifias: pocas en pelotas fáciles. Suben si llega apurado, si viene fuerte, muy baja o de la pared, o si el golpe es difícil
    const hard = 0.35 * pressure ** 2 * (p.human ? 0.6 : 1) + 0.07 * fast + (b.y < 0.4 ? 0.04 : 0) + (this.offWall ? 0.015 : 0);
    let risk = p.ab.risk * 0.9 + hard * p.ab.strain + (shot === 'remate' || shot === 'dejada' ? 0.03 : 0);
    if (ch) risk = risk * ch.risk + ch.extra;
    const trouble = Math.max(pressure, fast);
    // En los puntos larguísimos la paciencia se acaba: así dos defensores no pelotean para siempre
    const tired = Math.max(0, ++this.exchange - 14) * 0.006;
    let v, weak = false;
    if (rand() < risk + tired) {
      if (rand() < 0.65) {
        const dx = tx - b.x, dy = 0.35 - b.y, dz = -b.z, d = Math.hypot(dx, dy, dz);   // a la red
        v = { vx: dx / d * 14, vy: dy / d * 14, vz: dz / d * 14, spin: 0 };
      } else {
        v = solveShot(shot === 'globo' ? 'globo' : 'golpe', b, { x: tx, y: R, z: dir * 11.5 }, rand(), p.ab.power);   // larga
      }
      this.events.push({ type: 'mishit', player: p.id });
    } else if (driving && trouble > 0.3 && rand() < p.ab.weak * trouble) {
      // No la controló: la devuelve alta y corta, servida para atacar
      weak = true;
      v = solveShot('globo', b, { x: tx * 0.6, y: R, z: dir * (3.5 + 2 * rand()) }, 0);
    } else {
      // Con buena altura el remate puede irse por arriba: más seguido cuanto más potente es el jugador
      if (shot === 'remate' && rand() < (ch?.smash ?? 0.65 + 1.5 * (p.ab.power - 1))) v = winningSmash(b, dir, aim, p.ab.power);
      v ??= solveShot(type, b, { x: tx, y: R, z: tz }, k, power);
    }
    Object.assign(b, { vx: v.vx, vy: v.vy, vz: v.vz, spin: v.spin, rolling: false });
    this.ref.hit(p.team);
    this.offWall = false;
    if (!p.human && !this.players.some(q => q.human && q.team === p.team) && p.x * this.side(p) < -1) this.swapped[p.team] = !this.swapped[p.team];   // le pegó del otro lado: se quedan cambiados
    this.hitClock = 0;
    // Suben a la red después de un globo, si pegaron desde cerca o con un golpe cómodo: cuánto, según el plan de la pareja
    const plan = this.plan[p.team];
    this.atNet[p.team] = !weak && (shot === 'globo' ? rand() < plan.subirTrasGlobo
      : Math.abs(p.z) < plan.subirDesde || (pressure < 0.2 && rand() < plan.subirComodo));
    this.lateness = rand() * 0.08 + (SURPRISE[shot] ?? 0);
    for (const q of this.players) q.wrongFoot = q.team !== p.team && Math.abs(q.vx) > 1 && (tx - q.x) * q.vx < 0;
    for (const q of this.players) q.misjudge = { x: gauss(rand) * 0.6 * q.ab.read, z: gauss(rand) * 1.2 * q.ab.read };
    const near = Math.abs(b.x - p.x) < 0.35;
    p.swing = { kind: shot, t: 0.15, side: near && p.prep ? p.prep.side : this.swingSide(p), at: { x: b.x, y: b.y, z: b.z } };
    this.events.push({ type: 'hit', player: p.id, team: p.team, shot, x: b.x, y: b.y, z: b.z });
  }

  // Antes de sacar, las flechas te mueven de costado dentro de tu lado. Eligiendo dónde sacar, te quedás quieto
  serveWalk(p, dt, input) {
    const want = input.walk && !this.serveAim ? -(input.side ?? input.x ?? 0) * SERVE_WALK : 0;
    p.vx += clamp(want - p.vx, -28 * dt, 28 * dt);
    p.vz = 0;
    const half = this.pointNo % 2 === 0 ? -1 : 1;   // la persona es del equipo 0: su derecha es x < 0
    const x = half * clamp(half * (p.x + p.vx * dt), ...SERVE_ROOM);
    if (Math.abs(x - p.x) < Math.abs(p.vx * dt) - 1e-6) p.vx = 0;   // llegó al límite
    p.x = x;
  }

  // Saque con teclado: el primer golpe muestra el círculo, las flechas lo mueven y el segundo saca al soltar
  aimServe(dt, input) {
    const box = this.box, pressed = input.shot && this.timer >= 0.4;
    if (!this.serveAim) {
      if (!pressed) return;
      this.serveAim = { x: (box.x0 + box.x1) / 2, z: 5.3, charge: null, power: null };
      this.events.push({ type: 'serve-aim' });
      return;
    }
    const a = this.serveAim;
    a.x = clamp(a.x - (input.x || 0) * SERVE_AIM_SPEED * dt, box.x0 + 0.3, box.x1 - 0.3);
    a.z = clamp(a.z + (input.y || 0) * SERVE_AIM_SPEED * dt, ...SERVE_AIM_DEPTH);
    if (pressed) a.charge = 0;
    if (a.charge === null) return;
    if (input.hold) {
      a.charge += dt;
      a.power = keyPower(a.charge);
      return;
    }
    const s = this.server, rand = this.rand, ch = charged('saque', a.power, s.ab), wild = this.serveWild(s, ch);
    let x = a.x + gauss(rand) * wild.x, z = a.z + gauss(rand) * wild.z;
    if (ch && rand() < ch.extra) z = 7.6 + rand();   // se pasó de fuerza: se va larga
    this.launchServe(this.serveShot(s, x, z, ch, rand()));
  }

  // Cuánto se puede desviar el saque apuntado (m)
  serveWild(s, ch) {
    const k = ch?.wild ?? 1;
    return { x: 0.35 * k, z: s.ab.aim * 0.6 * k };
  }

  serveShot(s, x, z, ch, k) {
    return solveShot('saque', { ...this.ball, y: 0.85 }, { x, y: R, z }, ch ? 0.5 : k, s.ab.power * (ch?.speed ?? 1));
  }

  // El círculo del saque: dónde va a picar. Rojo si te pasaste de fuerza o si después del pique va a la malla (es falta)
  servePreview(s) {
    const a = this.serveAim, ch = charged('saque', a.power, s.ab), wild = this.serveWild(s, ch);
    const key = [a.x, a.z, a.power].join();
    if (a.key !== key) {
      a.key = key;
      a.mesh = this.hitsMesh({ ...this.ball, ...this.serveShot(s, a.x, a.z, ch, 0.5), y: 0.85, active: true, out: false, rolling: false });
    }
    const heat = a.mesh || ch?.over > 0 ? 'over' : ch ? 'good' : null;
    return { x: a.x, z: a.z, rx: wild.x, rz: wild.z, ...(heat && { heat }) };
  }

  // ¿Esa pelota pica una vez y toca la malla antes del segundo pique?
  hitsMesh(ball) {
    for (let t = 0, bounces = 0; t < 3; t += 1 / 60) {
      for (const e of stepBall(ball, 1 / 60, [], () => 0.5)) {
        if (e.type === 'wall') return !e.glass;
        if (e.type === 'out' || (e.type === 'floor' && ++bounces === 2)) return false;
      }
    }
    return false;
  }

  serveLogic(dt, input) {
    const s = this.server;
    this.holdBall();
    if (s.human && (this.serveAim || input.source === 'key')) return this.aimServe(dt, input);
    const go = s.human ? Boolean(input.shot) : this.timer > 1.2;
    if (!go || this.timer < 0.4) return;
    const box = this.box, rand = this.rand;
    const aim = s.human ? -(input.side ?? input.x ?? 0) : (rand() - 0.5) * 1.6;
    const tx = clamp((box.x0 + box.x1) / 2 + aim * 1.4 + gauss(rand) * 0.35, box.x0 + 0.35, box.x1 - 0.35);
    // De vez en cuando el saque se va largo: más seguido si el que saca es menos preciso
    const largo = !s.human && rand() < s.ab.risk * 1.6;
    const tz = Math.sign(box.z0 + box.z1) * (largo ? 7.6 : clamp(4.4 + rand() * 1.9 + gauss(rand) * s.ab.aim * 0.6, 1.5, 6.9));
    this.launchServe(this.serveShot(s, tx, tz, null, rand()));
  }

  // Sale el saque con la velocidad v
  launchServe(v) {
    const s = this.server, b = this.ball;
    Object.assign(b, { y: 0.85, active: true, out: false, rolling: false, vx: v.vx, vy: v.vy, vz: v.vz, spin: v.spin });
    this.serveAim = null;
    this.ref.startServe(s.team, this.box);
    s.swing = { kind: 'saque', t: 0.15, side: 'derecha', at: { x: b.x, y: b.y, z: b.z } };
    this.hitClock = 0;
    for (const q of this.players) q.wrongFoot = false;
    this.state = 'rally';
    this.timer = 0;
    this.events.push({ type: 'hit', player: s.id, team: s.team, shot: 'saque', x: b.x, y: b.y, z: b.z });
  }

  onPoint(res) {
    const info = res.winner >= 0 ? this.score.pointTo(res.winner) : null;
    this.state = 'point';
    this.timer = 0;
    this.faults = 0;
    this.last = { ...res, info };
    if (info) this.pointNo = info.game ? 0 : this.pointNo + 1;
    this.events.push({ type: 'point', winner: res.winner, reason: res.reason, info });
  }

  onFault(res) {
    if (++this.faults >= 2) return this.onPoint({ winner: 1 - this.serveTeam, reason: 'Doble falta' });
    this.state = 'fault';
    this.timer = 0;
    this.events.push({ type: 'fault', reason: res.reason });
  }

  nextPoint() {
    if (this.score.winner !== null) {
      this.state = 'match';
      this.events.push({ type: 'match', winner: this.score.winner });
      return;
    }
    if (this.last?.info?.game) {
      const t = this.serveTeam;
      this.servers[t] = this.players.find(p => p.team === t && p.id !== this.servers[t])?.id ?? this.servers[t];
      this.serveTeam = 1 - t;
    }
    this.setupServe();
  }
}
