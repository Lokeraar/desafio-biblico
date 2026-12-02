/* =====================================================================
   El panel del presentador: sin llave al entrar, y el Hero con
   «Nombre del juego» + el select, con text-fitting 1+1
   ---------------------------------------------------------------------
   REGLAS DEL PROYECTO (corregidas el 2026-11-30 por Christian):
     1. La clave maestra se pide al CREAR LA SALA, no al entrar al panel.
        «Soy presentador» abre el panel sin preguntar nada.
     2. En el Hero del panel, arriba a la derecha, va «Nombre del juego» y
        debajo el nombre del juego, como SELECT: para poder cambiar de juego
        sin volver al menú.
     3. Las DOS filas de ESE apartado (rótulo y select) tienen text-fitting
        de 1 renglón + 1 de gracia, en las DOS pantallas del presentador
        (la de crear la sala y la del juego en curso).

   LO QUE ESTA PRUEBA COMPRUEBA Y POR QUE
   --------------------------------------
   · Que `host` NO está en la lista de vistas con clave, y que la pantalla
     de configuración SÍ lo está.
   · Que el rol del rótulo y el del select existen, con 1 renglón.
   · Que el select NO es descartado por `esCajaDeTexto`: si `OPTION` no
     esta en la lista de elementos en linea, el ajustador tira el select y
     el rol es CODIGO MUERTO. Eso fue un defecto real.
   · Que en vertical el bloque del Hero SE QUEDA en la fila del botón de
     volver y encoge la letra, en vez de bajar a un renglón propio: bajando
     quedaba solo, pegado a la derecha, y se leía como algo descolocado.
     Para eso el bloque tiene que poder encogerse (`flex: 1 1 auto` y
     `min-width: 0`): con ancho fijo el ajustador no ve nada que ajustar.
   · Que las DOS pantallas del presentador usan el mismo bloque.

   Cada comprobación tiene un defecto que la hace fallar: se comprobó
   inyectando cada uno (ver el final del archivo).
   ===================================================================== */

import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { VISTAS_CON_CLAVE, requiereClave, puedeEntrar, resolverPuerta } from './acceso.js';
import { ROLES, esCajaDeTexto } from './ajuste.js';

let ok = 0, fail = 0;
const t = (c, m) => { if (c) { ok++; console.log('  ok   ' + m); } else { fail++; console.log('  FALLA ' + m); } };

const aqui = dirname(fileURLToPath(import.meta.url));
const raiz = join(aqui, '..', '..');
const app = readFileSync(join(raiz, 'src', 'app.js'), 'utf8');
const css = readFileSync(join(raiz, 'styles.css'), 'utf8');

console.log('=== Presentador: sin llave al entrar, Hero con nombre del juego ===');

/* --- 1. LA LLAVE SE PIDE AL CREAR LA SALA, NO AL ENTRAR ---------------- */
t(!VISTAS_CON_CLAVE.includes('host'),
  'el panel del presentador NO esta en la lista de vistas con clave');
t(!requiereClave('host'), 'entrar al panel no pide llave');
t(puedeEntrar('host', null), 'sin llave en la sesion, el panel se abre');
t(puedeEntrar('host', ''), 'tampoco con la llave vacia');
t(requiereClave('config'), 'configuraciones SI pide la llave');
t(!puedeEntrar('config', null), 'y sin llave no se entra a configuraciones');
t(resolverPuerta({ vista: 'host', adminClave: null, claveConfigurada: true, modal: null, hayNube: true }).permite === true,
  'el guardia de render deja pasar al panel');

/* Y la llave se pide en EL BOTON DE CREAR SALA. */
t(/case 'crear-sala'/.test(app), 'existe el caso crear-sala');
t(/AL_CREAR\.PEDIR_CLAVE/.test(app), 'que decide pedir la llave');
t(/para: 'crear-sala'/.test(app), 'y abre el modal con esa intencion');

/* --- 2. EL HERO: «NOMBRE DEL JUEGO» + SELECT -------------------------- */
t(/function\s+selectorJuegoHostHTML\s*\(/.test(app), 'existe la funcion del bloque del Hero');
t(/<span class="rotulo">Nombre del juego<\/span>/.test(app),
  'la primera fila dice «Nombre del juego»');
t(/<select class="juego-host-select"[^>]*data-accion="cambiar-juego-host"/.test(app),
  'la segunda fila es un select que cambia el juego');
t(/case 'cambiar-juego-host'/.test(app), 'y la accion esta cableada');
t(/<span class="fila-host-select">/.test(app),
  'el select va en un envoltorio que dibuja la flecha');

/* --- 2.b TIENE QUE PARECER UN CONTROL -------------------------------- */
/* Medido en Brave: el select salia sin borde y sin flecha, pegado al borde
   IZQUIERDO mientras su rotulo estaba a la derecha, y apoyado sobre el
   titulo «Panel del presentador». Parecia texto muerto. */
t(/\.select-juego-host \.fila-host-select::after\s*\{[^}]*content:\s*'\\25BC'/.test(css),
  'la flecha del desplegable se dibuja: sin ella no se ve que se puede tocar');
t(/\.select-juego-host \.juego-host-select\s*\{[^}]*width:\s*auto/.test(css),
  'el select se encoge a su texto y queda a la derecha, bajo su rotulo');
t(/\.select-juego-host \.juego-host-select\s*\{[^}]*border-bottom:/.test(css),
  'y lleva una linea que lo separa del fondo: se lee como campo');
t(/\.fila-entre:has\(> \.select-juego-host\)\s*\{[^}]*margin-bottom:\s*\.5rem/.test(css),
  'la cabecera deja aire hasta el titulo: medido, eran 6 px');

/* Las TRES pantallas del presentador lo usan:
   1. la de crear la sala (la que se abre al pulsar «Soy presentador»),
   2. la del juego de seleccion simple,
   3. la del juego de completar el versiculo.
   La primera faltaba: al entrar al panel no se veia el nombre del juego. */
const usos = app.match(/\$\{selectorJuegoHostHTML\(\)\}/g) ?? [];
t(usos.length === 3,
  `las tres pantallas del presentador usan el bloque del Hero; hay ${usos.length}`);

/* --- 3. TEXT-FITTING 1+1 EN LAS DOS FILAS ----------------------------- */
const rolHero = ROLES.find(r => /^\.select-juego-host \.rotulo, \.select-juego-host \.juego-host-select$/.test(r.sel));
t(!!rolHero, 'el Hero del panel tiene UN rol de ajuste');
t(rolHero && rolHero.renglones === 1, 'y va en 1 renglon + 1 de gracia');
/* UN SOLO GRUPO, no dos roles. Con dos, el ajuste los medía por separado: el
   rotulo se quedaba en 16 pt y el nombre del juego bajaba a 11 pt para caber,
   y la etiqueta mandaba sobre su propio valor. Medido en 390x844. */
t(!!rolHero && /\.rotulo/.test(rolHero.sel) && /juego-host-select/.test(rolHero.sel),
  'rotulo y select comparten grupo: se ajustan al mismo tamano');
t(ROLES.filter(r => /select-juego-host/.test(r.sel)).length === 1,
  'y no queda un segundo rol suelto con el mismo bloque');

/* --- 4. EL SELECT NO ES DESCARTADO POR EL AJUSTADOR ------------------- */
/* `esCajaDeTexto` deja fuera los contenedores. Un <select> tiene un
   <option> como hijo, y si OPTION no esta en la lista de elementos en
   linea, el select se descarta y el rol de arriba NO HACE NADA. */
const selectFalso = { children: [{ tagName: 'OPTION' }] };
t(esCajaDeTexto(selectFalso),
  'un select cuenta como caja de texto: el ajuste no lo descarta');

/* --- 5. EN VERTICAL EL BLOQUE SE QUEDA EN LA FILA Y ENCOGE ------------- */
/* Medido en 390x844 con la app real: «← Volver» 134 px + el bloque 250 px =
   384 px en 358 disponibles. Encogiendo la letra de 16 a 13 pt entra en la
   MISMA fila, con holgura sobre el suelo de 8 pt del proyecto.

   Lo que se veía mal era el sitio, no el tamaño: bajando a su propio renglón
   el bloque quedaba solo, pegado a la derecha, con una banda vacía al lado de
   «← Volver», y se leía como un elemento descolocado. */
t(/\.fila-entre:has\(> \.select-juego-host\)/.test(css),
  'la cabecera reconoce el bloque del select');
const vertical = css.slice(css.indexOf('@media (max-aspect-ratio: 1/1)'));
const reglaHero = vertical.match(/\.fila-entre:has\(> \.select-juego-host\) > \.select-juego-host\s*\{([^}]*)\}/);
t(!!reglaHero, 'en vertical el bloque del select tiene su propia regla');
const cuerpoHero = reglaHero ? reglaHero[1] : '';
t(!/flex:\s*0 0 100%/.test(cuerpoHero),
  'en vertical el bloque NO baja a un renglon propio: se queda en la cabecera');
t(/flex:\s*1 1 auto/.test(cuerpoHero),
  'y se deja encoger: es lo que permite al ajuste bajar la letra');
t(/min-width:\s*0/.test(cuerpoHero),
  'con min-width 0: sin eso la caja nunca baja de su ancho de contenido');
t(/\.fila-entre:has\(> \.select-juego-host\)\s*\{[^}]*flex-wrap:\s*nowrap/.test(vertical),
  'la fila no parte en vertical: el bloque no se va a un renglon aparte');
t(/\.select-juego-host \.rotulo\s*\{[^}]*white-space:\s*nowrap/.test(css),
  'el rotulo no parte en dos: sin nowrap el ajuste mira el alto y no ve el ancho');
t(/\.select-juego-host \.juego-host-select\s*\{[^}]*max-width:\s*100%/.test(css),
  'el select nunca es mas ancho que su caja');

/* --- 6. EL «?» Y SU BURBUJA ------------------------------------------- */
/* Pedido por Christian el 2026-12-01: el signo va a la DERECHA del subtítulo,
   en su misma fila, y el globo sale como burbuja ENCIMA del signo, no en otro
   sitio. Medido antes en 390x844: «Preguntas en esta partida» pide 370 px en
   358, y el «?» caía al renglón siguiente, solo, como un botón perdido. */
t(/label:has\(> \.ayuda\)\s*\{[^}]*display:\s*flex/.test(css),
  'la etiqueta del subtítulo pone el «?» en su misma fila');
t(/label:has\(> \.ayuda\)\s*\{[^}]*align-items:\s*center/.test(css),
  'y lo alinea con el texto, no en una fila aparte');
t(/label:has\(> \.ayuda\) > \.rotulo-campo\s*\{[^}]*min-width:\s*0/.test(css),
  'el subtítulo se deja encoger: sin eso el «?» vuelve al renglón de abajo');

const globo = css.slice(css.indexOf('.ayuda[data-tip]:hover::after'));
const reglaGlobo = globo.slice(0, globo.indexOf('}'));
t(/bottom:\s*calc\(100% \+ \.35rem\)/.test(reglaGlobo),
  'el globo se apoya ENCIMA del signo');
t(/right:\s*0/.test(reglaGlobo),
  'y crece hacia la izquierda: el signo vive al final de su subtítulo');
/* Se comprueba en positivo y no buscando `left: 50%`: ese texto aparece en el
   comentario que explica el cambio, y una prueba que busca palabras las
   encuentra en el comentario. Ya pasó en este proyecto. */
t(/left:\s*auto/.test(reglaGlobo) && /transform:\s*none/.test(reglaGlobo),
  'no va centrado: centrado se salía por el borde derecho de la pantalla');
t(!/position:\s*fixed/.test(reglaGlobo),
  'el globo no se va al pie de la pantalla: es una burbuja de su signo');
t(/max-width:\s*min\(260px, calc\(100vw - 2rem\)\)/.test(reglaGlobo),
  'el globo nunca es más ancho que la pantalla');

/* Ejecuta la app real por sus eventos. No hay red ni almacenamiento real. */
let pintadas = 0;
const pantalla = {
  html: '',
  get innerHTML() { return this.html; },
  set innerHTML(html) { pintadas++; this.html = html; }
};
const eventos = {};
const escuchar = (tipo, fn) => { (eventos[tipo] ??= []).push(fn); };
const emitir = async (tipo, ev = {}) => {
  await Promise.all((eventos[tipo] ?? []).map(fn => fn(ev)));
};
const guardada = JSON.stringify({ roomId: 'sala', hostToken: 'token', code: 'B73WS' });
const almacen = new Map([['desafio-biblico-host', guardada]]);
const claveHost = 'desafio-biblico-host';
const llamadas = { comprobar: 0, reabrir: 0, crear: 0, cerrar: 0, reanudar: 0 };
let validar;
let falloRecuperacion = null;
let leerEstadoClave = async () => ({ estado: { configurada: true } });
let leerTemas = async () => ({ temas: [{ id: 'tema', name: 'Tema', questions: 20 }] });
let leerPreguntas, responderCambio, mostrarCeremonia;
const cierresConfig = [];
let marcaServidor = {};
let leerMarca = async () => ({ marca: marcaServidor });
let lecturasMarca = 0;
let lecturasLigeras = 0;
let leerTema = async () => ({ error: 'Could not find the function public.branding_get_tema_visual without parameters in the schema cache' });
const conexiones = { host: 0, cliente: 0, tv: 0, cerrar: 0 };
let estadoHost, estadoJugador, estadoTV;
const escriturasVisuales = [];
const escriturasPortada = [];
let selectorPortada;
const estilosRaiz = new Map();
const reglasCSS = css.replace(/\/\*[\s\S]*?\*\//g, '');
const tonoConsumido = (selector, propiedad) => {
  const inicio = reglasCSS.indexOf(selector + ' {');
  if (inicio < 0) return;
  const regla = reglasCSS.slice(inicio, reglasCSS.indexOf('}', inicio));
  const prefijo = propiedad === 'box-shadow' ? '0 0 0 3px ' : '';
  const tono = regla.match(new RegExp(`\\n\\s*${propiedad}: ${prefijo}rgba\\(var\\(--tono-medio, ([^)]+)\\), ([^)]+)\\);`));
  return tono && `rgba(${estilosRaiz.get('--tono-medio') ?? tono[1]}, ${tono[2]})`;
};
const tintes = rgb => tonoConsumido('.juego-card .icono', 'background') === `rgba(${rgb}, .16)`
  && tonoConsumido('input:focus, textarea:focus, select:focus', 'box-shadow') === `rgba(${rgb}, .22)`;
let temaRaiz;
let responderTema;
const muestrasPortada = [];
let recargas = 0;
const historial = [];
let indiceHistorial;
const moverHistorial = async (key, cancelable = true) => {
  const indice = historial.findIndex(e => e.key === key);
  if (indice < 0) return;
  const destino = historial[indice];
  let cancelada = false;
  await emitir('navigate', {
    navigationType: 'traverse', cancelable,
    destination: { key, sameDocument: true, url: location.origin + '/' + destino.hash },
    preventDefault() { if (cancelable) cancelada = true; }
  });
  if (cancelada) return;
  const oldURL = location.origin + '/' + location.hash;
  indiceHistorial = indice;
  location.hash = destino.hash;
  await emitir('popstate');
  if (oldURL !== location.origin + '/' + location.hash) {
    await emitir('hashchange', { oldURL, newURL: location.origin + '/' + location.hash });
  }
};
const campos = { nombre: { value: 'Jugadora' }, codigo: { value: 'B73WS' } };
const estado = { status: 'lobby', players: [], gameSlug: 'seleccion-simple', code: 'B73WS' };
Object.assign(globalThis, {
  window: { addEventListener: escuchar }, addEventListener: escuchar,
  removeEventListener: (tipo, fn) => { eventos[tipo] = (eventos[tipo] ?? []).filter(f => f !== fn); },
  navigation: { addEventListener: escuchar, traverseTo: clave => ({ finished: moverHistorial(clave) }) },
  history: { back: () => moverHistorial(historial[indiceHistorial - 1]?.key) },
  document: {
    hidden: false,
    documentElement: {
      dataset: new Proxy({}, { set(obj, k, v) { if (k === 'temaVisual') temaRaiz = v; obj[k] = v; return true; } }),
      style: { setProperty: (k, v) => estilosRaiz.set(k, v), removeProperty: k => estilosRaiz.delete(k) }
    },
    getElementById: id => campos[id] ?? pantalla, querySelector: () => null,
    createElement: etiqueta => etiqueta === 'canvas' ? { getContext() {
      let imagen;
      return {
        drawImage(i) { imagen = i; },
        getImageData() { return { data: Uint8ClampedArray.from(imagen.pixel) }; }
      };
    } } : etiqueta === 'input' ? (selectorPortada = {
      style: {}, addEventListener(tipo, fn) { this[tipo] = fn; }, click() {}, remove() {}
    }) : ({ style: {}, addEventListener() {}, click() {} }),
    addEventListener: escuchar, body: { classList: { toggle() {} }, appendChild() {} }
  },
  location: { hash: '#/host', origin: 'https://ejemplo.invalid', pathname: '/', reload: () => { recargas++; } },
  localStorage: {
    getItem: k => almacen.get(k) ?? null, setItem: (k, v) => almacen.set(k, v),
    removeItem: k => almacen.delete(k)
  },
  Image: class {
    set src(valor) { this.fuente = valor; muestrasPortada.push(this); }
    resolver(pixel) {
      this.naturalWidth = this.naturalHeight = 1;
      this.pixel = pixel;
      this.onload();
    }
  },
  confirm: () => true,
  prompt: () => 'Nuevo nombre',
  FormData: class {
    constructor(form) { this.form = form; }
    get(campo) { return this.form.campos?.[campo] ?? '4321'; }
  },
  respaldoPrueba: {
    admin: {
      estadoClave: () => leerEstadoClave(),
      temas: () => leerTemas(),
      preguntas: () => leerPreguntas(),
      crearTema: () => new Promise(r => { responderCambio = r; }),
      renombrarTema: () => new Promise(r => { responderCambio = r; }),
      borrarTema: () => new Promise(r => { responderCambio = r; }),
      marca: () => { lecturasMarca++; return leerMarca(); },
      leerTemaVisual: () => { lecturasLigeras++; return leerTema(); },
      cambiarPortada: async (clave, data) => {
        escriturasPortada.push([clave, data]);
        return { marca: { ok: true, bytes: 4 } };
      },
      cambiarTemaVisual: (clave, modo) => {
        escriturasVisuales.push([clave, modo]);
        return new Promise(r => { responderTema = r; });
      },
      salasAbiertas: async () => ({ salas: [{ code: 'B73WS', jugadores: 1 }] }),
      cerrarSalaPorCodigo: async (clave, codigo) => { cierresConfig.push([clave, codigo]); return {}; },
      cerrarTodasLasSalas: async clave => { cierresConfig.push([clave]); return { resultado: { cerradas: 1 } }; },
      comprobarClave: () => { llamadas.comprobar++; return new Promise(r => { validar = r; }); }
    },
    crearClienteNube: ({ onEstado }) => {
      conexiones.cliente++;
      estadoJugador = onEstado;
      mostrarCeremonia = () => onEstado({ ...estado, status: 'ceremony' });
      return {
        nube: true, cerrar() { conexiones.cerrar++; },
        unirse: async () => ({ player_id: 'p', code: 'B73WS', player_token: 'tp', room_id: 'otra-sala' })
      };
    },
    resolverSala: async () => ({ roomId: 'sala' }),
    mirarSala: (id, { onEstado }) => {
      conexiones.tv++;
      estadoTV = onEstado;
      return { primero: Promise.resolve(), ultimoError: () => null, parar: () => { conexiones.cerrar++; } };
    },
    crearHostNube: ({ onEstado }) => {
      conexiones.host++;
      estadoHost = onEstado;
      return {
      nube: true, code: () => 'B73WS', roomId: () => 'sala', destruir() { conexiones.cerrar++; },
      reabrir: async () => {
        llamadas.reabrir++;
        if (falloRecuperacion) return { error: falloRecuperacion };
        onEstado(estado);
        return { error: null };
      },
      crear: async () => {
        llamadas.crear++;
        onEstado(estado);
        return { roomId: 'nueva', hostToken: 'token-nuevo', code: 'B73WS' };
      },
      reanudar: async () => { llamadas.reanudar++; },
      cerrarSala: async () => { llamadas.cerrar++; }
      };
    }
  }
});
const dobles = registerHooks({ resolve(specifier, context, next) {
  if (specifier === './config.js') return {
    url: 'data:text/javascript,export const hayNube = true;', shortCircuit: true
  };
  if (specifier === './lib/cloud.js') return {
    url: 'data:text/javascript,export const {admin,crearHostNube,crearClienteNube,resolverSala,mirarSala}=globalThis.respaldoPrueba;'
      + 'export const rpc=null;', shortCircuit: true
  };
  return next(specifier, context);
} });
const relojReal = globalThis.setTimeout;
const cancelarRelojReal = globalThis.clearTimeout;
const relojes = new Map();
let idReloj = 0;
globalThis.setTimeout = (fn, ms) => { relojes.set(++idReloj, { fn, ms }); return idReloj; };
globalThis.clearTimeout = id => { relojes.delete(id); };
try {
  await import('../app.js');
  const hash = async ruta => { location.hash = '#/' + ruta; await emitir('hashchange'); };
  const clic = async (accion, dataset = {}) => {
    const el = { dataset: { accion, ...dataset } };
    await emitir('click', { target: { closest: sel => sel === '[data-accion]' ? el : null } });
  };
  const modal = () => pantalla.innerHTML.match(/data-clave-para="([^"]+)"/)?.[1];
  const enviar = (form = 'clave', campos = {}) => emitir('submit', {
    preventDefault() {}, target: { closest: () => ({ dataset: { form, clavePara: modal() }, campos }) }
  });
  const resolver = async (error, clave = '4321') => {
    const pendiente = enviar('clave', { clave });
    validar({ error });
    await pendiente;
  };
  const salaIntacta = () => almacen.get(claveHost) === guardada && llamadas.cerrar === 0;
  t(lecturasMarca === 1 && (temaRaiz ?? 'original') === 'original',
    'la entrada directa al presentador lee la marca; el backend anterior conserva Original');
  t(modal() === 'acceso' && llamadas.reabrir === 0 && !pantalla.innerHTML.includes('B73WS'),
    'recargar #/host no inicia la recuperación ni muestra los controles sin validar');
  const cancelada = modal() === 'acceso' ? enviar() : null;
  await clic('cerrar-admin');
  await emitir('hashchange');
  if (cancelada) { validar({ error: null }); await cancelada; }
  t(!modal() && llamadas.reabrir === 0 && salaIntacta(),
    'cancelar mientras se valida no cierra, olvida ni recupera la sala al llegar la respuesta');
  await hash('host');
  if (modal() === 'acceso') await resolver('clave_incorrecta');
  t(modal() === 'acceso' && pantalla.innerHTML.includes('La clave no es correcta.')
    && llamadas.reabrir === 0 && salaIntacta(), 'volver por hash pide clave y un fallo preserva la sala');
  if (modal() === 'acceso') {
    const pendiente = enviar();
    await hash('tv');
    await hash('host');
    validar({ error: null });
    await pendiente;
  }
  t(modal() === 'acceso' && llamadas.reabrir === 0 && salaIntacta(),
    'la respuesta de una visita abandonada no valida ni restaura otra visita');
  if (modal() === 'acceso') {
    falloRecuperacion = 'No se pudo conectar. Revisa tu conexión a internet.';
    await resolver(null);
    falloRecuperacion = null;
    const reintento = [...relojes].find(([, r]) => r.ms === 2000);
    if (reintento) { relojes.delete(reintento[0]); reintento[1].fn(); }
    await emitir('hashchange');
  }
  t(!modal() && llamadas.comprobar === 4 && llamadas.reabrir === 2 && salaIntacta()
    && pantalla.innerHTML.includes('B73WS'), 'un fallo de red reintenta con el mismo permiso y recupera la sala');
  await emitir('orientationchange');
  await clic('reanudar');
  t(!modal() && llamadas.comprobar === 4 && llamadas.reabrir === 2 && llamadas.reanudar === 1
    && pantalla.innerHTML.includes('B73WS'),
    'repintar o reanudar la ronda activa no abre otra recuperación ni pide clave');
  await hash('config');
  t(modal() === 'acceso', 'la autorización del presentador no abre Config');
  if (modal() === 'acceso') await resolver(null);
  await emitir('hashchange');
  t(!modal(), 'repintar Config durante la visita no vuelve a pedir clave');
  await hash('host?entrada=directa');
  t(modal() === 'acceso' && salaIntacta(), 'volver al presentador desde Config vuelve a pedir la clave');
  await resolver(null);
  t(!modal() && llamadas.reabrir === 3 && salaIntacta() && pantalla.innerHTML.includes('B73WS'),
    'validar una URL de presentador con consulta conserva esa visita');
  await hash('menu');
  await hash('config');
  t(modal() === 'acceso', 'una nueva visita a Config no reutiliza la clave anterior');
  if (modal() === 'acceso') await resolver(null);
  await hash('menu');
  await clic('cambiar-portada');
  t(modal() === 'portada', 'la autorización de Config no permite cambiar la portada');
  await clic('cerrar-admin');
  almacen.delete(claveHost);
  await hash('host');
  t(!modal() && pantalla.innerHTML.includes('data-accion="crear-sala"'), 'el host sin sala conserva el formulario abierto');
  await clic('crear-sala');
  t(modal() === 'crear-sala' && llamadas.crear === 0, 'crear una sala nueva pide su propia clave');
  if (modal() === 'crear-sala') await resolver(null);
  t(llamadas.crear === 1 && !modal(), 'la creación se ejecuta una vez tras validar esa acción');

  await hash('config');
  if (modal() === 'acceso') await resolver(null);
  for (const [abrir, confirmar, destino] of [
    ['cerrar-sala-codigo', 'confirmar-cerrar-sala-config', ['B73WS']],
    ['cerrar-todas-salas', 'confirmar-cerrar-todas-salas', []]
  ]) {
    const antes = cierresConfig.length;
    t(pantalla.innerHTML.includes(`data-accion="${abrir}"`), `${abrir}: la lista ofrece la acción`);
    await clic(abrir, { codigo: 'B73WS' });
    const pideClave = modal() === 'cerrar-salas' && pantalla.innerHTML.includes('type="password"');
    t(pideClave && cierresConfig.length === antes, `${abrir}: la confirmación pide otra clave`);
    if (pideClave) {
      const pendiente = enviar();
      await clic('cerrar-admin');
      validar({ error: null });
      await pendiente;
    } else await clic('cancelar-confirmar');
    t(!modal() && cierresConfig.length === antes, `${abrir}: cancelar no manda el cierre`);

    await clic(abrir, { codigo: 'B73WS' });
    const comprobaciones = llamadas.comprobar;
    const salaAntes = almacen.get(claveHost);
    const pendienteEscape = enviar();
    const inicioValidacion = llamadas.comprobar === comprobaciones + 1;
    const configAbierta = () => location.hash === '#/config' && !modal()
      && pantalla.innerHTML.includes('<h1>⚙️ Configuraciones</h1>')
      && pantalla.innerHTML.includes(`data-accion="${abrir}"`);
    await emitir('keydown', { key: 'Escape' });
    t(inicioValidacion && configAbierta() && cierresConfig.length === antes,
      `${abrir}: Escape quita la confirmación pendiente y mantiene Config abierta`);
    if (inicioValidacion) validar({ error: null });
    await pendienteEscape;
    t(configAbierta() && cierresConfig.length === antes && almacen.get(claveHost) === salaAntes,
      `${abrir}: tras la respuesta tardía no hay RPC de cierre ni se pierde Config o la sala guardada`);

    await clic(abrir, { codigo: 'B73WS' });
    if (pideClave) await resolver('clave_incorrecta', '0000');
    t(pantalla.innerHTML.includes('La clave no es correcta.') && cierresConfig.length === antes,
      `${abrir}: una clave incorrecta no manda el cierre`);
    if (pideClave) await resolver(null, '9876');
    else await clic(confirmar);
    t(cierresConfig.length === antes + 1 && JSON.stringify(cierresConfig.at(-1)) === JSON.stringify(['9876', ...destino]),
      `${abrir}: solo se manda una vez y con la clave de la acción`);
  }

  // Los eventos reales no esperan la lectura pública, ni cargar una imagen
  // termina el cálculo en el mismo turno. Drenamos las promesas ya resueltas
  // sin avanzar los relojes falsos ni resolver imágenes todavía pendientes.
  const drenarTareas = () => new Promise(r => setImmediate(r));
  const seleccionado = modo => new RegExp(`data-modo="${modo}"[^>]*aria-pressed="true"`).test(pantalla.innerHTML);
  await hash('menu');
  await drenarTareas();
  const antesConfigVisual = lecturasLigeras;
  const completasAntesConfig = lecturasMarca;
  marcaServidor = { tema_visual: 'bosque' };
  const leerTemaAnterior = leerTema;
  leerTema = async () => ({ marca: { tema_visual: marcaServidor.tema_visual, portada_revision: null } });
  await hash('config');
  if (modal() === 'acceso') await resolver(null);
  await drenarTareas();
  leerTema = leerTemaAnterior;
  t(lecturasLigeras === antesConfigVisual + 1 && lecturasMarca === completasAntesConfig
    && temaRaiz === 'bosque' && seleccionado('bosque')
    && pantalla.innerHTML.includes('Temas visuales') && pantalla.innerHTML.includes('Adaptar a la portada'),
    'abrir Config vuelve a leer y muestra las opciones y la selección realmente confirmada');
  t(tintes('114, 198, 152'), 'Bosque tiñe el fondo del icono y la sombra de foco con su propio acento');
  const decidir = () => pantalla.innerHTML.includes('Confirmar cambios') && pantalla.innerHTML.includes('Descartar cambios');
  const configVisible = () => pantalla.innerHTML.includes('<h1>⚙️ Configuraciones</h1>');
  const menuConfig = () => emitir('click', { target: { closest: sel => sel === '[data-ir]' ? { dataset: { ir: 'menu' } } : null } });
  const avisoNativo = async () => {
    const ev = { preventDefault() { this.cancelado = true; } };
    await emitir('beforeunload', ev);
    return Boolean(ev.cancelado);
  };
  const comprobacionesTema = llamadas.comprobar;
  const guardadoLocal = JSON.stringify([...almacen]);
  await clic('tema-visual', { modo: 'noche' });
  t(!modal() && escriturasVisuales.length === 0 && seleccionado('noche') && temaRaiz === 'noche'
    && pantalla.innerHTML.includes('Vista previa') && await avisoNativo() && llamadas.comprobar === comprobacionesTema
    && JSON.stringify([...almacen]) === guardadoLocal,
    'seleccionar pinta y marca la vista previa, sin escritura, segunda clave ni persistencia local');
  await clic('tema-visual', { modo: 'bosque' });
  t(seleccionado('bosque') && temaRaiz === 'bosque' && !await avisoNativo()
    && !pantalla.innerHTML.includes('Vista previa') && escriturasVisuales.length === 0,
    'volver al tema confirmado elimina el pendiente y el aviso nativo');
  await clic('tema-visual', { modo: 'noche' });
  await menuConfig();
  t(decidir() && configVisible() && location.hash === '#/config' && escriturasVisuales.length === 0,
    'Menú conserva Configuración y pide decidir antes de navegar');
  const fallo = clic('confirmar-tema-visual');
  if (escriturasVisuales.length) responderTema({ marca: { ok: true } });
  await fallo;
  t(decidir() && configVisible() && seleccionado('noche') && temaRaiz === 'noche' && await avisoNativo()
    && pantalla.innerHTML.includes('No se pudo confirmar el tema visual') && location.hash === '#/config'
    && escriturasVisuales.length === 1 && marcaServidor.tema_visual === 'bosque',
    'una respuesta incompleta conserva el borrador y el destino, con error visible');
  const lecturasEnConfig = lecturasMarca;
  const lecturasPendientes = [];
  leerMarca = () => new Promise(r => lecturasPendientes.push(r));
  await emitir('visibilitychange');
  await emitir('visibilitychange');
  t(lecturasMarca === lecturasEnConfig + 1, 'volver a primer plano no duplica una lectura pendiente');
  document.hidden = true;
  await emitir('visibilitychange');
  document.hidden = false;
  await emitir('visibilitychange');
  const guardadoVisual = clic('confirmar-tema-visual');
  await clic('confirmar-tema-visual');
  await clic('descartar-tema-visual');
  t(decidir() && configVisible() && escriturasVisuales.length === 2 && await avisoNativo(),
    'mientras confirma, ni un segundo toque ni descartar provocan otra salida o escritura');
  if (escriturasVisuales.length === 2) {
    marcaServidor = { tema_visual: 'noche' };
    responderTema({ marca: { ok: true, tema_visual: 'noche' } });
  }
  await guardadoVisual;
  // Si se vuelve a primer plano después del guardado, la petición anterior
  // ya no sirve: se espera su cierre y se hace una sola lectura nueva.
  await emitir('visibilitychange');
  await emitir('visibilitychange');
  lecturasPendientes.shift()?.({ marca: { tema_visual: 'bosque' } });
  await Promise.resolve();
  t(!modal() && location.hash === '#/menu' && temaRaiz === 'noche' && !await avisoNativo()
    && llamadas.comprobar === comprobacionesTema
    && JSON.stringify(escriturasVisuales) === JSON.stringify([['4321', 'noche'], ['4321', 'noche']]),
    'confirmar usa solo la clave de la visita, continúa al destino y una lectura anterior no pisa lo confirmado');
  for (let i = 0; i < 5; i++) await Promise.resolve();
  t(lecturasPendientes.length === 1 && lecturasMarca === lecturasEnConfig + 2,
    'dos reanudaciones tras invalidar la lectura piden una sola lectura nueva al terminar la vieja');
  lecturasPendientes.shift()?.({ marca: marcaServidor });
  leerMarca = async () => ({ marca: marcaServidor });
  await hash('menu');
  t(temaRaiz === 'noche', 'el tema confirmado se aplica también fuera de Config');

  marcaServidor = { tema_visual: 'portada' };
  await emitir('visibilitychange');
  await drenarTareas();
  marcaServidor = { tema_visual: 'portada', portada: 'UklG' };
  await emitir('visibilitychange');
  await drenarTareas();
  const [original, nueva] = muestrasPortada;
  t(muestrasPortada.length === 2 && original?.fuente === 'public/img/portada.webp'
    && nueva?.fuente === 'data:image/webp;base64,UklG' && temaRaiz === 'original'
    && !estilosRaiz.has('--tono-medio') && tintes('46, 196, 212'),
    'muestra primero el archivo incluido y después la portada confirmada, sin anticipar la paleta');
  nueva?.resolver([0, 170, 230, 255]);
  await drenarTareas();
  const acento = estilosRaiz.get('--tu-300');
  t(tintes('89, 200, 239'), 'Portada tiñe los mismos consumidores con el acento extraído de la imagen');
  original?.resolver([250, 20, 0, 255]);
  const antesDeReleerPortada = lecturasMarca;
  await emitir('visibilitychange');
  await drenarTareas();
  t(temaRaiz === 'portada' && acento && estilosRaiz.get('--tu-300') === acento && muestrasPortada.length === 2
    && lecturasMarca === antesDeReleerPortada + 1,
    'el cálculo atrasado no pisa el nuevo y una lectura sin cambios no vuelve a muestrear');
  marcaServidor = { tema_visual: 'original' };
  const antesHistorial = lecturasMarca;
  await emitir('pageshow', { persisted: true });
  await drenarTareas();
  t(temaRaiz === 'original' && estilosRaiz.size === 0 && lecturasMarca === antesHistorial + 1,
    'al restaurar la página desde el historial se lee el regreso explícito a Original');
  t(tintes('46, 196, 212'), 'Original recupera el turquesa de los consumidores y no conserva el de Portada');

  const cambiarVisibilidad = async oculta => {
    document.hidden = oculta;
    await emitir('visibilitychange');
  };
  const reanudar = evento => evento === 'pageshow'
    ? emitir('pageshow', { persisted: true }) : cambiarVisibilidad(false);
  for (const eventosVuelta of [
    ['visibilitychange'], ['pageshow'], ['pageshow', 'visibilitychange'], ['visibilitychange', 'pageshow']
  ]) {
    const caso = eventosVuelta.join(' + ');
    marcaServidor = { tema_visual: 'noche' };
    await cambiarVisibilidad(true);
    await reanudar('visibilitychange');
    await drenarTareas();
    const antesDeOcultar = lecturasMarca;
    const pendientes = [];
    marcaServidor = { tema_visual: 'bosque' };
    leerMarca = () => new Promise(resolver => pendientes.push({ resolver, marca: marcaServidor }));
    await reanudar('visibilitychange');
    if (eventosVuelta.includes('pageshow')) await emitir('pagehide', { persisted: true });
    await cambiarVisibilidad(true);
    marcaServidor = { tema_visual: 'terracota' };
    if (eventosVuelta[0] === 'pageshow') document.hidden = false;
    await reanudar(eventosVuelta[0]);
    const anterior = pendientes.shift();
    anterior?.resolver({ marca: anterior.marca });
    await drenarTareas();
    t(temaRaiz === 'noche' && pendientes.length === 1 && lecturasMarca === antesDeOcultar + 2,
      `${caso}: descarta la marca previa a ocultarse y empieza una sola lectura nueva`);
    const actual = pendientes.shift();
    actual?.resolver({ marca: actual.marca });
    leerMarca = async () => ({ marca: marcaServidor });
    await drenarTareas();
    if (eventosVuelta[1]) await reanudar(eventosVuelta[1]);
    await drenarTareas();
    t(temaRaiz === 'terracota' && lecturasMarca === antesDeOcultar + 2,
      `${caso}: pinta la marca actual sin repetir la lectura aunque el segundo evento llegue después`);
  }
  await hash('menu');
  const elegirPortada = async () => {
    await clic('cambiar-portada');
    await resolver(null, '5678');
    selectorPortada.files = [new File(['RIFF'], 'portada.webp', { type: 'image/webp' })];
    return { guardado: selectorPortada.change() };
  };
  const errorPortada = 'No se pudo confirmar la imagen guardada.';
  const exitoPortada = 'Imagen cambiada con éxito.';
  const procesando = () => pantalla.innerHTML.includes('Preparando la imagen…');
  const portadaEnMenu = html => pantalla.innerHTML.includes(`data:image/webp;base64,${html}`);
  const pendientesPortada = [];
  leerMarca = () => new Promise(resolver => pendientesPortada.push(resolver));
  const antesPortada = lecturasMarca;
  const portadaGuardada = 'UklGRg==';
  const { guardado } = await elegirPortada();
  await drenarTareas();
  t(procesando() && lecturasMarca === antesPortada + 1 && !portadaEnMenu(portadaGuardada)
    && JSON.stringify(escriturasPortada) === JSON.stringify([['5678', portadaGuardada]]),
    'el RPC de portada confirmado con la clave de la acción todavía necesita una lectura del servidor');
  await cambiarVisibilidad(true);
  marcaServidor = { tema_visual: 'original', portada: portadaGuardada };
  pendientesPortada.shift()?.({ marca: marcaServidor });
  await drenarTareas();
  t(procesando() && !portadaEnMenu(portadaGuardada) && !pantalla.innerHTML.includes(errorPortada)
    && !pantalla.innerHTML.includes(exitoPortada) && lecturasMarca === antesPortada + 1,
    'si la primera confirmación termina en segundo plano, no pinta el resultado invalidado ni anuncia un fallo');
  await cambiarVisibilidad(false);
  await reanudar('visibilitychange');
  await drenarTareas();
  t(pendientesPortada.length === 1 && lecturasMarca === antesPortada + 2,
    'regresar comparte una sola lectura nueva de la portada con la confirmación del guardado');
  pendientesPortada.shift()?.({ marca: marcaServidor });
  await guardado;
  await drenarTareas();
  t(!procesando() && portadaEnMenu(portadaGuardada) && pantalla.innerHTML.includes(exitoPortada)
    && !pantalla.innerHTML.includes(errorPortada) && lecturasMarca === antesPortada + 2 && escriturasPortada.length === 1,
    'solo la portada confirmada al regresar se muestra y anuncia como guardada');

  const { guardado: fallido } = await elegirPortada();
  await drenarTareas();
  pendientesPortada.shift()?.({ error: 'sin_conexion' });
  await fallido;
  t(!procesando() && portadaEnMenu(portadaGuardada) && pantalla.innerHTML.includes(errorPortada)
    && !pantalla.innerHTML.includes(exitoPortada) && lecturasMarca === antesPortada + 3,
    'un fallo real de confirmación mantiene la portada anterior y muestra el error sin reintentar');
  const [idAviso, relojAviso] = [...relojes].at(-1);
  relojes.delete(idAviso);
  relojAviso.fn();

  const { guardado: cancelado } = await elegirPortada();
  await drenarTareas();
  await cambiarVisibilidad(true);
  pendientesPortada.shift()?.({ marca: marcaServidor });
  await drenarTareas();
  await hash('join');
  await cambiarVisibilidad(false);
  await drenarTareas();
  pendientesPortada.shift()?.({ marca: marcaServidor });
  await cancelado;
  t(location.hash === '#/join' && !procesando() && !pantalla.innerHTML.includes(errorPortada)
    && !pantalla.innerHTML.includes(exitoPortada) && lecturasMarca === antesPortada + 5 && escriturasPortada.length === 3,
    'salir de la vista anula el aviso de confirmación sin impedir la lectura pública al regresar');
  leerMarca = async () => ({ marca: marcaServidor });
  marcaServidor = {};
  await hash('config');
  if (modal() === 'acceso') await resolver(null);

  const escriturasAntesDeDescartar = escriturasVisuales.length;
  const volverAConfig = async () => { await hash('config'); if (modal() === 'acceso') await resolver(null); };
  const prepararHistorial = () => {
    historial.splice(0, historial.length, { key: 'menu', hash: '#/menu' },
      { key: 'sala', hash: '#/join?c=B73WS' }, { key: 'config', hash: '#/config' });
    indiceHistorial = 2;
  };
  for (const cancelable of [true, false]) {
    prepararHistorial();
    await clic('tema-visual', { modo: 'terracota' });
    await moverHistorial('sala', cancelable);
    t(decidir() && configVisible() && seleccionado('terracota') && indiceHistorial === (cancelable ? 2 : 1),
      `Atrás del navegador conserva Configuración y el destino real (cancelable: ${cancelable})`);
    await clic('descartar-tema-visual');
    t(location.hash === '#/join?c=B73WS' && indiceHistorial === 1 && temaRaiz === 'original' && !decidir()
      && !await avisoNativo() && escriturasVisuales.length === escriturasAntesDeDescartar,
      'descartar continúa al destino de Atrás sin escribir ni volver al menú');
    await moverHistorial('config');
    t(modal() === 'acceso' && !configVisible(), 'Adelante conserva la entrada real de Configuración y exige volver a validar');
    if (modal() === 'acceso') await resolver(null);
  }
  prepararHistorial();
  historial[1].hash = '#/config';
  await clic('tema-visual', { modo: 'terracota' });
  await moverHistorial('sala');
  await clic('descartar-tema-visual');
  await drenarTareas();
  t(indiceHistorial === 1 && modal() === 'acceso' && !configVisible(),
    'Atrás hacia otra entrada con el mismo hash también cierra la visita sin tocar el historial');
  if (modal() === 'acceso') await resolver(null);
  prepararHistorial();
  await clic('tema-visual', { modo: 'terracota' });
  const atrasApp = clic('atras-config');
  await atrasApp;
  t(decidir() && configVisible() && indiceHistorial === 2, 'Atrás de la app pide decidir antes de mover el historial');
  await clic('descartar-tema-visual');
  t(indiceHistorial === 1 && location.hash === '#/join?c=B73WS' && escriturasVisuales.length === escriturasAntesDeDescartar,
    'Atrás de la app vuelve al destino real sin escribir al descartar');
  await volverAConfig();
  await clic('tema-visual', { modo: 'terracota' });
  await clic('recargar-config');
  t(decidir() && configVisible() && recargas === 0, 'Recargar interno espera la decisión');
  await clic('descartar-tema-visual');
  t(recargas === 1 && temaRaiz === 'original' && !await avisoNativo()
    && escriturasVisuales.length === escriturasAntesDeDescartar, 'Recargar interno descarta y recarga sin aviso ni escritura');
  await clic('tema-visual', { modo: 'terracota' });
  t(await avisoNativo() && configVisible() && escriturasVisuales.length === escriturasAntesDeDescartar,
    'cancelar la salida externa conserva la vista previa sin guardar');
  await emitir('pagehide', { persisted: true });
  await emitir('pageshow', { persisted: true });
  t(!await avisoNativo() && !decidir() && temaRaiz === 'original' && modal() === 'acceso'
    && escriturasVisuales.length === escriturasAntesDeDescartar,
    'permitir salir externamente descarta el borrador y la clave incluso al restaurar la página');
  if (modal() === 'acceso') await resolver(null);

  const abrirTemas = async () => {
    await clic('abrir-temas');
    if (modal() === 'entrar') await resolver(null);
  };
  await abrirTemas();
  const alta = enviar('crear-tema', { nombre: 'Tema nuevo' });
  await clic('cerrar-admin');
  responderCambio({});
  await alta;
  t(!pantalla.innerHTML.includes('data-form="crear-tema"'), 'el alta tardía no reabre Temas tras cerrarlo');
  await clic('cerrar-admin');
  await abrirTemas();
  const renombre = clic('renombrar-tema', { tema: 'tema', nombre: 'Tema' });
  await clic('cerrar-admin');
  await abrirTemas();
  await clic('nueva-pregunta', { tema: 'tema' });
  responderCambio({ error: 'clave_incorrecta' });
  await renombre;
  t(pantalla.innerHTML.includes('data-form="pregunta"') && !pantalla.innerHTML.includes('La clave no es correcta.'),
    'el renombre tardío no desplaza el editor de otra apertura con la misma clave');
  await clic('cerrar-admin');
  await abrirTemas();
  const borrado = clic('borrar-tema', { tema: 'tema', nombre: 'Tema' });
  await hash('menu');
  responderCambio({});
  await borrado;
  t(!pantalla.innerHTML.includes('data-form="crear-tema"'), 'el borrado tardío no reabre Temas en otra vista');
  await clic('cerrar-admin');

  await clic('abrir-temas');
  const cargarNormal = leerTemas;
  let resolverTemas;
  leerTemas = () => new Promise(r => { resolverTemas = r; });
  const activacion = enviar();
  validar({});
  await Promise.resolve();
  await clic('cerrar-admin');
  leerTemas = cargarNormal;
  await abrirTemas();
  resolverTemas({ error: 'Carga de Temas anterior' });
  await activacion;
  t(pantalla.innerHTML.includes('data-form="crear-tema"') && !pantalla.innerHTML.includes('Carga de Temas anterior'),
    'la carga anterior de Temas no pisa la apertura nueva con la misma clave');
  const cargas = [];
  leerPreguntas = () => new Promise(r => cargas.push(r));
  const primeraCarga = clic('ver-preguntas', { tema: 'tema' });
  await clic('cerrar-admin');
  await abrirTemas();
  const segundaCarga = clic('ver-preguntas', { tema: 'tema' });
  cargas[1]({ preguntas: [] });
  await segundaCarga;
  cargas[0]({ error: 'Carga de preguntas anterior' });
  await primeraCarga;
  t(!pantalla.innerHTML.includes('Carga de preguntas anterior') && pantalla.innerHTML.includes('Este tema todavía no tiene preguntas.'),
    'la carga tardía del contenido de Temas no pisa la apertura nueva');
  await clic('cerrar-admin');

  await hash('join');
  await clic('unirse');
  mostrarCeremonia();
  t(pantalla.innerHTML.includes('🙋 Jugar de nuevo') && almacen.has('desafio-biblico-sesion'),
    'el participante tiene una sesión y llega a Jugar de nuevo');
  const hostAntes = almacen.get(claveHost);
  const cierresAntes = llamadas.cerrar;
  await clic('salir-host');
  t(location.hash === '#/menu' && !almacen.has('desafio-biblico-sesion')
    && llamadas.cerrar === cierresAntes && almacen.get(claveHost) === hostAntes,
    'Jugar de nuevo limpia al participante sin cerrar ni olvidar la sala del presentador');
  await hash('host');
  t(modal() === 'acceso', 'la sala del presentador sigue disponible para recuperación protegida');

  // Al cargar otro documento, el anterior no conserva eventos ni relojes.
  const cerrarDocumento = async () => {
    await emitir('pagehide', { persisted: false });
    for (const tipo of Object.keys(eventos)) delete eventos[tipo];
    relojes.clear();
  };
  // La carga pública del selector no debe reemplazar la lista del modal.
  await cerrarDocumento();
  almacen.delete(claveHost);
  location.hash = '#/host';
  let resolverSelector;
  leerTemas = () => new Promise(r => { resolverSelector = r; });
  await import('../app.js?selector-pendiente');
  leerTemas = cargarNormal;
  await abrirTemas();
  resolverSelector({ temas: [{ id: 'viejo', name: 'Tema del selector anterior', questions: 20 }] });
  await emitir('hashchange');
  const listaModal = pantalla.innerHTML.split('class="lista-admin"')[1]?.split('</ul>')[0] ?? '';
  t(listaModal.includes('<strong>Tema</strong>') && !pantalla.innerHTML.includes('Tema del selector anterior'),
    'la carga pública anterior no reemplaza la lista más reciente del selector ni del modal Temas');

  for (const cancelar of [false, true]) {
    await cerrarDocumento();
    almacen.delete(claveHost);
    location.hash = '#/host';
    let resolverEstado;
    leerEstadoClave = () => new Promise(r => { resolverEstado = r; });
    await import(`../app.js?estado-pendiente=${cancelar}`);
    const antes = llamadas.crear;
    await clic('crear-sala');
    t(modal() === 'crear-sala' && llamadas.crear === antes, 'con estado desconocido no crea sin autorización');
    if (cancelar) await clic('cerrar-admin');
    let pendienteClave;
    if (!cancelar) pendienteClave = enviar();
    resolverEstado({ estado: { configurada: false } });
    await emitir('hashchange');
    if (pendienteClave) {
      validar({ error: null });
      await Promise.all([pendienteClave, clic('crear-sala')]);
    }
    t(!modal() && llamadas.crear === antes + (cancelar ? 0 : 1), cancelar
      ? 'si se cancela antes de saber que no hay clave, no se crea ni vuelve a abrir el modal'
      : 'al saber que no hay clave se libera el modal y se crea una sola sala');
    if (!cancelar) {
      const cierres = llamadas.cerrar;
      for (const [pedir, confirmar] of [
        ['pedir-cerrar-sala', 'confirmar-cerrar-sala'],
        ['pedir-terminar', 'confirmar-terminar']
      ]) {
        const confirmacionVisible = () => pantalla.innerHTML.includes(`data-accion="${confirmar}"`);
        await clic(pedir);
        const estabaVisible = confirmacionVisible();
        await emitir('keydown', { key: 'Escape' });
        t(estabaVisible && !confirmacionVisible() && location.hash === '#/host'
          && llamadas.cerrar === cierres && almacen.has(claveHost),
          `${pedir}: Escape sigue quitando la confirmación normal sin salir del panel`);
      }
      await clic('pedir-cerrar-sala');
      await clic('confirmar-cerrar-sala');
      t(location.hash === '#/menu' && llamadas.cerrar === cierres + 1 && !almacen.has(claveHost),
        'al salir como presentador sí se cierra la sala y se descarta su recuperación');
    }
  }
  // Reimporta sin Navigation API: popstate y hashchange no son cancelables.
  await cerrarDocumento();
  delete globalThis.navigation;
  location.hash = '#/config';
  marcaServidor = { tema_visual: 'bosque' };
  leerEstadoClave = async () => ({ estado: { configurada: true } });
  await import('../app.js?sin-navigation-api');
  if (modal() === 'acceso') await resolver(null);
  prepararHistorial();
  const antesFallback = escriturasVisuales.length;
  await clic('tema-visual', { modo: 'noche' });
  await moverHistorial('sala');
  t(configVisible() && decidir() && temaRaiz === 'noche' && indiceHistorial === 1,
    'sin Navigation API, popstate y hashchange retienen Configuración sin alterar la entrada de destino');
  const confirmarFallback = clic('confirmar-tema-visual');
  if (escriturasVisuales.length > antesFallback) responderTema({ error: 'clave_incorrecta' });
  await confirmarFallback;
  t(configVisible() && decidir() && temaRaiz === 'noche' && await avisoNativo()
    && pantalla.innerHTML.includes('La clave no es correcta.') && escriturasVisuales.length === antesFallback + 1
    && marcaServidor.tema_visual === 'bosque' && indiceHistorial === 1,
    'un error del guardado retiene el borrador incluso si el navegador ya cambió de entrada');
  marcaServidor = { tema_visual: 'terracota' };
  await emitir('visibilitychange');
  await drenarTareas();
  t(temaRaiz === 'noche' && seleccionado('noche') && decidir(), 'una lectura pública no pisa un borrador activo');
  await clic('descartar-tema-visual');
  t(temaRaiz === 'terracota' && !await avisoNativo() && !decidir() && indiceHistorial === 1
    && location.hash === '#/join?c=B73WS' && escriturasVisuales.length === antesFallback + 1,
    'descartar aplica el último tema confirmado y conserva el hash completo');
  await moverHistorial('config');
  t(modal() === 'acceso' && !configVisible(), 'sin borrador, Adelante no se intercepta y la entrada vuelve a pedir clave');

  const ronda = { ...estado, status: 'question', seconds: 20,
    round: { id: 'ronda-en-curso', ordinal: 1, state: 'open', openedAt: Date.now(), deadlineMs: 20000,
      prompt: 'Pregunta de la ronda en curso', options: ['Uno', 'Dos'], answers: [] } };
  const relojesMarca = () => [...relojes].filter(([, r]) => r.ms === 15000);
  const tickMarca = async () => {
    const [entrada] = relojesMarca();
    if (entrada) { relojes.delete(entrada[0]); entrada[1].fn(); }
    await drenarTareas();
  };
  const clienteActivo = () => JSON.stringify([pintadas, conexiones, llamadas, [...almacen],
    [...relojes].filter(([, r]) => r.ms !== 15000)]);
  almacen.set(claveHost, guardada);
  await hash('host');
  if (modal() === 'acceso') await resolver(null);
  for (const [vista, iniciar, modo, acento] of [
    ['host', async () => { estadoHost(ronda); }, 'noche', '115, 157, 239'],
    ['play', async () => { await hash('join'); await clic('unirse'); estadoJugador(ronda); }, 'bosque', '114, 198, 152'],
    ['tv', async () => { await hash('tv'); campos['codigo-tv'] = campos.codigo; await clic('tv-transmitir'); estadoTV(ronda); },
      'terracota', '229, 153, 132']
  ]) {
    await iniciar();
    await drenarTareas();
    let resolverTema;
    leerTema = () => new Promise(r => { resolverTema = r; });
    const antes = lecturasLigeras;
    const completas = lecturasMarca;
    const durante = clienteActivo();
    await tickMarca();
    await emitir('visibilitychange');
    await emitir('online');
    resolverTema?.({ marca: { tema_visual: modo, portada_revision: 'no-descargar' } });
    await drenarTareas();
    t(location.hash.startsWith('#/' + vista) && pantalla.innerHTML.includes('Pregunta de la ronda en curso')
      && temaRaiz === modo && estilosRaiz.get('--tono-medio') === acento
      && clienteActivo() === durante && lecturasLigeras === antes + 1 && lecturasMarca === completas
      && relojesMarca().length === 1,
      `${vista}: cambia solo CSS; sondeo, visibilidad y red comparten la lectura sin descargar portada ni repintar la ronda`);
  }

  let antes = lecturasLigeras;
  leerTema = async () => ({ error: 'sin_conexion' });
  await cambiarVisibilidad(true);
  await tickMarca();
  await emitir('online');
  t(lecturasLigeras === antes, 'oculta no consulta por reloj ni por regreso de la red');
  await cambiarVisibilidad(false);
  await drenarTareas();
  t(temaRaiz === 'terracota' && lecturasLigeras === antes + 1, 'al volver con error se mantiene el último confirmado');
  leerTema = async () => ({ error: 'Could not find the function public.branding_get_tema_visual without parameters in the schema cache' });
  marcaServidor = {};
  await emitir('online');
  await drenarTareas();
  t(temaRaiz === 'terracota', 'si el backend anterior no devuelve tema tampoco se borra el último confirmado');

  const completos = lecturasMarca;
  const muestras = muestrasPortada.length;
  let ligera = { tema_visual: 'portada', portada_revision: 'rev-anterior' };
  leerTema = async () => ({ marca: ligera });
  marcaServidor = { tema_visual: 'portada', portada_revision: 'rev-nueva', portada: 'UklGRm51ZXZh' };
  await emitir('online');
  await drenarTareas();
  const imagen = muestrasPortada.at(-1);
  if (muestrasPortada.length > muestras) imagen.resolver([0, 170, 230, 255]);
  await drenarTareas();
  ligera = { ...ligera, portada_revision: 'rev-nueva' };
  await tickMarca();
  t(temaRaiz === 'portada' && tintes('89, 200, 239') && lecturasMarca === completos + 1
    && muestrasPortada.length === muestras + 1 && imagen?.fuente === 'data:image/webp;base64,UklGRm51ZXZh',
    'la revisión guardada corresponde a los bytes de la lectura completa, aunque cambie entre peticiones');

  await hash('config');
  if (modal() === 'acceso') await resolver(null);
  await drenarTareas();
  await clic('tema-visual', { modo: 'noche' });
  const antesDeDescartar = escriturasVisuales.length;
  ligera = { tema_visual: 'bosque', portada_revision: 'rev-nueva' };
  await tickMarca();
  t(temaRaiz === 'noche' && seleccionado('noche') && pantalla.innerHTML.includes('Tema confirmado: Bosque'),
    'un sondeo ligero actualiza el confirmado sin alterar el borrador');
  await menuConfig();
  await clic('descartar-tema-visual');
  t(temaRaiz === 'bosque' && escriturasVisuales.length === antesDeDescartar,
    'descartar tras un cambio remoto muestra la última paleta confirmada sin escribir');

  await emitir('pagehide', { persisted: true });
  leerTema = async () => ({ error: 'sin_conexion' });
  await emitir('pageshow', { persisted: true });
  await drenarTareas();
  const antesDeVolverRed = lecturasLigeras;
  ligera = { ...ligera, tema_visual: 'noche' };
  leerTema = async () => ({ marca: ligera });
  await emitir('online');
  await drenarTareas();
  const alVolverRed = temaRaiz;
  await emitir('visibilitychange');
  await drenarTareas();
  t(alVolverRed === 'noche' && lecturasLigeras === antesDeVolverRed + 1,
    'la vuelta de la red sincroniza sin consumir el evento complementario del historial');

  const prepararCoincidencia = async () => {
    // Aísla cada caso incluso si uno anterior dejó el diálogo abierto.
    if (decidir()) await clic('descartar-tema-visual');
    await hash('menu');
    marcaServidor = { tema_visual: 'bosque' };
    ligera = { tema_visual: 'bosque', portada_revision: null };
    leerTema = async () => ({ marca: ligera });
    await hash('config');
    if (modal() === 'acceso') await resolver(null);
    await drenarTareas();
    await clic('tema-visual', { modo: 'noche' });
    return configVisible() && seleccionado('noche') && await avisoNativo()
      && pantalla.innerHTML.includes('Vista previa');
  };
  const antesCoincidencia = escriturasVisuales.length;
  const previaLigera = await prepararCoincidencia();
  const completasAntesCoincidencia = lecturasMarca;
  ligera = { ...ligera, tema_visual: 'noche' };
  await tickMarca();
  t(previaLigera && configVisible() && temaRaiz === 'noche' && seleccionado('noche')
    && !pantalla.innerHTML.includes('Vista previa') && !await avisoNativo()
    && lecturasMarca === completasAntesCoincidencia,
    'una lectura ligera igual al borrador lo confirma en Configuración y retira el aviso nativo');
  await menuConfig();
  t(location.hash === '#/menu' && !configVisible() && !decidir() && temaRaiz === 'noche'
    && escriturasVisuales.length === antesCoincidencia,
    'tras coincidir con la lectura ligera, Menú sale sin diálogo ni escritura');

  const previaCompleta = await prepararCoincidencia();
  await menuConfig();
  const menuPendiente = decidir() && location.hash === '#/config';
  const antesCompleta = lecturasMarca;
  marcaServidor = { tema_visual: 'noche' };
  leerTema = async () => ({ error: 'error_http_404' });
  await emitir('online');
  await drenarTareas();
  t(previaCompleta && menuPendiente && lecturasMarca === antesCompleta + 1
    && location.hash === '#/menu' && !configVisible() && !decidir() && !await avisoNativo()
    && temaRaiz === 'noche' && escriturasVisuales.length === antesCoincidencia,
    'una lectura completa coincidente cierra el diálogo y ejecuta el Menú pendiente sin escribir');

  const previaHistorial = await prepararCoincidencia();
  prepararHistorial();
  await moverHistorial('sala');
  // Esta instancia no tiene Navigation API: el navegador ya cambió de entrada.
  const historialPendiente = decidir() && configVisible() && indiceHistorial === 1;
  ligera = { ...ligera, tema_visual: 'noche' };
  await tickMarca();
  const siguioHistorial = indiceHistorial === 1 && location.hash === '#/join?c=B73WS' && !configVisible()
    && !decidir() && !await avisoNativo() && temaRaiz === 'noche';
  await moverHistorial('config');
  t(previaHistorial && historialPendiente && siguioHistorial && modal() === 'acceso' && !configVisible()
    && escriturasVisuales.length === antesCoincidencia,
    'la coincidencia respeta el destino de historial ya alcanzado y Adelante vuelve a pedir clave');

  const previaGuardado = await prepararCoincidencia();
  await menuConfig();
  const guardandoCoincidencia = clic('confirmar-tema-visual');
  ligera = { ...ligera, tema_visual: 'noche' };
  await tickMarca();
  const escrituraSigue = decidir() && configVisible() && location.hash === '#/config' && await avisoNativo();
  if (escriturasVisuales.length === antesCoincidencia + 1) {
    responderTema({ marca: { ok: true, tema_visual: 'noche' } });
  }
  await guardandoCoincidencia;
  t(previaGuardado && escrituraSigue && location.hash === '#/menu' && !decidir() && !await avisoNativo()
    && temaRaiz === 'noche' && escriturasVisuales.length === antesCoincidencia + 1,
    'la coincidencia no sustituye una escritura iniciada: la salida espera su respuesta');

  for (const caso of ['visible', 'oculta', 'fallo-red', 'fallo-sondeo']) {
    await cerrarDocumento();
    document.hidden = caso === 'oculta';
    location.hash = '#/menu';
    const marcaMenu = { tema_visual: 'bosque', lema: `Lema confirmado ${caso}`,
      portada: 'UklGRm1lbnU=', portada_revision: 'menu' };
    let falloInicial = caso.startsWith('fallo-');
    const portadaPendiente = [];
    leerMarca = () => falloInicial ? Promise.resolve({ error: 'sin_conexion' })
      : new Promise(r => portadaPendiente.push(r));
    leerTema = async () => ({ marca: { tema_visual: 'bosque', portada_revision: 'menu' } });
    const completasAntes = lecturasMarca;
    const ligerasAntes = lecturasLigeras;
    const escriturasAntes = JSON.stringify([escriturasVisuales, escriturasPortada, [...almacen]]);
    const menuCompleto = () => pantalla.innerHTML.includes(marcaMenu.lema) && portadaEnMenu(marcaMenu.portada);
    await import(`../app.js?marca-menu=${caso}`);
    await drenarTareas();
    const completaAlAbrir = lecturasMarca === completasAntes + (caso === 'oculta' ? 0 : 1)
      && lecturasLigeras === ligerasAntes && !menuCompleto();
    if (caso === 'oculta') await cambiarVisibilidad(false);
    if (falloInicial) {
      falloInicial = false;
      if (caso === 'fallo-sondeo') await tickMarca();
    }
    await emitir('online');
    const completasEsperadas = completasAntes + (caso.startsWith('fallo-') ? 2 : 1);
    const sinDuplicar = portadaPendiente.length === 1 && lecturasMarca === completasEsperadas
      && lecturasLigeras === ligerasAntes;
    portadaPendiente.shift()?.({ marca: marcaMenu });
    await drenarTareas();
    t(completaAlAbrir && sinDuplicar && menuCompleto() && temaRaiz === 'bosque'
      && JSON.stringify([escriturasVisuales, escriturasPortada, [...almacen]]) === escriturasAntes,
      `Menú (${caso}): carga una sola marca completa vigente, muestra lema y portada, y no escribe`);
    if (caso === 'visible') {
      await tickMarca();
      t(menuCompleto() && temaRaiz === 'bosque' && lecturasMarca === completasEsperadas
        && lecturasLigeras === ligerasAntes + 1,
        'Menú con marca completa: vuelve al sondeo ligero sin perder lema ni portada');
    }
  }
} finally {
  dobles.deregister();
  globalThis.setTimeout = relojReal;
  globalThis.clearTimeout = cancelarRelojReal;
}

console.log(`\nRESULTADO: ${ok} correctas, ${fail} fallas`);
if (fail) process.exit(1);
