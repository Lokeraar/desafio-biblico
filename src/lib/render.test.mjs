/* Prueba del render de la ceremonia: puro texto, sin navegador. */
import { readFileSync } from 'node:fs';
import { ceremoniaHTML, filaClasificacion, subtitulo, totalPasos } from './render.js';

let ok = 0, fail = 0;
const t = (c, m) => { if (c) { ok++; console.log('  ok   ' + m); } else { fail++; console.log('  FALLA ' + m); } };

const tablaDe = n => Array.from({ length: n }, (_, i) => ({
  position: i + 1, id: 'p' + i, name: `Jugador ${i + 1}`,
  score: (n - i) * 10, totalMs: 1000 * (i + 1), correct: n - i
}));

console.log('=== 1. Fila suelta ===');
t(filaClasificacion({ position: 1, name: 'Ana', score: 30 }).includes('👑'), 'puesto 1 lleva corona');
t(filaClasificacion({ position: 4, name: 'Ana', score: 0 }).includes('>4<'), 'puesto 4 muestra número');
const f = filaClasificacion({ position: 2, name: '<script>x</script>', score: 5 });
t(f.includes('&lt;script&gt;'), 'escapa el nombre (sin XSS)');
t(f.includes('sr-solo'), 'el puesto es accesible para lectores de pantalla');

console.log('\n=== 2. Subtítulos ===');
t(subtitulo({ totalMs: 8100, correct: 3 }) === '8.1 s · 3 aciertos', 'tiempo y aciertos');
t(subtitulo({ totalMs: 1000, correct: 1 }) === '1.0 s · 1 acierto', 'singular');

console.log('\n=== 3. Pasos de la ceremonia ===');
t(totalPasos(tablaDe(2)) === 2, '2 jugadores → 2 pasos');
t(totalPasos(tablaDe(3)) === 3, '3 jugadores → 3 pasos');
t(totalPasos(tablaDe(8)) === 4, '8 jugadores → 4 pasos (el último muestra el resto)');
t(totalPasos([]) === 0, 'sin jugadores → 0 pasos');

console.log('\n=== 4. Revelado acumulativo ===');
const t8 = tablaDe(8);
const filas = html => (html.match(/class="fila-rev/g) || []).length;

t(filas(ceremoniaHTML(t8, 0)) === 0, 'paso 0: nada revelado');
t(filas(ceremoniaHTML(t8, 1)) === 1, 'paso 1: aparece el 3.º');
t(filas(ceremoniaHTML(t8, 2)) === 2, 'paso 2: aparece el 2.º');
t(filas(ceremoniaHTML(t8, 3)) === 3, 'paso 3: aparece el 1.º');
t(filas(ceremoniaHTML(t8, 4)) === 8, 'paso 4: aparecen TODAS las posiciones');

console.log('\n=== 5. Se revela 3.º→2.º→1.º pero se coloca en orden de ranking ===');
const p1 = ceremoniaHTML(t8, 1);
t(p1.includes('Jugador 3') && !p1.includes('Jugador 1') && !p1.includes('Jugador 2'),
  'paso 1 muestra solo al 3.º');

// El nombre del ganador también aparece en el mensaje de felicitación,
// que va ARRIBA. Se comprueba el orden solo dentro de la lista.
const p3 = ceremoniaHTML(t8, 3);
const lista = p3.slice(p3.indexOf('<ul class="lista-ceremonia"'));
const pos3 = lista.indexOf('Jugador 3');
const pos2 = lista.indexOf('Jugador 2');
const pos1 = lista.indexOf('Jugador 1');

// El ganador va PRIMERO en la tabla, aunque se revele último.
t(pos1 >= 0 && pos1 < pos2 && pos2 < pos3,
  'colocado por ranking: 1.º arriba, luego 2.º y 3.º');
t(pos1 < pos2, 'el ganador no queda debajo de los demás');

console.log('\n=== 5b. Con todo revelado, el orden es 1.º, 2.º, 3.º, 4.º… ===');
{
  const todos = ceremoniaHTML(t8, 4);
  const listaTodo = todos.slice(todos.indexOf('<ul class="lista-ceremonia"'));
  const idx = n => listaTodo.indexOf('Jugador ' + n);
  const ordenados = [1,2,3,4,5,6,7,8].every((n, i, arr) => i === 0 || idx(arr[i-1]) < idx(n));
  t(ordenados, 'de la 1.ª a la 8.ª posición, en orden descendente de puesto');
}

console.log('\n=== 6. Confeti y felicitación ===');
t(!ceremoniaHTML(t8, 2).includes('confeti'), 'sin confeti antes del primero');
t(ceremoniaHTML(t8, 3).includes('confeti'), 'confeti al aparecer el primero');
t(ceremoniaHTML(t8, 3).includes('Felicitaciones'), 'mensaje de felicitación al primero');
t(ceremoniaHTML(t8, 3).includes('Jugador 1'), 'el nombre del primero aparece');

console.log('\n=== 7. Título e imágenes ===');
const c = ceremoniaHTML(t8, 3);
t(c.includes('titulo-tabla.webp'), 'el título es una imagen WebP');
t(c.includes('alt="Tabla de clasificación"'), 'el título tiene texto alternativo');
t(!/\.svg/i.test(c), 'no queda ningún SVG como archivo externo');
t(c.includes('pantalla-ceremonia'), 'ocupa la pantalla');
t(c.includes('marco-oro'), 'lleva el marco dorado');

console.log('\n=== 8. Pie con botones ===');
const conPie = ceremoniaHTML(t8, 3, { footer: '<button>Jugar de nuevo</button>' });
t(conPie.includes('ceremonia-footer'), 'el pie existe');
t(conPie.includes('Jugar de nuevo'), 'el pie lleva sus botones');
t(!ceremoniaHTML(t8, 3).includes('ceremonia-footer'), 'sin pie si no se pasa');

console.log('\n=== 9. Tabla vacía ===');
const vacia = ceremoniaHTML([], 0, { vacio: 'Nadie jugó' });
t(vacia.includes('Nadie jugó'), 'muestra el mensaje');
t(!vacia.includes('fila-rev'), 'no hay filas');

console.log('\n=== 10. Resalta al jugador propio ===');
const conmigo = ceremoniaHTML(t8, 4, { miId: 'p2' });
t(conmigo.includes('fila-rev yo'), 'la fila propia se resalta');


/* ------------------------------------------------------------------ */
console.log('\n=== 19. UN solo jugador: aparece en el primer toque ===');
// Antes exigía «paso >= 3» y con un solo jugador el nombre no salía NUNCA:
// el presentador tocaba y la tabla seguía vacía, como si se hubieran
// perdido los puntos.
const t1 = tablaDe(1);
t(totalPasos(t1) === 1, '1 jugador → 1 paso');
const u1 = ceremoniaHTML(t1, 1);
t(u1.includes('Jugador 1'), 'el único clasificado YA aparece en el primer toque');
t(u1.includes('Felicitaciones'), 'y se le felicita de una vez');

console.log('\n=== 20. DOS jugadores: 2.º y luego 1.º ===');
const t2 = tablaDe(2);
t(totalPasos(t2) === 2, '2 jugadores → 2 pasos');
const d1 = ceremoniaHTML(t2, 1);
t(d1.includes('Jugador 2'), 'paso 1: aparece el 2.º');
t(!d1.includes('Jugador 1'), 'paso 1: el 1.º todavía no');
const d2 = ceremoniaHTML(t2, 2);
t(d2.includes('Jugador 1') && d2.includes('Jugador 2'), 'paso 2: aparecen los dos');
t(d2.includes('Felicitaciones'), 'paso 2: se felicita al ganador');
t(!d1.includes('Felicitaciones'), 'paso 1: todavía no hay felicitación');

/* ------------------------------------------------------------------ */
console.log('\n=== La fila resaltada es la que se acaba de destapar ===');
/*
 * Cómo se ve la ceremonia, según lo que hace el presentador:
 *
 *   toque 1 → aparece el 3.º, resaltado
 *   toque 2 → aparece el 2.º, resaltado; el 3.º deja de estarlo
 *   toque 3 → aparece el 1.º, resaltado
 *   toque 4 → aparecen los demás
 *
 * Las filas se ordenan por puesto (el 1.º arriba), así que el que se acaba
 * de destapar SIEMPRE queda primero de la lista: es el de menor puesto de
 * los visibles. Esa es la propiedad que hay que poder comprobar sin mirar
 * una captura.
 *
 * Defecto real: el CSS resaltaba `.fila-rev.del-podio:nth-child(3)` con el
 * comentario «el primero se revela al final». nth-child(3) es la TERCERA
 * fila del documento, no el primero de la tabla. Con tres jugadores el
 * brillo caía en el bronce, y con dos ni aparecía.
 */
const posicionesVisibles = (html) =>
  [...html.matchAll(/class="fila-rev[^"]*"\s*\n?\s*style="--i:(\d+)"/g)].map(m => Number(m[1]));

for (const n of [2, 3, 5, 8]) {
  const tabla = tablaDe(n);
  const total = totalPasos(tabla);
  let okTodos = true;
  let detalle = '';
  for (let paso = 1; paso <= total; paso++) {
    const ps = posicionesVisibles(ceremoniaHTML(tabla, paso));
    if (!ps.length) { okTodos = false; detalle = `paso ${paso}: lista vacía`; break; }
    const menorVisible = Math.min(...ps);
    if (ps[0] !== menorVisible) {
      okTodos = false;
      detalle = `paso ${paso}: arriba hay un puesto mayor que ${menorVisible}`;
      break;
    }
  }
  t(okTodos, `${n} jugadores: en cada paso, arriba está el recién destapado${detalle ? ' — ' + detalle : ''}`);
}

// Y el CSS tiene que resaltar ESA fila, la primera.
const cssCeremonia = readFileSync(new URL('../../styles.css', import.meta.url), 'utf8');
const reglaResalte = (() => {
  const i = cssCeremonia.indexOf('.fila-rev.del-podio:nth-child(');
  if (i < 0) return '';
  const abre = cssCeremonia.indexOf('{', i);
  return cssCeremonia.slice(i, cssCeremonia.indexOf('}', abre));
})();
t(reglaResalte.length > 0, 'existe una regla que resalta una fila concreta');
t(/:nth-child\(1\)/.test(reglaResalte),
  'resalta la PRIMERA fila: es la del recién destapado');
t(!/:nth-child\(3\)/.test(reglaResalte),
  'NO resalta la tercera, que con tres jugadores es el bronce');
t(/var\(--amarillo\)/.test(reglaResalte), 'y lo hace con el dorado del podio');

/* ------------------------------------------------------------------ */
console.log('\n=== La ceremonia acostada deja entrar cuatro puestos ===');

/* El bloque acostado se EXTRAE y se mira DENTRO. Sin anclar, un
   `.fila-clasif .puesto { height: ... }` de otra parte del archivo daria
   verde sin que estas reglas existan: el patron se desliza al primer
   parecido que encuentra. */
const bloquesAcostado = [...cssCeremonia.matchAll(
  /@media \(min-aspect-ratio: 1\/1\) \{([\s\S]*?)\n\}/g)].map(m => m[1]);
const acostadoCeremonia = bloquesAcostado.find(b => b.includes('.fila-clasif')) ?? '';

t(acostadoCeremonia !== '',
  'hay un bloque acostado que toca la tabla de clasificacion');

const sinComentarios = acostadoCeremonia.replace(/\/\*[\s\S]*?\*\//g, ' ');
/* Se recorta el AIRE, no la letra. Si alguien "arregla" el alto encogiendo el
   font-size, esto falla: la letra es lo unico que no se toca. */
t(!/font-size/.test(sinComentarios),
  'recorta relleno e interlineado, NO la letra: no toca font-size');
t(/\.fila-clasif \{[^}]*padding:\s*\.1em/.test(sinComentarios),
  'la fila suelta su relleno vertical');
t(/\.fila-clasif \.puesto \{[^}]*height:\s*auto/.test(sinComentarios),
  'el puesto suelta el alto fijo: con el, la medalla se recortaba por abajo');
/* El defecto exacto que se midio: tocar una fila revelaba la tabla en vez de
   desplazarla. `pan-y` en la LISTA y en las FILAS. */
t(/\.lista-ceremonia,[\s\S]*?\.fila-clasif \{[^}]*touch-action:\s*pan-y/.test(sinComentarios),
  'el scroll arranca aunque el toque empiece en una fila');
t(!/touch-action:\s*none/.test(sinComentarios),
  'y no con none: eso mataria el scroll ademas de arreglarlo');

console.log('\n===============================');
console.log(` ${ok} correctas, ${fail} fallas`);
console.log('===============================');
process.exit(fail ? 1 : 0);
