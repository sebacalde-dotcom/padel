// Controles: teclado en la compu; joystick y botones táctiles en el celular.
const SHOT_KEYS = { KeyJ: 'golpe', Space: 'golpe', KeyK: 'globo', KeyL: 'remate', KeyI: 'dejada' };

export class Input {
  constructor() {
    this.keys = new Set();
    this.stick = { x: 0, y: 0 };
    this.shot = null;
    this.held = null;         // con qué se dio el último golpe (el código de la tecla o el id del dedo), mientras sigue apretado
    this.onPress = null;      // se apoyó el dedo en un botón de golpe
    this.onPause = null;
    this.onCamera = null;

    addEventListener('keydown', e => {
      if (document.getElementById('panel')?.open) return;
      if (e.repeat && ['Escape','KeyP'].includes(e.code)) return;
      if (e.code === 'Escape' || e.code === 'KeyP') { this.onPause?.(); return; }
      if (e.code === 'KeyC' && !e.ctrlKey && !e.metaKey) { if (!e.repeat) this.onCamera?.(); return; }
      this.keys.add(e.code);
      if (SHOT_KEYS[e.code]) {
        e.preventDefault();
        if (!e.repeat) { this.shot = SHOT_KEYS[e.code]; this.held = e.code; }
      }
      if (e.code.startsWith('Arrow')) e.preventDefault();
    });
    addEventListener('keyup', e => { this.keys.delete(e.code); this.letGo(e.code); });
    addEventListener('blur', () => { this.keys.clear(); this.release(); });

    for (const btn of document.querySelectorAll('[data-shot]')) {
      let lift = 0;
      btn.addEventListener('pointerdown', e => {
        e.preventDefault();
        this.shot = btn.dataset.shot;
        this.held = e.pointerId;   // si hay otro dedo en un botón, manda el último
        try { btn.setPointerCapture(e.pointerId); } catch { /* el dedo ya se levantó */ }
        clearTimeout(lift);
        btn.classList.add('on');   // queda hundido mientras se aprieta
        this.onPress?.();
      });
      for (const end of ['pointerup', 'pointercancel', 'lostpointercapture']) {   // el último, por si la pantalla cambia con el dedo apoyado
        btn.addEventListener(end, e => {
          this.letGo(e.pointerId);
          lift = setTimeout(() => btn.classList.remove('on'), 90);   // un toque muy corto también se llega a ver
        });
      }
      btn.addEventListener('contextmenu', e => e.preventDefault());   // mantener apretado no abre el menú del navegador
    }
    // Que un clic no les deje el foco a los botones de cámara y pausa: si no, Enter o espacio los apretarían
    for (const id of ['camBtn', 'pauseBtn']) document.getElementById(id).addEventListener('mousedown', e => e.preventDefault());
    this.joystick(document.getElementById('stickZone'), document.getElementById('stick'), document.getElementById('knob'));
  }

  // Se soltó una tecla o un dedo: si era el del último golpe, deja de cargar
  letGo(id) { if (id === this.held) this.held = null; }

  release() {
    this.held = this.shot = null;
    this.keys.clear();
    this.resetStick?.();
  }

  // Joystick flotante: aparece donde apoyás el dedo, en la mitad izquierda de la pantalla
  joystick(zone, base, knob) {
    let id = null, cx = 0, cy = 0;
    const move = e => {
      const max = base.offsetWidth * 0.4;
      let dx = e.clientX - cx, dy = e.clientY - cy;
      const d = Math.hypot(dx, dy);
      if (d > max) { dx *= max / d; dy *= max / d; }
      this.stick.x = dx / max;
      this.stick.y = -dy / max || 0;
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
    this.resetStick = () => end({ pointerId:id });
    zone.addEventListener('lostpointercapture', end);
    zone.addEventListener('pointerup', end);
    zone.addEventListener('pointercancel', end);
  }

  // Estado de este cuadro. El golpe apretado se entrega una sola vez.
  // `hold`: ese botón o tecla sigue apretado.
  read() {
    const k = this.keys;
    let x = this.stick.x, y = this.stick.y;
    if (k.has('ArrowLeft') || k.has('KeyA')) x = -1;
    if (k.has('ArrowRight') || k.has('KeyD')) x = 1;
    if (k.has('ArrowUp') || k.has('KeyW')) y = 1;
    if (k.has('ArrowDown') || k.has('KeyS')) y = -1;
    const n = Math.hypot(x, y);
    if (n > 1) { x /= n; y /= n; }
    const shot = this.shot;
    this.shot = null;
    return { x, y, walk: x !== 0, shot, hold: this.held !== null };
  }
}
