// ¿Se juega con el dedo? Algunos celulares se presentan como computadora (por ejemplo, con "Sitio de escritorio" o un lápiz):
// por eso, además de preguntarle al navegador, se cambia a los controles del celular con el primer toque en la pantalla.
export const device = { touch: matchMedia('(pointer: coarse)').matches, onTouch: null };

addEventListener('pointerdown', e => {
  if (device.touch || e.pointerType !== 'touch') return;
  device.touch = true;
  device.onTouch?.();
}, true);
