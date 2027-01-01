// Ejecutar con Internet antes de publicar para servir Three.js desde la carpeta del juego.
import { readFile,writeFile,mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const version='0.170.0',root='https://cdn.jsdelivr.net/npm/three@'+version+'/';
const html=await readFile('index.html','utf8');
const old=html.match(/<script type="importmap">(.+?)<\/script>/)[1];
const hash=s=>'sha256-'+createHash('sha256').update(s).digest('base64');
if (!old.includes(root)) { console.log('Three.js ya está configurado localmente.'); process.exit(0); }
const entries=Object.entries(JSON.parse(old).integrity);
const paths=[];
for (const [url,integrity] of [...entries,[root+'LICENSE',undefined]]) {
  const name='vendor/'+url.split('/').pop();
  const res=await fetch(url,{integrity,signal:AbortSignal.timeout(30000)});
  if(!res.ok) throw Error('No se pudo descargar '+url);
  await mkdir('vendor',{recursive:true});
  await writeFile(name,new Uint8Array(await res.arrayBuffer()));
  paths.push(name);
}
const map=JSON.stringify({imports:{three:'./vendor/three.module.js','three/addons/environments/RoomEnvironment.js':'./vendor/RoomEnvironment.js','three/addons/utils/BufferGeometryUtils.js':'./vendor/BufferGeometryUtils.js'},integrity:{}});
const worker=await readFile('sw.js','utf8');
await writeFile('sw.js',worker.replace(/padel-v(\d+)/, (_, n) => 'padel-v'+(Number(n)+1)).replace('const APP = [','const APP = ['+paths.map(JSON.stringify).join(',')+','));
await writeFile('index.html',html.replace(hash(old),hash(map)).replace(old,map).replace(' '+root+' ',' '));
console.log('Three.js local listo. Incluí vendor al publicar.');
