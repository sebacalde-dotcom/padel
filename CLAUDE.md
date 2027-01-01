# Padel Park

Juego de pádel en 3D que se instala como PWA. Es un proyecto aparte: no tiene nada que ver con MisViajes.
El juego se llama **Padel Park** (sin tilde, así lo eligió el usuario). La carpeta y el repo siguen llamándose `padel`, para no cambiar la dirección del sitio.

## Cómo correrlo
- `node server.mjs` → http://localhost:5173. Con `--red` también se abre desde el celular en la misma Wi-Fi.
- `node test/sim.mjs` juega partidos enteros sin pantalla y muestra estadísticas: puntos, golpes por punto y cómo termina cada punto. Correrlo siempre después de tocar la física, las reglas o la IA.
- `node test/csp.mjs` revisa la política de seguridad de `index.html` (qué código puede correr en la página). Correrlo si se toca el import map o se suma un sitio externo.
- No hay build ni dependencias: son módulos ES, y Three.js 0.170 se carga desde jsDelivr con un import map (en `index.html`).
- Con `?demo` juegan los cuatro solos; `?demo&warp=8` además adelanta 8 s de partido (sirve para capturas).
- `?equipo=fer,tincho,jochi,gato` fija las parejas (vos, compañero, rivales), `?equipo=fer,tincho` arma un 1 contra 1 y `?elegir=fer` abre directo la pantalla del sorteo. `?modo=1v1|2v2` fija el modo (con `?demo` y `?elegir`).
- `?hora=20:30` juega como si fuera esa hora y `?ambiente=dia|atardecer|noche` fija el ambiente.
- `node test/hora.mjs` prueba cuándo es de día, atardecer o noche.
- `node test/park.mjs` revisa controles, repetición, ranking, los `id` de `index.html` y que existan los archivos de `sw.js`; `node test/pasos.mjs`, los pasos; `node test/red.mjs`, el roce en la red y el saque que se repite; `node test/pique.mjs`, el pique y el vidrio; `node test/paleta.mjs`, la paleta. `npm test` corre todas.
- `npm run balance` juega 1.500 partidos de 1 contra 1 y dice cuántos gana cada uno (tarda un par de minutos). Correrlo si se tocan las características o `SINGLES`.
- `?fps` muestra en el título de la página los cuadros por segundo y la escala de la imagen.
- `npm run offline` (`offline.mjs`) bajaría Three.js a `vendor/` y cambiaría `index.html` y `sw.js`. Nunca se usó ni se probó.

## Modos
- Hay 2 contra 2 y 1 contra 1. No hay un dato aparte: el modo sale del largo del `lineup` que recibe `Game` (4: `[vos, compañero, rival, rival]`; 2: `[vos, rival]`), y el resultado queda en `game.score.winner`. En el código, `game.singles`.
- El último modo elegido se recuerda (`localStorage`, clave `modo`; por defecto 2v2).
- El equilibrio del 1v1 está en `SINGLES`, en `game.js` (velocidad, reacción, cuánto se apunta al rincón, pifias y cuánto pesa la velocidad de cada uno). No toca el 2v2.
- En el celular el 1v1 tiene sus propios números de cámara (`PHONE_SINGLES` en `camera.js`).

## Torneo
- En la primera pantalla (`homeScreen`) se elige "Partido rápido" (suelto, a 6 games; en el código, `peloteo`) o "Torneo" (partidos a 3 games; a 3-3 se define 4-3) y, si quedó uno sin terminar, "Seguir torneo". Después viene la de elegir modo y jugador.
- 1v1: dos grupos de 3, semifinales (1A-2B y 1B-2A) y final. 2v2: tres parejas sorteadas, todas contra todas, y final entre las dos mejores.
- Tabla: ganados, diferencia de games, el partido entre ellos (si los empatados son dos) y un sorteo hecho al armar el torneo.
- `src/tournament.js` (sin DOM ni Three.js) tiene el estado y las reglas; `src/tournament-view.js`, lo que se ve, y `main.js`, el ir y venir entre pantallas.
- Los partidos sin vos se juegan de verdad (`simulate`), de a tandas de pocos milisegundos y sólo en la pantalla del torneo.
- Se guarda en `localStorage`, clave `torneo`, después de cada resultado; lo que no pasa `load()` se descarta.
- `?torneo=1v1|2v2&elegir=fer` empieza uno directo sin guardar (con `&guardar`, guarda).
- `node test/torneo.mjs` lo prueba sin pantalla. Correrlo si se toca el torneo.

## Pantallas y ajustes
- `src/extras.js` tiene lo que se abre en la ventana `#panel` (un `<dialog>`): ajustes, ranking, armar equipos, repetición y confirmaciones. Sus estilos, los del inicio y los de la pausa están en `park.css`; el resto, en `style.css`.
- `extras.js` lo importan `sound.js` y `lights.js` para leer `options`, y también las pruebas: no puede usar el DOM al cargarse, sólo dentro de las funciones.
- Se guarda en `localStorage`: `park.options` (gráficos, hora, volumen, público, botones en la compu) y `park.rank`.
- Ranking: partidos terminados en ese dispositivo, también los del torneo; no cuentan los simulados, las demos ni los abandonados. En dobles suma cada integrante.
- "Armar equipos" está en la pantalla del sorteo, sólo en partido rápido: en el torneo las parejas siempre se sortean.
- Repetición (`Replay`): el último punto visto de arriba, desde la pausa o el final. Guarda posiciones 20 veces por segundo en memoria, no video.
- Gráficos (`qualityCap` y `adaptQuality` en `main.js`):
  - Automático, en la compu: escala 1,5 como máximo (menos en ventanas grandes), baja si hay cuadros lentos dos segundos seguidos (hasta 0,75, o hasta 1 en pantallas muy nítidas, como una 4K), y usa el modelo detallado sólo para tu jugador.
  - Automático, en el celular: escala 2 como máximo; baja sólo si no llega a 40 cuadros por segundo, y nunca de 1 (se veía borroso).
  - Bajo: sin sombras y con modelos livianos. Medio: escala 1,35. Alto: escala 2, sombras más finas y resplandor de noche en la compu.
- En los menús el fondo se dibuja a 15 cuadros por segundo y en pausa a 5, para no gastar batería. La pantalla final va a velocidad normal, porque siguen los festejos.
- En el celular, poner el teléfono vertical pausa el partido.

## Apuntar
- Se juega igual en la compu y en el celular (deslizar los botones para apuntar se probó y se sacó dos veces: al usuario no le gusta, no volver a ponerlo). La persona apreta un golpe y le pega sola cuando llega la pelota:
  - el costado sale de dónde estás parado: a la derecha de la pelota, va a la izquierda; justo detrás, al medio (`SIDE_FULL` en `game.js`). La palanca o las flechas siempre mueven, y la ayuda no te cambia de lado. Corto o largo es al azar, y en el peloteo no se dibuja dónde va a picar.
  - la potencia (`src/power.js`, sólo la persona) es cuánto se mantiene apretado (`hold`): menos de `TAP` es un toque; carga sólo con una pelota viniendo y llena en `FULL`. Sin cargar (`null`) el golpe sale como siempre. Hasta `ab.good` (según la habilidad) es zona buena; pasarse suma desvío y pifias. En la dejada es el largo y no tiene zona pasada. La muestran el anillo del botón y la barrita junto a tu jugador.
- En el celular, `src/vibration.js` hace vibrar al apretar un golpe, al pasarse de fuerza y al pegarle (en iPhone no se puede). Además suena `press` y el botón queda hundido con un halo (`.btn.on`) mientras se aprieta.
- Tu saque va en dos pasos (`serveAim` en `game.js`): te movés de costado (`serveWalk`), un golpe muestra el círculo (`game.preview()`, lo dibuja `src/view/aim.js`), la palanca o las flechas lo mueven, y otro golpe saca al soltar (mantenido, más fuerte). El círculo se pone rojo si te pasás de fuerza o si después del pique va a la malla, que es falta.

## Publicación
- Está en GitHub Pages: https://sebacalde-dotcom.github.io/padel/ (repo público `sebacalde-dotcom/padel`, rama `main`, raíz).
- Lo que se sube a `main` queda publicado en uno o dos minutos, así que no hay que subir cosas a medio hacer.
- `.nojekyll` hace que Pages publique los archivos tal cual, sin procesarlos.
- Al cambiar archivos del juego conviene subir la versión de `CACHE` en `sw.js`, para que el modo sin conexión no se quede con la versión vieja.
- `PLAN.md`, `Jugar.cmd`, `.codex/` y `AGENTS.md` (copia de este archivo, para Codex) quedan sólo en la compu: no subirlos. Si cambia `CLAUDE.md`, copiarlo a `AGENTS.md`.

## Estructura
- `src/physics.js`, `shots.js`, `rules.js`, `ai.js` y `game.js` tienen la lógica. **No importan Three.js ni usan el DOM**, así `test/sim.mjs` los prueba con Node. Mantenerlo así.
- `src/view/*` es lo que se dibuja: cancha, jugadores y pelota. `src/main.js` une todo con `input.js`, `hud.js` y `sound.js`.
- Los jugadores son amigos del usuario:
  - `src/roster.js` tiene el apodo, los rasgos, las características y el estilo de cada uno, y sortea las parejas.
  - Características de 1 a 5: `velocidad`, `potencia` y `habilidad` (qué tan bien resuelve cada pelota, sobre todo las difíciles). No suman lo mismo a propósito: Paloma y Gato son los más fuertes, Jochi los sigue y Tincho, Pájaro y Fer quedan parejos. Cuánto pesa cada punto se ajusta en `abilities()`; en 1 contra 1, además, `SINGLES` (`legs`, `punch`, `touch` y `slips`) en `game.js` dice cuánto se nota cada una, porque solo se pagan enteras. Más habilidad tiene que ser siempre menos pifias: si un estilo pierde de más, se corrige el estilo, no sus pifias.
  - Estilos (`atacante`, `defensor`, `mago`, `equilibrado`): la tabla `STYLES` de `roster.js` tiene las ganas de cada golpe, cuándo sube a la red y dónde se para. Sólo los usa la compu (vos jugás con tus decisiones) y cambian cómo juega, no cuán fuerte es. En dobles, subir a la red se decide con el promedio de la pareja (`teamStyle`). Un estilo nuevo es una fila más. En 1 contra 1, lo que más cambia cuánto gana uno es `ancho` (cuánto apunta a los costados); los remates casi no mueven nada.
  - Tocar estos números pide medir con muchos partidos (todos contra todos, varias semillas): con pocos, el azar tapa todo. Objetivo en 1 contra 1: el más débil le gana al más fuerte cerca de 3 de cada 10.
  - `src/view/character.js` modela los personajes: el cuerpo es común a todos (se calcula una vez) y la cabeza sale de los rasgos de cada uno. `maqueta/personaje.html` los muestra (`?vista=cara`, de cerca).
  - Los personajes se hacen en Blender 4.5 con MPFB y los tienen los seis (los jugadores nuevos se suman de a uno). Cada uno tiene `look.model` en el roster y dos archivos en `modelos/`: `<id>.bin`, detallado, para la compu, y `<id>-liviano.bin` para el celular (o con `?liviano`). Los lee `src/view/model.js`, y se bajan sólo los del partido, al elegir jugador. Si uno no carga, se usa el muñeco de `character.js`.
  - Para rehacer un personaje, en este orden:
    1. `blender -b --python tools/blender/personaje.py -- jochi <carpeta>` (su ficha de rasgos está en `FICHAS`);
    2. `blender -b <carpeta>/jochi.blend --python tools/blender/exportar.py -- <carpeta>/jochi.bin`, y otra vez con `<carpeta>/jochi-liviano.bin liviano`;
    3. `node tools/blender/empaquetar.mjs <carpeta>/jochi.bin modelos/jochi.bin`, y lo mismo con el liviano;
       - sólo Fer y Paloma: pasarles además `tools/blender/retocar.mjs` a los dos archivos, una sola vez por exportación (cómo, arriba de ese archivo);
    4. bajar su retrato nuevo de `maqueta/retratos.html` y guardarlo en `retratos/`.
    - Fer además tiene la cara y el puño cerrado del festejo (formas que `src/view/model.js` prende con `setFestejo`): antes de exportar, entre los pasos 1 y 2, se agregan con `tools/blender/festejo.py` (cómo correrlo está arriba de ese archivo).
  - Los golpes se revisan en `maqueta/personaje.html?vista=golpes&jugador=jochi` (con `&liviano`, la versión del celular).
  - `src/view/moves.js` tiene las poses (golpes, festejos y lamentos) y `src/view/players.js` las anima: los pies se apoyan en el piso y la pala va a buscar la pelota. Los pasos salen de grabaciones de CMU: `movimientos/pasos.js` (caminar y correr) y `movimientos/defensa.js` (de costado, hacia atrás y frenar), que mezcla `src/view/defensa.js`. Se generan con `tools/animaciones/locomocion.mjs` y `defensa.mjs`, y se ven en `maqueta/personaje.html?vista=carrera` (`&caminar`, `&lateral`, `&retroceso`, `&frenada`, `&lento`). `src/view/hands.js` lleva las manos a un punto (cabeza, cintura, pecho) midiendo la malla de cada jugador, y `src/view/choque.js` hace el "choque los 5" en dobles (sólo en el dibujo: `game.js` no se entera). `game.js` avisa con `p.prep` cuándo y dónde le va a pegar cada uno. Los festejos se ven en `maqueta/personaje.html?vista=festejos` y los lamentos en `?vista=lamentos` (`&gesto=1` a `5`: los seis haciendo el mismo; `&ver=costado`; `&t=1` congela ese segundo).
  - Derecha, revés, las dos voleas y el remate usan además golpes grabados de un tenista real: `movimientos/*.json` (CC BY-SA 3.0, ver `movimientos/LICENCIA.md`; el crédito está en la pantalla de elegir jugador). `src/view/clips.js` los carga y los mezcla desde la guardia; si uno no carga, ese golpe sigue con las poses de `moves.js`. Globo, dejada, saque, festejos y lamentos son siempre de `moves.js`. Los archivos se recortan de la grabación con `tools/animaciones/recortar.mjs`.
  - `maqueta/golpe-grabado.html` compara cada golpe sin lo grabado y con lo grabado (`?golpe=reves&pelota=lejos&t=0&ver=costado`); con `&carrera`, sólo el nuevo llegando en movimiento.
  - `src/view/camera.js`, las cámaras: Principal, Cerca y TV (botón o tecla C; los números de cada una están arriba del archivo). `?camara=principal|cerca|tv` fija una, para capturas.
  - En el celular (`pointer: coarse`) los botones de golpe van metidos hacia adentro. Para que no tapen a tu compañero, la imagen se corre a la izquierda (`SHIFT` en `main.js`) y Principal y Cerca siguen menos de costado y abren un poco más (`PHONE` en `camera.js`). Si igual un jugador o la pelota queda detrás de un botón, se trasluce (`Hud.cover`).
  - `src/view/stadium.js` es el decorado: cielo, tribunas, público, carteles (publicidad de seventeen, a pedido del usuario, intercalada con los de Padel Park, también en el fondo: ahí va sobre oscuro, para que se vea la pelota) y reflectores.
  - Ambiente: `src/daytime.js` (sin DOM ni Three.js) dice si es día, atardecer o noche según el sol de Buenos Aires (siempre esa ciudad, sin internet). `setAmbience` en `main.js` lo aplica al empezar cada partido, no en el medio (salvo que se cambie en Ajustes). Las luces de cada uno están en `src/view/lights.js` y lo que se ve sólo de noche, en `src/view/night.js`. `src/view/glow.js` (resplandor y ajuste de color) va sólo de noche, en la compu y con los gráficos en Alto; si no llega a 40 cuadros por segundo, se saca solo.
  - La malla de tu fondo se desvanece de cerca (`meshNear` en `src/view/court.js`): si no, al girar la cámara queda pegada a ella y tapa la imagen con una reja gigante.
  - `src/view/reflections.js`: vidrios lejanos, postes y palas reflejan el estadio. Se le saca una foto una vez por ambiente, al armar el partido (`reflect` en `main.js`), y la usan los materiales marcados con `shiny(material, fuerza)`. No salen los jugadores ni la pelota.
  - El relieve del césped (`TURF` en `src/view/court.js`) se dibuja por código al abrir el juego: no hay imagen que bajar.
  - La pelota no lleva estela: al usuario no le gustó. Al chocar se aplasta (`hit` en `src/view/ball.js`) y la red se hunde y tiembla (`NET` en `src/view/court.js`).
  - Los choques (`hit`, `floor`, `wall`, `net`) avisan con `speed` (m/s) cuán fuertes fueron. `force()` en `main.js` lo pasa a 0–1 para el sonido, la vibración y el dibujo; no cambia el juego.
  - `retratos/` tiene las imágenes de las tarjetas. Se hacen con `src/view/portraits.js`, que sólo corre en `maqueta/retratos.html`.
  - `src/menu.js` maneja las pantallas de elegir modo y jugador, y del sorteo del compañero y los rivales, que giran como un tragamonedas.
  - El teclado en las pantallas (inicio, elegir, sorteo, pausa y final) lo maneja `Hud.menuKey`: flechas o WASD mueven el foco, Enter o espacio eligen y Escape vuelve. Esas teclas no le llegan al juego.
  - `src/view/intro.js` es la cinemática de entrada: la pelota que pica al lado de la línea. `?intro=1.1` la congela en ese segundo, para capturas. No aparece con `?demo`, con `?elegir` ni si el dispositivo pide menos movimiento. Mientras carga, `introScreen` ya está a la vista con una pelota que pica (`.loading`), para que no se vea el juego vacío; los `modulepreload` de `index.html` acortan esa espera: si se suma un módulo, agregarlo ahí.
  - `src/errors.js` muestra un aviso simple si algo falla; el detalle técnico queda escondido en `<pre id="errors">`.
- Las fotos de referencia de los amigos van en `fotos/`, que Git ignora, y nunca se suben porque el sitio es público. En el código sólo quedan rasgos.
- `maqueta/` guarda la maqueta original con los 4 estilos gráficos (`index.html?estilo=...`). Se eligió el realista.
- PWA: `sw.js` y `manifest.webmanifest`. Si se agregan archivos, sumarlos a `APP` en `sw.js` y subir la versión de `CACHE`.

## Convenciones del mundo
- Todo en metros. x va a lo ancho (−5..5), y hacia arriba, z a lo largo (−10..10), y la red está en z = 0.
- El equipo 0 (el del jugador) juega en z < 0 y mira a +z, así que su derecha es −x. El jugador humano es el 0 y cubre la mitad x > 0, que en pantalla queda a la izquierda.
- Medidas FIP (menos el alambrado):
  - cancha de 20 × 10 m;
  - red de 0,88 m en el centro y 0,92 m en los postes;
  - líneas de saque a 6,95 m de la red;
  - fondos con 3 m de vidrio y 1 m de malla;
  - laterales escalonados (ver `wallAt` en `physics.js`), con el alambrado a 2,5 m: lo pidió el usuario, el reglamento dice 3 m.
- Los jugadores miden entre 1,65 y 1,80 m: `height` en `src/roster.js` (sin ese dato usan `DEFAULT_HEIGHT`).
- Reglas:
  - punto de oro;
  - set a 6 games (si llegan a 6-6, se define 7-6);
  - dos saques; si el saque roza la red y entra, se repite sin contar como falta (`onLet` en `game.js`), salvo que después fuera a la malla: ahí es falta;
  - pique y vidrio (`physics.js`): `TURF` y `GLASS` dicen cuánto devuelven y cuánto agarran. La rasante patina, la que cae de punta frena, la liftada trepa el vidrio y la cortada se cae. Si se tocan, medir el equilibrio; `READ` en `game.js` (lo que tarda la compu en leer un pique) lo compensa;
  - paleta: `PADDLE` en `game.js` dice cuánto cambia el golpe según la velocidad con la que llega la pelota (sale más rápida, más desviada y la dejada, más larga). El aviso `hit` lleva `incoming`, que también usan el sonido, la vibración y el dibujo;
  - roce en la red: `graze` y `TAPE` en `physics.js` deciden qué hace la pelota, y `SKIM` en `game.js`, cada cuánto pasa. `predict()` no avisa que va a rozar, así sorprende a todos;
  - (equilibrio) unos 35 a 45 de cada 100 puntos se ganan con un buen golpe; el resto son errores, que suben si el jugador llega apurado (`pressure` en `game.js`);
  - pierde el punto quien deja picar dos veces la pelota, o manda la pelota a la pared rival sin que pique antes.

## Capturas sin abrir el navegador
Se sacan con Edge headless usando SwiftShader. El perfil de Edge va siempre en una carpeta temporal, nunca dentro de OneDrive.

```
msedge --headless=new --enable-unsafe-swiftshader --use-angle=swiftshader --allow-file-access-from-files --window-size=1600,740 --virtual-time-budget=25000 --user-data-dir=<temp> --screenshot=<png> "file:///.../index.html?demo&warp=8"
```

Con `--dump-dom` en lugar de `--screenshot` se ven los errores que junta `<pre id="errors">`. Los íconos salen de capturar `tools/icon.html` a 512 y a 192 px.

## Textos
La interfaz y los comentarios van en español rioplatense (vos).
