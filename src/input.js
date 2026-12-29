// Controles: teclado en la compu; joystick y botones táctiles en el celular.
const SHOT_KEYS = { KeyJ: 'golpe', Space: 'golpe', KeyK: 'globo', KeyL: 'remate', KeyI: 'dejada' };
// Deslizar un botón (píxeles): lo que no cuenta, y con cuánto recorrido va a toda potencia.
// Con 60 hay lugar para llegar desde el centro de cualquier botón en una pantalla de 667 × 375
const SLIDE_DEAD = 10;
const SLIDE_RANGE = 60;

export class Input {

  constructor() {
    this.keys = new Set();
    this.stick = { x: 0, y: 0 };
    this.shot = null;
    this.source = null;       // con qué se apretó el último golpe: 'key' o 'button'
    this.drag = null;         // el dedo que está deslizando un botón
    this.aim = null;          // lo último que se apuntó deslizando
    this.power = null;        // y con cuánta fuerza (0..1); null: no se deslizó
    this.shotKey = null;      // la tecla del último golpe, para saber si sigue apretada
    this.onPause = null;
    this.onCamera = null;

    addEventListener('keydown', e => {
      if (e.code === 'Escape' || e.code === 'KeyP') { this.onPause?.(); return; }
      if (e.code === 'KeyC' && !e.ctrlKey && !e.metaKey) { if (!e.repeat) this.onCamera?.(); return; }
      this.keys.add(e.code);
      if (SHOT_KEYS[e.code]) {
        e.preventDefault();
        if (!e.repeat) { this.shot = SHOT_KEYS[e.code]; this.source = 'key'; this.shotKey = e.code; }
      }
      if (e.code.startsWith('Arrow')) e.preventDefault();
    });
    addEventListener('keyup', e => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.release(); });

    for (const btn of document.querySelectorAll('[data-shot]')) {
      btn.addEventListener('pointerdown', e => {
        e.preventDefault();
        this.shot = btn.dataset.shot;
        this.source = 'button';
        this.aim = this.power = null;
        this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, toX: e.clientX, toY: e.clientY };   // si hay otro dedo en un botón, manda el último
        try { btn.setPointerCapture(e.pointerId); } catch { /* el dedo ya se levantó */ }
        btn.classList.add('on');
        setTimeout(() => btn.classList.remove('on'), 160);
      });
      btn.addEventListener('pointermove', e => this.slide(e));
      // Al levantar el dedo (o si el sistema lo corta) queda el último apuntado
      const end = e => { if (e.pointerId === this.drag?.id) this.release(); };
      btn.addEventListener('pointerup', e => { this.slide(e); end(e); });
      btn.addEventListener('pointercancel', end);
    }
    // Que un clic no les deje el foco a los botones de cámara y pausa: si no, Enter o espacio los apretarían
    for (const id of ['camBtn', 'pauseBtn']) document.getElementById(id).addEventListener('mousedown', e => e.preventDefault());
    this.joystick(document.getElementById('stickZone'), document.getElementById('stick'), document.getElementById('knob'));
  }

  // Deslizando el botón: para dónde apunta el lugar (arriba larga, abajo corta, costados, rincones)
  // y cuánto recorre, la fuerza
  slide(e) {
    if (e.pointerId !== this.drag?.id) return;
    this.drag.toX = e.clientX;
    this.drag.toY = e.clientY;
    const dx = e.clientX - this.drag.x, dy = this.drag.y - e.clientY, d = Math.hypot(dx, dy);
    if (!this.aim && d <= SLIDE_DEAD) return;   // un toque sin deslizar no apunta
    this.power = Math.max(0, Math.min(1, (d - SLIDE_DEAD) / (SLIDE_RANGE - SLIDE_DEAD)));
    if (d <= SLIDE_DEAD) return;   // volvió al medio: queda el último lugar, sin fuerza
    const edge = Math.max(Math.abs(dx), Math.abs(dy));   // el ángulo, estirado hasta los rincones
    this.aim = { x: dx / edge, y: dy / edge };
  }

  // El deslizamiento, para dibujarlo: de dónde a dónde (píxeles) y con cuánta fuerza. null si no se está deslizando
  get swipe() { return this.drag && this.aim ? { ...this.drag, power: this.power } : null; }

  release() { this.drag = null; }

  // Joystick flotante: aparece donde apoyás el dedo, en la mitad izquierda de la pantalla
  joystick(zone, base, knob) {
    let id = null, cx = 0, cy = 0;
    const move = e => {
      const max = base.offsetWidth * 0.4;
      let dx = e.clientX - cx, dy = e.clientY - cy;
      const d = Math.hypot(dx, dy);
      if (d > max) { dx *= max / d; dy *= max / d; }
      this.stick.x = dx / max;
      this.stick.y = -dy / max;
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
    };
    zone.addEventListener('pointerdown', e => {
      if (id !== null) return;
      id = e.pointerId;
      zone.setPointerCapture(id);
      cx = e.clientX; cy = e.clientY;
      base.style.left = `${cx}px`;
      base.style.top = `${cy}px`;
      base.classList.add('active');
      move(e);
    });
    zone.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); });
    const end = e => {
      if (e.pointerId !== id) return;
      id = null;
      this.stick.x = this.stick.y = 0;
      knob.style.transform = '';
      base.style.left = base.style.top = '';
      base.classList.remove('active');
    };
    zone.addEventListener('pointerup', end);
    zone.addEventListener('pointercancel', end);
  }

  // Estado de este cuadro. El golpe apretado se entrega una sola vez.
  // `source` dice con qué se apretó el último golpe; `aim` y `power` sólo van con los botones,
  // y `hold` (la tecla sigue apretada) sólo con el teclado. `drag`: hay un dedo apoyado en un botón.
  read() {
    const k = this.keys;
    let x = this.stick.x, y = this.stick.y;
    if (k.has('ArrowLeft') || k.has('KeyA')) x = -1;
    if (k.has('ArrowRight') || k.has('KeyD')) x = 1;
    if (k.has('ArrowUp') || k.has('KeyW')) y = 1;
    if (k.has('ArrowDown') || k.has('KeyS')) y = -1;
    const walk = ['ArrowLeft', 'ArrowRight', 'KeyA', 'KeyD'].some(c => k.has(c));
    const n = Math.hypot(x, y);
    if (n > 1) { x /= n; y /= n; }
    const shot = this.shot;
    this.shot = null;
    const touch = this.source === 'button';
    return {
      x, y, walk, shot, source: this.source,
      aim: touch ? this.aim : null, power: touch ? this.power : null,
      drag: touch && this.drag !== null,
      hold: this.source === 'key' && k.has(this.shotKey),
    };
  }
}
