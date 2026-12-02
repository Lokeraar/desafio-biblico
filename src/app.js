/* =====================================================================
   Desafío Bíblico — aplicación
   ---------------------------------------------------------------------
   Una sola página, tres vistas: menú, presentador, jugador, televisor.
   Modo local: funciona ya, sin cuentas ni configuración.
   Modo nube: se activa cuando hay credenciales de Supabase.
   ===================================================================== */

import { BANCO } from './lib/bank.js';
import * as E from './lib/engine.js';
import {
  esc, validarNombre, segundos, normalizeName, normalizarCodigo
} from './lib/util.js';
import { crearHostLocal, crearClienteLocal, esLocalDisponible } from './lib/local.js';
import { crearHostNube, crearClienteNube, admin, rpc, resolverSala, mirarSala } from './lib/cloud.js';
import { hayNube } from './config.js';
import {
  SESION_MUERTA, decidirSesionJugador, decidirSalaHost, avisoSesionJugador
} from './lib/liberar.js';
import { animar, estadoDeSala, MODOS } from './lib/orbe.js';
import { estadoConexion, resumenSinConexion, avisoSinConexion, traducirError } from './lib/conexion.js';
import {
  selectorTema, modalClave, modalCambiarClave, modalTemas,
  modalPreguntas, modalFormPregunta, vistaConfig, validarPregunta,
  modalVersiculos, modalEditorVersiculo,
  palabrasMarcadas, contadorHuecos, globoAyuda,
  modalProcesando, modalSalidaTemaVisual
} from './lib/admin-ui.js';
import {
  editorDesde, conTexto, alternarHueco, deshacer, pasosDeDeshacer,
  resumenHuecos, validarVersiculo, paraGuardar, TOPE_HUECOS
} from './lib/editor-versiculo.js';
import { qrSVG } from './lib/qr.js';
import { ceremoniaHTML, totalPasos } from './lib/render.js';
import { decidirCrearSala, AL_CREAR } from './lib/crear-sala.js';
import { puedeEntrar, requiereClave, resolverPuerta } from './lib/acceso.js';
import {
  pantallaParticipante, pantallaTV, listaTurnosHTML, modalJuicioHTML,
  sinReferenciaAlFinal, relojHTML,
  versiculoHostHTML,
  versiculoDesdeServidor, felicitacion
} from './lib/versiculo.js';
import { crearEscalador, ajustarTextos } from './lib/ajuste.js';
import { crearLatido } from './lib/latido.js';
import { reintentarPulso, ESPERA_INICIAL, siguienteEspera } from './lib/reintento.js';
import { aWebp, crearImagenNavegador, lienzoNavegador, prefijoData } from './lib/imagen.js';
import { MODOS_VISUALES, esModoVisual, modoVisual, paletaDePortada } from './lib/tema-visual.js';

const $app = document.getElementById('app');

/*
 * Compensa el encogimiento del «modo escritorio» del navegador subiendo la
 * raíz una sola vez. Toda la escala de la app está en `rem`, así que con esto
 * crecen el texto, los rellenos y los huecos juntos y en su proporción.
 */
const escala = crearEscalador();

/* ------------------------------------------------------------------ */
/* Navegación por hash                                                 */
/* ------------------------------------------------------------------ */
/**
 * URL que se comparte por QR. Lleva el código en el hash para que al
 * escanear se entre directo a esa sala.
 */
function urlSala(codigo) {
  const base = location.origin + location.pathname;
  return `${base}#/join?c=${encodeURIComponent(codigo)}`;
}

/**
 * El QR de una sala, UNO solo para toda la app.
 *
 * El panel del presentador y el televisor dibujaban el mismo QR con
 * parámetros distintos (`escala: 6, margen: 3` uno y `escala: 10, margen 4`
 * el otro). Como el margen desplaza el dibujo, salían dos SVG con dibujo
 * diferente: dos QRs que se leen igual pero que a la vista no coinciden, y
 * quien compara uno con otro duda de si es el mismo código.
 *
 * Aquí se fijan los parámetros de UNA vez. El tamaño en pantalla lo pone el
 * CSS (`.qr-caja` y `.qr-tv`), así que el dibujo es siempre idéntico y lo
 * único que cambia es cuánto ocupa.
 */
function qrSala(codigo) {
  return qrSVG(urlSala(codigo), { nivel: 'M', escala: 10, margen: 4 });
}

/** Lee ?c=CODIGO del hash. */
function codigoDeUrl() {
  const m = location.hash.match(/[?&]c=([A-Z0-9]+)/i);
  return m ? m[1].toUpperCase() : null;
}

function rutaActual() {
  const h = location.hash.replace(/^#\/?/, '');
  // El hash puede traer consulta (`join?c=ABC`). Sin cortarla aquí, la
  // vista se llamaría «join?c=ABC» y no coincidiría con ningún case: al
  // escanear el QR se abría el menú en vez de la pantalla de entrada.
  const [ruta, consulta] = h.split('?');
  const [vista, ...resto] = ruta.split('/');
  return { vista: vista || 'menu', params: resto, consulta: consulta ?? '' };
}

/*
 * Navega a una vista y CIERRA lo que haya encima.
 *
 * Sin esto, «← Menú» no hacía nada visible: cambiaba el hash, `render()`
 * dibujaba la vista nueva DEBAJO, y el modal seguía encima tapándola. El
 * usuario veía el mismo formulario y el botón parecía muerto. Paso en el
 * formulario de preguntas de Temas.
 *
 * También se sueltan los estados que pertenecen al modal o a la vista que se
 * abandona: el error de administración, la confirmación pendiente y el editor
 * de versículo. Si viajaran a la vista siguiente, aparecerían encima de una
 * pantalla que no tiene nada que ver.
 */
function ir(vista) {
  if (location.hash !== '#/' + vista && pedirSalidaTema(() => ir(vista))) return;
  app.modal = null;
  app.vistaPendiente = null;
  app.claveTemas = null;
  app.marcaPendiente = null;
  app.entradaRechazada = null;
  app.adminError = null;
  app.editarPregunta = null;
  app.editarVersiculo = null;
  app.editor = null;
  app.modoOcultar = false;
  app.ayudaOcultar = false;
  app.confirmar = null;

  /* SI EL HASH YA ES ESE, NO PASA NADA.

     `location.hash = ...` solo repinta cuando el valor CAMBIA: si es el mismo,
     el navegador no dispara `hashchange` y `render()` no corre. Eso deja un
     caso real roto: se entra a `#/host` escribiendo la URL, la puerta baja a
     menu, la persona acierta la clave, `ir('host')` asigna el hash que ya
     estaba... y la pantalla se queda en el menu con el modal cerrado. Parece
     que la clave no sirvio.

     Por eso, cuando el hash no cambia, se repinta a mano. */
  const destino = '#/' + vista;
  if (location.hash !== destino) location.hash = destino;
  render();
}

// Un salto cancelable se difiere a la misma entrada, sin inventar otra.
// Si el salto ya se comprometió, se mantiene la vista hasta decidir y luego
// se muestra la entrada real. No se escribe ni se reconstruye el historial.
const navegacion = globalThis.navigation;
navegacion?.addEventListener('navigate', ev => {
  if (!app.temaBorrador || !ev.destination.sameDocument) return;
  const { url, key } = ev.destination;
  const tipo = ev.navigationType;
  const destino = new URL(url).hash;
  if (tipo !== 'traverse' && destino === app.hashVista) return;
  if (ev.cancelable) {
    ev.preventDefault();
    pedirSalidaTema(() => {
      if (tipo === 'traverse') {
        const visita = app.visita;
        const mismaRuta = destino === app.hashVista;
        navegacion.traverseTo(key).finished.then(() => {
          // Dos entradas pueden compartir hash y no emitir hashchange.
          if (mismaRuta && app.visita === visita) {
            terminarVisita();
            app.hashVista = null;
            render();
          }
        }, () => { /* otro salto interrumpió el recorrido */ });
      } else if (tipo === 'replace') location.replace(url);
      else location.hash = destino;
    });
  } else {
    retenerSalidaTema();
  }
});
if (!navegacion) window.addEventListener('popstate', () => {
  if (app.temaBorrador) retenerSalidaTema();
});

window.addEventListener('hashchange', ev => {
  if (app.temaBorrador && (app.salidaTema?.comprometida || location.hash !== app.hashVista)) {
    retenerSalidaTema();
    return;
  }
  // Si dos cambios se acumularon antes de pintar, salir y volver sigue
  // siendo una visita nueva aunque el hash final sea el mismo.
  if (ev.oldURL && ev.newURL && new URL(ev.oldURL).hash === app.hashVista
      && new URL(ev.newURL).hash !== app.hashVista) {
    terminarVisita();
    app.hashVista = null;
  }
  render();
});

// Al girar o cambiar de tamaño cambia la escala a la que el navegador dibuja,
// y con ella el tamaño real de la letra. Reajustar siempre.
const reajustar = () => { escala.ahora(); ajustarTextos($app); };

/*
 * El ajuste de texto mide renglones, y los renglones dependen de la tipografía
 * REAL. Si se mide antes de que la fuente cargue, se mide con la de reemplazo,
 * que es más angosta: el texto «cabe» en una línea, y cuando llega la fuente
 * buena ocupa tres y nadie vuelve a ajustar. Medido: una descripción de 37
 * caracteres se quedaba en tres renglones con la letra grande por esta causa.
 */
if (typeof document !== 'undefined' && document.fonts) {
  if (document.fonts.ready) document.fonts.ready.then(reajustar).catch(() => {});
  // `ready` resuelve una sola vez y a veces antes de que la fuente se aplique.
  // `loadingdone` avisa cada vez que una tipografía termina de cargar.
  if (document.fonts.addEventListener) {
    document.fonts.addEventListener('loadingdone', reajustar);
  }
}
/*
 * Al girar el teléfono hay que reajustar DOS veces, y no es un capricho.
 * `visualViewport.scale` —la medida de la que sale la compensación— tarda en
 * actualizarse: en el primer aviso de la rotación todavía trae el valor de la
 * orientación anterior, así que medir de inmediato da la raíz del tamaño
 * equivocado (medido: 18.53 px en horizontal, cuando corresponden 19.65).
 * El `setTimeout` deja pasar ese instante y vuelve a aplicar con la escala ya
 * correcta. El `resize` que el navegador manda después coincide con la
 * segunda pasada y no molesta: `aplicarEscala` es idempotente, escribe el
 * mismo número y el navegador no recompone nada.
 */
const reajustarTrasGirar = () => {
  reajustar();
  /* El panel del presentador cambia de FORMA en acostado: «Pausar» baja
     debajo del versiculo. Eso no se puede resolver con CSS, porque el boton
     cambia de columna. Asi que al girar hay que volver a pintar.
     `render()` no reescribe el DOM si el HTML no cambio, y en la ceremonia
     el HTML no depende de la orientacion: el confeti no se reinicia. */
  render();
  if (typeof setTimeout === 'function') setTimeout(reajustar, 300);
};
window.addEventListener('orientationchange', reajustarTrasGirar);
// `screen.orientation` es el aviso moderno: `orientationchange` está en
// desuso y algunos navegadores ya no lo emiten.
if (typeof screen !== 'undefined' && screen.orientation && screen.orientation.addEventListener) {
  screen.orientation.addEventListener('change', reajustarTrasGirar);
}
window.addEventListener('resize', reajustar);

/*
 * El ajuste también reacciona cuando cambia el CONTENEDOR sin que cambie la
 * ventana: un panel que se abre, una columna que se ensancha, el teclado que
 * reduce el alto. Con solo `resize` de ventana, el texto conservaría el
 * tamaño calculado para un ancho que ya no existe.
 *
 * Se vigila el ANCHO, no el alto. El propio ajuste cambia la altura (la letra
 * más grande hace la caja más alta), así que observar el alto dispararía el
 * ajuste otra vez, que cambiaría el alto, y así sin fin. Con el ancho, un
 * reajuste que solo movió la altura no vuelve a entrar: el ancho no cambió.
 *
 * OJO AL MEDIR: los avisos del observador se entregan en el ciclo de dibujo,
 * así que NO llegan con la pestaña en segundo plano —igual que
 * `requestAnimationFrame`—. No es un fallo del ajuste: con la pestaña oculta
 * el navegador no dibuja, y al volver el `visibilitychange` de arriba vuelve
 * a ajustar todo. Medido: con `document.hidden === true` el texto conserva el
 * tamaño anterior por más que se estreche el contenedor; con la pestaña
 * visible, encoge solo (16 -> 12 -> 9 pt al pasar de 904 a 474 px).
 */
if (typeof ResizeObserver === 'function') {
  let anchoVisto = 0;
  let observando = false;   // un ajuste no debe re-entrar mientras corre
  const observador = new ResizeObserver(entradas => {
    if (observando) return;
    const ancho = Math.round(entradas[entradas.length - 1].contentRect.width);
    if (!ancho || ancho === anchoVisto) return;
    anchoVisto = ancho;
    observando = true;
    try { reajustar(); } finally { observando = false; }
  });
  // `border-box`: el ancho que importa para el texto es el que deja el relleno.
  observador.observe($app, { box: 'border-box' });
  anchoVisto = Math.round($app.getBoundingClientRect().width);
}
// Mientras la pestaña está oculta el navegador no produce cuadros y
// `requestAnimationFrame` no llama: hay que medir al volver.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    suspenderLecturaMarca();
  } else {
    reajustar();
    reanudarLecturaMarca('visibilitychange');
  }
});

/* ------------------------------------------------------------------ */
/* Estado de la aplicación                                             */
/* ------------------------------------------------------------------ */
const app = {
  host: null,        // instancia del host local (solo presentador)
  cliente: null,     // instancia del cliente local (jugador/televisor)
  estado: null,      // último estado recibido
  yo: null,          // { playerId, name, roomCode }
  revision: 0,       // para evitar renders redundantes
  aviso: null,       // { tipo, texto }
  // Confirmación abierta: null, 'terminar' (cerrar la partida con podio) o
  // 'sala' (abandonar la sala). Un solo sitio decide qué modal se dibuja.
  confirmar: null,
  podioPaso: 0,      // 0 = oculto, 1 = 3.º, 2 = 2.º, 3 = 1.º
  miRespuesta: null, // { roundId, idx } — lo que este teléfono ya contestó
  // Qué juego está elegido. El menú lo fija al pulsar una tarjeta, y el
  // resto de la app pregunta por esto en vez de suponer que es siempre
  // selección simple.
  juegoElegido: 'seleccion-simple',
  // Juego de la sala que ya está abierta: viene del servidor y manda sobre
  // lo elegido en el menú mientras la partida exista.
  juegoSala: 'seleccion-simple',
  // Pulsación en curso: el botón negro se apaga al instante y se corrige
  // cuando el servidor contesta. Sin esto, con el sondeo de 1 400 ms el
  // jugador pulsa dos veces porque no ve nada pasar.
  enviandoPulso: false,
  rechazoPulso: null,
  /* Reintento en segundo plano de la pulsación. Un toque por ronda: al primer
   * toque `pulsoPendiente` se queda en true aunque el envío siga intentando,
   * y el botón no vuelve a aceptar toques. El toque cuenta desde que se
   * pulsó, no desde que llegó: es lo único coherente cuando la red falla,
   * aunque el tiempo registrado sea el de llegada. */
  reintentandoPulso: false,
  pulsoPendiente: false,
  pulsoRonda: null,
  // Última variante de felicitación mostrada, para no repetirla seguida.
  felicitaActual: null,
  felicitaAnterior: null,
  // Juicio en curso en el panel del presentador: { answerId, nombre }.
  juicio: null,
  cantidadPreguntas: 10,
  segundosRonda: 15,   // duración de cada pregunta (5–30)
  // Mando del sondeo del televisor. Existe para poder soltarlo: un sondeo
  // que nadie detiene sigue consultando desde una pantalla ya abandonada.
  tv: null,
  // Lo que la persona ya escribió en la pantalla de entrada. Se guarda
  // porque cada aviso vuelve a dibujar el formulario y, sin esto, un error
  // como «Esa sala no existe» borraba el código recién dictado.
  formJoin: { codigo: null, nombre: '' },
  /* Cuando alguien intenta entrar con el codigo de una sala que ya cerro.
     Se guarda el codigo para nombrarla y para no borrarlo del campo: la
     persona querra corregirlo, no escribirlo de nuevo. */
  entradaRechazada: null,
  // Lo mismo para el código del televisor: un código mal escrito no debe
  // desaparecer del campo al mostrar el error.
  formTV: { codigo: null },

  // --- administración (temas y preguntas) ---
  temas: [],           // [{ id, name, questions }]
  temasCargados: false, // evita volver a pedir la lista en cada render
  cargaTemas: null,     // identifica la consulta pública vigente
  temaElegido: null,   // id del tema de la partida
  adminClave: null,    // clave exclusiva de esta visita a Configuración
  visitaConfig: null,
  claveTemas: null,     // válida solo mientras esté abierto el flujo de Temas
  hashVista: null,
  visita: null,
  creandoSala: false,
  hostAutorizado: false,
  recuperacionHost: null,
  salaHostEnMemoria: null,
  modal: null,         // { tipo, ...datos } o null
  adminError: null,    // mensaje de error dentro del modal
  preguntasTema: [],   // preguntas del tema abierto en el modal
  editarPregunta: null, // pregunta que se está editando (null = nueva)
  /* Editor de versículos. `versiculosTema` son los del tema abierto;
   * `editor` es el estado puro de editor-versiculo.js (palabras, ocultas,
   * historial) y `modoOcultar` dice si el próximo toque en una palabra la
   * tapa. */
  versiculosTema: [],
  editor: null,
  modoOcultar: false,
  ayudaOcultar: false,   // si el globo del «?» está abierto
  editarVersiculo: null,

  // --- marca compartida: lema, portada y tema visual ---
  marca: null,
  cargaMarca: null,
  marcaCompleta: false,
  relojMarca: null,
  versionMarca: 0,
  vueltaMarcaHistorial: null,
  temaBorrador: null,
  salidaTema: null,
  /* ¿Hay clave maestra configurada en el servidor?
   * `null` = todavia no se sabe. Se pregunta al entrar a configuraciones.
   * Importa porque una instalacion nueva NO TIENE clave, y la pantalla donde se
   * crea la primera es justamente la que la clave protege: cerrarla sin saber
   * esto dejaria la app sin ninguna puerta de entrada. */
  claveConfigurada: null,
  clavePreguntada: false, // la consulta se hace una sola vez
  /* Salas abiertas para la pantalla de configuraciones.
   * `null` = todavia no se sabe. Es distinto de una lista vacia, que si dice
   * «no hay ninguna». Confundirlos pinta «no hay salas» mientras la consulta
   * va en camino, y una sala olvidada se queda abierta toda la noche. */
  salasAbiertas: null,
  cargandoSalas: false,
  errorSalas: null,
  /* A que vista se queria entrar cuando se pidio la clave. Se guarda para
   * llevarla alli despues de acertar, en vez de dejar a la persona en el menu
   * teniendo que acordarse de donde iba. */
  vistaPendiente: null,
  // El lema se edita EN EL MENÚ. `editandoLema` es el texto que se está
  // escribiendo; `null` significa que se ve como texto normal.
  editandoLema: null,
  // El primer toque solo señala. Hace falta recordarlo entre un render y el
  // otro: si viviera en el DOM, cualquier redibujado lo borraría y el segundo
  // toque nunca llegaría a contar.
  lemaSenalado: false,
  // Borrador del cambio en curso: qué se está cambiando y con qué valor.
  // La clave se pide DESPUÉS de editar, así que el valor tiene que esperar
  // en algún lado mientras se escribe la clave.
  marcaPendiente: null // { tipo: 'lema'|'portada', valor }
};

/*
 * El lema y la portada que trae el CÓDIGO. La base arranca vacía a propósito:
 * así una instalación nueva se ve igual que siempre sin que nadie configure
 * nada, y `null` en la base significa «usa esto».
 */
const LEMA_ORIGINAL = '2 Corintios · Concurso de preguntas';
const PORTADA_ORIGINAL = 'public/img/portada.webp';

/** El lema que hay que mostrar: el guardado, o el del código. */
function lemaMostrado() {
  const guardado = app.marca && typeof app.marca.lema === 'string' ? app.marca.lema.trim() : '';
  return guardado || LEMA_ORIGINAL;
}

/**
 * La portada que hay que mostrar.
 *
 * La guardada viene en base64 dentro del JSON. Se le arma el prefijo `data:`
 * para que el navegador la dibuje como cualquier imagen. Si no hay guardada,
 * se usa el archivo del proyecto.
 */
function portadaMostrada() {
  const guardada = app.marca && typeof app.marca.portada === 'string' ? app.marca.portada : '';
  return guardada ? prefijoData(guardada) : PORTADA_ORIGINAL;
}

/*
 * SI LA PORTADA ES ANCHA O ALTA, MARCADO EN EL PROPIO ELEMENTO.
 *
 * DECISION DE DISENO, no cita: en menu horizontal, si la imagen de portada es
 * horizontal se deja con letterboxing para que se vea completa; si es vertical
 * no hace falta.
 *
 * El CSS no puede mirar la proporcion de una imagen: `object-fit: contain` y
 * `cover` son decisiones fijas. Hay que preguntarle a la imagen ya cargada
 * cual es su forma, y eso se marca aqui, en `data-forma`.
 *
 * Se corre cada vez que se pinta porque la portada se puede cambiar desde el
 * lapiz, y la nueva puede tener otra forma. Es idempotente: siempre reescribe
 * el atributo a partir de la imagen que este cargada.
 */
/**
 * Arranca los orbes de espera que haya en pantalla.
 *
 * Se para el anterior antes de crear el nuevo: dos animaciones sobre el mismo
 * canvas se pelean y la vieja sigue viva aunque su canvas ya no exista.
 */
/**
 * Arranca los seis orbes de «Conectando…».
 *
 * TODOS CON EL MISMO MODELO, sorteado una sola vez. Lo declara el artboard
 * `design/completo/03-sala-espera.html`: un solo modelo para los seis, elegido
 * entre los aleatorios que hay para escoger. Se sortea entre los que
 * `lib/orbe.js` dibuja de verdad de forma distinta, para que dos visitas no se
 * vean iguales sin que la fila parezca un revoltijo.
 *
 * Los seis se guardan en `app.orbesFila` para poder pararlos juntos: dejar
 * animaciones vivas en una vista abandonada gasta bateria sin que nadie mire.
 */
function arrancarOrbesFila(raiz) {
  const fila = (raiz || document).querySelector('.orbes-fila');
  if (!fila) return;
  const lienzos = [...fila.querySelectorAll('canvas')];
  if (!lienzos.length) return;

  if (app.orbesFila) { app.orbesFila.forEach(o => o && o.parar()); }
  app.orbesFila = [];

  /* Cuatro modelos distintos de verdad. `solving` y `shaping` no entran: en
     `pintarFotograma` caen al dibujo por defecto y la fila mentiria diciendo
     que hay variedad donde no la hay. */
  const MODELOS = ['orbits', 'globe', 'wave', 'ribbon'];
  const estado = MODELOS[Math.floor(Math.random() * MODELOS.length)];

  for (const canvas of lienzos) {
    // `animar` recibe el estado por su nombre de MODOS, no el modo directo.
    const nombre = Object.keys(MODOS).find(k => MODOS[k] === estado) || 'working';
    app.orbesFila.push(animar(canvas, { estado: nombre, tamano: 34 }));
  }
}

function arrancarOrbes(raiz) {
  const caja = (raiz || document).querySelector('.orbe-espera');
  if (!caja) return;
  const canvas = caja.querySelector('canvas');
  if (!canvas) return;
  if (app.orbe) { app.orbe.parar(); app.orbe = null; }
  /* EL TAMANO SALE DE LA CAJA, no de un 64 fijo.
     El globo se agranda al tamano de su caja. Se mide el globo ya
     escrito en el DOM y se pinta a ese lado. Se fija en PIXELES DEL CANVAS y no
     por CSS: escalar por CSS deja los puntos borrosos.
     El minimo y el maximo evitan dos extremos: un canvas de 0 px no se ve, y
     uno gigante cuesta memoria en un aparato de 2 GiB. */
  const globo = caja.querySelector('.orbe-globo') || caja;
  const cajaMedida = globo.getBoundingClientRect();
  const lado = Math.round(Math.min(cajaMedida.width || 0, cajaMedida.height || 0));
  const tamano = lado >= 48 ? Math.min(lado, 320) : 64;
  app.orbe = animar(canvas, { estado: caja.dataset.orbe || 'working', tamano });
}

function marcarFormaPortada(raiz) {
  const img = (raiz || document).querySelector('.portada img');
  if (!img) return;
  const marcar = () => {
    // Hasta que la imagen no tiene medidas no se sabe nada: no se marca.
    if (!img.naturalWidth || !img.naturalHeight) return;
    img.dataset.forma = img.naturalWidth >= img.naturalHeight ? 'ancha' : 'alta';
  };
  marcar();
  // Si aun no cargo, se marca cuando cargue (una sola vez por elemento).
  if (!img.dataset.forma && !img.dataset.esperandoForma) {
    img.dataset.esperandoForma = '1';
    img.addEventListener('load', () => {
      delete img.dataset.esperandoForma;
      marcar();
    }, { once: true });
  }
}

const CLAVE_SESION = 'desafio-biblico-sesion';
// El juego elegido en el menú sobrevive a entrar a cualquier vista y a
// recargar la página. Sin esto, volver al menú devolvía siempre a selección
// simple y el presentador tenía que reelegir cada vez.
const CLAVE_JUEGO = 'desafio-biblico-juego';
// La sala del presentador se guarda aparte: si refresca, debe volver a SU
// sala con sus participantes, no encontrarse el panel vacío.
const CLAVE_HOST = 'desafio-biblico-host';
/* La sala que este aparato está mirando como televisor. Sin esto, recargar la
   pantalla del televisor devolvía al formulario de código, que es justo lo que
   no debe pasar: la tele está colgada mostrando la partida y nadie va a
   caminar hasta ella a escribir el código otra vez. */
const CLAVE_TV = 'desafio-biblico-tv';

function guardarSesion() {
  try {
    if (app.yo) localStorage.setItem(CLAVE_SESION, JSON.stringify(app.yo));
    else localStorage.removeItem(CLAVE_SESION);
  } catch { /* modo privado: la sesión vive solo en memoria */ }
}

function guardarJuego(slug) {
  try { localStorage.setItem(CLAVE_JUEGO, String(slug)); }
  catch { /* modo privado: la elección vive solo en memoria */ }
}

/**
 * El juego guardado, o null si no hay ninguno válido.
 *
 * Se valida contra la lista de juegos conocidos: si el almacenamiento trae
 * basura o el slug de un juego que ya no existe, se ignora en vez de dejar
 * la app en un estado que ninguna pantalla sabe dibujar.
 */
function leerJuego() {
  const VALIDOS = ['seleccion-simple', 'completar-versiculo'];
  try {
    const guardado = localStorage.getItem(CLAVE_JUEGO);
    return VALIDOS.includes(guardado) ? guardado : null;
  } catch { return null; }
}

function leerSalaHost() {
  if (app.salaHostEnMemoria) return app.salaHostEnMemoria;
  try {
    const sala = JSON.parse(localStorage.getItem(CLAVE_HOST) || 'null');
    return sala?.roomId && sala?.hostToken ? sala : null;
  } catch { return null; }
}

function leerSesion() {
  try {
    return JSON.parse(localStorage.getItem(CLAVE_SESION) || 'null');
  } catch { return null; }
}

/* ------------------------------------------------------------------ */
/* Componentes reutilizables                                           */
/* ------------------------------------------------------------------ */

function ayuda(texto) {
  return `<span class="ayuda" tabindex="0" role="button"
    aria-label="Ayuda: ${esc(texto)}" data-tip="${esc(texto)}">?</span>`;
}

function avisoHTML() {
  if (!app.aviso) return '';
  return `<div class="aviso ${app.aviso.tipo}">${esc(app.aviso.texto)}</div>`;
}

/**
 * Barra de salida. Toda pantalla la lleva: ninguna vista deja al usuario
 * sin camino de vuelta.
 */
function barraVolver({ aMenu = true, salirHost = false, extra = '' } = {}) {
  const volver = salirHost
    ? `<button class="boton boton-secundario" data-accion="salir-host">← Menú</button>`
    : `<button class="boton boton-secundario" data-ir="menu">← Menú</button>`;
  return `<div class="fila-entre barra-volver">${volver}${extra}</div>`;
}

function ponerAviso(tipo, texto, ms = 4000) {
  app.aviso = { tipo, texto };
  render();
  if (ms) setTimeout(() => { app.aviso = null; render(); }, ms);
}

/**
 * Quita el aviso que hay ahora.
 *
 * Hace falta para los avisos SIN caducidad (`ms = 0`), como «reintentando…»:
 * si no se quitan al reconectar, el presentador se queda leyendo un error que
 * ya no es cierto mientras su partida funciona.
 */
function quitarAviso() {
  if (!app.aviso) return;
  app.aviso = null;
  render();
}

/**
 * Motivo del cierre para mostrar en pantalla, o null si lo cerró el
 * presentador (ahí se usa el texto de siempre).
 */
function motivoCierre(est) {
  if (est?.closeReason === 'inactividad') {
    return 'La sala se cerró sola porque el presentador estuvo 30 minutos sin actividad.';
  }
  return null;
}

/**
 * Saca al jugador de una sala que cerró el SERVIDOR por inactividad.
 *
 * Es distinto de que el presentador pulse «Menú»: ahí él decidió, y el
 * jugador merece saber por qué se quedó sin partida. Antes de esto, una
 * sala abandonada dejaba el teléfono en «espera la respuesta» para
 * siempre, sin explicación y sin camino de vuelta.
 *
 * El aviso NO se borra solo (`ms = 0`): es la única explicación que va a
 * recibir. Si desapareciera a los cuatro segundos, el jugador volvería al
 * menú sin entender nada.
 *
 * Devuelve true si expulsó, para que quien llama sepa que ya navegó.
 */
function expulsarSiCerradaPorInactividad(est) {
  if (!est || est.status !== 'closed') return false;
  const motivo = motivoCierre(est);
  if (!motivo) return false;

  app.yo = null;
  app.cliente?.cerrar?.();
  app.cliente = null;
  app.estado = null;
  guardarSesion();

  ponerAviso('espera', motivo, 0);
  ir('menu');
  return true;
}

/**
 * Ejecuta una acción del presentador y muestra su error, si lo hay.
 *
 * `await` es obligatorio aunque el modo local responda al instante: en la
 * nube `abrir`, `iniciar`, `saltar`… devuelven una promesa. Sin esperarla,
 * `if (e)` comparaba una PROMESA contra la verdad, que siempre es cierta, y
 * el aviso de error acababa pintando «[object Promise]» en pantalla.
 *
 * Se aceptan las tres formas que devuelven los transportes: 
 * null (todo bien), un texto (el error) o { error }.
 */
async function accionHost(nombre, ...args) {
  try {
    const r = await app.host?.[nombre]?.(...args);
    const error = typeof r === 'string' ? r : (r?.error ?? null);
    if (error) ponerAviso('error', traducirError(error));
    return error;
  } catch (e) {
    const texto = e?.message ?? 'Algo salió mal.';
    ponerAviso('error', traducirError(texto));
    return texto;
  }
}

/*
 * `traducirError` vive ahora en `lib/conexion.js`: es una tabla de datos, no
 * logica de pantalla, y asi puede tener pruebas. Antes vivia aqui y ninguna
 * suite la alcanzaba, porque ninguna importa `app.js`.
 */

/* ------------------------------------------------------------------ */
/* VISTA: menú                                                         */
/* ------------------------------------------------------------------ */

/**
 * El lema del menú, que se edita con DOS toques.
 *
 * Dos toques y no un doble clic, y la diferencia importa: un doble clic es un
 * gesto único que el navegador arma por su cuenta (dos clics en menos de medio
 * segundo) y que en un teléfono no existe. Acá el primer toque SEÑALA —el
 * texto queda marcado, y se ve que está seleccionado— y el segundo lo
 * convierte en un campo editable. Así funciona igual con dedo que con mouse,
 * y de paso se avisa antes de abrir un campo de escritura, que en una pantalla
 * táctil es un cambio grande.
 *
 * El orden que se pidió, y que no se puede invertir:
 *   1. se edita el texto;
 *   2. se pide la clave maestra;
 *   3. si es correcta se aplica; si no, no;
 *   4. en los dos casos se guarda lo escrito y el campo vuelve a ser texto.
 */
/**
 * «Juego: …» debajo del lema.
 *
 * Dice en una línea qué juego se va a lanzar, porque los tres botones de
 * abajo (presentador, participante, televisor) cambian de comportamiento
 * según esto. Sin el rótulo, el presentador no tiene forma de saber en qué
 * juego va a crear la sala.
 */
function juegoActualHTML(juegos) {
  const j = juegos.find(x => x.slug === app.juegoElegido);
  if (!j) return '';
  return `
    <p class="menu-juego-actual">
      <span class="rotulo">Juego:</span>
      <span class="valor">${esc(j.nombre)}</span>
    </p>`;
}

function lemaHTML() {
  const editando = app.editandoLema !== null;

  if (editando) {
    return `
      <form class="menu-lema-editor" data-form="lema">
        <input id="in-lema" name="lema" type="text" value="${esc(app.editandoLema)}"
               maxlength="120" autocomplete="off" enterkeyhint="done"
               aria-label="Texto del menú">
        <div class="fila" style="gap:.5rem; margin-top:.5rem">
          <button type="button" class="boton boton-secundario" data-accion="cancelar-lema">
            Cancelar
          </button>
          <button type="submit" class="boton boton-oro">Guardar</button>
        </div>
      </form>`;
  }

  const marcado = app.lemaSenalado === true;
  return `
    <p class="menu-lema${marcado ? ' señalado' : ''}" data-accion="editar-lema"
       role="button" tabindex="0"
       aria-label="${marcado ? 'Toca otra vez para editar el texto' : 'Texto del menú'}">
      ${esc(lemaMostrado())}
    </p>`;
}

/* LA LISTA DE JUEGOS VIVE AQUI, no dentro de `vistaMenu`.
 *
 * La usa el menu para dibujar las tarjetas, y la cabecera del presentador para
 * decir QUE juego se esta jugando. Duplicarla seria dos listas que se separan
 * en cuanto se agregue un juego.
 */
/*
 * «JUEGO» Y SU NOMBRE, ARRIBA A LA DERECHA DEL PANEL DEL PRESENTADOR.
 *
 * DECISION DE DISENO, no cita: en presentador, horizontal y vertical, «Juego»
 * va arriba a la derecha de la pantalla y debajo, en una segunda fila, el
 * nombre del juego.
 *
 * Son DOS filas de verdad, no un texto con un separador: la palabra es la
 * etiqueta, el nombre es el dato, y se leen en jerarquia. `aria-label` en el
 * contenedor para que un lector de pantalla lo diga de corrido en vez de leer
 * dos fragmentos sueltos.
 */
function rotuloJuego() {
  const nombre = nombreDelJuegoElegido();
  if (!nombre) return '';
  return `
    <div class="rotulo-juego" aria-label="${esc('Juego: ' + nombre)}">
      <span class="rotulo">Juego</span>
      <span class="nombre-juego">${esc(nombre)}</span>
    </div>`;
}

const JUEGOS = [
  { slug: 'seleccion-simple', icono: '🎯', nombre: 'Selección simple',
    desc: 'Una pregunta, 4 opciones y una sola correcta.', listo: true },
  { slug: 'completar-versiculo', icono: '📖', nombre: 'Completar el versículo',
    desc: 'Un versículo con palabras tapadas. Pulsa para tomar el turno.', listo: true },
  { slug: 'respuesta-abierta', icono: '💬', nombre: 'Respuesta abierta',
    desc: 'El presentador lee y cada quien escribe.', listo: false }
];

/* El nombre visible del juego elegido. Si el slug guardado ya no existe (una
   partida vieja, un juego retirado), devuelve null y la cabecera no dibuja el
   bloque: mejor sin dato que con uno inventado. */
function nombreDelJuegoElegido() {
  const j = JUEGOS.find(x => x.slug === app.juegoElegido);
  return j ? j.nombre : null;
}

/** Select para cambiar de juego desde el panel del presentador, sin volver al menú.
   Primera fila: «Nombre del juego». Segunda fila: el <select> con el nombre
   del juego elegido. Al cambiar, se actualiza el juego y se redibuja el panel.
   Ambas filas con text-fitting 1+1 (una fila + una de gracia). */
function selectorJuegoHostHTML() {
  const opciones = JUEGOS
    .filter(j => j.listo)
    .map(j => `<option value="${j.slug}"${j.slug === app.juegoElegido ? ' selected' : ''}>${esc(j.nombre)}</option>`)
    .join('');
  return `
    <div class="select-juego-host">
      <span class="rotulo">Nombre del juego</span>
      ${/* EL ENVOLTORIO DIBUJA LA FLECHA.
           El select del nombre del juego no lleva caja (es una linea de
           cabecera), y sin flecha se lee como texto muerto: nadie descubre
           que se puede tocar. La flecha va aqui y no en el select para no
           depender del estilo global de los select, que este bloque no usa. */''}
      <span class="fila-host-select">
        <select class="juego-host-select" data-accion="cambiar-juego-host">${opciones}</select>
      </span>
    </div>`;
}

/** El estado de la conexión, como etiqueta.
 *
 * Va en el PIE y no en la cabecera. Medido en 390x844: en la cabecera del
 * panel del presentador, «← Menú» 153 px + esta etiqueta 62 px + el bloque del
 * Hero 250 px = 465 px en 358 disponibles. La etiqueta era la que robaba el
 * ancho, y el Hero pagaba la cuenta encogiendo la letra o bajando a su propio
 * renglón. Abajo no compite con nada: es información de estado, y ahí se lee. */
function estadoConexionHTML() {
  return `<span class="fila chico estado-conexion">
        <span class="punto-vivo"></span> En línea
      </span>`;
}

function vistaMenu() {
  const juegos = JUEGOS;
  const disponibles = juegos.filter(j => j.listo).length;

  /* «Sin modo local» medía `esLocalDisponible()`, que comprueba si el navegador
     soporta BroadcastChannel: NO mide la conexion. El aviso hablaba de otra
     cosa. Ahora se pregunta lo que de verdad importa y se dice QUE se puede
     jugar igual. */
  const hayRed = estadoConexion() === 'con';
  /* `sinRed`: lo que el modo local puede servir de verdad. Solo
     `seleccion-simple`, porque `crearHostLocal({ preguntas })` recibe
     preguntas y nada más; los versículos de «Completar el versículo» viven en
     Supabase. Prometer ese juego sin red mandaría al presentador a una sala
     vacía. */
  const resumen = resumenSinConexion({
    banco: BANCO, juegos, sinRed: ['seleccion-simple']
  });
  const textoRed = hayRed ? null : avisoSinConexion(resumen);
  const avisoRed = textoRed
    ? `<div class="aviso info" style="margin-top:.4rem">${esc(textoRed)}</div>`
    : '';

  return `
    <div class="menu-lienzo">
    <header class="menu-cabecera">
      <div class="portada">
        <img src="${portadaMostrada()}" alt="Desafío Bíblico 2026 — 2 Corintios"
             fetchpriority="high" decoding="async">
        <!-- El lápiz va en la esquina superior derecha DE LA IMAGEN, no de la
             pantalla. Es una silueta sin fondo para que no tape la portada, y
             pide la clave maestra antes de abrir el explorador. -->
        <button type="button" class="lapiz-portada" data-accion="cambiar-portada"
                aria-label="Cambiar la imagen del menú"
                title="Cambiar la imagen del menú">
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 0 0 0-1.41l-2.34-2.34a1 1 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/>
          </svg>
        </button>
      </div>
    </header>

    <main class="crecer columna menu-cuerpo">
      <div class="menu-titulo">
        <span aria-hidden="true">🏆</span>
        <h1>DESAFÍO BÍBLICO</h1>
        <span aria-hidden="true">⭐</span>
      </div>
      ${lemaHTML()}
      ${juegoActualHTML(juegos)}

      ${/*
        El menú es donde aterriza el jugador cuando el servidor cierra la
        sala por inactividad. Sin este hueco, el aviso con el motivo se
        guardaba en el estado y no se dibujaba en ninguna parte: el jugador
        llegaba al menú sin saber por qué había salido de la partida.
      */''}
      ${avisoHTML()}

      <div class="menu-acciones">
        ${/*
          LO DEL PRESENTADOR NO SE MUESTRA SIN CLAVE.

          REGLA DEL PROYECTO: todo lo relacionado al proyecto —menu de crear
          salas, panel del presentador, configuracion y presentacion— esta
          oculto antes de la autenticacion.

          Pero UNA puerta tiene que quedar a la vista: si se esconden todas,
          no hay forma de autenticarse y la app se queda sin entrada. La que
          queda es esta, y no navega: pide la clave y, al acertar, lleva al
          panel. Las demas aparecen recien despues, con `acceso.js` ya
          consultado.

          Son TRES estados, no dos, y por eso son tres ramas:
          - con clave y ya verificada: «Soy presentador», que navega;
          - con clave sin verificar: «Entrar como presentador», que la pide;
          - sin ninguna clave configurada: «Crear la clave», que va derecho a
            configuraciones. Pedir una clave que no existe no tendria salida.
          Si el primer caso y el tercero dibujaran el mismo boton, ademas,
          habria dos botones llevando al mismo sitio en el primer arranque. */''}
        ${!hayNube ? '' : app.claveConfigurada === false
          ? `<button class="boton-grande boton-oro" data-ir="config">
          🔑 Crear la clave de acceso
        </button>`
          : `<button class="boton-grande boton-oro" data-ir="host">
          🎤 Soy presentador
        </button>`}
        <button class="boton-grande boton-contorno" data-ir="join">
          🙋 Jugar como participante
        </button>
        ${/* SIN RED NO SE OFRECE EL TELEVISOR.
             Christian, artboard 01: en el menu sin conexion solo quedan dos
             botones, presentador y participante.
             El televisor necesita la NUBE, y la nube necesita dos cosas
             distintas que aqui se confundian:
               - `hayNube`: si Supabase esta configurado (estatico, siempre true
                 en produccion);
               - `hayRed`: si hay conexion AHORA (dinamico).
             Sin red, `vistaTV()` no muestra un televisor: muestra un aviso de
             que hace falta el modo en linea. Ofrecer un boton que lleva a un
             «no se puede» es peor que no ofrecerlo.
             Se exigen LAS DOS. Comprobar solo `hayNube` no ocultaba nada nunca
             -esta fijo en true-, asi que el cambio no hacia nada. */''}
        ${hayNube && hayRed ? `<button class="boton-grande boton-contorno" data-ir="tv">
          📺 Pantalla para el televisor
        </button>` : ''}
        ${hayNube && app.claveConfigurada !== false ? `<button class="boton-grande boton-contorno" data-ir="config">
          ⚙️ Configuraciones
        </button>` : ''}
      </div>

      <h2 class="menu-seccion">
        ${disponibles} juego${disponibles === 1 ? '' : 's'} disponible${disponibles === 1 ? '' : 's'}
      </h2>

      <div class="menu-juegos">
        ${juegos.map(j => `
          <button class="juego-tarjeta${j.listo ? ' listo' : ''}${
                  j.slug === app.juegoElegido ? ' elegido' : ''}"
                  ${j.slug === app.juegoElegido ? 'aria-current="true"' : ''}"
                  ${j.listo ? `data-accion="elegir-juego" data-juego="${j.slug}"` : 'disabled'}>
            <span class="icono" aria-hidden="true">${j.icono}</span>
            <span class="texto">
              <span class="nombre">${esc(j.nombre)}</span>
              <span class="desc">${esc(j.desc)}</span>
            </span>
            <span class="insignia">${
              j.listo
                ? (j.slug === app.juegoElegido ? 'Seleccionado' : 'Elegible')
                : 'Pronto'
            }</span>
          </button>`).join('')}
      </div>

      <footer class="menu-pie">
        <span>v1.0</span>
        <span class="fila" style="gap:.35rem">
          <span class="punto-vivo${hayRed ? '' : ' apagado'}"></span>
          ${hayRed ? 'Con conexión' : 'Sin conexión'}
        </span>
      </footer>
      ${avisoRed}
    </main>
    </div>`;
}

/* ------------------------------------------------------------------ */
/* Completar el versículo: piezas que las pantallas necesitan          */
/* ------------------------------------------------------------------ */

/** Mi pulso en la ronda actual, o null si no pulsé. */
function pulsoPropio(s) {
  const v = versiculoDesdeServidor(s);
  const yo = app.yo?.playerId;
  if (!v || !yo) return null;
  return v.pulsos.find(p => p.playerId === yo) ?? null;
}

/**
 * La variante de felicitación que corresponde MOSTRAR ahora.
 *
 * Se fija una sola vez por ronda y se guarda: si se sorteara en cada
 * dibujado, el sondeo la cambiaría cada segundo y el mensaje parpadearía
 * entre seis frases distintas.
 */
function felicitaPara(s, miPulso) {
  const v = versiculoDesdeServidor(s);
  if (!v?.completo || miPulso?.veredicto !== 'correcto') {
    app.felicitaActual = null;
    return null;
  }
  if (!app.felicitaActual) {
    app.felicitaActual = felicitacion(Math.random(), app.felicitaAnterior ?? null);
    app.felicitaAnterior = app.felicitaActual;
  }
  return app.felicitaActual;
}

/**
 * ¿La ventana está en horizontal?
 *
 * Lo decide el ASPECTO de la ventana, no el ancho: el panel del presentador
 * cambia de forma en acostado (844x390 es horizontal aunque sea mas ancho
 * que alto, y 390x844 es vertical aunque sea mas estrecho). La misma
 * pregunta que hace el CSS en su regla de acostado, para que el marcado y
 * la hojamium digan lo mismo.
 */
function esHorizontal() {
  return typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(min-aspect-ratio: 1/1)').matches;
}

/**
 * Panel del presentador para completar el versículo.
 *
 * El presentador es el árbitro: aquí SÍ se ven las palabras ocultas. Es la
 * única pantalla donde eso es correcto.
 */
function panelVersiculo(estado) {
  const r = estado?.round;
  const v = versiculoDesdeServidor(estado);
  // Una sola fuente: el estado que ya tradujo el servidor.
  const huecos = estado?.huecos ?? [];
  // En sala de espera el panel no puede ser una pantalla sin salida: por eso
  // el QR, el código y la lista van arriba siempre, haya ronda o no.
  const jugando = (estado?.players ?? []).filter(p => !p.waiting && !p.kicked);

  const cabecera = `
    <div class="fila-entre">
      <button class="boton boton-secundario" data-accion="pedir-cerrar-sala">← Menú</button>
      ${selectorJuegoHostHTML()}
    </div>`;

  const entorno = `
    <div class="sala-cabecera">
      <div class="qr-caja" title="Escanéalo para entrar a la sala">
        ${qrSala(estado.code)}
      </div>
      <div class="sala-datos">
        <span class="mini tenue">Código de la sala</span>
        <div class="codigo-sala">${esc(estado.code ?? '')}</div>
        <span class="chico tenue">
          ${jugando.length} participante${jugando.length === 1 ? '' : 's'}
        </span>
        <span class="mini tenue">Escanea el QR o escribe el código</span>
      </div>
    </div>
  `;

  // La lista va al final de la pantalla, debajo del botón: primero se ve el
  // código, luego lo que hay que hacer, y abajo quién llegó. Mismo orden que
  // selección simple.
  /* Reusa la lista de participantes que ya existe (`.lista-jugadores` y
     `.nombre-j`), con su estilo y su rejilla. Inventar clases nuevas para lo
     mismo dejó la lista sin CSS: se dibujaba cruda, sin separación, y
     parecía que los participantes no estaban. */
  const lista = `
    <div class="columna" style="gap:.4rem">
      <h3 style="font-size:var(--t-sm); margin:0">Participantes</h3>
      ${jugando.length === 0
        ? '<p class="mini tenue">Nadie ha entrado todavía. Comparte el código.</p>'
        /* SIN botón de expulsar. En el panel de este juego la lista es
           informativa: dice quién está y cuántos puntos lleva. Retirar a
           alguien en mitad de un versículo deja huecos que nadie va a
           reclamar y puntos que ya se pagaron. Para cortar la partida está
           «Terminar juego», que cierra la sala de una vez.
           Puntos y nombre ocupan las dos columnas que quedan, sin dejar el
           hueco vacío del botón: se ancla el marcador a la última. */
        : `<ul class="lista-jugadores">${jugando.map(p => `
            <li>
              <span class="nombre-j">${esc(p.name)}</span>
              <span class="chico tenue" style="grid-column:-2/-1; text-align:right">${p.score ?? 0} pt${(p.score ?? 0) === 1 ? '' : 's'}</span>
            </li>`).join('')}</ul>`}
    </div>`;

  // Lobby: la sala existe y espera. Mismo orden que selección simple —
  // código y QR, aviso de que está lista, el botón que ABRE el presentador,
  // y abajo la lista de quién entró. Nada se abre solo.
  if (!r) {
    return `
      ${cabecera}
      <main class="crecer columna panel-host">
        ${entorno}
        ${avisoHTML()}
        <div class="columna" style="gap:.8rem; margin-top:.5rem">
          <div class="aviso info">
            Lista para empezar: ${app.cantidadPreguntas} versículos preparados.
          </div>
          <button class="boton-grande" data-accion="abrir">Empezar el primer versículo</button>
        </div>
        ${lista}
      </main>`;
  }

  const nHuecos = v?.huecosTotales ?? 0;
  const listos = v ? v.revelados.length : 0;

  /* EN ACOSTADO, «PAUSAR» BAJO EL VERSICULO, A LA IZQUIERDA.
     Artboard `design/completo/05-presentador.html`, comentario `01lotrmf`:
     «reubicalo debajo a la izquierda del versiculo. Y desplaza el versiculo
     un poco mas hacia arriba para que no se choquen sus cajas».

     El boton cambia de COLUMNA, asi que esto no se puede resolver con CSS:
     hay que moverlo en el marcado. En vertical se queda donde estaba, junto
     a «Cerrar pulsaciones», que es como lo dibuja el artboard en vertical.

     `esHorizontal()` pregunta lo mismo que la regla de acostado del CSS, para
     que el marcado y la hoja no se contradigan. */
  const botonPausar = `<button class="boton boton-secundario pausa-abajo"
            data-accion="pausar">${estado.paused ? '▶ Reanudar' : '⏸ Pausar'}</button>`;
  const pausarEnElVersiculo = r.state === 'open' && esHorizontal();

  let controles = '';
  if (r.state === 'prepared' || r.state === 'open') {
    controles = r.state === 'prepared'
      ? `<div class="fila-botones">
           <button data-accion="iniciar">▶ Soltar temporizador (${estado.roundSeconds ?? 15} s)</button>
         </div>
         <div class="fila-botones">
           <button class="boton-secundario" data-accion="cambiar-pregunta">🔄 Cambiar versículo</button>
         </div>`
      : `<div class="fila-botones">
           ${pausarEnElVersiculo
             ? '<button data-accion="cerrar-pulsaciones">Cerrar pulsaciones</button>'
             : `<button class="boton-secundario" data-accion="pausar">${estado.paused ? '▶ Reanudar' : '⏸ Pausar'}</button>
                <button data-accion="cerrar-pulsaciones">Cerrar pulsaciones</button>`}
         </div>
         <div class="fila-botones">
           <button class="boton-secundario" data-accion="cambiar-pregunta">🔄 Cambiar versículo</button>
         </div>`;
  } else if (r.state === 'juicio') {
    const turno = v?.contestando;
    controles = `
      ${turno
        ? `<div class="aviso turno">🎤 Le toca a ${esc(turno.nombre)} · fue el ${turno.orden} en pulsar</div>`
        : `<div class="aviso neutro">Nadie pulsó esta ronda.</div>`}
      ${turno ? `
      <div class="fila-botones">
        <button class="boton-peligro" data-accion="sentenciar-mal">❌ Incorrecto</button>
        <button data-accion="sentenciar-bien">✅ Correcto</button>
      </div>` : ''}
      <div class="fila-botones">
        <button class="boton-secundario" data-accion="deshacer-sentencia">↶ Deshacer</button>
        <button class="boton-secundario" data-accion="cerrar-pregunta">Cerrar pregunta</button>
      </div>`;
  } else {
    controles = `
      <div class="fila-botones">
        <button class="boton-secundario" data-accion="deshacer-sentencia">↶ Deshacer</button>
        <button data-accion="abrir">Siguiente versículo →</button>
      </div>`;
  }

  return `
    ${cabecera}
    <main class="crecer columna panel-host">
      ${entorno}
      ${avisoHTML()}

      <div class="fila-entre">
        ${r.reference ? `<span class="mini tenue">${esc(r.reference)}</span>` : '<span></span>'}
        <span class="mini tenue">
          ${listos} de ${nHuecos} palabras a la vista
          ${ayuda('Cuántas de las palabras ocultas de este versículo ya se destaparon. '
                + 'El presentador las ve todas subrayadas; los participantes solo ven las destapadas.')}
        </span>
      </div>

      ${r.state === 'open' && !estado.paused
        ? relojHTML(E.restanteMs({
            openedAt: r.openedAt, pausedAt: r.pausedAt,
            pausedTotal: r.pausedTotal, durationMs: r.deadlineMs
          }), r.deadlineMs, 'reloj')
        : ''}

      ${/*
        El presentador ve el versículo COMPLETO, con las palabras ocultas
        subrayadas: eso le dice cuáles no ven los demás, sin un bloque aparte
        que repita la respuesta. Las que ya se destaparon van sin subrayar,
        porque ya las ve todo el mundo.
      */''}
      <div class="cuerpo-host">
        <div class="zona-enunciado">
          <p class="enunciado">${versiculoHostHTML(sinReferenciaAlFinal(r.prompt, r.reference), huecos)}</p>
          ${pausarEnElVersiculo ? botonPausar : ''}
        </div>
        <div class="zona-controles">
          ${listaTurnosHTML(v)}
          ${controles}
          ${lista}
          <button class="boton boton-peligro" data-accion="pedir-terminar">
            Terminar juego
          </button>
        </div>
      </div>

    </main>`;
}

function vistaRecuperandoHost() {
  return `${barraVolver()}
    <main class="crecer columna centro">
      <h1>Recuperar sala</h1>
      ${avisoHTML() || '<p class="tenue">Conectando con la sala…</p>'}
    </main>`;
}

function vistaHost() {
  const s = app.estado;

  /*
   * LOS ESTADOS FINALES SE MIRAN ANTES DEL JUEGO, NO DESPUÉS.
   *
   * `panelVersiculo` dibuja la partida: sala de espera, versículo, juicio.
   * No conoce la ceremonia ni la sala cerrada, y no tiene por qué: son
   * pantallas que no dependen del juego.
   *
   * Con el desvío por juego arriba, «Terminar juego» hacía su trabajo en el
   * servidor —la sala pasaba a 'ceremony'— y el panel seguía dibujando la
   * partida, así que el botón se veía muerto. Lo mismo con una sala que
   * cerró el barrido.
   */
  if (s && s.status === 'ceremony') return vistaCeremonia(s);
  if (s && s.status === 'closed') return vistaSalaCerrada(s);

  if (s && s.gameSlug === 'completar-versiculo') {
    return panelVersiculo(s);
  }

  if (!s) {
    const temaOk = Boolean(app.temaElegido);
    const tema = app.temas.find(t => t.id === app.temaElegido);
    const nPreguntas = tema?.questions ?? 0;

    // El botón solo se habilita con un tema elegido y con preguntas.
    const puedeCrear = temaOk && nPreguntas > 0;
    const porQueNo = !temaOk
      ? 'Elige un tema para empezar.'
      : 'Ese tema no tiene preguntas todavía.';

    return `
      <div class="fila-entre">
        <button class="boton boton-secundario" data-ir="menu">← Volver</button>
        ${/* EL HERO TAMBIEN AQUI.
             Esta es la pantalla en la que se entra al pulsar «Soy presentador»:
             el panel, antes de que exista la sala. El nombre del juego va
             arriba a la derecha, con su select para poder cambiar de juego
             sin volver al menú, igual que en las pantallas de juego. */''}
        ${selectorJuegoHostHTML()}
      </div>
      <main class="crecer columna centro host-config">
        <h1>Panel del presentador</h1>
        <p class="tenue">
          Crea la sala. Los participantes entrarán con un código.
        </p>

        <div class="form-sala">
          ${selectorTema(app.temas, app.temaElegido)}

          <div class="campo" style="max-width:var(--ancho-form); width:100%">
            ${/* El texto va en su propio span para que el ajuste lo mida SOLO,
                 sin el «?» de ayuda: si el globo entra en la medida, el rótulo
                 nunca cabe en una línea y se encoge de más. */''}
            <label for="cant"><span class="rotulo-campo">Preguntas en esta partida</span> ${ayuda(
              'Se eligen al azar empezando por las que hace más tiempo no se juegan. '
              + (nPreguntas ? 'Este tema tiene ' + nPreguntas + '.' : ''))}</label>
            <select id="cant" ${puedeCrear ? '' : 'disabled'}>
              ${[5, 10, 15, 20, 25, 30, 40, 50].filter(n => n <= Math.max(nPreguntas, 5)).map(n =>
                `<option value="${n}" ${n === app.cantidadPreguntas ? 'selected' : ''}>${n} preguntas</option>`).join('')}
            </select>
          </div>

          <div class="campo" style="max-width:var(--ancho-form); width:100%">
            <label for="seg"><span class="rotulo-campo">Segundos por pregunta</span> ${ayuda(
              'Cuánto tiempo tienen para responder. Son juegos de reacción rápida: '
              + 'por encima de 30 segundos la espera se hace larga sin aportar nada.')}</label>
            <select id="seg" ${puedeCrear ? '' : 'disabled'}>
              ${[5, 10, 15, 20, 25, 30].map(n =>
                `<option value="${n}" ${n === app.segundosRonda ? 'selected' : ''}>${n} segundos</option>`).join('')}
            </select>
          </div>
        </div>

        ${avisoHTML()}
        <div class="fila-entre pie-host">
          ${estadoConexionHTML()}
          <button class="boton-grande" data-accion="crear-sala"
                  style="max-width:var(--ancho-form)" ${puedeCrear ? '' : 'disabled'}
                  title="${puedeCrear ? '' : esc(porQueNo)}">
            Crear sala
          </button>
        </div>
        ${puedeCrear ? '' : `<p class="chico tenue" style="margin:0">${esc(porQueNo)}</p>`}
      </main>`;
  }

  const r = s.round;
  const enPausa = s.paused;
  const jugando = s.players.filter(p => !p.waiting);
  const espera = s.players.filter(p => p.waiting);

  /* --- ceremonia: tabla de clasificación escalonada --- */
  if (s.status === 'ceremony') {
    return vistaCeremonia(s);
  }

  /*
   * La sala se cerró sin que el presentador lo pidiera: lo hizo el barrido
   * por inactividad. Sin esta pantalla, el panel seguía dibujando los
   * botones de una partida que ya no existe y cada pulsación fallaba.
   *
   * También se llega aquí si el cierre lo hizo otro dispositivo con el
   * mismo enlace: en los dos casos lo honesto es decirlo y ofrecer salida.
   */
  if (s.status === 'closed') return vistaSalaCerrada(s);

  return `
    <div class="fila-entre">
      <button class="boton boton-secundario" data-accion="pedir-cerrar-sala">← Menú</button>
      ${selectorJuegoHostHTML()}
    </div>

    <main class="crecer columna" style="gap:1rem; margin-top:1rem">

      <div class="sala-cabecera">
        <div class="qr-caja" title="Escanéalo para entrar a la sala">
          ${qrSala(s.code)}
        </div>
        <div class="sala-datos">
          <span class="mini tenue">Código de la sala</span>
          <div class="codigo-sala">${esc(s.code)}</div>
          <span class="chico tenue">
            ${jugando.length} participante${jugando.length === 1 ? '' : 's'}
          </span>
          <span class="mini tenue">Escanea el QR o escribe el código</span>
        </div>
      </div>

      ${avisoHTML()}

      ${!r ? `
        <div class="columna" style="gap:.8rem; margin-top:.5rem">
          <div class="aviso info">
            Lista para empezar: ${app.cantidadPreguntas} preguntas preparadas.
          </div>
          <button class="boton-grande" data-accion="abrir">Empezar la primera pregunta</button>
        </div>
      ` : `
        <!-- LA RONDA: prepared → open → closed → revealed -->
        <div class="columna" style="gap:.7rem">
          <div class="fila-entre">
            <span class="mini tenue">Pregunta ${r.ordinal}</span>
            ${estadoRelojHTML(r, enPausa)}
          </div>

          ${r.state === 'open' && !enPausa ? barraTiempoHTML(r) : ''}

          <p class="enunciado">${esc(r.prompt)}</p>
          ${r.reference ? `<p class="chico tenue centro" style="text-align:center; margin-top:-.6rem">${esc(r.reference)}</p>` : ''}
        </div>

        <!-- opciones: el presentador ve la correcta siempre -->
        <div class="opciones">
          ${r.options.map((o, i) => `
            <div class="opcion${i === r.correctIdx ? ' correcta' : ''}" role="presentation">
              <span class="letra">${'ABCD'[i]}</span>
              <span>${esc(o)}</span>
              ${i === r.correctIdx ? '<span style="margin-left:auto">✓</span>' : ''}
            </div>`).join('')}
        </div>

        <!-- respuestas en vivo -->
        ${r.state === 'prepared' ? `
          <div class="aviso info">
            Lee la pregunta y las cuatro opciones en voz alta.
            Cuando estés listo, pulsa <strong>Iniciar</strong>.
          </div>
        ` : `
          <div class="columna" style="gap:.4rem">
            <div class="fila-entre">
              <h3 style="font-size:var(--t-sm); margin:0">
                Respuestas en vivo
                ${ayuda('Solo tú ves esta lista. Los participantes no saben quién respondió ni en qué orden.')}
              </h3>
              <span class="mini tenue">${r.answered} respondieron</span>
            </div>
            <div id="respuestas">
              ${r.answers?.length
                ? `<ul class="lista-jugadores">${r.answers.map(a => `
                    <li>
                      <span class="nombre-j">${a.seq}. ${esc(a.name)}</span>
                      <span class="mini ${a.correct ? 'ok-txt' : 'tenue'}">
                        ${'ABCD'[a.optionIdx]} · ${(a.elapsedMs / 1000).toFixed(1)}s
                      </span>
                    </li>`).join('')}</ul>`
                : '<p class="mini tenue">Aún nadie responde.</p>'}
            </div>
          </div>
        `}

        <!-- controles según el estado -->
        ${controlesHostHTML(r, enPausa)}
      `}

      <!-- participantes -->
      <div class="columna" style="gap:.5rem; margin-top:.6rem">
        <h3 style="font-size:var(--t-sm); margin:0">Participantes</h3>
        ${jugando.length === 0
          ? '<p class="mini tenue">Nadie ha entrado todavía. Comparte el código.</p>'
          : `<ul class="lista-jugadores">${jugando.map(p => `
              <li>
                <span class="nombre-j">${esc(p.name)}</span>
                <span class="chico tenue">${p.score} pt${p.score === 1 ? '' : 's'}</span>
                <button class="mini-btn" data-accion="expulsar" data-id="${p.id}"
                  title="Retirar de la sala">✕</button>
              </li>`).join('')}</ul>`}
        ${espera.length ? `
          <h3 style="font-size:var(--t-sm); margin:.6rem 0 0">
            En sala de espera
            ${ayuda('Entraron con la partida ya empezada. Puedes admitirlos para que jueguen desde la próxima pregunta.')}
          </h3>
          <ul class="lista-jugadores">${espera.map(p => `
            <li>
              <span class="nombre-j">${esc(p.name)}</span>
              <button class="mini-btn ok" data-accion="admitir" data-id="${p.id}">Admitir</button>
            </li>`).join('')}</ul>` : ''}
      </div>

      ${r ? `
        <div class="fila-entre pie-host" style="margin-top:auto; padding-top:1rem">
          ${estadoConexionHTML()}
          <button class="boton boton-peligro" data-accion="pedir-terminar">
            Terminar el juego
            ${ayuda('Cierra la partida y muestra la tabla de clasificación. Te pedirá confirmar.')}
          </button>
        </div>` : ''}
    </main>

    `;
}


/* ------------------------------------------------------------------ */
/* Piezas del panel del presentador                                    */
/* ------------------------------------------------------------------ */

/** Reloj o etiqueta de estado, según dónde esté la ronda. */
function estadoRelojHTML(r, enPausa) {
  const base = {
    openedAt: r.openedAt, pausedAt: r.pausedAt,
    pausedTotal: r.pausedTotal, durationMs: r.deadlineMs
  };

  if (r.state === 'prepared') {
    return `<span class="chico tenue">Lista · ${segundos(r.deadlineMs)}s</span>`;
  }
  if (r.state === 'open') {
    return enPausa
      ? '<span class="chico tenue">⏸ En pausa</span>'
      : `<span class="fila chico"><span class="reloj" id="reloj">${segundos(E.restanteMs(base))}s</span></span>`;
  }
  if (r.state === 'closed') {
    return '<span class="chico" style="color:var(--espera)">Cerrada · lista para revelar</span>';
  }
  return '<span class="chico" style="color:var(--ok)">Revelada</span>';
}

/** Barra de tiempo restante. */
function barraTiempoHTML(r) {
  const base = {
    openedAt: r.openedAt, pausedAt: r.pausedAt,
    pausedTotal: r.pausedTotal, durationMs: r.deadlineMs
  };
  const pct = (E.restanteMs(base) / r.deadlineMs) * 100;
  return `<div class="barra-tiempo" id="barra"><i style="width:${pct}%"></i></div>`;
}

/** Botones del presentador: cambian con el estado de la ronda. */
function controlesHostHTML(r, enPausa) {
  /* 1. PREPARADA: leer en voz alta, luego iniciar el reloj */
  if (r.state === 'prepared') {
    return `
      <div class="columna" style="gap:.6rem; margin-top:.4rem">
        <button class="boton-grande" data-accion="iniciar">
          ▶ Iniciar cuenta (${segundos(r.deadlineMs)} s)
          ${ayuda('Arranca el reloj y abre las respuestas. Antes de esto nadie puede contestar.')}
        </button>
        <div class="fila envolver" style="gap:.5rem">
          <button class="boton boton-secundario" data-accion="cambiar-pregunta" style="flex:1">
            🔄 Cambiar pregunta ${ayuda('Pone otra pregunta del banco sin gastar el turno: sigue siendo la misma pregunta del concurso y nadie suma ni pierde puntos por la anterior.')}
          </button>
        </div>
      </div>`;
  }

  /* 2. CORRIENDO: pausar, saltar, cerrar */
  if (r.state === 'open') {
    return `
      <div class="columna" style="gap:.6rem; margin-top:.4rem">
        <div class="fila envolver" style="gap:.5rem">
          <button class="boton boton-secundario" data-accion="${enPausa ? 'reanudar' : 'pausar'}" style="flex:1">
            ${enPausa ? '▶ Reanudar' : '⏸ Pausar'}
            ${ayuda(enPausa
              ? 'El reloj vuelve a correr con los segundos que quedaban.'
              : 'Congela el reloj y bloquea las respuestas.')}
          </button>
          <button class="boton boton-secundario" data-accion="cambiar-pregunta" style="flex:1">
            🔄 Cambiar pregunta ${ayuda('Pone otra pregunta del banco sin gastar el turno. El reloj vuelve a cero y las respuestas de esta se descartan.')}
          </button>
        </div>
        <button class="boton-grande" data-accion="cerrar">
          Cerrar pregunta
          ${ayuda('Detiene las respuestas y decide quién ganó. Todavía no muestra la respuesta correcta a los participantes.')}
        </button>
      </div>`;
  }

  /* 3. CERRADA: el momento del suspenso. Revelar. */
  if (r.state === 'closed') {
    return `
      <div class="columna" style="gap:.6rem; margin-top:.4rem">
        <div class="aviso espera">
          Se registraron ${r.answered} respuesta(s).
          Pulsa <strong>Revelar respuesta</strong> cuando quieras mostrarla.
        </div>
        <button class="boton-grande" data-accion="revelar">
          ✨ Revelar respuesta
          ${ayuda('Muestra la opción correcta y al ganador en todos los teléfonos y en el televisor.')}
        </button>
        <div class="fila envolver" style="gap:.5rem">
          <button class="boton boton-secundario" data-accion="deshacer" style="flex:1">
            ↶ Deshacer ${ayuda('Anula el resultado, devuelve el punto y reabre la pregunta.')}
          </button>
        </div>
      </div>`;
  }

  /* 4. REVELADA: siguiente */
  return `
    <div class="columna" style="gap:.6rem; margin-top:.4rem">
      <div class="fila envolver" style="gap:.5rem">
        <button class="boton boton-secundario" data-accion="repetir" style="flex:1">
          🔁 Repetir ${ayuda('Vuelve a lanzar esta pregunta con las opciones mezcladas.')}
        </button>
        <button class="boton boton-secundario" data-accion="deshacer" style="flex:1">
          ↶ Deshacer ${ayuda('Anula el resultado, devuelve el punto y reabre la pregunta.')}
        </button>
      </div>
      <button class="boton-grande" data-accion="abrir">Siguiente pregunta →</button>
    </div>`;
}

function modalConfirmarCierre() {
  return `
    <div class="modal-fondo" data-accion="cancelar-confirmar" data-solo-fondo="1">
      <div class="modal" role="dialog" aria-modal="true" aria-labelledby="t-confi">
        <h2 id="t-confi" style="font-size:var(--t-lg)">¿Terminar el juego?</h2>
        <p class="chico tenue">
          Se cierra la partida y se muestra la tabla de clasificación.
          Esta acción no se puede deshacer.
        </p>
        <div class="fila" style="gap:.6rem">
          <button class="boton boton-secundario" data-accion="cancelar-confirmar" style="flex:1">
            Seguir jugando
          </button>
          <button class="boton boton-peligro" data-accion="confirmar-terminar" style="flex:1">
            Sí, terminar
          </button>
        </div>
      </div>
    </div>`;
}

/**
 * Confirmación de «Menú» en la sala.
 * El texto dice lo que pasa de verdad: la sala se cierra en el servidor, así
 * que los participantes dejan de poder entrar. Antes este botón solo cerraba
 * la pestaña y la sala quedaba viva, aceptando jugadores y bloqueando el tema
 * durante horas.
 *
 * El texto cambia si la partida ya está en marcha: cerrarla a la mitad cuesta
 * el puntaje de quienes iban ganando, y eso no se puede decir con la misma
 * frase que una sala recién creada.
 */
/**
 * Consulta las salas abiertas con la clave maestra.
 *
 * `salasAbiertas` vuelve a `null` si falla, NUNCA a una lista vacia: una lista
 * vacia significa «se consulto y no hay ninguna», y decir eso cuando en
 * realidad fallo la consulta deja salas vivas sin que nadie lo sepa.
 */
async function cargarSalas() {
  if (!app.adminClave) { app.salasAbiertas = null; app.cargandoSalas = false; return; }
  const acceso = app.visitaConfig;
  app.cargandoSalas = true;
  app.errorSalas = null;
  render();
  const { salas, error } = await admin.salasAbiertas(app.adminClave);
  if (acceso !== app.visitaConfig || rutaActual().vista !== 'config') return;
  app.cargandoSalas = false;
  if (error) {
    app.errorSalas = traducirError(error);
    app.salasAbiertas = null;
  } else {
    app.salasAbiertas = salas;
  }
  render();
}

/** Cierra la sala elegida o todas, con la clave recién validada para el cierre. */
async function cerrarSalasConfig(codigo, clave) {
  const acceso = app.visitaConfig;
  app.confirmar = null;
  app.modal = null;
  render();
  const { resultado, error } = codigo
    ? await admin.cerrarSalaPorCodigo(clave, codigo)
    : await admin.cerrarTodasLasSalas(clave);
  if (acceso !== app.visitaConfig || rutaActual().vista !== 'config') return;
  if (error) {
    ponerAviso('error', traducirError(error));
  } else if (codigo) {
    ponerAviso('ok', `La sala ${codigo} quedó cerrada.`);
  } else {
    const n = Number(resultado?.cerradas ?? 0);
    ponerAviso('ok', n === 0
      ? 'No había ninguna sala abierta.'
      : `${n} sala${n === 1 ? '' : 's'} cerrada${n === 1 ? '' : 's'}.`);
  }
  app.salasAbiertas = null;
  await cargarSalas();
}

/** Confirmación destructiva de Config: conserva el destino al pedir la clave. */
function modalCerrarSalaConfig({ codigo, pista }) {
  const n = app.salasAbiertas?.length ?? 0;
  const titulo = codigo ? `¿Cerrar la sala ${esc(codigo)}?` : `¿Cerrar las ${n} salas?`;
  const aviso = codigo
    ? 'Los participantes dejan de poder jugar y la partida no se puede retomar.'
    : 'Se cierran todas las salas abiertas. Los participantes pierden la partida.';
  return `
    <div class="modal-fondo" data-accion="cerrar-admin" data-solo-fondo="1">
      <div class="modal" role="dialog" aria-modal="true" aria-labelledby="t-cerrar-cfg">
        <h2 id="t-cerrar-cfg" style="font-size:var(--t-lg)">${titulo}</h2>
        <p class="chico tenue">${aviso} No se puede deshacer.</p>
        <form class="campo" data-form="clave" data-clave-para="cerrar-salas">
          <label for="in-clave">Clave maestra</label>
          <input id="in-clave" name="clave" type="password" inputmode="numeric"
                 autocomplete="off" maxlength="64" required>
          ${app.adminError ? `<p class="chico" role="alert">${esc(app.adminError)}</p>` : ''}
          ${pista === 'bloqueada' ? '<p class="chico">Demasiados intentos. Espere 10 minutos antes de volver a probar.</p>' : ''}
          <div class="fila" style="gap:.6rem">
            <button type="button" class="boton boton-secundario" data-accion="cerrar-admin" style="flex:1">Seguir aquí</button>
            <button type="submit" class="boton boton-peligro" style="flex:1">${codigo ? 'Sí, cerrar' : 'Sí, cerrar todas'}</button>
          </div>
        </form>
      </div>
    </div>`;
}

function modalCerrarSala() {
  const s = app.estado;
  const n = (s?.players ?? []).filter(p => !p.kicked).length;
  const enMarcha = Boolean(s?.round) || s?.status === 'question' || s?.status === 'reveal';
  const cuantos = n ? ` Hay ${n} participante${n === 1 ? '' : 's'} dentro.` : '';

  const cuerpo = enMarcha
    ? 'La partida está en curso. Se cierra la sala y se pierden el puntaje y la tabla final: no hay podio que mostrar.' + cuantos
    : `La partida todavía no empezó. Se cierra la sala y los participantes dejan de poder entrar con el código ${esc(s?.code ?? '')}.` + cuantos;

  return `
    <div class="modal-fondo" data-accion="cancelar-confirmar" data-solo-fondo="1">
      <div class="modal" role="dialog" aria-modal="true" aria-labelledby="t-cerrar">
        <h2 id="t-cerrar" style="font-size:var(--t-lg)">¿Cerrar la sala?</h2>
        <p class="chico tenue">${cuerpo}</p>
        <div class="fila" style="gap:.6rem">
          <button class="boton boton-secundario" data-accion="cancelar-confirmar" style="flex:1">
            Seguir aquí
          </button>
          <button class="boton boton-peligro" data-accion="confirmar-cerrar-sala" style="flex:1">
            Sí, cerrar
          </button>
        </div>
      </div>
    </div>`;
}

/**
 * La pantalla de una sala que ya se cerró.
 *
 * Vive aparte porque la necesitan los dos juegos: `vistaHost` la usa antes de
 * desviar por juego, y el panel del versículo también puede toparse con una
 * sala cerrada por el barrido. Estaba escrita a mano dentro de `vistaHost`, y
 * al desviar por juego antes de mirar el estado, el panel seguía dibujando los
 * botones de una partida que ya no existía.
 */
function vistaSalaCerrada(s) {
  return `
      <main class="crecer columna centro" style="gap:1rem">
        <h1>La sala está cerrada</h1>
        <div class="aviso espera centro" style="text-align:center">
          ${motivoCierre(s) ?? 'La sala se cerró.'}
        </div>
        <p class="tenue centro chico" style="text-align:center; max-width:34ch">
          Los participantes ya salieron. Puedes crear otra sala cuando quieras.
        </p>
        <button class="boton" data-accion="olvidar-sala-cerrada">Crear otra sala</button>
      </main>`;
}

function vistaCeremonia(s) {
  const tabla = E.tablaFinal(s);
  const paso = app.podioPaso;

  // Pie: "Jugar de nuevo" vuelve al rol que corresponde, y "Menú" al inicio.
  const esHost = !!app.host;
  const jugarDeNuevo = esHost
    ? `<button class="boton" data-accion="jugar-host">🎤 Jugar de nuevo</button>`
    : `<button class="boton" data-ir="join">🙋 Jugar de nuevo</button>`;

  const footer = `
    ${jugarDeNuevo}
    <button class="boton boton-secundario" data-accion="salir-host">← Menú</button>`;

  return ceremoniaHTML(tabla, paso, {
    miId: app.yo?.playerId ?? null,
    footer,
    toqueRevelar: true,
    vacio: 'Nadie participó en esta partida.'
  });
}

/* ------------------------------------------------------------------ */
/* VISTA: jugador                                                      */
/* ------------------------------------------------------------------ */
/**
 * Fin de partida en el teléfono del participante.
 *
 * `ceremony` es la tabla de clasificación; `closed` es la sala que se cerró,
 * sea antes o después de la ceremonia. Se separó de `vistaJugador` para
 * poder llamarla ANTES de la guarda del juego: el final de la partida no
 * depende de qué juego se estaba jugando.
 */
function finDePartidaJugador(s, yo) {
  if (s.status === 'ceremony') {
    const tabla = E.tablaFinal(s);
    const footer = `
      <button class="boton" data-accion="salir-host">🙋 Jugar de nuevo</button>
      <button class="boton boton-secundario" data-ir="menu">← Menú</button>`;
    // `miId` resalta su propia fila: en un teléfono, buscar el nombre entre
    // veinte es trabajo. Con la fila marcada se encuentra solo.
    return ceremoniaHTML(tabla, app.podioPaso, {
      miId: yo.playerId,
      footer,
      vacio: 'Nadie participó en esta partida.'
    });
  }

  return `
    <main class="crecer columna centro" style="gap:1rem">
      <div class="aviso espera centro" style="text-align:center">
        ${motivoCierre(s) ?? 'El presentador cerró la sala.'}
      </div>
      ${/*
        Sin afirmar si la partida llegó al final o no: `closed` cubre los
        dos casos (cerrada a media partida y cerrada después de la
        ceremonia), y decir «no llegó al final» cuando sí terminó sería
        mentirle al jugador que acaba de ver la tabla.
      */''}
      <p class="tenue centro chico" style="text-align:center; max-width:32ch">
        Gracias por participar. Puedes volver al menú y entrar a otra sala.
      </p>
      <button class="boton boton-secundario" data-ir="menu">← Menú</button>
    </main>`;
}

function vistaJugador(vista = 'play') {
  /*
   * ENTRAR A UNA SALA NUEVA NO MIRA LA SALA VIEJA.
   *
   * Defecto real, con captura: un participante sale de una partida, el
   * presentador cierra la sala después, y al tocar «Jugar como participante»
   * aparecia «El presentador cerro la sala» en vez del formulario del codigo.
   * El telefono quedaba sin forma de entrar a otra sala desde ahi.
   *
   * La causa: esta funcion empieza por el estado de la SALA, sin mirar en que
   * ruta esta. En `#/join` la persona quiere entrar, no ver como termino lo
   * anterior: el estado viejo no tiene nada que decir aqui.
   *
   * Se resuelve aqui y no solo en el boton «Jugar como participante» porque a
   * `#/join` tambien se llega escribiendo la direccion, escaneando el QR o
   * recargando con la sesion de una sala que ya murio.
   *
   * Se ignora SOLO para pintar: no se destruye nada. La sesion guardada se
   * queda donde esta. Si se borrara aqui, pulsar «atras» en el navegador
   * despues de entrar sacaria al jugador de su partida viva, que es peor que
   * el defecto que se esta arreglando. Cuando la persona entra de verdad,
   * `unirse` reemplaza la sesion; cuando se va, la suelta `salir-host`. */
  const enEntrada = vista === 'join';

  const s = enEntrada ? null : app.estado;
  const yo = enEntrada ? null : app.yo;

  /*
   * El FIN DE PARTIDA se decide antes que cualquier juego.
   *
   * Defecto real: esta guarda venia primero, asi que en Completar el
   * versiculo el jugador se quedaba mirando el ultimo versiculo para
   * siempre. Terminaba la partida, el presentador veia la tabla, y el
   * telefono de cada participante seguia igual, sin saber que ya habia
   * terminado. Lo mismo al cerrar la sala.
   *
   * La ceremonia y el cierre de sala son estados de la SALA, no del juego:
   * valen para los dos juegos y por eso van antes del `gameSlug`.
   */
  if (s && yo && (s.status === 'ceremony' || s.status === 'closed')) {
    return finDePartidaJugador(s, yo);
  }

  // Completar el versículo tiene su propia pantalla. Se decide por lo que
  // dice el SERVIDOR (`gameSlug`), no por lo elegido en el menú: un jugador
  // que entra con un código no pasó por el menú, y su teléfono tiene que
  // mostrar lo que la sala está jugando.
  if (s && s.gameSlug === 'completar-versiculo' && app.yo) {
    const miPulso = pulsoPropio(s);
    const rr = s.round;
    const base = rr ? {
      openedAt: rr.openedAt, pausedAt: rr.pausedAt,
      pausedTotal: rr.pausedTotal, durationMs: rr.deadlineMs
    } : null;
    return pantallaParticipante(s, {
      miId: app.yo.playerId,
      miPulso,
      enviando: app.enviandoPulso,
      rechazo: app.rechazoPulso,
      reintentando: app.reintentandoPulso,
      felicitacionActual: felicitaPara(s, miPulso),
      restanteMs: base ? E.restanteMs(base) : null,
      totalMs: rr?.deadlineMs ?? null
    });
  }

  /* Intento entrar con el codigo de una sala que ya cerro.
   *
   * Pantalla propia SOLO aqui: al abrir el formulario no se muestra nada de
   * esto (seria hablar de una sala que la persona no ha mencionado), y en la
   * partida tampoco. Es la respuesta a un intento concreto, con el codigo que
   * se probo. Esa pantalla aparece SOLAMENTE si el usuario intenta ingresar
   * de nuevo a la misma sala con su codigo y la sala ya cerro. */
  if (!yo && app.entradaRechazada) {
    return `
      <main class="crecer columna centro" style="gap:1rem">
        <div class="aviso espera centro" style="text-align:center">
          La sala ${esc(app.entradaRechazada.codigo)} ya cerró.
        </div>
        <p class="tenue centro chico" style="text-align:center; max-width:34ch">
          El código estaba bien: la partida terminó. Pide el código de una sala
          nueva, o vuelve al menú.
        </p>
        <button class="boton boton-oro" data-accion="volver-a-entrar">Probar con otro código</button>
        <button class="boton boton-secundario" data-ir="menu">← Menú</button>
      </main>`;
  }

  if (!yo) {
    // El código se precarga desde el QR y también se puede escribir a mano:
    // quien recibe el código dictado por voz no tiene enlace que escanear.
    const codigoInicial = app.formJoin.codigo ?? codigoDeUrl() ?? '';
    return `
      <div class="fila-entre">
        <button class="boton boton-secundario" data-ir="menu">← Volver</button>
      </div>
      <main class="crecer columna centro entrar-sala">
        <h1>Entrar a la partida</h1>
        ${codigoDeUrl() ? `<div class="aviso info">Sala ${esc(codigoDeUrl())}</div>` : ''}
        <div class="columna form-entrada" style="gap:.8rem; max-width:var(--ancho-form); width:100%">
          <div class="campo">
            <label for="codigo">Código de la sala ${ayuda('Son los cinco caracteres que muestra la pantalla del presentador. Se pueden escribir con espacios: «B 7 3 W S» es lo mismo que «B73WS».')}</label>
            <input id="codigo" type="text" maxlength="12" autocapitalize="characters"
                   autocomplete="off" placeholder="Ej.: B73WS" value="${esc(codigoInicial)}"
                   enterkeyhint="next">
          </div>
          <div class="campo">
            <label for="nombre">Tu nombre ${ayuda('Escribe tu nombre y apellido, o un alias respetuoso. No se permiten nombres repetidos ni ofensivos.')}</label>
            <input id="nombre" type="text" maxlength="40" autocomplete="name"
                   placeholder="Ej.: Ana Pérez" value="${esc(app.formJoin.nombre)}" enterkeyhint="done">
          </div>
          ${avisoHTML()}
          <button class="boton-grande" data-accion="unirse">Entrar</button>
        </div>
        <p class="mini tenue" style="text-align:center; max-width:32ch">
          ${hayNube
            ? 'Escribe tu nombre tal como quieres que aparezca en la tabla.'
            : 'En este dispositivo se juega en el mismo aparato que el presentador, así que el código no hace falta.'}
        </p>
      </main>`;
  }

  if (!s) {
    /* CONECTANDO: SEIS ORBES DEL MISMO MODELO Y LA SALIDA A LA VISTA.
       Lo pide el artboard `design/completo/03-sala-espera.html`: seis orbes
       pequenos en fila, con un solo modelo para todos, y «Volver» visible desde
       el primer segundo.

       Mientras conecta no hay nada que mirar: los orbes son la senal de que la
       app esta trabajando, en vez de una pantalla quieta que parece colgada.
       Los seis comparten modo -se sortea uno al cargar- para que se lean como
       un grupo y no como seis cosas distintas. El dibujo sale de `lib/orbe.js`,
       no de un degradado inventado aqui.
       `aria-hidden` porque es decorativo: quien usa lector de pantalla ya tiene
       el texto «Conectando…». */
    return `
      ${barraVolver()}
      <main class="crecer columna centro" style="gap:1rem">
        <div class="orbes-fila" aria-hidden="true">
          ${'<canvas width="34" height="34"></canvas>'.repeat(6)}
        </div>
        <p class="pulso">Conectando…</p>
      </main>`;
  }

  const r = s.round;
  // Mientras la ronda está abierta el servidor no publica las respuestas
  // (para no filtrar quién respondió). El jugador sabe que ya respondió
  // por su propio registro local.
  const mias = r ? (r.answers ?? []).filter(a => a.playerId === yo.playerId) : [];
  const miRegistro = app.miRespuesta?.roundId === r?.id ? app.miRespuesta : null;
  const yaRespondi = mias.length > 0 || !!miRegistro;
  const miPuntaje = s.players.find(p => p.id === yo.playerId);
  const enEspera = miPuntaje?.waiting;

  if (enEspera) {
    return `
      ${barraVolver()}
      <main class="crecer columna centro" style="gap:1rem">
        <div class="aviso espera">Estás en sala de espera</div>
        <p class="tenue centro" style="text-align:center; max-width:30ch">
          La partida ya había empezado. El presentador puede admitirte para
          que juegues desde la próxima pregunta.
        </p>
        <p class="chico tenue">${esc(yo.name)}</p>
      </main>`;
  }

  if (!r) {
    return `
      ${/* EL ROTULO DEL JUEGO VA EN LA CABECERA DE LA PANTALLA, no dentro del
           `main` central. DECISION DE DISENO: «Juego» y el nombre del juego
           van en la parte superior derecha de la pantalla, no de la caja.
           `barraVolver` acepta un `extra` que ya se coloca a la derecha con
           `space-between`, asi que no hace falta marcado nuevo. */''}
      ${barraVolver({ extra: rotuloJuego() })}
      <main class="crecer columna centro sala-espera-jugador" style="gap:1rem">
        <div class="sala-espera-datos">
          <h2 style="font-size:var(--t-lg)">Ya estás dentro</h2>
          <p class="tenue centro chico" style="text-align:center; max-width:30ch">
            Espera a que el presentador lance la primera pregunta.
          </p>
          ${/* EL NOMBRE NO ES UN CODIGO.
               Este parrafo llevaba `class="codigo-sala"`, que es la clase del
               codigo de sala y trae `font-family: "Courier New", monospace`.
               El nombre de una persona se leia como un dato tecnico, y ademas
               Courier ocupa mucho mas: por eso habia que bajarle la letra.
               Se queda con la letra de la app y el tamano del artboard
               (`esp-nombre`: 800 de peso, sin monoespaciada). */''}
          <p class="nombre-espera">${esc(yo.name)}</p>
          ${/* Dice DONDE aparece el nombre, que es el dato que le falta a quien
               acaba de escribirlo y no sabe como se vera en la tabla. */''}
          <p class="chico tenue centro" style="text-align:center; max-width:30ch">
            Este es tu nombre/alias en esta partida
          </p>
          <p class="chico tenue">${miPuntaje?.score ?? 0} puntos</p>
        </div>
        ${/* El orbe dice «la app sigue trabajando», para que la espera no se lea
             como un cuelgue. El estado sale de `lib/orbe.js`, no se elige aqui.

             EN ACOSTADO va en su PROPIA columna, a la derecha, con los datos a
             la izquierda. Artboard `design/completo/03-sala-espera.html`,
             comentario `7cg72uhv`: «Muévelo a una segunda columna, en la
             primera estaría lo demás, en la segunda solo el thinking-orb en
             grande». Es lo mismo que hace el CSS, sin repintar al girar. */''}
        <div class="orbe-espera" data-orbe="${estadoDeSala('esperando')}">
          <div class="orbe-globo"><canvas aria-hidden="true"></canvas></div>
          <span class="orbe-txt">Esperando al presentador</span>
        </div>
      </main>`;
  }

  /* --- ronda preparada: la pregunta se ve, pero aún no se puede responder --- */
  if (r.state === 'prepared') {
    return `
      <main class="crecer columna" style="gap:1rem">
        ${barraVolver({ extra: `<span class="chico tenue">${esc(yo.name)} · ${miPuntaje?.score ?? 0} pts</span>` })}
        <div class="aviso info centro" style="text-align:center">
          Escucha la pregunta. Los botones se activan cuando el presentador inicie la cuenta.
        </div>
        <p class="enunciado">${esc(r.prompt)}</p>
        <div class="opciones">
          ${r.options.map((o, i) => `
            <div class="opcion apagada" role="presentation">
              <span class="letra">${'ABCD'[i]}</span>
              <span>${esc(o)}</span>
            </div>`).join('')}
        </div>
      </main>`;
  }

  /* --- ronda cerrada: ya no se puede responder, aún no se revela --- */
  if (r.state === 'closed') {
    return `
      <main class="crecer columna" style="gap:1rem">
        ${barraVolver({ extra: `<span class="chico tenue">${esc(yo.name)} · ${miPuntaje?.score ?? 0} pts</span>` })}
        <div class="aviso espera centro" style="text-align:center">
          ⏳ Se acabó el tiempo. Espera la respuesta…
        </div>
        <p class="enunciado">${esc(r.prompt)}</p>
        <div class="opciones">
          ${r.options.map((o, i) => `
            <div class="opcion apagada" role="presentation">
              <span class="letra">${'ABCD'[i]}</span>
              <span>${esc(o)}</span>
            </div>`).join('')}
        </div>
      </main>`;
  }

  /* --- ronda abierta: elegir --- */
  if (r.state === 'open') {
    const bloqueado = yaRespondi || s.paused;
    return `
      <main class="crecer columna" style="gap:1rem">
        ${barraVolver({
          extra: `<span class="chico tenue">${esc(yo.name)} · ${miPuntaje?.score ?? 0} pts</span>`
        })}

        <div class="columna centro" style="gap:.3rem">
          ${s.paused
            ? '<div class="aviso espera">⏸ El presentador pausó el juego</div>'
            : `<div class="reloj" id="reloj-jug">${segundos(E.restanteMs({
                openedAt: r.openedAt, pausedAt: r.pausedAt,
                pausedTotal: r.pausedTotal, durationMs: r.deadlineMs
              }))}</div>`}
        </div>

        <p class="enunciado">${esc(r.prompt)}</p>

        <div class="opciones">
          ${r.options.map((o, i) => `
            <button class="opcion" data-accion="elegir" data-idx="${i}"
              ${bloqueado ? 'disabled' : ''}>
              <span class="letra">${'ABCD'[i]}</span>
              <span>${esc(o)}</span>
            </button>`).join('')}
        </div>

        ${yaRespondi
          ? `<div class="aviso info centro" style="text-align:center">
               Respuesta enviada. Espera el resultado.
             </div>`
          : `<p class="mini tenue centro" style="text-align:center">
               Toca una sola vez. No se puede cambiar.
             </p>`}
      </main>`;
  }

  /* --- revelada --- */
  const gano = r.winnerId === yo.playerId;
  const miResp = (s.round?.answers ?? []).find(a => a.playerId === yo.playerId);
  const correcta = r.correctIdx;
  // Si el servidor aún no publicó las respuestas, usamos el registro local
  // para poder decirle si acertó o no.
  const acerte = miResp
    ? miResp.correct
    : (app.miRespuesta?.roundId === r.id ? app.miRespuesta.idx === correcta : null);

  return `
    <main class="crecer columna" style="gap:1rem">
      ${barraVolver({
        extra: `<span class="chico tenue">${esc(yo.name)} · ${miPuntaje?.score ?? 0} pts</span>`
      })}

      ${gano
        ? `<div class="aviso ok centro" style="text-align:center; font-size:var(--t-lg); padding:1.2em">
             🎉 ${esc(yo.name)}, ¡acertaste esta pregunta!
           </div>`
        : r.noWinner
          ? `<div class="aviso espera centro" style="text-align:center">
               Nadie acertó esta vez.
             </div>`
          : `<div class="aviso info centro" style="text-align:center">
               Acertó ${esc(s.players.find(p => p.id === r.winnerId)?.name ?? 'otro participante')}.
             </div>`}

      <p class="enunciado" style="font-size:var(--t-lg)">${esc(r.prompt)}</p>

      <div class="opciones">
        ${r.options.map((o, i) => {
          let clase = ' apagada';
          if (i === correcta) clase = ' correcta';
          return `
          <div class="opcion${clase}" role="presentation">
            <span class="letra">${'ABCD'[i]}</span>
            <span>${esc(o)}</span>
            ${i === correcta ? '<span style="margin-left:auto">✓</span>' : ''}
          </div>`;
        }).join('')}
      </div>

      <p class="mini tenue centro" style="text-align:center">
        ${acerte === true
          ? 'Tu respuesta fue la correcta.'
          : acerte === false
            ? 'Tu respuesta fue incorrecta.'
            : 'Esta vez no alcanzaste a responder.'}
      </p>
    </main>`;
}

/* ------------------------------------------------------------------ */
/* VISTA: televisor                                                    */
/* ------------------------------------------------------------------ */
/**
 * Sala de espera del televisor: el QR y el código, grandes y juntos.
 *
 * Es el único momento en que el televisor tiene algo que pedirle al público.
 * Antes el código estaba arriba a la derecha en letra pequeña, casi de
 * adorno, y quien llegaba tarde no sabía qué escribir en el teléfono. Aquí
 * el QR ocupa el centro y el código va debajo, en el tamaño más grande de la
 * escala, para que se lea desde el fondo del salón.
 */
function salaEsperaHTML(s) {
  const dentro = (s.players ?? []).filter(p => !p.kicked && !p.waiting);
  const cuantos = dentro.length;

  return `
    <div class="columna centro" style="gap:1.2rem; margin-top:.5rem">
      <p class="tenue centro" style="text-align:center; margin:0; font-size:var(--t-lg)">
        Escanea el QR o escribe el código para entrar
      </p>

      <div class="qr-caja qr-tv" title="Escanéalo para entrar a la sala">
        ${qrSala(s.code)}
      </div>

      <div class="codigo-tv">${esc(s.code)}</div>

      ${/*
        Quiénes están dentro, con nombre.
        El conteo solo («2 participantes») no le dice nada a quien está en el
        salón: cada uno quiere confirmar que SU nombre aparece. Se muestran
        todos mientras quepan; con mucha gente se recorta la lista para no
        empujar el QR fuera de la pantalla.
       */''}
      ${cuantos === 0
        ? `<p class="tenue centro" style="text-align:center; margin:0">
             Nadie ha entrado todavía.
           </p>`
        : `<div class="columna" style="gap:.4rem; width:100%; max-width:var(--ancho-lista)">
             <p class="chico centro" style="text-align:center; margin:0; color:var(--tu-100)">
               Ya están dentro ${cuantos} participante${cuantos === 1 ? '' : 's'}:
             </p>
             <div class="lista-jugadores">
               ${dentro.slice(0, 12).map(p => `<span class="jug">${esc(p.name)}</span>`).join('')}
             </div>
             ${cuantos > 12
               ? `<p class="mini tenue centro" style="text-align:center; margin:0">
                    y ${cuantos - 12} más…
                  </p>`
               : ''}
           </div>`}

      <p class="mini tenue centro" style="text-align:center; margin:0; max-width:38ch">
        La partida empieza en cuanto el presentador lance la primera pregunta.
      </p>
    </div>`;
}

/**
 * Fin de partida en el televisor del salón.
 *
 * La tabla sale COMPLETA de una vez, no paso a paso, y esa es la diferencia
 * con el presentador y el participante. La ceremonia revela puestos de abajo
 * hacia arriba y avanza cuando alguien toca la pantalla (`revelarSiguientePodio`).
 * La tele no se toca: si se le pasara `app.podioPaso` tal cual, quedaría en 0
 * y el salón vería un marco vacío para siempre. Se le pasa el último paso.
 */
function finDePartidaTV(s) {
  if (s.status === 'ceremony') {
    const tabla = E.tablaFinal(s);
    return ceremoniaHTML(tabla, totalPasos(tabla), {
      // El televisor no tiene botones de juego: solo muestra. Se deja el Menú
      // porque ninguna pantalla del proyecto puede quedarse sin camino de
      // vuelta, ni siquiera la del televisor al terminar la partida.
      footer: '<button class="boton boton-secundario" data-ir="menu">← Menú</button>'
    });
  }

  // Sala cerrada: el presentador se fue. Se avisa y se deja de consultar,
  // porque ya no va a llegar nada nuevo por más que se pregunte.
  return `
    <main class="crecer columna centro" style="gap:1rem">
      <h1>Desafío Bíblico</h1>
      <div class="aviso espera centro" style="text-align:center">
        ${motivoCierre(s) ?? 'El presentador cerró la sala.'}
      </div>
      <p class="tenue centro chico" style="text-align:center; max-width:32ch">
        Esta pantalla puede conectarse a otra sala con su código.
      </p>
      <button class="boton boton-secundario" data-accion="tv-otra-sala">Escribir otro código</button>
      <button class="boton boton-secundario" data-ir="menu">← Menú</button>
    </main>`;
}

function vistaTV() {
  // El televisor solo se cree su PROPIO sondeo. `app.estado` lo comparten
  // todas las vistas: sin esta condición, abrir el televisor después del
  // panel del presentador mostraba el estado del host —con la respuesta
  // correcta incluida— en una pantalla que ve todo el público.
  const s = app.tv ? app.estado : null;

  /*
   * El FIN DE PARTIDA se decide antes que cualquier juego, igual que en el
   * teléfono del participante.
   *
   * Defecto real: la guarda del juego venia primero, así que al terminar la
   * partida el televisor se quedaba congelado en el último versículo
   * mientras el presentador veía la tabla. En el salón no se enteraba nadie
   * de quién había ganado.
   */
  if (s && (s.status === 'ceremony' || s.status === 'closed')) {
    return finDePartidaTV(s);
  }

  if (s && s.gameSlug === 'completar-versiculo') {
    // El QR se dibuja aquí: la URL de la sala la conoce esta capa.
    const rr = s.round;
    const base = rr ? {
      openedAt: rr.openedAt, pausedAt: rr.pausedAt,
      pausedTotal: rr.pausedTotal, durationMs: rr.deadlineMs
    } : null;
    return pantallaTV(s, {
      qr: s.code ? qrSala(s.code) : '',
      restanteMs: base ? E.restanteMs(base) : null,
      totalMs: rr?.deadlineMs ?? null
    });
  }

  if (!s) {
    // Sin estado no hay nada que proyectar: el televisor pide el código a
    // mano. Antes solo decía «Esperando la partida…» y nunca se conectaba a
    // ningún lado, así que la pantalla se quedaba esperando para siempre.
    if (!hayNube) {
      return `
      <main class="crecer columna centro" style="gap:1rem">
        <h1>Desafío Bíblico</h1>
        <p class="tenue" style="text-align:center; max-width:34ch">
          El televisor necesita el modo en línea. Sin conexión a la nube solo
          funciona el modo local, en este mismo dispositivo.
        </p>
        <button class="boton boton-secundario" data-ir="menu">← Menú</button>
      </main>`;
    }

    // `?? ` no basta: una cadena vacía (el campo recién limpiado) es un
    // valor válido y debe ganarle al código de la URL. Con `??` el campo se
    // volvía a llenar con el de la dirección y la limpieza no se veía.
    const codigoInicial = app.formTV.codigo != null
      ? app.formTV.codigo
      : (codigoDeUrl() ?? '');
    return `
      ${/* Mismo patron que la entrada del participante: el `gap` va en la
           CLASE y no en linea, porque un estilo en linea gana sobre cualquier
           regla y no hay forma de apretarlo acostado. Medido: en 844x390 este
           formulario pedia 511 px en una ventana de 390. */''}
      <main class="crecer columna centro entrar-sala">
        <h1>Desafío Bíblico</h1>
        <p class="tenue" style="text-align:center; max-width:34ch">
          Escribe el código que muestra la pantalla del presentador y este
          televisor sigue la partida.
        </p>
        <div class="columna form-entrada" style="gap:.8rem; max-width:var(--ancho-form); width:100%">
          <div class="campo">
            <label for="codigo-tv">Código de la sala ${ayuda('Son los cinco caracteres que muestra el presentador. Se pueden escribir con espacios: «B 7 3 W S» es lo mismo que «B73WS».')}</label>
            <input id="codigo-tv" type="text" maxlength="12" autocapitalize="characters"
                   autocomplete="off" placeholder="Ej.: B73WS" value="${esc(codigoInicial)}"
                   enterkeyhint="go">
          </div>
          ${avisoHTML()}
          <button class="boton-grande" data-accion="tv-transmitir">Transmitir</button>
        </div>
        <button class="boton boton-secundario" data-ir="menu">← Menú</button>
      </main>`;
  }

  const r = s.round;
  return `
    ${barraVolver({ extra: '<span class="mini tenue">Pantalla del televisor</span>' })}
    <main class="crecer columna tela tv" style="gap:1.5rem">
      <div class="fila-entre">
        <h1 style="font-size:var(--t-xl); margin:0">Desafío Bíblico</h1>
        ${/*
          El código ya no va aquí arriba, en pequeño y a la derecha.
          Mientras la sala está en espera el televisor tiene una sola misión:
          que la gente entre. Para eso el QR y el código van juntos, grandes
          y centrados más abajo. Cuando la partida arranca, el código pequeño
          vuelve a la cabecera.
        */''}
        ${r ? `
          <div class="columna" style="align-items:flex-end; gap:.2rem">
            <span class="mini tenue">Código</span>
            <span class="chico" style="color:var(--raya); font-weight:800; letter-spacing:.1em">
              ${esc(s.code)}
            </span>
          </div>` : ''}
      </div>

      ${r ? `
        <div class="columna centro" style="gap:1rem">
          ${r.state === 'prepared'
            ? `<div class="aviso info" style="font-size:var(--t-lg)">Prepárate…</div>`
            : r.state === 'open'
              ? `<div class="reloj" id="reloj-tv" style="font-size:var(--t-3xl)">
                   ${segundos(E.restanteMs({
                     openedAt: r.openedAt, pausedAt: r.pausedAt,
                     pausedTotal: r.pausedTotal, durationMs: r.deadlineMs
                   }))}
                 </div>`
              : r.state === 'closed'
                ? `<div class="aviso espera" style="font-size:var(--t-xl)">⏳ Tiempo agotado</div>`
                : `<div class="aviso ok" style="font-size:var(--t-xl)">Respuesta revelada</div>`}

          <p class="enunciado">${esc(r.prompt)}</p>
          ${r.reference ? `<p class="tenue">${esc(r.reference)}</p>` : ''}
        </div>

        <div class="opciones" style="max-width:900px; margin-inline:auto; width:100%">
          ${r.options.map((o, i) => {
            const esCorrecta = r.state === 'revealed' && i === r.correctIdx;
            return `
            <div class="opcion${esCorrecta ? ' correcta' : ''}" role="presentation">
              <span class="letra">${'ABCD'[i]}</span>
              <span>${esc(o)}</span>
            </div>`;
          }).join('')}
        </div>

        ${r.state === 'revealed' ? `
          <p class="centro" style="text-align:center; font-size:var(--t-xl); color:var(--raya); font-weight:800">
            ${r.noWinner ? 'Nadie acertó' : `🎉 ${esc(s.players.find(p => p.id === r.winnerId)?.name ?? '')}`}
          </p>` : ''}
      ` : salaEsperaHTML(s)}
      ${/*
          Sin marcador a propósito.
          Antes el televisor mostraba los cinco primeros con sus puntos
          mientras se jugaba, y eso arruinaba el suspenso: todo el salón veía
          quién iba ganando antes de la ceremonia. Los puntos se conocen solo
          al final, en la tabla de clasificación que se revela de abajo hacia
          arriba.
       */''}
    </main>`;
}

/* ------------------------------------------------------------------ */
/* Render                                                              */
/* ------------------------------------------------------------------ */
let timerReloj = null;
let latido = null;   // el que mueve la barra del tiempo, cuadro por cuadro
// Último HTML dibujado. Evita reescribir el DOM cuando nada cambió: eso
// reiniciaba el confeti de la ceremonia en cada vuelta del sondeo.
let htmlAnterior = '';
// Cerrojo de cierre de sala. Evita DOS problemas distintos:
//   · mandar dos veces la orden al servidor (doble toque en «Sí, cerrar»);
//   · que un segundo toque en «Jugar de nuevo» corra mientras el primero
//     está esperando la respuesta y destruya la sesión NUEVA al terminar.
// Con `await` de por medio hay una ventana de reentrada que no existía
// cuando todo era síncrono.
let cerrando = false;

/* ------------------------------------------------------------------ */
/* Administración: temas, preguntas y clave maestra                    */
/* ------------------------------------------------------------------ */

/**
 * Carga el lema y la portada guardados, y refresca.
 *
 * Si falla, NO se avisa con un cartel: el menú se dibuja igual con el lema y
 * la portada del código, que es exactamente lo que se veía antes de que esto
 * existiera. Un aviso rojo por no poder leer un adorno del menú sería peor
 * que el problema: el juego se puede jugar con el texto original.
 */
/**
 * Pregunta al servidor si hay clave maestra configurada.
 *
 * No verifica ninguna clave: solo mira si existe. Es publico a proposito
 * (`admin_key_status` es `security definer` y devuelve tres booleanos y un
 * contador), porque la pantalla que crea la primera clave tiene que poder
 * abrirse sin tener clave.
 *
 * Si la consulta falla se deja en `null`: no se sabe. La puerta entonces se
 * comporta como si hubiera clave (pide), que es el lado seguro.
 */
async function cargarEstadoClave() {
  const { estado, error } = await admin.estadoClave();
  if (error || !estado) {
    /* Se suelta la marca para poder reintentar: dejarla puesta con la consulta
       fallida dejaba `claveConfigurada` en null para siempre, y en una
       instalacion nueva eso esconde «Crear la clave» y pide una clave que no
       existe. Solo se recuperaba recargando. */
    app.clavePreguntada = false;
    return;
  }
  // Cambiar la clave puede haber confirmado su existencia mientras se consultaba.
  if (app.claveConfigurada !== null) return;
  app.claveConfigurada = estado.configurada === true;
  if (app.claveConfigurada === false) {
    const solicitud = app.modal;
    if (solicitud?.tipo === 'clave' && solicitud.para === 'crear-sala' && solicitud.hash === location.hash) {
      app.modal = null;
      app.adminError = null;
      render();
      await solicitarCrearSala();
      return;
    }
    /* R3-003: si el guardia ya habia abierto el modal de acceso, hay que
       cerrarlo. Sin esto quedaba pidiendo una clave que todavia no existe. */
    if (app.modal?.tipo === 'clave' && app.modal.para === 'acceso') {
      app.modal = null;
      app.vistaPendiente = null;
      app.adminError = null;
    }
    render();
  }
}

let apariencia = null;

function aplicarPaleta(modo, paleta) {
  const raiz = document.documentElement;
  raiz.dataset.temaVisual = modo;
  // Todos los modos calculados tienen las mismas propiedades; se quitan al
  // volver al original para que mande la hoja de estilos de siempre.
  for (const k of Object.keys(MODOS_VISUALES.noche.paleta)) {
    if (paleta) raiz.style.setProperty(k, paleta[k]);
    else raiz.style.removeProperty(k);
  }
}

function actualizarMarca(marca) {
  app.marca = marca;
  aplicarApariencia();
}

function aplicarApariencia() {
  const modo = app.temaBorrador ?? modoVisual(app.marca?.tema_visual);
  const fuente = modo === 'portada' ? portadaMostrada() : null;
  if (apariencia?.modo === modo && apariencia.fuente === fuente) return;
  const actual = apariencia = { modo, fuente };
  aplicarPaleta(fuente ? 'original' : modo, MODOS_VISUALES[modo].paleta);
  if (fuente) paletaDePortada(fuente).then(paleta => {
    if (apariencia === actual && paleta) aplicarPaleta(modo, paleta);
  });
}

const MARCA_INVALIDADA = Symbol('marca invalidada');
const MS_SONDEO_MARCA = 15000;

function faltaMarcaCompletaDelMenu(vista = rutaActual().vista) {
  // Una paleta fija puede llegar sin lema ni portada. Hasta que el Menú
  // reciba la marca completa, una lectura fallida no da por hecha la carga.
  return vista === 'menu' && !app.salidaTema && !app.marcaCompleta && !document.hidden;
}

function programarLecturaMarca() {
  if (!hayNube || document.hidden || app.relojMarca !== null) return;
  app.relojMarca = setTimeout(() => {
    app.relojMarca = null;
    if (!document.hidden) cargarMarca({ completa: faltaMarcaCompletaDelMenu(), legado: false });
  }, MS_SONDEO_MARCA);
}

function suspenderLecturaMarca() {
  ++app.versionMarca;
  clearTimeout(app.relojMarca);
  app.relojMarca = null;
  if (app.vueltaMarcaHistorial?.evento) app.vueltaMarcaHistorial = null;
}

function reanudarLecturaMarca(evento) {
  if (document.hidden) return;
  const vuelta = app.vueltaMarcaHistorial;
  if (vuelta && evento !== 'online') {
    // Solo pageshow y visibilitychange forman el par del historial. La vuelta
    // de la red debe poder sincronizar aunque uno de esos avisos no llegue.
    if (vuelta.evento && vuelta.evento !== evento) {
      app.vueltaMarcaHistorial = null;
      return;
    }
    vuelta.evento = evento;
  }
  if (app.cargaMarca?.oculta && app.cargaMarca.version === app.versionMarca) ++app.versionMarca;
  const modal = app.modal;
  const pendiente = cargarMarca({ completa: Boolean(modal?.confirmarPortada) || faltaMarcaCompletaDelMenu() });
  if (modal?.confirmarPortada) {
    const confirmar = modal.confirmarPortada;
    delete modal.confirmarPortada;
    confirmar(pendiente);
  }
}

function publicarMarcaLeida(datos) {
  const anterior = app.marca;
  const modoLeido = esModoVisual(datos.tema_visual) ? datos.tema_visual : null;
  actualizarMarca({ ...anterior, ...datos,
    tema_visual: modoLeido ?? anterior?.tema_visual });
  // Si otro cliente ya confirmó la vista previa, no queda nada por guardar.
  // Una escritura iniciada conserva su diálogo hasta recibir su respuesta.
  const salida = app.salidaTema;
  if (modoLeido && modoLeido === app.temaBorrador && !salida?.guardando) {
    if (salida) terminarSalidaTema(salida);
    else {
      cambiarBorradorTema(null);
      render();
    }
    return;
  }
  // Las partidas reciben únicamente la paleta CSS. El menú y Config sí
  // muestran datos de marca en su HTML, y solo se repintan si cambian.
  const vista = rutaActual().vista;
  if ((vista === 'menu' && !app.editandoLema && !app.salidaTema
      && (anterior?.lema !== app.marca.lema || anterior?.portada !== app.marca.portada))
    || ((vista === 'config' || app.salidaTema) && app.visitaConfig
      && modoVisual(anterior?.tema_visual) !== modoVisual(app.marca.tema_visual))) render();
}

function cargarMarca({ completa = false, legado = true } = {}) {
  if (!hayNube || (document.hidden && !completa)) return;
  const version = app.versionMarca;
  if (app.cargaMarca) {
    const carga = app.cargaMarca;
    // Tras ocultarse o guardar, la respuesta en curso ya no sirve. Al terminar,
    // la primera solicitud pide la marca y las demás comparten esa lectura.
    if (carga.version !== version) return carga.pendiente.then(() => cargarMarca({ completa, legado }));
    carga.completa ||= completa;
    carga.legado ||= legado;
    return carga.pendiente;
  }
  const carga = { version, completa, legado, oculta: document.hidden };
  const vigente = () => version === app.versionMarca;
  async function leerCompleta() {
    const { marca, error } = await admin.marca();
    if (!vigente()) return MARCA_INVALIDADA;
    if (error || !marca) return;
    app.marcaCompleta = true;
    // La revisión de la consulta ligera no describe necesariamente estos
    // bytes: la portada pudo cambiar entre una petición y la siguiente.
    publicarMarcaLeida({ ...marca, portada_revision: marca.portada_revision });
    return marca;
  }
  async function leer() {
    if (carga.completa) return leerCompleta();
    const { marca, error } = await admin.leerTemaVisual();
    if (!vigente()) return MARCA_INVALIDADA;
    if (carga.completa || (carga.legado && /^(?:Could not find the function public\.branding_get_tema_visual\b|error_http_404$)/.test(error))) {
      return leerCompleta();
    }
    if (error || !esModoVisual(marca?.tema_visual)) return;
    const { tema_visual, portada_revision } = marca;
    const usaPortada = tema_visual === 'portada' || app.temaBorrador === 'portada';
    if (usaPortada && portada_revision !== app.marca?.portada_revision) {
      if (typeof portada_revision === 'string') return leerCompleta();
      if (portada_revision === null) {
        publicarMarcaLeida({ tema_visual, portada_revision, portada: null });
        return;
      }
    }
    publicarMarcaLeida({ tema_visual });
  }
  carga.pendiente = leer().finally(() => {
    app.cargaMarca = null;
    programarLecturaMarca();
  });
  app.cargaMarca = carga;
  return carga.pendiente;
}

function releerMarcaConfirmada() {
  ++app.versionMarca;
  return cargarMarca({ completa: true });
}

addEventListener('online', () => reanudarLecturaMarca('online'));

function avisarSalidaPagina(ev) {
  ev.preventDefault();
  ev.returnValue = true;
}

function cambiarBorradorTema(modo) {
  if (Boolean(modo) !== Boolean(app.temaBorrador)) {
    if (modo) addEventListener('beforeunload', avisarSalidaPagina);
    else removeEventListener('beforeunload', avisarSalidaPagina);
  }
  app.temaBorrador = modo;
  aplicarApariencia();
}

function pedirSalidaTema(continuar) {
  if (!app.temaBorrador) return false;
  app.salidaTema ??= { continuar };
  render();
  return true;
}

function retenerSalidaTema() {
  app.salidaTema ??= {};
  app.salidaTema.comprometida = true;
  render();
}

function terminarSalidaTema(salida) {
  app.salidaTema = null;
  cambiarBorradorTema(null);
  if (salida.comprometida || app.hashVista !== location.hash) {
    // Incluso si el destino repite el hash, se trata de una visita nueva.
    terminarVisita();
    app.hashVista = null;
    render();
  } else {
    salida.continuar();
    // Un Atrás sin entrada anterior no genera hashchange.
    render();
  }
}

async function guardarTemaVisual(salida) {
  const modo = app.temaBorrador;
  const clave = app.adminClave;
  if (!modo || !clave || salida.guardando) return;
  salida.guardando = true;
  salida.error = null;
  render();
  try {
    const { marca, error } = await admin.cambiarTemaVisual(clave, modo);
    if (app.salidaTema !== salida) {
      // Salir del documento no deshace una petición ya enviada.
      if (!error) await releerMarcaConfirmada();
      return;
    }
    if (error || marca?.ok !== true || marca.tema_visual !== modo) {
      salida.error = error ? traducirError(error) : 'No se pudo confirmar el tema visual.';
      return;
    }
    ++app.versionMarca;
    actualizarMarca({ ...app.marca, tema_visual: marca.tema_visual });
    terminarSalidaTema(salida);
    if (modo === 'portada') cargarMarca({ legado: false });
  } finally {
    salida.guardando = false;
    if (app.salidaTema === salida) render();
  }
}

/** Carga los temas del servidor y refresca la pantalla. */
async function cargarTemas() {
  if (!hayNube) return;
  // El juego va en la consulta. Sin esto se listaban SIEMPRE los temas de
  // selección simple: el panel del juego nuevo ofrecía «2 Corintios (25
  // preguntas)», que es el tema del otro juego. La sala nacía pidiendo 25
  // versículos de un tema que no tiene ninguno, el plan quedaba vacío y el
  // presentador no podía abrir la primera pregunta.
  const carga = { hash: location.hash, juego: app.juegoElegido };
  app.cargaTemas = carga;
  const { temas, error } = await admin.temas(carga.juego);
  if (app.cargaTemas !== carga) return;
  app.cargaTemas = null;
  if (carga.hash !== location.hash || carga.juego !== app.juegoElegido) {
    app.temasCargados = false;
    return;
  }
  if (error) {
    // Se libera la bandera para que al volver a entrar se reintente.
    app.temasCargados = false;
    ponerAviso('error', 'No se pudieron cargar los temas.');
    return;
  }
  actualizarTemas(temas);
  render();
}

function actualizarTemas(temas) {
  app.temas = temas;

  // Si el tema elegido ya no existe (o cambió su número de preguntas),
  // se corrige solo para no quedar con una selección fantasma.
  const sigue = app.temas.find(t => t.id === app.temaElegido);
  if (!sigue || sigue.questions === 0) {
    app.temaElegido = app.temas.find(t => t.questions > 0)?.id ?? null;
  }
}

/**
 * Guarda el lema. Se llama SOLO con la clave ya verificada.
 *
 * El lema se edita en el menú y la clave se pide después: mientras se escribe
 * la clave, lo editado espera en `marcaPendiente`. Si la clave es incorrecta,
 * el valor NO se pierde —queda en el estado y el modal lo vuelve a mostrar—
 * porque hacer reescribir el texto por una clave mal tecleada sería castigar
 * el error equivocado.
 */
async function guardarLema(lema, clave, solicitud) {
  const { marca, error } = await admin.cambiarLema(clave, lema);
  if (app.modal !== solicitud || location.hash !== solicitud.hash) return;
  if (error) {
    // La clave ya se verificó en la sesión, así que un error acá no es de
    // clave: es de red o del servidor. Se dice, y el cambio no se pierde.
    app.adminError = traducirError(error);
    app.modal = { tipo: 'clave', para: 'lema', muestra: lema, error: app.adminError };
    render();
    return false;
  }
  if (marca) {
    ++app.versionMarca;
    actualizarMarca({ ...app.marca, lema: (lema || '').trim() || null });
  }
  app.editandoLema = null;
  app.lemaSenalado = false;
  app.marcaPendiente = null;
  app.modal = null;
  app.adminError = null;
  ponerAviso('ok', 'Texto del menú actualizado.', 3000);
  return true;
}

/**
 * Abre el explorador de archivos y convierte lo elegido.
 *
 * El `<input type="file">` es del navegador, así que abre el explorador del
 * sistema que corresponda —el de Android, el de Windows, el de macOS, el de
 * Linux, el de iPhone— sin que haya que programar nada por plataforma.
 * `accept` filtra lo que se puede elegir, que es una ayuda, no una garantía:
 * un explorador puede dejar pasar otra cosa, y por eso lo elegido se revisa.
 */
function abrirSelectorDeImagen(clave) {
  const visita = app.visita;
  const hash = location.hash;
  const entrada = document.createElement('input');
  entrada.type = 'file';
  entrada.accept = 'image/*';
  entrada.style.position = 'fixed';
  entrada.style.left = '-9999px';

  entrada.addEventListener('change', async () => {
    const archivo = entrada.files && entrada.files[0];
    entrada.remove();
    if (!archivo || app.visita !== visita || location.hash !== hash) return;
    await aplicarImagen(archivo, clave);
  });

  document.body.appendChild(entrada);
  entrada.click();
}

/** Convierte a webp lo elegido y lo guarda. */
async function aplicarImagen(archivo, clave) {
  const hash = location.hash;
  const proceso = { tipo: 'procesando', que: 'la imagen' };
  const sigue = () => app.modal === proceso && location.hash === hash;
  app.modal = proceso;
  app.adminError = null;
  render();

  let datos;
  try {
    datos = await archivo.arrayBuffer();
  } catch {
    if (!sigue()) return;
    app.modal = null;
    ponerAviso('error', 'No se pudo leer el archivo elegido.');
    return;
  }

  let convertida;
  try {
    convertida = await aWebp({
      datos,
      tipo: archivo.type,
      nombre: archivo.name,
      crearImagen: crearImagenNavegador,
      lienzoDe: lienzoNavegador
    });
  } catch (e) {
    if (!sigue()) return;
    app.modal = null;
    ponerAviso('error', traducirErrorImagen(e && e.message));
    return;
  }

  if (!sigue()) return;
  const { error } = await admin.cambiarPortada(clave, convertida.html);
  if (!sigue()) {
    if (!error) await releerMarcaConfirmada();
    return;
  }
  if (error) {
    app.modal = null;
    // Si el servidor la rechazó, se dice qué pasó. La app ya convirtió, así
    // que un rechazo acá es de tamaño o de formato, no de red.
    ponerAviso('error', traducirError(error));
    return;
  }

  // El RPC devuelve el tamaño, no los píxeles guardados. La misma lectura
  // pública que alimenta el menú confirma la fuente para la paleta.
  async function confirmarPortada(lectura) {
    let marca = await lectura;
    while (sigue() && marca === MARCA_INVALIDADA) {
      // Si sigue oculta, la reanudación hará la lectura y la compartirá con
      // este modal. Al cancelar el modal también se descarta la confirmación.
      if (document.hidden) {
        proceso.confirmarPortada = confirmarPortada;
        return;
      }
      marca = await cargarMarca({ completa: true });
    }
    if (!sigue()) return;
    app.modal = null;
    if (!marca?.portada) {
      ponerAviso('error', 'No se pudo confirmar la imagen guardada.');
      return;
    }
    app.marcaPendiente = null;
    ponerAviso('ok', 'Imagen cambiada con éxito.', 4000);
  }
  await confirmarPortada(releerMarcaConfirmada());
}

/** Los errores de la conversión, dichos como los diría una persona. */
function traducirErrorImagen(codigo) {
  const frases = {
    archivo_vacio: 'El archivo está vacío.',
    imagen_ilegible: 'Ese archivo no se pudo abrir como imagen.',
    gif_no_soportado: 'Los gif animados no se pueden usar como imagen del menú.',
    no_es_imagen: 'Ese archivo no es una imagen.',
    no_se_pudo_convertir: 'No se pudo preparar la imagen. Prueba con otra.',
    sin_lienzo: 'Este navegador no puede preparar la imagen.',
    sin_herramientas: 'Este navegador no puede preparar la imagen.',
    imagen_muy_grande: 'La imagen es demasiado grande. Prueba con una más liviana.',
    imagen_no_webp: 'La imagen no quedó en el formato correcto. Prueba con otra.'
  };
  return frases[codigo] ?? 'No se pudo preparar la imagen.';
}

/** Cada modal identifica una apertura, aunque se use la misma clave otra vez. */
function vigenciaModalTemas() {
  const { modal, visita, juegoElegido } = app;
  const hash = location.hash;
  return () => app.modal === modal && app.visita === visita
    && app.juegoElegido === juegoElegido && location.hash === hash;
}

/** Abre la lista de temas (ya con la clave verificada). */
async function abrirTemas() {
  app.modal = { tipo: 'temas' };
  app.adminError = null;
  const sigue = vigenciaModalTemas();
  render();
  const { temas, error } = await admin.temas(app.juegoElegido);
  if (!sigue()) return;
  if (error) app.adminError = error;
  else {
    // La lista del modal es más reciente que la consulta inicial del selector.
    app.cargaTemas = null;
    actualizarTemas(temas);
  }
  render();
}

/** Abre el contenido de un tema, según lo que juegue ese juego. */
async function abrirContenidoTema(temaId) {
  if (app.juegoElegido === 'completar-versiculo') return abrirVersiculos(temaId);
  return abrirPreguntas(temaId);
}

/**
 * Abre los versículos de un tema.
 *
 * Se separa de `abrirPreguntas` porque un versículo no tiene respuestas: lo
 * que tiene son palabras tapadas. Reusar la pantalla de preguntas obligaba a
 * inventar cuatro opciones para poder editar.
 */
async function abrirVersiculos(temaId) {
  const tema = app.temas.find(t => t.id === temaId);
  app.modal = { tipo: 'versiculos', tema };
  app.adminError = null;
  app.versiculosTema = [];
  const sigue = vigenciaModalTemas();
  render();
  const { preguntas, error } = await admin.preguntas(app.claveTemas, temaId);
  if (!sigue()) return;
  if (error) app.adminError = error;
  else app.versiculosTema = preguntas;
  render();
}

/** Abre el editor de un versículo: nuevo si no hay id, edición si lo hay. */
function abrirEditorVersiculo(temaId, versiculoId = null) {
  const versiculo = versiculoId
    ? app.versiculosTema.find(v => v.id === versiculoId) ?? null
    : null;
  app.editarVersiculo = versiculo;
  app.modoOcultar = false;
  app.ayudaOcultar = false;
  app.adminError = null;
  /* Se abre CON sus huecos: el editor lee `texto_marcado`, que los 29
   * versículos sembrados ya traen. Sin esto habría que rehacerlos. */
  app.editor = editorDesde({ textoMarcado: versiculo?.texto_marcado ?? null });
  app.modal = { tipo: 'versiculo', temaId };
  render();
}

/** Abre las preguntas de un tema. */
async function abrirPreguntas(temaId) {
  const tema = app.temas.find(t => t.id === temaId);
  app.modal = { tipo: 'preguntas', tema };
  app.adminError = null;
  app.preguntasTema = [];
  const sigue = vigenciaModalTemas();
  render();
  const { preguntas, error } = await admin.preguntas(app.claveTemas, temaId);
  if (!sigue()) return;
  if (error) app.adminError = error;
  else app.preguntasTema = preguntas;
  render();
}

/** Dibuja el modal que esté abierto, si hay alguno. */
function modalActivo() {
  const m = app.modal;
  if (!m) return '';
  const err = app.adminError;

  switch (m.tipo) {
    case 'juicio':      return modalJuicioHTML(
                          versiculoDesdeServidor(app.estado),
                          app.estado?.huecos ?? [],
                          app.juicio?.nombre ?? ''
                        );
    case 'procesando':  return modalProcesando({ que: m.que });
    case 'clave':       return modalClave({
                          para: m.para || 'entrar',
                          error: err,
                          pista: m.pista || null,
                          muestra: m.muestra || null
                        });
    case 'cambiar':     return modalCambiarClave({ error: err });
    case 'temas':       return modalTemas(app.temas, { error: err });
    case 'preguntas':   return modalPreguntas(m.tema, app.preguntasTema, { error: err });
    case 'pregunta':    return modalFormPregunta({
                          temaId: m.temaId,
                          pregunta: app.editarPregunta,
                          error: err
                        });
    case 'versiculos':  return modalVersiculos(m.tema, app.versiculosTema, { error: err });
    case 'versiculo':   return modalEditorVersiculo({
                          temaId: m.temaId,
                          versiculo: app.editarVersiculo,
                          error: err,
                          palabras: app.editor?.palabras ?? [],
                          ocultas: app.editor?.ocultas ?? [],
                          modoOcultar: app.modoOcultar,
                          pasos: pasosDeDeshacer(app.editor),
                          jugado: !!app.editarVersiculo?.last_played_at,
                          tope: TOPE_HUECOS,
                          ayudaAbierta: app.ayudaOcultar
                        });
    default: return '';
  }
}

function validarVisita(vista, clave) {
  if (vista === 'config') {
    app.adminClave = clave;
    app.visitaConfig = {};
  } else if (vista === 'host') {
    app.hostAutorizado = true;
  }
  app.vistaPendiente = null;
  app.modal = null;
}

function terminarVisita() {
  app.salidaTema = null;
  if (app.temaBorrador) cambiarBorradorTema(null);
  app.modal = null;
  app.vistaPendiente = null;
  app.adminError = null;
  app.marcaPendiente = null;
  app.claveTemas = null;
  app.confirmar = null;
  app.adminClave = null;
  app.visitaConfig = null;
  app.salasAbiertas = null;
  app.cargandoSalas = false;
  app.errorSalas = null;
  app.hostAutorizado = false;
  if (app.cargaTemas) {
    app.cargaTemas = null;
    app.temasCargados = false;
  }
  if (app.recuperacionHost) {
    clearTimeout(app.recuperacionHost.reloj);
    app.recuperacionHost.host.destruir();
    app.recuperacionHost = null;
    app.aviso = null;
  }
  // Soltar el sondeo no cierra la sala ni borra el token guardado.
  if (app.host?.nube) {
    app.host.destruir();
    app.host = null;
    app.estado = null;
  }
}

function render({ leerMarca = true } = {}) {
  const retenida = Boolean(app.salidaTema);
  const cambioDeRuta = !retenida && app.hashVista !== location.hash;
  const primeraEntrada = app.hashVista === null;
  if (cambioDeRuta) {
    if (app.hashVista !== null) terminarVisita();
    app.hashVista = location.hash;
    app.visita = {};
  }
  let { vista } = retenida ? { vista: 'config' } : rutaActual();
  const guardada = vista === 'host' && hayNube && !app.host ? leerSalaHost() : null;

  /*
   * El toque es por RONDA, no por partida: cuando llega una ronda distinta el
   * botón vuelve a aceptar. Sin esto, `pulsoPendiente` se quedaría en true
   * después de la primera ronda y el botón negro moriría para el resto del
   * juego: se pulsó una vez y nunca más.
   *
   * Se hace aquí y no en cada sondeo porque render() es el único sitio por
   * donde pasan todos los estados, incluidos los de otro dispositivo.
   */
  const rondaAhora = app.estado?.round?.id ?? null;
  if (rondaAhora !== app.pulsoRonda) {
    app.pulsoRonda = rondaAhora;
    app.pulsoPendiente = false;
    app.reintentandoPulso = false;
  }

  /* Si hay una sala viva, SU juego es el último que se jugó: entra a valer
     como el elegido aunque se haya llegado con un código y sin pasar por el
     menú. Se hace aquí, en el único sitio por donde pasan todos los estados,
     en vez de en cada sondeo por separado.

     SOLO fuera del menú. Dentro del menú manda lo que la persona acaba de
     elegir: si un estado viejo de otra sala siguiera en memoria, tocar una
     tarjeta se revertiría sola en el siguiente render y el botón parecería
     no responder. */
  const juegoDeLaSala = vista === 'menu' ? null : app.estado?.gameSlug;
  if (juegoDeLaSala && juegoDeLaSala !== app.juegoElegido) {
    app.juegoElegido = juegoDeLaSala;
    guardarJuego(juegoDeLaSala);
    app.temas = [];
    app.temasCargados = false;
    app.temaElegido = null;
  }

  /*
   * LA PUERTA, PARA LA URL ESCRITA A MANO.
   *
   * `data-ir` ya la comprueba, pero eso no alcanza: escribir `#/host` en la
   * barra del navegador no pasa por ningun boton. Sin este guardia la vista
   * se dibujaria igual y la clave seria un adorno.
   *
   * En vez de no pintar nada -que deja la pantalla en blanco y parece rota-
   * se pinta el MENU con el modal de la clave encima: se ve de donde se
   * viene y que hace falta.
   */
  /* La decision se toma en `acceso.js`, con pruebas de comportamiento:
     ahi se puede probar que el error de clave incorrecta no se borre y que
     no se reabra el modal, cosas que un `if` suelto aqui no deja medir. */
  const puerta = resolverPuerta({
    vista,
    adminClave: app.adminClave,
    claveConfigurada: app.claveConfigurada,
    modal: app.modal,
    hayNube,
    recuperaHost: Boolean(guardada),
    hostAutorizado: app.hostAutorizado
  });
  if (!puerta.permite) {
    app.vistaPendiente = puerta.vistaPendiente;
    app.modal = puerta.modal;
    if (puerta.abreModal) app.adminError = null;
    vista = puerta.vista;
  }

  let html;
  switch (vista) {
    case 'host':  html = guardada ? vistaRecuperandoHost() : vistaHost(); break;
    case 'join':
    case 'play':  html = vistaJugador(vista); break;
    case 'tv':    html = vistaTV(); break;
    case 'config':
      html = vistaConfig({
        hayClave: app.claveConfigurada === true,
        salas: app.salasAbiertas,
        cargando: app.cargandoSalas,
        errorSalas: app.errorSalas,
        temaVisual: modoVisual(app.marca?.tema_visual),
        temaBorrador: app.temaBorrador,
        decidiendoSalida: retenida
      });
      break;
    default:      html = vistaMenu();
  }

  // El modal se dibuja ENCIMA de la vista, sin reemplazarla: así al
  // cerrarlo no se pierde lo que el usuario estaba escribiendo debajo.
  if (retenida) html += modalSalidaTemaVisual(app.salidaTema);
  else if (app.modal && app.modal.para !== 'cerrar-salas') html += modalActivo();

  /*
   * LAS CONFIRMACIONES TAMBIÉN VAN AQUÍ, UNA SOLA VEZ.
   *
   * «← Menú» y «Terminar juego» existen en varias pantallas, y los dos
   * hacen lo mismo: `app.confirmar = '...'` y volver a dibujar. Pintarlas
   * dentro de una vista concreta las dejaba muertas en las demás: el botón
   * cambiaba el estado y no aparecía nada. Aquí, encima de cualquier vista,
   * funcionan en todas y solo hay un sitio que recordar.
   */
  if (!retenida && app.confirmar === 'terminar') html += modalConfirmarCierre();
  if (!retenida && app.confirmar === 'sala') html += modalCerrarSala();
  if (!retenida && app.modal?.para === 'cerrar-salas' && (app.confirmar === 'sala-config' || app.confirmar === 'salas-todas')) {
    html += modalCerrarSalaConfig(app.modal);
  }

  /*
   * Solo se reescribe el DOM si el HTML cambió.
   *
   * `innerHTML = html` destruye y recrea TODOS los nodos. En la ceremonia
   * el sondeo de la nube vuelve a dibujar cada segundo; con los resultados
   * ya en pantalla, cada uno de esos redibujados reiniciaba el confeti y
   * hacía parpadear la tabla. Comparar antes de escribir deja la pantalla
   * quieta cuando nada cambió, que es la mayor parte del tiempo.
   */
  if (html !== htmlAnterior) {
    $app.innerHTML = html;
    htmlAnterior = html;
  }
  document.body.classList.toggle('tv', vista === 'tv');

  /* Escalar y ajustar, en este orden y sin diferir.
     El ajuste de texto mide renglones comparando contra la raíz: si la
     compensación todavía no está aplicada, los `rem` valen otra cosa y la
     cuenta sale mal. Por eso la escala va primero y de forma sincrónica. */
  escala.ahora();
  ajustarTextos($app);

  /* Segunda pasada en el cuadro siguiente.
     La primera mide con la maqueta a medio asentar: la columna del texto
     todavía no tiene su ancho final, así que un párrafo «cabe» en una línea y
     al asentarse ocupa tres. Medido: una descripción de 37 caracteres se
     quedaba en tres renglones con la letra al máximo por esta causa. La
     segunda pasada mide lo que de verdad quedó pintado y corrige.
     Es idempotente: empieza limpiando el recorte anterior, así que puede
     crecer otra vez si ahora entra. */
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => ajustarTextos($app));
    requestAnimationFrame(() => marcarFormaPortada($app));
    requestAnimationFrame(() => {
      arrancarOrbes($app);
      arrancarOrbesFila($app);
    });
  }

  // Al salir de la pantalla del televisor se suelta su sondeo: una consulta
  // viva desde una vista abandonada gasta datos y batería sin que nadie
  // esté mirando la pantalla. También se olvida el estado para que al volver
  // a #/tv no se muestre una partida congelada sin nadie que la actualice.
  /* UN ORBE QUE SIGUE GIRANDO EN UNA PANTALLA ABANDONADA GASTA BATERIA SIN QUE
     NADIE LO MIRE. Se para siempre al cambiar de vista y se vuelve a crear en
     la siguiente. */
  if (app.orbe) { app.orbe.parar(); app.orbe = null; }
  if (app.orbesFila) {
    app.orbesFila.forEach(o => o && o.parar());
    app.orbesFila = null;
  }

  if (vista !== 'tv' && app.tv) {
    app.tv.parar();
    app.tv = null;
    app.estado = null;
  }

  if (vista === 'host' && guardada && !app.recuperacionHost) recuperarHost(guardada);

  // Al entrar a la vista del presentador, se cargan los temas una vez.
  // La bandera evita un bucle: si la lista vuelve vacía, render() no debe
  // volver a pedirla, porque se llamaría a sí mismo sin fin.
  if (vista === 'host' && hayNube && !app.temasCargados) {
    app.temasCargados = true;
    cargarTemas();
  }

  // Es pública y global: también se lee si el enlace abre directamente el
  // televisor o un juego. Config pide una lectura por entrada, no por render.
  if (leerMarca && (primeraEntrada || (cambioDeRuta && (vista === 'config' || vista === 'menu')))) {
    cargarMarca({ completa: faltaMarcaCompletaDelMenu(vista) });
  }

  /*
   * Si hay clave maestra se pregunta UNA vez, al pasar por el menu. Es lo que
   * decide si la puerta pide clave o si hay que dejar pasar a configuraciones
   * para crear la primera.
   *
   * `clavePreguntada` corta el bucle: sin ella, una consulta que vuelve vacia
   * dejaria `claveConfigurada` en null y render() se llamaria a si mismo sin
   * fin.
   */
  if (hayNube && !app.clavePreguntada) {
    app.clavePreguntada = true;
    cargarEstadoClave();
  }

  /* Las salas abiertas se piden al ENTRAR a configuraciones, una vez por
     visita. Sin esto la seccion se quedaria en «Consultando…» para siempre:
     el texto prometeria una consulta que nadie lanza. */
  if (vista === 'config' && app.adminClave && !app.cargandoSalas && app.salasAbiertas === null
      && !app.errorSalas) {
    cargarSalas();
  }

  /*
   * El reloj se mueve CUADRO POR CUADRO, no por intervalos.
   *
   * Antes era un `setInterval` de 250 ms con `transition: width .25s` en la
   * hoja de estilos: la animación duraba exactamente lo mismo que el
   * intervalo. Cuando dos cosas encadenadas duran igual y las dispara un reloj
   * impreciso, la cadena se rompe en cada vuelta: si el intervalo llegaba
   * tarde, la transición ya había terminado y la barra se quedaba quieta hasta
   * el salto siguiente; si llegaba temprano, la transición se cortaba a la
   * mitad y la siguiente recorría menos distancia en el mismo tiempo. Eso es
   * lo que se veía como «la barra se frena».
   *
   * Ahora el ancho se calcula con el tiempo real en cada cuadro: no hay nada
   * que perseguir al tiempo, el ancho ES el tiempo. El motor vive en
   * `lib/latido.js`, con sus pruebas.
   */
  if (latido) { latido.parar(); latido = null; }
  clearInterval(timerReloj);
  if (app.estado?.round?.state === 'open' && !app.estado.paused) {
    const r = app.estado.round;
    const base = {
      openedAt: r.openedAt, pausedAt: r.pausedAt,
      pausedTotal: r.pausedTotal, durationMs: r.deadlineMs
    };
    latido = crearLatido({
      leer: () => E.restanteMs(base),
      total: r.deadlineMs,
      pintar: (pct, ms) => {
        // Los segundos se escriben solo cuando cambian: son texto, y
        // reescribir el mismo número cada cuadro hace trabajar al navegador
        // para nada. La barra, en cambio, se mueve en cada cuadro.
        const texto = segundos(ms);
        for (const sel of ['#reloj', '#reloj-jug', '#reloj-tv']) {
          const el = document.querySelector(sel);
          if (!el) continue;
          /* La unidad va en las TRES. `relojHTML` escribe «9 s» al
             pintar, así que sin esto el número cambiaba de forma en el
             primer cuadro: empezaba en «9 s» y pasaba a «9». */
          const nuevo = texto + ' s';
          if (el.textContent !== nuevo) el.textContent = nuevo;
        }
        const barra = document.querySelector('#barra > i');
        if (barra) barra.style.width = `${pct}%`;
      },
      // Al llegar a cero, el presentador cierra la ronda solo.
      // Los jugadores ya no pueden responder (el motor rechaza por tiempo);
      // esta llamada solo mueve la máquina de estados para que el botón
      // pase a «Revelar respuesta».
      alCero: () => {
        latido = null;
        if (app.host && app.estado?.round?.state === 'open') {
          app.host.cerrar();
        }
      }
    });
    latido.arrancar();
  }
}

/* ------------------------------------------------------------------ */
/* Cerrar la sala y salir                                              */
/* ------------------------------------------------------------------ */

/**
 * Cierra la partida en el servidor y deja la app en el menú.
 *
 * Vive en un solo sitio porque «Menú», «Jugar de nuevo» y el cierre
 * confirmado necesitan exactamente lo mismo, y tenerlo repetido fue justo
 * lo que dejó a «Jugar de nuevo» sin cerrar la sala.
 *
 * Tres reglas que esta función garantiza:
 *
 *   1. NO SE SIMULA EL ÉXITO. Si el servidor responde con error, o no
 *      contesta en 4 s, se devuelve el fallo y NO se limpia nada. Cerrar la
 *      pantalla sin cerrar la sala deja a los participantes y al televisor
 *      mirando una tabla que ya nadie va a actualizar; peor: se pierde el
 *      token del presentador y ya no hay forma de reintentar.
 *
 *   2. UN SOLO CIERRE A LA VEZ. Con `await` en medio, un segundo toque
 *      entraba mientras el primero esperaba y terminaba destruyendo la
 *      sesión recién creada.
 *
 *   3. SE SUELTA TODO. Presentador, jugador y televisor: el cliente, `yo`,
 *      la respuesta guardada y la sesión de localStorage. Dejar `yo` vivo
 *      con el estado en null atrapaba al participante en «Conectando…».
 */
async function cerrarYSalir({ aMenu = true } = {}) {
  if (cerrando) return { error: null, repetido: true };
  cerrando = true;

  const host = rutaActual().vista === 'host' ? app.host : null;
  let fallo = null;
  if (host) {
    // El tope se resuelve con una MARCA, no con una promesa que resuelve:
    // `Promise.race` con una promesa que resuelve daba éxito falso al
    // vencer el plazo y se limpiaba la sesión sin haber cerrado nada.
    const tope = new Promise(res => setTimeout(() => res({ error: 'sin_respuesta' }), 4000));
    try {
      const r = await Promise.race([host.cerrarSala?.(), tope]);
      fallo = r?.error ?? null;
    } catch (e) {
      fallo = e?.message ?? 'No se pudo cerrar la sala.';
    }
  }

  cerrando = false;
  if (fallo) return { error: fallo };

  // Salir como participante o TV no descarta la recuperación del presentador.
  if (host) {
    app.salaHostEnMemoria = null;
    try { localStorage.removeItem(CLAVE_HOST); } catch { /* modo privado */ }
    if (app.host === host) {
      host.destruir?.();
      app.host = null;
    }
  }
  /* Y la sala que este aparato miraba como televisor. Sin esto, «Salir de
     esta partida» dejaba el id guardado y recargar volvía a entrar en la
     partida que se acababa de abandonar. */
  try { localStorage.removeItem(CLAVE_TV); } catch { /* modo privado */ }

  app.cliente?.cerrar?.();
  app.cliente = null;
  app.yo = null;
  app.miRespuesta = null;
  try { guardarSesion(); } catch { /* modo privado */ }

  app.estado = null;
  app.podioPaso = 0;
  app.tablaCompleta = false;
  app.juicio = null;
  app.felicitaActual = null;
  app.rechazoPulso = null;

  if (aMenu) ir('menu');
  return { error: null };
}

function descartarModalAdmin() {
  if (app.modal?.para === 'cerrar-salas') app.confirmar = null;
  app.claveTemas = null;
  app.marcaPendiente = null;
  app.modal = null;
  app.adminError = null;
  app.editarPregunta = null;
}

/* ------------------------------------------------------------------ */
/* Acciones                                                            */
/* ------------------------------------------------------------------ */
document.addEventListener('click', async ev => {
  /* El «?» de ayuda NO es parte del control al que acompaña.
     Va dentro del <label for="...">, y el toque en la etiqueta ejecuta su
     comportamiento por defecto: abrir o enfocar el <select> asociado. Por eso
     tocar cualquier globo abria el select, como si el tooltip fuera el campo.
     Se corta AQUI, en fase de burbuja, antes de que la etiqueta lo active:
     `preventDefault` deja el evento cancelado y el label no ejecuta nada. */
  if (ev.target.closest('.ayuda')) {
    ev.preventDefault();
    ev.stopPropagation();
    return;
  }

  if (app.salidaTema) {
    const salida = app.salidaTema;
    if (salida.guardando) return;
    const accion = ev.target.closest('[data-accion]')?.dataset.accion;
    if (accion === 'confirmar-tema-visual') await guardarTemaVisual(salida);
    else if (accion === 'descartar-tema-visual') terminarSalidaTema(salida);
    return;
  }

  const elNav = ev.target.closest('[data-ir]');
  if (elNav) { ir(elNav.dataset.ir); return; }

  // En la ceremonia, un toque en CUALQUIER parte avanza un paso.
  // Se comprueba antes que los botones para que el pie no lo bloquee,
  // pero los botones siguen funcionando porque tienen data-accion.
  const el = ev.target.closest('[data-accion]');

  if (!el && app.estado?.status === 'ceremony') {
    revelarSiguientePodio();
    return;
  }
  if (!el) return;

  // Un clic dentro del modal no debe cerrarlo: solo el fondo.
  if (el.dataset.soloFondo && ev.target !== el) return;

  const accion = el.dataset.accion;

  switch (accion) {
    /* --- marca del menú: el texto --- */
    case 'editar-lema': {
      // DOS toques: el primero señala, el segundo abre el campo.
      // El primer toque no abre nada a propósito. En un teléfono, caer en un
      // campo de escritura sin querer abre el teclado y tapa media pantalla:
      // pedir un segundo toque es lo que hace que el gesto sea deliberado.
      if (!app.lemaSenalado) {
        app.lemaSenalado = true;
        render();
        break;
      }
      app.lemaSenalado = false;
      app.editandoLema = lemaMostrado();
      render();
      // El cursor al final: quien toca dos veces suele querer agregar o
      // corregir, no reemplazar todo.
      const campo = document.querySelector('#in-lema');
      if (campo) {
        campo.focus();
        try { campo.setSelectionRange(campo.value.length, campo.value.length); } catch { /* sin selección */ }
      }
      break;
    }

    case 'cancelar-lema': {
      // Cancelar descarta: no se guarda nada y el texto vuelve a como estaba.
      app.editandoLema = null;
      app.lemaSenalado = false;
      app.marcaPendiente = null;
      render();
      break;
    }

    /* --- marca del menú: la imagen --- */
    case 'tema-visual': {
      const { modo } = el.dataset;
      if (!hayNube || rutaActual().vista !== 'config' || !app.visitaConfig
        || !app.adminClave || app.claveConfigurada !== true || app.modal || !esModoVisual(modo)) break;
      cambiarBorradorTema(modo === modoVisual(app.marca?.tema_visual) ? null : modo);
      if (app.temaBorrador === 'portada') cargarMarca({ legado: false });
      render();
      break;
    }

    case 'atras-config':
    case 'recargar-config': {
      if (rutaActual().vista !== 'config') break;
      const continuar = accion === 'atras-config' ? () => history.back() : () => location.reload();
      if (!pedirSalidaTema(continuar)) continuar();
      break;
    }

    case 'cambiar-portada': {
      app.modal = { tipo: 'clave', para: 'portada' };
      app.adminError = null;
      render();
      break;
    }

    case 'crear-sala':
      await solicitarCrearSala();
      break;

    /* --- administración --- */
    case 'abrir-temas': {
      if (app.claveTemas) { await abrirTemas(); break; }
      app.modal = { tipo: 'clave', para: 'entrar' };
      app.adminError = null;
      render();
      break;
    }

    case 'cerrar-admin': {
      descartarModalAdmin();
      /*
       * SALIR DE LA PUERTA TIENE QUE DEJAR SALIR.
       *
       * Si se llego escribiendo `#/host` en la barra del navegador, el hash
       * sigue siendo `#/host` aunque la pantalla muestre el menu. Al cerrar el
       * modal sin acertar, render() volvia a ver `#/host`, volvia a bloquear y
       * volvia a abrir el modal: el boton «Cancelar» no hacia nada y la app se
       * quedaba atrapada sin ninguna salida.
       *
       * Se manda el hash al menu para que la URL diga la verdad de donde esta
       * la persona. Sin esto, el candado se cierra por dentro. */
      if (app.vistaPendiente) {
        app.vistaPendiente = null;
        if (location.hash !== '#/menu') { ir('menu'); return; }
      }
      render();
      break;
    }

    case 'ver-preguntas': {
      await abrirContenidoTema(el.dataset.tema);
      break;
    }

    case 'ver-versiculos': {
      await abrirVersiculos(el.dataset.tema);
      break;
    }

    case 'nuevo-versiculo': {
      abrirEditorVersiculo(el.dataset.tema);
      break;
    }

    case 'editar-versiculo': {
      abrirEditorVersiculo(app.modal?.tema?.id ?? null, el.dataset.versiculo);
      break;
    }

    case 'borrar-versiculo': {
      const sigue = vigenciaModalTemas();
      const r = await admin.borrarVersiculo(app.claveTemas, el.dataset.versiculo);
      if (!sigue()) return;
      if (r.error) { app.adminError = traducirError(r.error); render(); return; }
      await abrirVersiculos(app.modal?.tema?.id ?? null);
      break;
    }

    /* Arma o desarma el modo. Queda armado hasta que se vuelve a pulsar: el
     * siguiente toque en una palabra la tapa, y el que sigue a ese la
     * destapa. */
    /* El «?» abre y cierra la explicación. Es un estado y no un :hover a
     * propósito: en un teléfono no hay ratón, y en una placa de diseño un
     * globo que depende del cursor es invisible. */
    /* Estas cuatro acciones se pintan sin `render()`.
     *
     * `render()` reescribe el `innerHTML` de toda la app, y eso destruye los
     * nodos: el modal se vuelve a crear desde arriba, el navegador deja de
     * recordar dónde estaba el desplazamiento y la pantalla salta al principio
     * justo cuando el presentador acaba de tocar «?» para leer la ayuda. Como
     * ninguna de estas acciones cambia la estructura del modal —solo qué
     * palabras están tapadas y qué texto se ve—, se actualizan los nodos que
     * cambian y el resto queda quieto, foco y desplazamiento incluidos. */
    case 'ayuda-ocultar': {
      app.ayudaOcultar = !app.ayudaOcultar;
      const caja = document.getElementById('edv-hueco-ayuda');
      if (caja) {
        caja.innerHTML = app.ayudaOcultar ? globoAyuda() : '';
        el.setAttribute('aria-expanded', String(app.ayudaOcultar));
      } else {
        render();
      }
      break;
    }

    case 'alternar-modo-ocultar': {
      app.modoOcultar = !app.modoOcultar;
      refrescarEditor();
      break;
    }

    case 'deshacer-hueco': {
      const r = deshacer(app.editor);
      app.editor = r.estado;
      refrescarEditor();
      break;
    }

    /* Tocar una palabra: solo cuenta si el modo está armado. */
    case 'tocar-palabra': {
      if (!app.modoOcultar) break;
      const i = Number(el.dataset.palabra);
      const r = alternarHueco(app.editor, i);
      app.editor = r.estado;
      if (r.accion === 'tope') {
        app.adminError = `Ya hay ${TOPE_HUECOS} huecos, que es el máximo. ` +
          'Quita uno antes de ocultar otra palabra.';
      } else {
        app.adminError = null;
      }
      refrescarEditor();
      break;
    }

    case 'nueva-pregunta': {
      app.editarPregunta = null;
      app.adminError = null;
      app.modal = { tipo: 'pregunta', temaId: el.dataset.tema };
      render();
      break;
    }

    case 'editar-pregunta': {
      app.editarPregunta = app.preguntasTema.find(q => q.id === el.dataset.pregunta) ?? null;
      app.adminError = null;
      app.modal = { tipo: 'pregunta', temaId: app.modal?.tema?.id ?? null };
      render();
      break;
    }

    case 'borrar-pregunta': {
      const sigue = vigenciaModalTemas();
      const r = await admin.borrarPregunta(app.claveTemas, el.dataset.pregunta);
      if (!sigue()) return;
      if (r.error) { app.adminError = traducirError(r.error); render(); return; }
      await abrirPreguntas(app.modal?.tema?.id);
      break;
    }

    case 'borrar-tema': {
      const nombre = el.dataset.nombre ?? '';
      if (!confirm(`¿Borrar el tema «${nombre}» y todas sus preguntas?`)) break;
      const sigue = vigenciaModalTemas();
      const r = await admin.borrarTema(app.claveTemas, el.dataset.tema);
      if (!sigue()) return;
      if (r.error) { app.adminError = traducirError(r.error); render(); return; }
      await abrirTemas();
      break;
    }

    case 'renombrar-tema': {
      const viejo = el.dataset.nombre ?? '';
      const nuevo = prompt('Nuevo nombre del tema:', viejo);
      if (nuevo === null || !nuevo.trim() || nuevo.trim() === viejo) break;
      const sigue = vigenciaModalTemas();
      const r = await admin.renombrarTema(app.claveTemas, el.dataset.tema, nuevo.trim());
      if (!sigue()) return;
      if (r.error) { app.adminError = traducirError(r.error); render(); return; }
      await abrirTemas();
      break;
    }

    case 'abrir-cambiar-clave': {
      app.modal = { tipo: 'cambiar' };
      app.adminError = null;
      render();
      break;
    }

    /* --- completar el versículo ---------------------------------------- */

    /*
     * Elegir juego en el menú. Guarda la elección y abre el panel del
     * presentador. Cada juego tiene su propio tema, así que al cambiar de
     * juego se limpia el tema elegido: si no, el panel ofrecería un tema de
     * selección simple para una sala de versículos y la sala nacería vacía.
     */
    case 'elegir-juego': {
      // Elegir juego NO entra al panel: el menú es el selector, y desde ahí
      // se decide a dónde ir. Solo se guarda la elección y se redibuja.
      const juego = el.dataset.juego;
      if (juego === app.juegoElegido) break;
      app.juegoElegido = juego;
      guardarJuego(juego);
      // Cada juego tiene sus propios temas, aunque se llamen igual: el de
      // «2 Corintios» de selección simple no sirve para completar el
      // versículo. Al cambiar de juego se limpia lo cargado.
      app.temaElegido = null;
      app.temas = [];
      app.temasCargados = false;
      render();
      break;
    }

    /* --- cambiar de juego desde el panel del presentador ----------------- */
    case 'cambiar-juego-host': {
      const juego = el.value;
      if (juego === app.juegoElegido) break;
      app.juegoElegido = juego;
      guardarJuego(juego);
      app.temaElegido = null;
      app.temas = [];
      app.temasCargados = false;
      render();
      break;
    }

    /*
     * Pulsar el botón negro. No es una respuesta: es tomar el turno.
     *
     * Se apaga al instante y se corrige cuando el servidor responde. Con el
     * sondeo de 1 400 ms, esperar la confirmación hacía que el jugador
     * pulsara dos o tres veces sin saber si el primer toque había contado.
     */
    case 'pulsar': {
      const ronda = app.estado?.round;
      /* Un toque por ronda. `pulsoPendiente` sobrevive al fallo del envío: si
       * se liberara, el participante tocaría otra vez y se arriesgaría a dos
       * pulsaciones por un solo turno. */
      if (!ronda || app.pulsoPendiente) break;
      app.pulsoPendiente = true;
      app.enviandoPulso = true;
      app.rechazoPulso = null;
      render();

      /* El reloj se consulta ANTES de cada espera, no una vez: lo que importa
       * es cuánto queda cuando toca dormir, no al empezar. */
      const restante = () => {
        const rr = app.estado?.round;
        if (!rr) return 0;
        return E.restanteMs({
          openedAt: rr.openedAt, pausedAt: rr.pausedAt,
          pausedTotal: rr.pausedTotal, durationMs: rr.deadlineMs
        });
      };

      let primero = true;
      const resultado = await reintentarPulso({
        intentar: () => app.cliente?.pulsar?.(ronda.id) ?? Promise.resolve({ error: 'red' }),
        restante,
        dormir: async (ms) => {
          /* El primer fallo NO se anuncia: puede ser un parpadeo de red que se
           * arregla solo y avisar sería ruido. A partir de ahí sí, porque la
           * espera empieza a notarse. */
          if (primero) { primero = false; return new Promise(r => setTimeout(r, ms)); }
          app.reintentandoPulso = true;
          app.enviandoPulso = false;
          render();
          return new Promise(r => setTimeout(r, ms));
        }
      });

      app.reintentandoPulso = false;
      app.enviandoPulso = false;

      if (resultado.ok) {
        /* Entró, aunque fuera al tercer intento. El botón queda en "Pulsaste"
         * porque `miPulso` ya viene del servidor: no hay nada que anunciar. */
        app.rechazoPulso = null;
        app.pulsoPendiente = false;
        render();
        break;
      }

      /* No entró. Si fue por red, se dice tal cual y se libera el toque para
       * que pueda volver a intentarlo si la ronda sigue en pie. Si fue un
       * error del servidor, se muestra su mensaje. */
      if (resultado.motivo === 'red') {
        app.rechazoPulso = 'Por problemas de red no pudiste participar en esta ronda.';
      } else {
        app.rechazoPulso = traducirError(resultado.motivo);
      }
      app.pulsoPendiente = false;
      render();
      break;
    }

    case 'cerrar-pulsaciones': await accionHost('cerrarPulsaciones'); break;
    case 'deshacer-sentencia': await accionHost('deshacerSentencia'); break;
    case 'cerrar-pregunta': await accionHost('cerrarPregunta'); break;

    /*
     * ❌ Incorrecto: se sentencia sin destapar nada y el turno pasa al
     * siguiente. Un toque, sin confirmar: en vivo hay prisa.
     */
    case 'sentenciar-mal': {
      const turno = app.estado?.turnoAnswerId;
      if (!turno) break;
      await accionHost('sentenciar', turno, false, []);
      break;
    }

    /*
     * ✅ Correcto: abre el modal para marcar qué palabras dijo bien.
     * El sistema no puede saberlo solo, porque la respuesta se dice en voz
     * alta y la app no oye.
     */
    case 'sentenciar-bien': {
      const v = versiculoDesdeServidor(app.estado);
      if (!v?.contestando) break;
      app.juicio = { answerId: app.estado?.turnoAnswerId, nombre: v.contestando.nombre };
      app.modal = { tipo: 'juicio' };
      render();
      break;
    }

    case 'cancelar-juicio': {
      app.juicio = null;
      app.modal = null;
      render();
      break;
    }

    /*
     * Confirmar el juicio: se mandan SOLO los huecos marcados. El servidor
     * comprueba que ninguno estuviera ya a la vista, así que un doble toque
     * no puede regalar puntos por una palabra que dijo otro.
     */
    case 'confirmar-juicio': {
      const j = app.juicio;
      if (!j) break;
      const marcados = [...document.querySelectorAll('input[data-hueco]:checked')]
        .map(i => Number(i.value));
      if (!marcados.length) {
        app.aviso = { tipo: 'error', texto: 'Marca al menos una palabra, o usa ❌ Incorrecto.' };
        render();
        break;
      }
      app.juicio = null;
      app.modal = null;
      await accionHost('sentenciar', j.answerId, true, marcados);
      break;
    }

    case 'abrir': await accionHost('abrir'); break;
    case 'iniciar': await accionHost('iniciar'); break;
    case 'revelar': await accionHost('revelar'); break;
    case 'pausar': await accionHost('pausar'); break;
    case 'reanudar': await accionHost('reanudar'); break;
    case 'cerrar': await accionHost('cerrar'); break;
    case 'saltar': await accionHost('saltar'); break;
    /*
     * Cambiar pregunta: otra pregunta del banco, mismo turno.
     * `accionHost` ya espera y traduce el error; si el banco se agotó, el
     * presentador lo ve en pantalla en vez de que el botón no haga nada.
     */
    case 'cambiar-pregunta': await accionHost('cambiarPregunta'); break;
    case 'repetir': await accionHost('repetir'); break;
    case 'deshacer': await accionHost('deshacer'); break;
    case 'expulsar': await accionHost('expulsar', el.dataset.id); break;
    case 'admitir': await accionHost('admitir', el.dataset.id); break;
    /* --- salas abiertas, desde configuraciones ---
       Cerrar una sala es destructivo y no se deshace: se pregunta antes. La
       confirmacion reusa `app.confirmar`, que ya se dibuja encima de cualquier
       vista; inventar un segundo mecanismo habria dejado dos sitios que
       recordar. */
    case 'cargar-salas': {
      app.salasAbiertas = null;
      app.errorSalas = null;
      render();
      await cargarSalas();
      break;
    }
    case 'cerrar-sala-codigo': {
      const codigo = el.dataset.codigo;
      if (rutaActual().vista !== 'config' || !app.visitaConfig || !codigo) break;
      app.confirmar = 'sala-config';
      app.modal = { tipo: 'clave', para: 'cerrar-salas', codigo };
      app.adminError = null;
      render();
      break;
    }
    case 'cerrar-todas-salas': {
      if (rutaActual().vista !== 'config' || !app.visitaConfig) break;
      app.confirmar = 'salas-todas';
      app.modal = { tipo: 'clave', para: 'cerrar-salas', codigo: null };
      app.adminError = null;
      render();
      break;
    }

    case 'pedir-terminar': app.confirmar = 'terminar'; render(); break;
    case 'pedir-cerrar-sala': app.confirmar = 'sala'; render(); break;
    case 'cancelar-confirmar':
      app.confirmar = null;
      render();
      break;
    case 'confirmar-terminar': {
      app.confirmar = null;
      app.podioPaso = 0;
      await accionHost('terminar');
      break;
    }
    /*
     * Cerrar la sala desde «Menú».
     * Se cierra DE VERDAD: en la nube la sala pasa a 'closed' en el servidor;
     * en local se difunde el estado final y se suelta el canal. Solo después
     * se navega al menú, para no abandonar una sala que siga viva por un
     * fallo de red.
     *
     * Se olvida la sesión guardada: sin borrar la clave, recargar la página
     * reabría la sala y el presentador se encontraba dentro de una partida
     * fantasma.
     */
    case 'confirmar-cerrar-sala': {
      app.confirmar = null;
      render();
      const r = await cerrarYSalir({ aMenu: true });
      // Si no se cerró, no se simula: el presentador sigue en su sala y
      // recibe el motivo. Cerrar la pantalla sin cerrar la sala es justo lo
      // que dejaba jugadores esperando a alguien que ya se fue.
      if (r.error) ponerAviso('error', traducirError(r.error));
      break;
    }
    case 'olvidar-sala-cerrada': {
      /*
       * El presentador vuelve de una sala que cerró el barrido. La sala ya
       * está cerrada en el servidor, así que aquí solo se suelta la sesión
       * local y se deja el panel listo para crear otra.
       *
       * No se llama a `host_close_room`: la sala ya no está viva y el
       * servidor respondería con un error que el presentador no provocó.
       */
      app.host?.destruir?.();
      app.host = null;
      app.estado = null;
      app.aviso = null;
      app.salaHostEnMemoria = null;
      try { localStorage.removeItem(CLAVE_HOST); } catch { /* modo privado */ }
      render();
      break;
    }
    case 'jugar-host': {
      /*
       * «Jugar de nuevo» cierra la partida anterior antes de abrir otra.
       *
       * Solo destruía el host de esta pestaña: la sala quedaba en 'ceremony'
       * en el servidor y los participantes y el televisor seguían viendo la
       * tabla de una partida ya terminada, sin forma de salir solos.
       *
       * Va por `cerrarYSalir` para heredar sus dos protecciones: no fingir
       * éxito si el servidor no contesta, y no dejar que un segundo toque
       * destruya la sesión nueva.
       */
      const r = await cerrarYSalir({ aMenu: false });
      if (r.error) {
        ponerAviso('error', traducirError(r.error));
        break;
      }
      app.podioPaso = 0;
      ir('host');
      break;
    }
    case 'nueva-partida': {
      app.podioPaso = 0;
      app.tablaCompleta = false;
      app.host.crearOtraSala();
      app.host.preparar(app.cantidadPreguntas, app.segundosRonda);
      break;
    }
    case 'salir-host': {
      /*
       * Toda salida pasa por aquí: la del presentador (cierra la sala en el
       * servidor) y la del participante o el televisor (suelta su sesión).
       *
       * Antes cada botón hacía su propia versión y «Jugar de nuevo» se quedó
       * sin el paso de cerrar. Ahora hay un solo camino.
       */
      const r = await cerrarYSalir({ aMenu: true });
      if (r.error) ponerAviso('error', traducirError(r.error));
      break;
    }

    /* --- jugador --- */
    case 'unirse': {
      const inpNombre = document.getElementById('nombre');
      const inpCodigo = document.getElementById('codigo');
      const nombre = inpNombre?.value ?? '';

      // Lo escrito se guarda ANTES de cualquier aviso: mostrar un error
      // vuelve a dibujar la pantalla, y sin esto el código dictado y el
      // nombre se borraban justo cuando la persona debía corregirlos.
      app.formJoin = {
        codigo: inpCodigo ? inpCodigo.value : app.formJoin.codigo,
        nombre
      };

      const problema = validarNombre(nombre);
      if (problema) { ponerAviso('error', problema); return; }

      // Con proyecto configurado, el jugador entra por la nube: su teléfono
      // habla con Supabase, no con una pestaña del mismo aparato. Sin esto
      // el QR servía de adorno y solo funcionaba el modo local.
      if (hayNube) {
        // Manda lo escrito; el QR queda como respaldo para quien llega
        // escaneando y no toca el campo.
        const codigo = normalizarCodigo(inpCodigo?.value) || codigoDeUrl();
        if (!codigo) { ponerAviso('error', 'Falta el código de la sala.'); return; }

        if (!app.cliente || !app.cliente.nube) {
          app.cliente = crearClienteNube({
            onEstado: est => {
              if (expulsarSiCerradaPorInactividad(est)) return;
              app.estado = est; render();
            }
          });
        }
        let r;
        try {
          r = await app.cliente.unirse(codigo, nombre);
        } catch (e) {
          /* Error de red o de servidor no controlado: no dejar la pantalla
             congelada con el globito gris. Mostrar aviso y seguir en el
             formulario para que pueda reintentar. */
          ponerAviso('error', traducirError(e?.message ?? 'No se pudo entrar a la sala. Intenta de nuevo.'));
          return;
        }
        if (r.error) {
          /* Sala cerrada no es un error de escritura: el codigo estaba bien y
             la sala ya no existe. Merece su propia pantalla, que le diga que
             no se equivoco y que puede entrar a otra, en vez de un aviso
             rojo encima del formulario. Cualquier otro error (nombre repetido,
             sala inexistente, partida ya arrancada) sigue siendo un aviso:
             ahi si hay algo que corregir en el formulario. */
          if (String(r.error).includes('sala_cerrada')) {
            app.entradaRechazada = { codigo };
            app.formJoin = { codigo, nombre };
            render();
            return;
          }
          ponerAviso('error', traducirError(r.error));
          return;
        }

        app.yo = {
          playerId: r.player_id,
          name: r.display_name ?? nombre.trim(),
          code: r.code,
          // Token y sala son lo que permite VOLVER a la partida tras
          // recargar. Sin ellos, refrescar dejaba al jugador fuera.
          token: r.player_token,
          roomId: r.room_id
        };
        app.formJoin = { codigo: null, nombre: '' };
        guardarSesion();
        /* A #/play, no dejar la URL en #/join.
         *
         * Al recargar, el arranque reengancha la sesión solo en las vistas
         * `join` y `play`. Quedarse en `join` funcionaba por casualidad, pero
         * la dirección seguía diciendo «entrar» mientras el teléfono ya
         * estaba jugando: recargar volvía al formulario con el código vacío.
         * `play` es la vista de verdad a partir de aquí. */
        if (rutaActual().vista !== 'play') { ir('play'); return; }
        render();
        break;
      }

      if (!app.cliente) {
        app.cliente = crearClienteLocal({
          onEstado: est => { app.estado = est; render(); }
        });
      }
      const r = await app.cliente.unirse(nombre);
      if (r.error) { ponerAviso('error', r.error); return; }

      app.yo = { playerId: r.playerId, name: nombre.trim() };
      guardarSesion();
      const est = await app.cliente.pedirEstado();
      if (est?.estado) app.estado = est.estado;
      render();
      break;
    }

    case 'elegir': {
      if (!app.yo || !app.estado?.round) return;
      el.disabled = true;
      const ronda = app.estado.round;
      const idx = Number(el.dataset.idx);

      // La nube espera la CLAVE REAL de la opción (que puede ser 'd'
      // aunque se muestre primera); el motor local, el índice.
      const clave = ronda.optionKeys?.[idx];
      const r = app.cliente?.nube
        ? await app.cliente.responder(ronda.id, clave)
        : await app.cliente.responder(app.yo.playerId, ronda.id, idx);

      if (r.error) ponerAviso('error', traducirError(r.error));
      else {
        // registrar en local que ya respondió esta ronda
        app.miRespuesta = { roundId: ronda.id, idx };
        ponerAviso('ok', 'Respuesta enviada.', 2000);
      }
      break;
    }

    /* --- televisor --- */
    case 'tv-transmitir': {
      const inp = document.getElementById('codigo-tv');
      // Se guarda lo escrito: si el código está mal, el aviso vuelve a
      // dibujar la pantalla y sin esto el campo quedaba vacío.
      app.formTV = { codigo: inp ? inp.value : app.formTV.codigo };

      const codigo = normalizarCodigo(inp?.value) || codigoDeUrl();
      if (!codigo) { ponerAviso('error', 'Falta el código de la sala.'); return; }

      if (!hayNube) {
        ponerAviso('error', 'El televisor necesita el modo en línea.');
        return;
      }

      // El televisor no ocupa puesto de jugador: traduce el código a su
      // sala y mira el estado público, sin nombre y sin token.
      const sala = await resolverSala(codigo);
      if (sala.error) { ponerAviso('error', traducirError(sala.error)); return; }

      if (sala.status === 'closed') {
        ponerAviso('error', traducirError('sala_cerrada'));
        return;
      }

      // El código ya cumplió: se limpia el campo para que el siguiente que
      // vaya a transmitir no herede el de la sala anterior. Se usa cadena
      // vacía y no null: `codigoInicial` cae al código de la URL cuando es
      // null, y eso volvía a rellenar el campo que se acababa de limpiar.
      app.formTV = { codigo: '' };

      // Un solo sondeo vivo: si se transmite otra sala, la anterior se suelta.
      app.tv?.parar();
      // El mando se guarda en una variable LOCAL, no se lee de `app.tv`
      // después del `await`. `app.tv` es estado global y puede cambiar
      // mientras se espera: si la persona sale al menú, `render()` lo pone en
      // null; si transmite otra sala, apunta a otro sondeo. Leerlo después
      // del await daba «Cannot read properties of null» o cerraba el sondeo
      // equivocado y mostraba un error que no existía.
      const tv = mirarSala(sala.roomId, {
        onEstado: est => {
          if (!est) return;
          app.estado = est;
          // La sala cerrada ya tiene su propia pantalla con el aviso; no hace
          // falta repetirlo por encima. `mirarSala` deja de consultar solo.
          render();
        }
      });
      app.tv = tv;
      /* Se recuerda la sala para sobrevivir a una recarga, igual que el
         presentador con CLAVE_HOST. */
      try {
        localStorage.setItem(CLAVE_TV, JSON.stringify({ roomId: sala.roomId }));
      } catch { /* modo privado */ }

      await tv.primero;

      // Si mientras se esperaba la persona salió del televisor o pidió otra
      // sala, este sondeo ya no es el vigente: se suelta y no se toca nada
      // más. Sin esta comprobación se mostraría un error en una pantalla que
      // ya no está en pantalla.
      if (app.tv !== tv) {
        tv.parar();
        break;
      }

      // La primera consulta es la que dice si la sala se puede ver. Si falló,
      // no hay nada que transmitir: se suelta el mando y se avisa con el
      // motivo real, en vez de dejar un sondeo vivo contra una sala rota.
      const fallo = tv.ultimoError();
      if (fallo) {
        tv.parar();
        app.tv = null;
        app.estado = null;
        ponerAviso('error', traducirError(fallo));
        return;
      }
      render();
      break;
    }

    /* Desde la pantalla de «la sala ya cerró» se vuelve al formulario, con el
       código todavía escrito para poder corregirlo. */
    case 'volver-a-entrar': {
      app.entradaRechazada = null;
      app.adminError = null;
      app.aviso = null;
      render();
      break;
    }

    case 'tv-otra-sala': {
      app.tv?.parar();
      app.tv = null;
      app.estado = null;
      app.formTV = { codigo: '' };
      render();
      break;
    }

    /* --- ceremonia --- */
    case 'revelar-podio': revelarSiguientePodio(); break;
    case 'ver-tabla-completa': app.tablaCompleta = true; render(); break;
    case 'cerrar-tabla': app.tablaCompleta = false; render(); break;
  }
});

/** Decide si la intención de crear puede avanzar o necesita clave. */
async function solicitarCrearSala() {
  if (rutaActual().vista !== 'host' || app.modal || app.creandoSala || app.host || (hayNube && leerSalaHost())) return;
  const alCrear = decidirCrearSala({
    temaElegido: app.temaElegido,
    requiereClave: hayNube && app.claveConfigurada !== false
  });
  if (alCrear === AL_CREAR.SIN_TEMA) {
    ponerAviso('error', 'Elige un tema antes de crear la sala.');
  } else if (alCrear === AL_CREAR.PEDIR_CLAVE) {
    app.modal = { tipo: 'clave', para: 'crear-sala', hash: location.hash };
    app.adminError = null;
    render();
  } else {
    await crearSalaAhora();
  }
}

/** Crea una sala cuando la acción ya está autorizada o no requiere clave. */
async function crearSalaAhora() {
  if (app.creandoSala || app.host || (hayNube && leerSalaHost())) return;
  app.estado = null;
  if (hayNube) {
    const visita = app.visita;
    const hash = location.hash;
    const sigue = () => app.visita === visita && location.hash === hash;
    let estado = null;
    const host = crearHostNube({
      topicId: app.temaElegido,
      gameSlug: app.juegoElegido,
      onEstado: est => {
        if (!sigue()) return;
        estado = est;
        if (app.host === host) { app.estado = est; render(); }
      }
    });
    app.creandoSala = true;
    const r = await host.crear(app.cantidadPreguntas, app.segundosRonda);
    app.creandoSala = false;
    if (r.error) {
      host.destruir();
      if (sigue()) ponerAviso('error', traducirError(r.error));
      return;
    }

    // La sala ya existe. Se guarda aunque se haya abandonado la vista, pero
    // solo la visita que la creó puede recibir los controles directamente.
    app.salaHostEnMemoria = { roomId: r.roomId, hostToken: r.hostToken, code: r.code };
    try {
      localStorage.setItem(CLAVE_HOST, JSON.stringify(app.salaHostEnMemoria));
    } catch { /* modo privado: la sala solo vive en memoria */ }
    if (sigue()) {
      app.host = host;
      app.estado = estado;
    } else {
      host.destruir();
    }
    render();
    return;
  }

  app.host = crearHostLocal({
    preguntas: BANCO,
    onEstado: est => { app.estado = est; render(); }
  });
  app.host.preparar(app.cantidadPreguntas, app.segundosRonda);
  // Por defecto, el presentador es quien orquesta: no necesita cuenta.
  app.estado = app.host.estado();
  render();
  return;
}

/** Recupera sin cerrar la sala ni pedir otra clave al reintentar. */
function recuperarHost(guardada) {
  const hash = location.hash;
  const intento = { host: null, reloj: null };
  const vigente = () => app.recuperacionHost === intento && location.hash === hash;
  let estado = null;
  let espera = ESPERA_INICIAL;
  const host = crearHostNube({
    topicId: app.temaElegido,
    gameSlug: app.juegoElegido,
    onEstado: est => {
      if (app.host === host && location.hash === hash) { app.estado = est; render(); }
      else if (vigente()) estado = est;
    }
  });
  intento.host = host;
  app.recuperacionHost = intento;

  const reabrir = async (restantes, seguidos = 0) => {
    if (!vigente()) return;
    const r = await host.reabrir(guardada);
    // La petición puede haber encendido el sondeo después de salir.
    if (!vigente()) { host.destruir(); return; }
    const decision = decidirSalaHost(r, { estado: estado?.status ?? null, reintentosRestantes: restantes });
    if (decision === 'reintentar') {
      intento.reloj = setTimeout(() => reabrir(restantes - 1), 2000);
      return;
    }
    if (decision === 'esperar') {
      if (seguidos < 40) {
        ponerAviso('error', 'No hay conexión. Tu sala sigue abierta; reintentando…', 0);
        espera = siguienteEspera(espera, 1.5);
        intento.reloj = setTimeout(() => reabrir(restantes, seguidos + 1), espera);
      } else {
        ponerAviso('error', 'Sigue sin conexión. Tu sala está guardada: recarga cuando vuelva la señal.', 0);
      }
      return;
    }
    if (decision === 'olvidar') {
      app.salaHostEnMemoria = null;
      try { localStorage.removeItem(CLAVE_HOST); } catch { /* modo privado */ }
      host.destruir();
      app.estado = null;
    } else {
      app.host = host;
      app.estado = estado;
    }
    app.recuperacionHost = null;
    quitarAviso();
    render();
  };
  reabrir(3);
}

function revelarSiguientePodio() {
  const tabla = E.tablaFinal(app.estado ?? { players: [] });
  const total = totalPasos(tabla);
  if (app.podioPaso < total) {
    app.podioPaso++;
    render();
  }
}

/* Enter para entrar con el teclado.
   Vale tanto desde el nombre como desde el código: quien escribe el código
   dictado pulsa Enter ahí mismo y espera entrar, no que el foco salte. */
document.addEventListener('keydown', ev => {
  if (ev.key === 'Enter') {
    const vista = rutaActual().vista;
    const activo = document.activeElement;
    if (vista === 'join' && (activo?.id === 'nombre' || activo?.id === 'codigo')) {
      document.querySelector('[data-accion="unirse"]')?.click();
    }
    if (vista === 'tv' && activo?.id === 'codigo-tv') {
      document.querySelector('[data-accion="tv-transmitir"]')?.click();
    }
  }
  if (ev.key === 'Escape' && app.confirmar && !app.salidaTema) {
    if (app.modal?.para === 'cerrar-salas') descartarModalAdmin();
    else app.confirmar = null;
    render();
  }
});

/* ------------------------------------------------------------------ */
/* Arranque                                                            */
/* ------------------------------------------------------------------ */
/*
 * La pantalla del televisor se cierra o se recarga a menudo (es un aparato
 * que se apaga y se enciende). Al salir de la página hay que soltar el
 * sondeo: si la pestaña se va con el sondeo vivo, la siguiente se encuentra
 * dos y la anterior sigue consultando desde una pantalla que ya no existe.
 */
addEventListener('pagehide', ev => {
  suspenderLecturaMarca();
  app.vueltaMarcaHistorial = ev.persisted ? { evento: null } : null;
  app.tv?.parar();
  app.tv = null;
  terminarVisita();
  app.hashVista = null;
  app.visita = null;
});
addEventListener('pageshow', ev => {
  if (!ev.persisted) return;
  render({ leerMarca: false });
  reanudarLecturaMarca('pageshow');
});
(function iniciar() {
  // El juego elegido se restaura antes que cualquier otra cosa: el menú y el
  // panel del presentador se dibujan según esto, así que tiene que estar
  // puesto antes del primer render.
  const juegoGuardado = leerJuego();
  if (juegoGuardado) app.juegoElegido = juegoGuardado;

  const sesion = leerSesion();

  // Volver a la partida tras recargar o tras un corte de señal.
  // Si hay sesión de nube con token, se reconecta y se muestra el estado
  // actual; equivale a nunca haberse ido. Si el servidor ya no conoce al
  // jugador (lo expulsaron, la sala murió), se limpia y se pide el nombre.
  // Solo se reanuda la PARTIDA DEL JUGADOR. Si el presentador abre el
  // panel, no debe encontrarse con la sesión del jugador encima: eso
  // restauraba la pantalla del participante y escondía el botón de crear
  // sala, mostrando una sala vieja que ya no se podía cambiar.
  const vista = rutaActual().vista;
  const esVistaJugador = vista === 'join' || vista === 'play';

  if (esVistaJugador && sesion && hayNube && sesion.token && sesion.roomId) {
    app.yo = sesion;
    app.cliente = crearClienteNube({
      onEstado: est => {
        if (expulsarSiCerradaPorInactividad(est)) return;
        app.estado = est; render();
      }
    });
    // Las listas de errores y la decision viven en `lib/liberar.js`, con sus
    // pruebas: aqui solo se aplica el efecto.

    const intentar = (intentos) => {
      app.cliente.reanudar({
        playerId: sesion.playerId,
        token: sesion.token,
        roomId: sesion.roomId
      }).then(r => {
        if (!r?.error) {
          /*
           * Solo se olvida la sesión si la sala está CERRADA.
           *
           * Aquí estaba la regresión: también se borraba con 'ceremony', y
           * eso mataba la tabla justo cuando el jugador quería mirarla con
           * calma o enseñársela a alguien. Recargar durante la ceremonia
           * devolvía al formulario de entrada y se perdía el resultado.
           *
           * Ya no hace falta cubrir 'ceremony': desde que «Menú» y «Jugar de
           * nuevo» cierran la sala de verdad, una partida abandonada llega
           * aquí como 'closed', que es lo único que debe limpiar la sesión.
           */
          const fin = app.estado?.status;
          if (fin === 'closed') {
            app.yo = null;
            app.cliente?.cerrar?.();
            app.cliente = null;
            app.estado = null;
            guardarSesion();
            render();
          }
          return;
        }

        /* La DECISION vive en `lib/liberar.js`, con sus pruebas. Aqui solo se
           aplica el efecto. Se le pasa el estado para que una sala cerrada
           suelte la sesion aunque la llamada haya salido bien. */
        const decision = decidirSesionJugador(r, {
          estado: app.estado?.status ?? null,
          reintentosRestantes: intentos
        });

        if (decision === 'olvidar') {
          app.yo = null;
          app.cliente = null;
          guardarSesion();
          ponerAviso('error', avisoSesionJugador('olvidar'));
          return;
        }

        if (decision === 'reintentar') {
          setTimeout(() => intentar(intentos - 1), 2000);
          return;
        }

        if (decision === 'esperar') {
          ponerAviso('error', avisoSesionJugador('esperar'));
        }
      });
    };
    intentar(3);
  } else if (vista === 'play' && sesion) {
    app.yo = sesion;
    app.cliente = crearClienteLocal({
      onEstado: est => { app.estado = est; render(); }
    });
    app.cliente.pedirEstado().then(r => {
      if (r?.estado) { app.estado = r.estado; render(); }
    });
  }



  /* El TELEVISOR también sobrevive a una recarga.
   *
   * Sin esto, refrescar la pantalla grande volvía al formulario del código y
   * había que ir hasta la tele a escribirlo de nuevo, con la partida en
   * marcha. Se guarda solo el id de la sala: el televisor no tiene token ni
   * ocupa puesto de jugador, solo mira el estado público.
   *
   * Si la sala murió o se cerró, se olvida y queda el formulario, que es lo
   * correcto: no hay nada que transmitir. */
  if (vista === 'tv' && hayNube) {
    let guardada = null;
    try { guardada = JSON.parse(localStorage.getItem(CLAVE_TV) || 'null'); } catch { guardada = null; }

    if (guardada?.roomId) {
      const tv = mirarSala(guardada.roomId, {
        onEstado: est => {
          if (!est) return;
          app.estado = est;
          if (est.status === 'closed') {
            try { localStorage.removeItem(CLAVE_TV); } catch { /* modo privado */ }
          }
          render();
        }
      });
      app.tv = tv;
      tv.primero.then(() => {
        // El sondeo se soltó mientras se esperaba (otra sala, o se salió):
        // no hay nada que decidir.
        if (app.tv !== tv) return;
        if (tv.ultimoError()) {
          tv.parar();
          app.tv = null;
          app.estado = null;
          try { localStorage.removeItem(CLAVE_TV); } catch { /* modo privado */ }
        }
        render();
      });
    }
  }

  render();
})();

/* ------------------------------------------------------------------ */
/* Formularios del panel de administración                              */
/* ------------------------------------------------------------------ */
document.addEventListener('submit', async ev => {
  const form = ev.target.closest('[data-form]');
  if (!form) return;
  ev.preventDefault();
  if (app.salidaTema) return;

  const datos = new FormData(form);
  const tipo = form.dataset.form;

  /* --- guardar el texto del menú (ya editado, falta la clave) --- */
  if (tipo === 'lema') {
    const lema = String(datos.get('lema') ?? '').trim().slice(0, 120);

    app.marcaPendiente = { tipo: 'lema', valor: lema };
    app.editandoLema = lema;
    app.modal = { tipo: 'clave', para: 'lema', muestra: lema };
    app.adminError = null;
    render();
    return;
  }

  if (tipo === 'clave') {
    const para = form.dataset.clavePara || 'entrar';
    const solicitud = app.modal;
    if (solicitud?.tipo !== 'clave' || solicitud.para !== para || solicitud.validando) return;
    const clave = String(datos.get('clave') ?? '').trim();
    const hash = location.hash;
    solicitud.validando = true;
    solicitud.hash = hash;
    const { error } = await admin.comprobarClave(clave);
    solicitud.validando = false;
    if (app.modal !== solicitud || location.hash !== hash) return;
    if (error) {
      app.adminError = traducirError(error);
      solicitud.pista = /bloqueada/.test(String(error)) ? 'bloqueada' : null;
      render();
      return;
    }

    app.adminError = null;
    if (para === 'lema') {
      solicitud.validando = true;
      await guardarLema(app.marcaPendiente.valor, clave, solicitud);
      return;
    }
    if (para === 'crear-sala') {
      app.modal = null;
      render();
      await crearSalaAhora();
      return;
    }
    if (para === 'acceso') {
      const destino = app.vistaPendiente;
      if (!destino) return;
      validarVisita(destino, clave);
      // No cambiar el hash de la visita autorizada, aunque tenga consulta.
      if (rutaActual().vista === destino) render();
      else ir(destino);
      return;
    }
    if (para === 'cerrar-salas') {
      await cerrarSalasConfig(solicitud.codigo, clave);
      return;
    }
    if (para === 'portada') {
      app.modal = null;
      render();
      abrirSelectorDeImagen(clave);
      return;
    }

    app.claveTemas = clave;
    await abrirTemas();
    return;
  }

  /* --- cambiar la clave maestra --- */
  if (tipo === 'cambiar-clave') {
    const anterior = String(datos.get('anterior') ?? '').trim();
    const nueva = String(datos.get('nueva') ?? '').trim();
    const repetir = String(datos.get('repetir') ?? '').trim();

    if (nueva !== repetir) {
      app.adminError = 'Las dos claves nuevas no coinciden.';
      render();
      return;
    }
    if (nueva.length < 4) {
      app.adminError = 'La clave nueva debe tener al menos 4 caracteres.';
      render();
      return;
    }

    const hash = location.hash;
    const modal = app.modal;
    const { error } = await admin.cambiarClave(anterior, nueva);
    if (!error) app.claveConfigurada = true;
    if (app.modal !== modal || location.hash !== hash) {
      if (!error) render();
      return;
    }
    if (error) {
      app.adminError = traducirError(error);
      render();
      return;
    }
    if (rutaActual().vista === 'config') {
      app.adminClave = nueva;
      app.visitaConfig ??= {};
    }
    app.modal = null;
    app.adminError = null;
    ponerAviso('ok', 'Clave maestra actualizada.');
    return;
  }

  /* --- crear un tema --- */
  if (tipo === 'crear-tema') {
    const nombre = String(datos.get('nombre') ?? '').trim();
    if (!nombre) { app.adminError = 'Escribe un nombre para el tema.'; render(); return; }

    const sigue = vigenciaModalTemas();
    const r = await admin.crearTema(app.claveTemas, nombre, app.juegoElegido);
    if (!sigue()) return;
    if (r.error) { app.adminError = traducirError(r.error); render(); return; }
    app.adminError = null;
    await abrirTemas();
    return;
  }

  /* --- guardar un versículo (nuevo o editado) --- */
  /* No pasa por `validarPregunta`: esa exige cuatro respuestas y una correcta,
   * y un versículo no tiene ni una cosa ni la otra. Sus huecos van dentro del
   * texto, con llaves. */
  if (tipo === 'versiculo') {
    const referencia = String(datos.get('referencia') ?? '').trim();
    const texto = String(datos.get('texto') ?? '');
    const marcado = String(datos.get('marcado') ?? '');
    const ocultas = app.editor?.ocultas ?? [];

    const problema = validarVersiculo({ referencia, texto, ocultas });
    if (problema) { app.adminError = problema; render(); return; }

    const sigue = vigenciaModalTemas();
    const r = await admin.guardarVersiculo(app.claveTemas, {
      topicId: form.dataset.tema,
      id: form.dataset.versiculo || null,
      textoMarcado: marcado,
      referencia: referencia || null
    });
    if (!sigue()) return;
    if (r.error) { app.adminError = traducirError(r.error); render(); return; }

    /* Se relee de la base en vez de darlo por hecho: si el servidor recalculó
     * los huecos, la lista tiene que mostrar los suyos. */
    app.adminError = null;
    app.editarVersiculo = null;
    app.editor = null;
    app.modoOcultar = false;
    await abrirVersiculos(form.dataset.tema);
    return;
  }

  /* --- guardar una pregunta (nueva o editada) --- */
  if (tipo === 'pregunta') {
    const enunciado = String(datos.get('enunciado') ?? '');
    const opciones = [0, 1, 2, 3].map(i => String(datos.get(`opcion${i}`) ?? ''));
    const correcta = datos.get('correcta');
    const referencia = String(datos.get('referencia') ?? '').trim() || null;
    const indiceCorrecto = correcta === null ? -1 : Number(correcta);

    // Misma validación que usa la base, pero al instante y sin petición.
    const problema = validarPregunta({ enunciado, opciones, indiceCorrecto });
    if (problema) { app.adminError = problema; render(); return; }

    const sigue = vigenciaModalTemas();
    const r = await admin.guardarPregunta(app.claveTemas, {
      topicId: form.dataset.tema,
      id: form.dataset.pregunta || null,
      enunciado: enunciado.trim(),
      opciones: opciones.map(o => o.trim()),
      indiceCorrecto,
      referencia
    });
    if (!sigue()) return;
    if (r.error) { app.adminError = traducirError(r.error); render(); return; }

    app.adminError = null;
    app.editarPregunta = null;
    await abrirPreguntas(form.dataset.tema);
    return;
  }
});

/* --- elegir tema o cantidad de preguntas --- */
/* ------------------------------------------------------------------ */
/* Editor de versículos: lo que se escribe y lo que se guarda         */
/* ------------------------------------------------------------------ */

/*
 * Refresca la parte del editor que cambió, sin rehacer el modal.
 *
 * Por qué no `render()`: `render()` reescribe el `innerHTML` de toda la app y
 * con ello destruye los nodos del modal. El contenedor vuelve a nacer desde
 * arriba, el navegador pierde el desplazamiento y la pantalla salta al
 * principio. Al presentador le pasaba cada vez que tocaba una palabra, deshacía
 * o abría la ayuda: estaba leyendo el texto, saltaba al encabezado y tenía que
 * bajar otra vez.
 *
 * Aquí se cambia solo lo que de verdad cambió: las palabras del texto, la
 * cuenta, el botón de deshacer. El resto del modal —incluido el <textarea> con
 * su foco y su cursor— no se toca.
 */
function refrescarEditor() {
  const palabras = app.editor?.palabras ?? [];
  const ocultas = app.editor?.ocultas ?? [];

  const vista = document.querySelector('.texto-versiculo');
  if (vista) vista.innerHTML = palabrasMarcadas(palabras, ocultas, app.modoOcultar);

  const cuenta = document.getElementById('edv-cuenta');
  if (cuenta) cuenta.innerHTML = contadorHuecos(ocultas.length, TOPE_HUECOS);

  const cajaDeshacer = document.getElementById('edv-deshacer');
  if (cajaDeshacer) {
    const pasos = pasosDeDeshacer(app.editor) ?? 0;
    cajaDeshacer.style.display = pasos > 0 ? 'block' : 'none';
    const boton = cajaDeshacer.querySelector('button');
    const chico = boton?.querySelector('.chico');
    if (chico) chico.textContent = `(${pasos})`;
  }

  /* El botón «Ocultar palabra» tiene que ENSEÑAR si está armado. Sin esto
   * cambiaba `aria-pressed` y nada más: se veía igual encendido que apagado y
   * el presentador no sabía si sus toques iban a tapar palabras. Se toca la
   * clase y la etiqueta, no se redibuja el modal. */
  const botonModo = document.querySelector('[data-accion="alternar-modo-ocultar"]');
  if (botonModo) {
    botonModo.classList.toggle('modo-ocultar-activo', app.modoOcultar);
    botonModo.setAttribute('aria-pressed', String(app.modoOcultar));
    botonModo.textContent = app.modoOcultar ? '✓ Ocultar palabra' : '👁 Ocultar palabra';
  }

  /* El campo oculto que se envía al guardar tiene que llevar el marcado
   * actual, o se guardaría el texto de antes de estos toques. */
  const marcado = document.querySelector('[data-form="versiculo"] input[name="marcado"]');
  if (marcado) marcado.value = paraGuardar(app.editor, '').textoMarcado;
}

/*
 * Mientras se escribe, el estado y la vista previa se actualizan los dos: lo
 * que el presentador escribe es lo mismo que después va a tocar para tapar
 * palabras, y si la vista previa se queda atrás estaría tocando un texto que no
 * es el suyo.
 *
 * El <textarea> NO se redibuja a propósito: reemplazarlo en cada tecla le
 * quita el foco y manda el cursor al principio, con lo que no se puede
 * escribir una palabra entera.
 */
document.addEventListener('input', ev => {
  if (ev.target.dataset?.accion !== 'texto-versiculo') return;
  if (!app.editor) return;
  app.editor = conTexto(app.editor, ev.target.value);
  refrescarEditor();
});

/* Al salir del cuadro no hace falta redibujar nada: la vista previa ya siguió
 * cada tecla. Se deja el estado al día por si el cambio llegó sin `input`
 * (autocompletar, deshacer del navegador, pegar con el menú del sistema). */
document.addEventListener('change', ev => {
  if (ev.target.dataset?.accion === 'texto-versiculo') {
    app.editor = conTexto(app.editor, ev.target.value);
    refrescarEditor();
    return;
  }

  if (ev.target.id === 'sel-tema') {
    app.temaElegido = ev.target.value || null;
    render();
    return;
  }
  if (ev.target.id === 'cant') {
    app.cantidadPreguntas = Number(ev.target.value) || 10;
    render();
  }
  if (ev.target.id === 'seg') {
    // Se acota aquí también: el servidor rechaza fuera de 5–30, y no tiene
    // sentido dejar elegir en pantalla algo que la base va a negar.
    app.segundosRonda = Math.min(30, Math.max(5, Number(ev.target.value) || 15));
    render();
  }
});
