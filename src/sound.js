// Sonidos sintetizados, sin archivos: golpe, pique, vidrio, malla, red, palmada y punto.
import { options } from './extras.js';
const SOUNDS = {
  step:  { type:'sine', f:115, to:54, dur:.085, vol:.085, noise:1.4 },
  hit:   { type: 'triangle', f: 700, to: 240, dur: 0.07, vol: 0.55, noise: 0.35 },
  smash: { type: 'triangle', f: 520, to: 120, dur: 0.1, vol: 0.4, noise: 0.5 },
  floor: { type: 'sine', f: 210, to: 90, dur: 0.06, vol: 0.45 },
  glass: { type: 'triangle', f: 1500, to: 900, dur: 0.09, vol: 0.22 },
  mesh:  { type: 'sawtooth', f: 260, to: 140, dur: 0.14, vol: 0.18, noise: 0.3 },
  net:   { type: 'sine', f: 140, to: 70, dur: 0.12, vol: 0.35 },
  clap:  { type: 'triangle', f: 1200, to: 320, dur: 0.075, vol: 0.5, noise: 1.3 },
  press: { type: 'sine', f: 340, to: 170, dur: 0.045, vol: 0.22 },
  tick:  { type: 'square', f: 900, to: 500, dur: 0.025, vol: 0.06 },
  stop:  { type: 'triangle', f: 520, to: 1040, dur: 0.16, vol: 0.3, noise: 0.2 },
  boom:  { type: 'sine', f: 130, to: 42, dur: 0.32, vol: 0.8, noise: 0.35 },
  win:   { type: 'triangle', f: 660, to: 990, dur: 0.22, vol: 0.2 },
  lose:  { type: 'triangle', f: 440, to: 280, dur: 0.25, vol: 0.18 },
};

export class Sound {
  constructor() { this.ctx = null; this.noise = null; }

  // Los navegadores sólo dejan sonar después de un toque del usuario
  unlock() {
    try {
      this.ctx ??= new AudioContext();
      // Si el celular no puede encender el sonido (una llamada, otra app), se juega sin sonido
      this.ctx.resume().catch(() => {});
      if (!this.noise) {
        const len = Math.floor(this.ctx.sampleRate * 0.2);
        this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const data = this.noise.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      }
    } catch {
      this.ctx = null;
    }
  }

  applause() {
    const c=this.ctx;
    if (!c || !this.noise || !options.crowd || c.state !== 'running') return;
    // Una sola fuente filtrada con una envolvente irregular para el público.
    const src=c.createBufferSource(), filter=c.createBiquadFilter(), gain=c.createGain();
    src.buffer=this.noise;
    src.loop=true;
    filter.type='bandpass';
    filter.frequency.value=1100;
    filter.Q.value=.55;
    const t=c.currentTime;
    gain.gain.setValueAtTime(.0001,t);
    for(let i=1;i<=28;i++){
      const amp=Math.min(1,i/4)*(1-i/29)*(.15+Math.random()*.21);
      gain.gain.linearRampToValueAtTime(amp*options.crowd/100,t+i*.04);
    }
    gain.gain.linearRampToValueAtTime(0,t+1.2);
    src.connect(filter).connect(gain).connect(c.destination);
    src.start(t); src.stop(t+1.2);
  }

  // force (0 a 1): con cuánta fuerza fue el choque. Más fuerte suena más alto, más agudo y más seco
  play(name, force = null) {
    if(name==='win'||name==='lose') this.applause();
    if(!options.volume) return;
    const c = this.ctx, s = SOUNDS[name];
    if (!c || !s || c.state !== 'running') return;
    const t = c.currentTime, out = c.createGain();
    const pitch=['hit','smash','floor','glass','mesh'].includes(name) ? .92+Math.random()*.16 : 1;
    const loud = force === null ? 1 : .4 + .75*force, bright = pitch * (force === null ? 1 : .84 + .3*force);
    out.gain.setValueAtTime(s.vol * loud * options.volume/100, t);
    out.gain.exponentialRampToValueAtTime(0.001, t + s.dur);
    out.connect(c.destination);
    const osc = c.createOscillator();
    osc.type = s.type;
    osc.frequency.setValueAtTime(s.f*bright, t);
    osc.frequency.exponentialRampToValueAtTime(s.to*bright, t + s.dur);
    osc.connect(out);
    osc.start(t);
    osc.stop(t + s.dur);
    if (s.noise && this.noise) {
      const src = c.createBufferSource(), gain = c.createGain();
      src.buffer = this.noise;
      gain.gain.value = s.noise * (force === null ? 1 : .5 + .8*force);
      src.connect(gain).connect(out);
      src.start(t);
      src.stop(t + s.dur);
    }
  }
}
