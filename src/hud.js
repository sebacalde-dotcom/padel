// Marcador, mensajes y pantallas de inicio, pausa y fin del partido.
import { device } from './device.js';
const $ = id => document.getElementById(id);
const element = name => Object.assign(document.createElement('i'), { className: name, ariaHidden: 'true' });

const LESSONS = 4;   // cuántas veces hay que deslizar para que se vaya el dedito que enseña
const stored = key => { try { return localStorage.getItem(key); } catch { return null; } };

export class Hud {
  constructor() {
    this.pts = [$('pts0'), $('pts1')];
    this.games = [$('games0'), $('games1')];
    this.serve = [$('serve0'), $('serve1')];
    this.screens = { intro: $('introScreen'), select: $('selectScreen'), vs: $('vsScreen'), pause: $('pauseScreen'), end: $('endScreen'),
      confirm: $('confirmScreen'), tourney: $('tourneyScreen'), champ: $('champScreen') };
    this.msgTimer = null;
    this.controls();
    this.current = null;                                  // la pantalla visible (null: se está jugando)
    this.buttons = [...document.querySelectorAll('.btn')];
    this.rings = new Map(this.buttons.map(b => [b.dataset.shot, b.appendChild(element('charge'))]));   // la potencia
    this.meter = $('tag').appendChild(element('meter'));
    this.trail = document.querySelector('.hud').appendChild(element('swipe'));   // la estela del dedo
    const main = this.rings.get('golpe').parentElement;
    for (const to of ['up', 'right', 'down', 'left']) main.append(element(`way ${to}`));   // flechitas: se desliza
    main.append(element('finger'));
    this.teach();
    this.charged = '';
    this.circles = null;                                  // dónde está cada botón de golpe; se mide una vez
    addEventListener('resize', () => { this.circles = null; });
    addEventListener('keydown', e => this.menuKey(e), true);   // antes que los controles del juego
  }

  // Muestra los controles que van: palanca y botones en el celular, ayudas de teclado en la compu
  controls() {
    document.body.classList.toggle('touch', device.touch);
    this.circles = null;
  }

  // Nombres en el marcador: una pareja por lado, o un jugador en 1 contra 1
  names(lineup) {
    this.singles = lineup.length === 2;
    const half = lineup.length / 2;
    for (const t of [0, 1]) $(`team${t}`).textContent = lineup.slice(t * half, (t + 1) * half).map(p => p.name).join(' · ').toUpperCase();
  }

  score(s, serveTeam) {
    for (const t of [0, 1]) {
      this.pts[t].textContent = s.label(t);
      this.games[t].textContent = s.games[t];
      this.serve[t].classList.toggle('off', serveTeam !== t);
    }
    $('chip').hidden = !s.golden();
  }

  message(title, sub = '', ms = 1700) {
    $('msgTitle').textContent = title;
    $('msgSub').textContent = sub;
    $('msg').classList.add('show');
    clearTimeout(this.msgTimer);
    this.msgTimer = setTimeout(() => $('msg').classList.remove('show'), ms);
  }

  hint(text) {
    $('hint').textContent = text;
    $('hint').hidden = !text;
  }

  // Un consejo que se va solo
  tip(text, ms = 7000) {
    $('tip').textContent = text;
    $('tip').hidden = false;
    clearTimeout(this.tipTimer);
    this.tipTimer = setTimeout(() => { $('tip').hidden = true; }, ms);
  }

  // El botón dice qué cámara está puesta; al cambiar, además, un aviso corto
  camera(name, announce = false) {
    $('camBtn').setAttribute('aria-label', `Cámara: ${name}. Cambiar de cámara`);
    if (!announce) return;
    $('camName').textContent = `Cámara: ${name}`;
    $('camName').classList.add('show');
    clearTimeout(this.camTimer);
    this.camTimer = setTimeout(() => $('camName').classList.remove('show'), 1300);
  }

  // La potencia cargada, en el anillo del botón y en la barrita de arriba de tu jugador.
  // state: { shot, power, good, over } o null si no hay nada cargado
  charge(state) {
    const key = state ? `${state.shot} ${Math.round(state.power * 100)}` : '';
    if (key === this.charged) return;
    this.charged = key;
    for (const [shot, ring] of this.rings) ring.classList.toggle('on', shot === state?.shot);
    this.meter.classList.toggle('on', Boolean(state));
    if (!state) return;
    for (const el of [this.rings.get(state.shot), this.meter]) {
      el.style.setProperty('--power', state.power);
      el.style.setProperty('--good', state.good);
      el.classList.toggle('over', state.over);
    }
  }

  // La estela que sigue al dedo mientras deslizás. good: hasta qué fuerza conviene
  swipe(s, good) {
    this.trail.classList.toggle('on', Boolean(s));
    if (!s) {
      if (this.swiping) this.teach(true);
      this.swiping = false;
      return;
    }
    this.swiping = true;
    const dx = s.toX - s.x, dy = s.toY - s.y;
    this.trail.style.width = `${Math.hypot(dx, dy) + 44}px`;   // se asoma por delante del dedo, que la tapa
    this.trail.style.transform = `translate(${s.x}px, ${s.y}px) rotate(${Math.atan2(dy, dx)}rad)`;
    this.trail.classList.toggle('over', s.power > good);
  }

  // Un dedito animado enseña a deslizar GOLPE, hasta que lo hiciste unas veces
  teach(did = false) {
    this.swipes ??= Number(stored('deslices')) || 0;
    if (did && this.swipes < LESSONS) {
      this.swipes++;
      try { localStorage.setItem('deslices', this.swipes); } catch { /* sin almacenamiento: se vuelve a mostrar */ }
    }
    document.body.classList.toggle('teach', this.swipes < LESSONS);
  }

  tag(x, y, show) {
    $('tag').hidden = !show;
    $('tag').style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`;
  }

  orientation(portrait) { $('rotate').hidden = !(portrait && device.touch); }

  // boxes: rectángulos en pantalla de los jugadores y la pelota. El botón que tapa alguno se trasluce.
  cover(boxes) {
    if (!this.circles?.[0].r) this.circles = this.buttons.map(b => ({ x: b.offsetLeft + b.offsetWidth / 2, y: b.offsetTop + b.offsetHeight / 2, r: b.offsetWidth / 2 }));
    this.circles.forEach((c, i) => {
      const see = boxes.some(b => Math.hypot(c.x - Math.max(b.x0, Math.min(c.x, b.x1)), c.y - Math.max(b.y0, Math.min(c.y, b.y1))) < c.r);
      if (see !== !!c.see) this.buttons[i].classList.toggle('see', (c.see = see));
    });
  }

  // Título de la cinemática
  title(on) { $('introTitle').classList.toggle('on', on); }

  // El botón de jugar: 'hidden' durante el sorteo, 'loading' mientras bajan los personajes y 'ready'
  play(state) {
    $('playBtn').classList.toggle('off', state === 'hidden');
    $('playBtn').disabled = state !== 'ready';
    $('playBtn').textContent = state === 'loading' ? 'Cargando jugadores…' : '¡A JUGAR!';
    if (state === 'ready' && this.current === 'vs' && document.activeElement !== $('changeBtn')) this.focus($('playBtn'));
  }

  show(name) {
    for (const [key, el] of Object.entries(this.screens)) el.hidden = key !== name;
    this.current = name;
    document.activeElement?.blur();   // jugando no queda ningún botón con el foco
    this.focus(this.firstButton());
  }

  // El botón donde arranca el foco en cada pantalla (en el sorteo, recién cuando termina)
  firstButton() {
    if (this.current === 'select') return document.querySelector('#roster button');
    return {
      pause: $('resumeBtn'), end: $('againBtn').hidden ? $('nextBtn') : $('againBtn'),
      confirm: $('cancelBtn'), tourney: $('matchBtn'), champ: $('newBtn'),
    }[this.current];
  }

  // En el celular no se pone solo: quedaría marcado un botón sin que nadie lo pida
  focus(el) { if (!device.touch) el?.focus(); }

  // Teclado en las pantallas: flechas o WASD para moverse, Enter o espacio para elegir y Escape para volver.
  // Lo que se usa acá no les llega a los controles del juego.
  menuKey(e) {
    const screen = this.screens[this.current];
    if (!screen || this.current === 'intro' || e.ctrlKey || e.metaKey || e.altKey) return;
    const buttons = [...screen.querySelectorAll('button:not(:disabled)')].filter(b => !b.closest('[hidden]'));
    const at = buttons.indexOf(document.activeElement);
    const step = { ArrowLeft: -1, ArrowUp: -1, KeyA: -1, KeyW: -1, ArrowRight: 1, ArrowDown: 1, KeyD: 1, KeyS: 1 }[e.code];
    if (step) {
      if (at < 0) (buttons.includes(this.firstButton()) ? this.firstButton() : buttons[0])?.focus();
      else if (this.current === 'select') this.moveSelect(buttons, at, step, ['ArrowUp', 'ArrowDown', 'KeyW', 'KeyS'].includes(e.code));
      else buttons[(at + step + buttons.length) % buttons.length].focus();
    } else if (['Enter', 'NumpadEnter', 'Space'].includes(e.code)) {
      if (at < 0 && document.activeElement !== document.body) return;   // un enlace u otro aviso
      if (at < 0) this.firstButton()?.focus();   // si se había perdido el foco, primero vuelve
      else if (!e.repeat) buttons[at].click();
    } else if (e.code === 'Escape' || e.code === 'KeyP') {
      if (this.current === 'pause') $('resumeBtn').click();
      else if (e.code === 'Escape') ({ vs: $('changeBtn'), confirm: $('cancelBtn'), tourney: $('leaveBtn'), champ: $('newBtn') })[this.current]?.click();
    } else {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
  }

  // Elegir jugador tiene dos filas, los modos y las tarjetas: de costado se anda por la fila; arriba y abajo se cambia de fila
  moveSelect(buttons, at, step, vertical) {
    const cards = b => b.parentElement.id === 'roster';
    if (!vertical) {
      const inRow = buttons.filter(b => cards(b) === cards(buttons[at]));
      inRow[(inRow.indexOf(buttons[at]) + step + inRow.length) % inRow.length].focus();
    } else if (cards(buttons[at])) {
      if (step < 0) document.querySelector('.mode[aria-pressed="true"]').focus();
    } else if (step > 0) {
      this.firstButton().focus();
    }
  }

  end(score) {
    const won = score.winner === 0;
    $('endTitle').textContent = this.singles ? (won ? '¡Ganaste!' : 'Perdiste') : won ? '¡Ganaron!' : 'Perdieron';
    $('menuBtn').textContent = this.singles ? 'Elegir otro' : 'Elegir otros';
    $('endScore').textContent = `${score.games[0]} - ${score.games[1]}`;
    this.show('end');
  }

  // En un partido de torneo no hay revancha ni empezar de nuevo: se vuelve a la pantalla del torneo
  tournament(on) {
    for (const id of ['restartBtn', 'menuBtn', 'againBtn']) $(id).hidden = on;
    for (const id of ['quitBtn', 'nextBtn']) $(id).hidden = !on;
  }

  on(id, fn) { $(id).addEventListener('click', fn); }
}
