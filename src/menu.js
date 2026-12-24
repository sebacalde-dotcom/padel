// Pantallas de elegir jugador y del sorteo de las parejas, que giran como un tragamonedas.
import { STAT_LABELS } from './roster.js';

const $ = id => document.getElementById(id);
const hex = n => `#${n.toString(16).padStart(6, '0')}`;

// Las tres características, en barritas de 5
const stats = p => `<div class="stats">${STAT_LABELS.map(([key, label]) => {
  const n = p.stats?.[key] ?? 3;
  const pips = Array.from({ length: 5 }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('');
  return `<span class="stat"><em>${label}</em>${pips}</span>`;
}).join('')}</div>`;

export class Menu {
  // onChoose(id) se llama al tocar una tarjeta
  constructor(roster, portraits, onChoose) {
    for (const p of roster) {
      const card = document.createElement('button');
      card.className = 'player';
      card.style.setProperty('--accent', hex(p.accent));
      card.innerHTML = `<img alt="" src="${portraits[p.id]}"><b>${p.name}</b>${stats(p)}`;
      card.addEventListener('click', () => onChoose(p.id));
      $('roster').append(card);
    }
  }

  // lineup: [vos, compañero, rival, rival], ya sorteados. Los otros tres salen girando y frenan de a uno.
  // sound(nombre) hace sonar cada paso; stopped() dice si hay que abandonar porque se eligió otra cosa.
  async draw(lineup, roster, portraits, sound, stopped) {
    const card = (p, me) =>
      `<figure class="mini${me ? ' me' : ''}" style="--accent:${hex(p.accent)}">` +
      `<img alt="" src="${portraits[p.id]}"><figcaption>${me ? 'Vos · ' : ''}${p.name}</figcaption>${stats(p)}</figure>`;
    const reel = '<div class="reel"><div class="strip"></div></div>';
    $('pair0').innerHTML = card(lineup[0], true) + reel;
    $('pair1').innerHTML = reel + reel;
    $('drawText').textContent = 'Sorteando compañero y rivales…';
    const others = roster.filter(p => p !== lineup[0]);
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    await Promise.all([...document.querySelectorAll('#vsScreen .reel')].map((el, i) => {
      const final = lineup[i + 1], from = Math.floor(Math.random() * others.length);
      const turns = still ? 0 : 13 + i * 9;
      // De arriba hacia abajo: una de más (se asoma cuando frena), la que toca y las que van pasando
      const list = [others[from], final, ...Array.from({ length: turns }, (_, k) => others[(from + k + 1) % others.length])];
      el.firstChild.innerHTML = list.map(p => card(p)).join('');
      return spin(el, turns, 1500 + i * 850, sound, stopped).then(() => {
        if (stopped()) return;
        el.firstChild.innerHTML = card(final);
        el.firstChild.style.transform = el.style.height = '';
        el.classList.add('hit');
        sound('stop');
      });
    }));
    if (!stopped()) $('drawText').textContent = `Jugás con ${lineup[1].name} contra ${lineup[2].name} y ${lineup[3].name}`;
  }
}

// Gira una columna `turns` tarjetas hacia abajo en `ms`. Frena de a poco, se pasa apenas y vuelve.
function spin(el, turns, ms, sound, stopped) {
  const strip = el.firstChild, h = strip.firstChild.offsetHeight;
  el.style.height = `${h}px`;
  return new Promise(done => {
    const start = performance.now();
    let last = turns;
    const step = now => {
      const t = Math.min(1, (now - start) / ms);
      if (stopped() || !turns || t === 1) return done();
      const past = t > 0.86 ? Math.sin((t - 0.86) / 0.14 * Math.PI) * 0.1 : 0;
      const left = turns * (1 - Math.min(1, t / 0.86)) ** 2.4 - past;   // tarjetas que faltan pasar
      strip.style.transform = `translateY(${-(1 + left) * h}px)`;
      if (Math.round(left) < last) { last = Math.round(left); sound('tick'); }
      requestAnimationFrame(step);
    };
    step(start);
  });
}
