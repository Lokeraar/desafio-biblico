let ok = 0, fail = 0;
const t = (c, m) => { if (c) { ok++; console.log('  ok   ' + m); } else { fail++; console.log('  FALLA ' + m); } };
const mod = await import('./tema-visual.js').catch(e => {
  if (e.code !== 'ERR_MODULE_NOT_FOUND' || !e.url?.endsWith('/tema-visual.js')) throw e;
  return {};
});
const { MODOS_VISUALES, modoVisual, paletaDePixeles, paletaDePortada } = mod;

t(Object.keys(MODOS_VISUALES ?? {}).join(',') === 'original,noche,bosque,terracota,portada', 'los cinco modos tienen lista exacta');
t(['Noche', 'constructor', '', null, undefined].every(m => modoVisual?.(m) === 'original'), 'valores viejos o desconocidos conservan el original');
const rojo = [224, 30, 43, 255], cian = [31, 218, 210, 255];
const gris = [128, 128, 128, 255], blanco = [255, 255, 255, 255];
const transparente = [0, 255, 0, 0];
const pixels = (...colores) => Uint8ClampedArray.from(colores.flat());
const calida = paletaDePixeles?.(pixels(...Array(8).fill(rojo), ...Array(8).fill(cian), ...Array(3).fill(rojo), blanco, transparente));
const fria = paletaDePixeles?.(pixels(...Array(8).fill(cian), ...Array(7).fill(rojo), ...Array(20).fill(gris), transparente));
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const luma = hex => rgb(hex).map(n => n / 255).map(n => n <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4)
  .reduce((a, n, i) => a + n * [.2126, .7152, .0722][i], 0);
const contraste = (a, b) => (Math.max(luma(a), luma(b)) + .05) / (Math.min(luma(a), luma(b)) + .05);
const acento = p => p?.['--tu-300'];
t(acento(calida) && rgb(acento(calida))[0] > rgb(acento(calida))[1] + 25, 'la mezcla rojo/cian elige un grupo cálido, no un promedio gris');
t(acento(fria) && rgb(acento(fria))[1] > rgb(acento(fria))[0] + 25, 'un grupo frío frecuente supera al gris y al color transparente');
const mono = paletaDePixeles?.(pixels(gris, blanco));
t(mono && rgb(acento(mono)).every((c, _, cs) => c === cs[0]), 'una portada monocromática conserva su carácter');
t(paletaDePixeles?.(pixels(transparente)) === null, 'una portada invisible usa el tema original');
const paletas = [calida, fria, mono, ...['noche', 'bosque', 'terracota'].map(m => MODOS_VISUALES?.[m]?.paleta)];
t(paletas.every(p => p && ['--fondo', '--fondo-2', '--tu-800', '--tu-900'].every(k =>
  luma(p[k]) <= .055 && ['#ffffff', p['--tinta-suave'], p['--tu-100'], p['--tu-600']].every(tinta => contraste(p[k], tinta) >= 4.5))
  && ['--tu-300', '--tu-500'].every(k => contraste(p[k], p['--tu-900']) >= 4.5)),
'fondos y superficies oscuros, texto claro y contraste mínimo 4.5:1 también en el botón principal');
t(paletas.every((p, i) => p?.['--tono-medio'] === [
  '235, 109, 117', '109, 231, 226', '214, 214, 214',
  '115, 157, 239', '114, 198, 152', '229, 153, 132'
][i]), 'el tono medio usa el acento de cada portada y de los tres temas fijos en formato RGB para CSS');
t(paletas.every(p => p && !['--ok', '--error', '--espera', '--rojo', '--amarillo'].some(k => k in p)), 'las paletas no reemplazan los colores de estado');

let imagenUsada, caja, lienzo;
const cargar = async src => { imagenUsada = src; return { naturalWidth: 1600, naturalHeight: 800 }; };
const crearLienzo = () => (lienzo = { getContext: () => ({
  drawImage(_imagen, ...args) { caja = args; },
  getImageData() { return { data: pixels(rojo) }; }
}) });
const portada = await paletaDePortada?.('public/img/portada.webp', { cargar, crearLienzo });
t(portada && imagenUsada === 'public/img/portada.webp' && lienzo.width === 48 && lienzo.height === 24
  && caja.join(',') === '0,0,48,24', 'lee la fuente original con un lienzo acotado a 48×48 y conserva su proporción');
const ilegible = await paletaDePortada?.('data:image/webp;base64,AAA', {
  cargar, crearLienzo: () => ({ getContext: () => ({ drawImage() {}, getImageData() { throw new Error('ilegible'); } }) })
});
t(ilegible === null && imagenUsada === 'data:image/webp;base64,AAA', 'muestra la imagen guardada y vuelve a Original si no se pueden leer los píxeles');
console.log(`\nRESULTADO: ${ok} correctas, ${fail} fallas`);
if (fail) process.exit(1);
