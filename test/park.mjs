import assert from 'node:assert/strict';
import { Game } from '../src/game.js';
import { ROSTER } from '../src/roster.js';
import { Replay, finish } from '../src/extras.js';
import { Input } from '../src/input.js';
import { readFileSync, existsSync } from 'node:fs';
const html=readFileSync('index.html','utf8');
const ids=[...html.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1]);
assert.equal(new Set(ids).size,ids.length);
for(const file of ['main','hud','menu','input']){
  for(const [,id] of readFileSync('src/'+file+'.js','utf8').matchAll(/(?:hud\.on|\$|getElementById|button)\('([^']+)'/g))
    assert.ok(ids.includes(id),id);
}
for(const [,file] of readFileSync('sw.js','utf8').split('const APP = [')[1].split('];')[0].matchAll(/'([^']+)'/g)) assert.ok(existsSync(file),file);
const r=new Replay();r.reset();
const g=new Game({lineup:ROSTER.slice(0,4)});
g.state='rally';g.events=[];r.record(g,.05);g.events=[{type:'point'}];r.record(g,.05);
assert.equal(r.last.length,2);assert.equal(r.last[0].length,11);
g.events=[{type:'serve-ready'}];g.state='serve';r.record(g,.05);assert.equal(r.last.length,2);
r.reset();assert.equal(r.last,null);
let saved;
globalThis.localStorage={setItem:(k,v)=>saved=JSON.parse(v)};
finish(ROSTER.slice(0,4),1);
assert.equal(saved[ROSTER[2].id].wins,1);assert.equal(saved[ROSTER[0].id].wins,0);
const btn=()=>Object.assign(new EventTarget(),{dataset:{shot:'golpe'},offsetWidth:60,style:{},classList:{add(){},remove(){}},setPointerCapture(){}});
const pad=btn(),stick=btn();
globalThis.addEventListener=()=>{};
globalThis.document={querySelectorAll:()=>[pad],getElementById:id=>id==='stickZone'?stick:btn()};
const input=new Input();
function pointer(el,type,id,x,y){el.dispatchEvent(Object.assign(new Event(type),{pointerId:id,clientX:x,clientY:y}));}
pointer(stick,'pointerdown',1,0,0);pointer(stick,'pointermove',1,24,0);
pointer(pad,'pointerdown',2,100,100);pointer(pad,'pointermove',2,40,40);
// Correr el dedo sobre el botón no apunta: sólo cuenta que sigue apretado
assert.deepEqual(input.read(),{x:1,y:0,walk:true,shot:'golpe',hold:true});
pointer(pad,'pointerup',2,40,40);
assert.deepEqual(input.read(),{x:1,y:0,walk:true,shot:null,hold:false});
input.release();assert.equal(input.read().x,0);
console.log('Controles, repetición, ranking e interfaz OK');