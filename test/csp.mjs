// Revisa que la política de seguridad de index.html coincida con lo que la página usa.
// Uso: node test/csp.mjs   ·   con --red también compara las huellas de Three.js con lo publicado en jsDelivr
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const map = html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1];
const hash = `sha256-${createHash('sha256').update(map).digest('base64')}`;
const problems = [];
if (!html.includes(`'${hash}'`)) problems.push(`Cambió el importmap: poné '${hash}' en script-src`);
if (/<script(?![^>]*(src=|importmap))/.test(html)) problems.push('Hay un script escrito dentro de la página: pasalo a un archivo');
if (/\son[a-z]+="/.test(html)) problems.push('Hay un evento escrito en el HTML (onclick="…"): pasalo a un archivo');
if (process.argv.includes('--red')) {
  for (const [url, expected] of Object.entries(JSON.parse(map).integrity)) {
    const got = `sha384-${createHash('sha384').update(Buffer.from(await (await fetch(url)).arrayBuffer())).digest('base64')}`;
    if (got !== expected) problems.push(`La huella de ${url} no coincide: ${got}`);
  }
}
console.log(problems.length ? problems.join('\n') : 'Seguridad de index.html: bien');
process.exit(problems.length ? 1 : 0);
