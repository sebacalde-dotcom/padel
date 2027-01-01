import { ROSTER } from './roster.js';
export const $ = id => document.getElementById(id);
let timer;
export function notice(text) {
  $('notice').textContent = text;
  $('notice').hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => $('notice').hidden = true, 4500);
}
function read(key) {
  try { if (typeof window === "undefined") return {}; return JSON.parse(localStorage.getItem('park.'+key)) || {}; } catch { return {}; }
}
function save(key,value) {
  try { localStorage.setItem('park.'+key,JSON.stringify(value)); }
  catch { notice('No se pudo guardar. El cambio dura hasta cerrar la página.'); }
}
export const options = { quality:'auto', time:'auto', volume:75, crowd:35, keys:true, ...read('options') };
const rank = read('rank');
export function finish(players,winner) {
  players.forEach((p,i)=>{
    const r = rank[p.id] ??= { played:0, wins:0 };
    r.played++;
    if (Number(i >= players.length/2) === winner) r.wins++;
  });
  save('rank',rank);
}
function open(title,content) {
  $('panelTitle').textContent = title;
  $('panelBody').innerHTML = content;
  $('panel').showModal();
  $('closePanel').focus();
}
export function ranking() {
  const rows = ROSTER.map(p=>({name:p.name, played:0,wins:0,...rank[p.id]}))
    .sort((a,b)=>b.wins-a.wins || a.played-b.played);
  open('Ranking local','<p>Partidos terminados en este dispositivo. Cada integrante suma una victoria si gana su equipo.</p><table><thead><tr><th>Jugador</th><th>Jugados</th><th>Ganados</th></tr></thead><tbody></tbody></table>');
  for(const p of rows){
    const tr=$('panelBody').querySelector('tbody').insertRow();
    for(const value of [p.name,p.played,p.wins]) tr.insertCell().textContent=value;
  }
}
export function confirmAction(title,action) {
  open(title,'<p>Se perderá el progreso del partido actual.</p><button class="cta" id="accept">Confirmar</button>');
  $('accept').onclick=()=>{ $('panel').close(); action(); };
}
export function teams(players,apply) {
  const roles=players.length===2?['Rival']:['Compañero','Rival 1','Rival 2'];
  open('Jugás con '+players[0].name,roles.map((role,i)=>'<label>'+role+'<select id="slot'+i+'"></select></label>').join('')+
    '<button id="applyTeam" class="cta">Confirmar equipos</button>');
  const chosen=players.slice(1);
  const fields=roles.map((_,i)=>$('slot'+i));
  const refresh=()=>fields.forEach((field,i)=>{
    field.replaceChildren(...ROSTER.filter(p=>p!==players[0]).map(p=>new Option(p.name,p.id,false,p===chosen[i])));
  });
  fields.forEach((field,i)=>field.onchange=()=>{
    const next=ROSTER.find(p=>p.id===field.value), j=chosen.indexOf(next);
    if(j>=0) chosen[j]=chosen[i];
    chosen[i]=next;
    refresh();
  });
  refresh();
  $('applyTeam').onclick=()=>{ $('panel').close(); apply([players[0],...chosen]); };
}
export function settings(update) {
  open('Ajustes',`
    <label>Gráficos<select id="quality"><option value="auto">Automático</option><option value="low">Bajo</option><option value="mid">Medio</option><option value="high">Alto</option></select></label>
    <label>Iluminación<select id="time"><option value="auto">Hora de Buenos Aires</option><option value="dia">Día</option><option value="atardecer">Atardecer</option><option value="noche">Noche</option></select></label>
    <label>Efectos<input type="range" min="0" max="100" id="volume"></label>
    <label>Público<input type="range" min="0" max="100" id="crowd"></label>
    <label>Botones en PC<input type="checkbox" id="keys"></label>
    <p>Movete con la palanca o WASD. El golpe sale según dónde te parás: a la derecha de la pelota, va a la izquierda. Mantené apretado para pegar más fuerte, hasta la marca.</p>
    <p>J o espacio · golpe &nbsp; K · globo &nbsp; L · remate &nbsp; I · dejada &nbsp; C · cámara &nbsp; P · pausa</p>`);
  for(const key of ['quality','time','volume','crowd','keys']){
    const field=$(key), attr=key==='keys'?'checked':'value';
    field[attr]=options[key];
    field.oninput=()=>{
      options[key]=field.type==='range'?Number(field.value):field[attr];
      update(key);
      save('options',options);
    };
  }
}
export class Replay {
  reset(){ this.last=null; this.frames=[]; this.delay=0; }
  record(game,dt){
    if(game.events.some(e=>e.type==='serve-ready')) { this.frames=[]; this.delay=0; }
    const end=game.events.some(e=>e.type==='point');
    if(game.state!=='rally' && !end) return;
    this.delay-=dt;
    if(this.delay<=0 || end){
      this.delay+=1/20;
      const b=game.ball;
      this.frames.push([b.x,b.z,b.y,...game.players.flatMap(p=>[p.x,p.z])]);
      if(this.frames.length>1200) this.frames.shift();
    }
    if(end) this.last=this.frames.slice();
  }
  play(players){
    const frames=this.last;
    if(!frames?.length) return;
    open('Último punto',`<div class="review"><canvas id="map" width="320" height="584"></canvas><div>
      <b id="blue"></b><p id="lime"></p><input aria-label="Momento del punto" id="moment" type="range" min="0" max="${frames.length-1}" value="0">
      <button id="again" class="ghost">Pausa</button></div></div>`);
    const team=t=>players.slice(t*players.length/2,(t+1)*players.length/2).map(p=>p.name).join(' + ');
    $('lime').textContent=team(0); $('blue').textContent=team(1);
    const ctx=$('map').getContext('2d'), slider=$('moment'), toggle=$('again');
    let playing=true, index=0, then=performance.now(), raf;
    function draw(){
      const f=frames[Math.floor(index)];
      ctx.fillStyle='#114fb2';ctx.fillRect(0,0,320,584);
      ctx.strokeStyle='#b6d5fa';ctx.lineWidth=2;
      ctx.strokeRect(25,22,270,540);ctx.strokeRect(25,103,270,378);
      ctx.fillStyle='#fff';ctx.fillRect(159,103,2,378);ctx.fillRect(25,290,270,4);
      const dot=(x,z,r,c)=>{
        ctx.fillStyle=c;ctx.beginPath();ctx.arc(160-x*27,292-z*27,r,0,Math.PI*2);ctx.fill();
      };
      for(let j=3;j<f.length;j+=2){
        dot(f[j],f[j+1],14,'#081025');
        dot(f[j],f[j+1],11,j-3<players.length?'#d4ff3f':'#84eaff');
      }
      for(let j=Math.max(0,Math.floor(index)-6);j<Math.floor(index);j++)dot(frames[j][0],frames[j][1],3,'#ffffff88');
      dot(f[0],f[1],7+f[2],'#111930');dot(f[0],f[1],5+f[2],'white');
      slider.value=Math.floor(index);
      toggle.textContent=playing?'Pausa':index>=frames.length-1?'Repetir':'Seguir';
    }
    function tick(now){
      if(playing){
        // El primer cuadro puede traer una hora apenas anterior a la de apertura: no retrocedemos
        index=Math.min(frames.length-1,index+Math.max(0,now-then)*.016);
        if(index===frames.length-1) playing=false;
        draw();
      }
      then=now;
      raf=requestAnimationFrame(tick);
    }
    slider.oninput=()=>{playing=false;index=Number(slider.value);draw();};
    toggle.onclick=()=>{if(index>=frames.length-1)index=0;playing=!playing;draw();};
    $('panel').addEventListener('close',()=>cancelAnimationFrame(raf),{once:true});
    draw(); raf=requestAnimationFrame(tick);
  }
}