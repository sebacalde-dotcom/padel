import { Game } from '../src/game.js';
import { ROSTER } from '../src/roster.js';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
const count=Number(process.argv[2]||100), jobs=4;
if (isMainThread) {
 const rows=await Promise.all(Array.from({length:jobs},(_,k)=>new Promise((ok,no)=>{
 const w=new Worker(new URL(import.meta.url),{workerData:k});w.on('message',ok);w.on('error',no);
 })));
 for(const p of ROSTER) console.log(p.name,rows.reduce((s,row)=>s+row[p.id],0),'/',count*(ROSTER.length-1));
 console.log('Puntos, red',...['points','net'].map(k=>rows.reduce((s,row)=>s+row[k],0)));
} else {
 const totals={points:0,net:0,...Object.fromEntries(ROSTER.map(p=>[p.id,0]))};
 for(let i=0;i<ROSTER.length;i++) for(let j=i+1;j<ROSTER.length;j++)
 for(let k=workerData;k<count;k+=jobs){
 let a=100000*i+10000*j+Math.floor(k/2)+17;
 const rand=()=>((a=(Math.imul(1664525,a)+1013904223)>>>0)/4294967296);
 const lineup=[ROSTER[i],ROSTER[j]];if(k%2)lineup.reverse();
 const g=new Game({demo:true,rand,lineup});g.score.target=3;
 for(let t=0;t<100000&&g.state!=='match';t++){
 g.update(1/30);
 for(const e of g.events)if(e.type==='point'){totals.points++;if(/\bred\b/i.test(e.reason))totals.net++}
 }
 totals[lineup[g.score.winner].id]++;
 }
 parentPort.postMessage(totals);
}