# Licencia de los movimientos

## Marcha y carrera

`pasos.js` deriva de las tomas 02_01 (walk) y 02_03 (run/jog) del [CMU Graphics Lab Motion Capture Database](http://mocap.cs.cmu.edu/), financiado por NSF EIA-0196217.
Se usó la [conversión BVH de Bruce Hahne](https://github.com/una-dinosauria/cmu-mocap/tree/master/data/002). [Condiciones de uso](https://github.com/una-dinosauria/cmu-mocap/blob/master/READMEFIRST.txt).
El script `tools/animaciones/locomocion.mjs` recorta, normaliza y combina las dos piernas. Los BVH originales no se incluyen en el juego.

## Desplazamientos defensivos

`defensa.js` usa la misma fuente y condiciones de CMU. Se adaptaron las tomas
[78_29](https://github.com/una-dinosauria/cmu-mocap/blob/master/data/078/78_29.bvh) (defensa lateral),
[76_11](https://github.com/una-dinosauria/cmu-mocap/blob/master/data/076/76_11.bvh) (pasos rápidos hacia atrás) y
[16_08](https://github.com/una-dinosauria/cmu-mocap/blob/master/data/016/16_08.bvh) (frenada de carrera).
`tools/animaciones/defensa.mjs` normaliza los apoyos, la pelvis y el torso. El paso lateral se refleja para cambiar de lado.

## Golpes

Los archivos `.json` de esta carpeta salen de **Tennis-MoCap**: https://github.com/jdpulgarin/Tennis-MoCap

Autores: Pulgarin-Giraldo J.D., Alvarez-Meza A.M., Melo-Betancourt L.G., Ramos-Bermudez S. y Castellanos-Dominguez G.

Licencia: Creative Commons Atribución-CompartirIgual 3.0 (CC BY-SA 3.0): https://creativecommons.org/licenses/by-sa/3.0/deed.es

Los archivos fueron **recortados y adaptados** para este juego (con `tools/animaciones/recortar.mjs`) y se comparten con la **misma licencia**.
