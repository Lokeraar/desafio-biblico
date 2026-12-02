import { calcularDestino, lienzoNavegador } from './imagen.js';

const LADO_MUESTRA = 48;
const TOPE_IMAGEN = 8000;
const mezclar = (rgb, destino, parte) => rgb.map(v => Math.round(v + (destino - v) * parte));
const hex = rgb => '#' + rgb.map(v => v.toString(16).padStart(2, '0')).join('');

/** Los tonos de marca cambian; los del resultado de una jugada no. */
function crearPaleta(base, acento = base) {
  const sombra = parte => hex(mezclar(base, 0, parte));
  const claro = parte => hex(mezclar(acento, 255, parte));
  return Object.freeze({
    '--fondo': sombra(.93),
    '--fondo-2': sombra(.86),
    '--tu-900': sombra(.89),
    '--tu-800': sombra(.80),
    '--tu-700': sombra(.65),
    '--tu-600': claro(.62),
    '--tu-500': claro(.59),
    '--tu-400': claro(.52),
    '--tu-300': claro(.70),
    '--tu-100': claro(.83),
    '--tinta-suave': claro(.77),
    '--raya': claro(.91),
    '--tono-suave': mezclar(acento, 255, .65).join(', '),
    '--tono-medio': mezclar(acento, 255, .35).join(', '),
    '--tono-saturado': acento.join(', ')
  });
}

export const MODOS_VISUALES = Object.freeze({
  original: { nombre: 'Original', muestra: ['#0b1a1d', '#2ec4d4'] },
  noche: { nombre: 'Azul noche', paleta: crearPaleta([40, 104, 230]) },
  bosque: { nombre: 'Bosque', paleta: crearPaleta([38, 167, 97]) },
  terracota: { nombre: 'Terracota', paleta: crearPaleta([215, 98, 66]) },
  portada: { nombre: 'Adaptar a la portada' }
});

export const esModoVisual = modo => typeof modo === 'string' && Object.hasOwn(MODOS_VISUALES, modo);
export const modoVisual = modo => esModoVisual(modo) ? modo : 'original';

function grupoDe(r, g, b, mayor, delta) {
  if (delta < 20) return 12;
  const matiz = mayor === r ? (g - b) / delta : mayor === g ? 2 + (b - r) / delta : 4 + (r - g) / delta;
  return (Math.round(matiz * 2) + 12) % 12;
}

/** Agrupa por matiz antes de promediar: colores opuestos no se anulan. */
export function paletaDePixeles(datos) {
  const grupos = Array.from({ length: 13 }, () => ({ rgb: [0, 0, 0], peso: 0 }));
  for (let i = 0; i + 3 < datos.length; i += 4) {
    const [r, g, b, alfa] = [datos[i], datos[i + 1], datos[i + 2], datos[i + 3]];
    if (alfa < 128) continue;
    const mayor = Math.max(r, g, b);
    const delta = mayor - Math.min(r, g, b);
    const grupo = grupos[grupoDe(r, g, b, mayor, delta)];
    const peso = alfa / 255;
    grupo.rgb[0] += r * peso;
    grupo.rgb[1] += g * peso;
    grupo.rgb[2] += b * peso;
    grupo.peso += peso;
  }
  const neutro = grupos.pop();
  const total = grupos.reduce((suma, g) => suma + g.peso, neutro.peso);
  if (!total) return null;
  grupos.sort((a, b) => b.peso - a.peso);
  const dominante = grupos[0].peso >= total * .02 ? grupos[0] : neutro;
  const segundo = grupos[1].peso >= dominante.peso * .35 && dominante !== neutro ? grupos[1] : dominante;
  const promedio = g => g.rgb.map(v => Math.round(v / g.peso));
  // El grupo mayoritario da el acento reconocible; otro grupo con suficiente
  // presencia puede colorear las superficies sin mezclar sus matices.
  return crearPaleta(promedio(segundo), promedio(dominante));
}

function cargarImagen(src) {
  return new Promise((resolver, rechazar) => {
    const img = new Image();
    const terminar = correcta => {
      clearTimeout(reloj);
      img.onload = img.onerror = null;
      if (correcta) resolver(img);
      else rechazar(new Error('portada_ilegible'));
    };
    const reloj = setTimeout(() => terminar(false), TOPE_IMAGEN);
    img.onload = () => terminar(true);
    img.onerror = () => terminar(false);
    img.src = src;
  });
}

/** Lee únicamente la fuente que ya muestra el menú, sin servicios externos. */
export async function paletaDePortada(src, { cargar = cargarImagen, crearLienzo = lienzoNavegador } = {}) {
  try {
    const imagen = await cargar(src);
    const { ancho, alto } = calcularDestino(imagen.naturalWidth, imagen.naturalHeight, LADO_MUESTRA);
    if (!ancho || !alto) return null;
    const lienzo = crearLienzo();
    lienzo.width = ancho;
    lienzo.height = alto;
    const ctx = lienzo.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(imagen, 0, 0, ancho, alto);
    return paletaDePixeles(ctx.getImageData(0, 0, ancho, alto).data);
  } catch {
    return null;
  }
}
