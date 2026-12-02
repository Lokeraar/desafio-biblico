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
const pantalla = { innerHTML: '' };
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
const campos = { nombre: { value: 'Jugadora' }, codigo: { value: 'B73WS' } };
const estado = { status: 'lobby', players: [], gameSlug: 'seleccion-simple', code: 'B73WS' };
Object.assign(globalThis, {
  window: { addEventListener: escuchar }, addEventListener: escuchar,
  document: {
    getElementById: id => campos[id] ?? pantalla, querySelector: () => null,
    createElement: () => ({ style: {}, addEventListener() {}, click() {} }),
    addEventListener: escuchar, body: { classList: { toggle() {} }, appendChild() {} }
  },
  location: { hash: '#/host', origin: 'https://ejemplo.invalid', pathname: '/' },
  localStorage: {
    getItem: k => almacen.get(k) ?? null, setItem: (k, v) => almacen.set(k, v),
    removeItem: k => almacen.delete(k)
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
      marca: async () => ({ marca: {} }),
      salasAbiertas: async () => ({ salas: [{ code: 'B73WS', jugadores: 1 }] }),
      cerrarSalaPorCodigo: async (clave, codigo) => { cierresConfig.push([clave, codigo]); return {}; },
      cerrarTodasLasSalas: async clave => { cierresConfig.push([clave]); return { resultado: { cerradas: 1 } }; },
      comprobarClave: () => { llamadas.comprobar++; return new Promise(r => { validar = r; }); }
    },
    crearClienteNube: ({ onEstado }) => {
      mostrarCeremonia = () => onEstado({ ...estado, status: 'ceremony' });
      return {
        nube: true, cerrar() {},
        unirse: async () => ({ player_id: 'p', code: 'B73WS', player_token: 'tp', room_id: 'otra-sala' })
      };
    },
    crearHostNube: ({ onEstado }) => ({
      nube: true, code: () => 'B73WS', roomId: () => 'sala', destruir() {},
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
    })
  }
});
const dobles = registerHooks({ resolve(specifier, context, next) {
  if (specifier === './config.js') return {
    url: 'data:text/javascript,export const hayNube = true;', shortCircuit: true
  };
  if (specifier === './lib/cloud.js') return {
    url: 'data:text/javascript,export const {admin,crearHostNube,crearClienteNube}=globalThis.respaldoPrueba;'
      + 'export const rpc=null,resolverSala=null,mirarSala=null;', shortCircuit: true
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

  // La carga pública del selector no debe reemplazar la lista del modal.
  for (const tipo of Object.keys(eventos)) delete eventos[tipo];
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
    for (const tipo of Object.keys(eventos)) delete eventos[tipo];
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
} finally {
  dobles.deregister();
  globalThis.setTimeout = relojReal;
  globalThis.clearTimeout = cancelarRelojReal;
}

console.log(`\nRESULTADO: ${ok} correctas, ${fail} fallas`);
if (fail) process.exit(1);
