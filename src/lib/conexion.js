/* =====================================================================
   Desafío Bíblico — sin conexión
   ---------------------------------------------------------------------
   QUE SE PUEDE JUGAR CUANDO NO HAY RED.

   DECISION DE NOMBRES: «"Sin modo local" se renombra a "Sin conexión", los usuarios ni
   siquiera entenderian que significa el primer termino. Y se deberian mostrar
   en la pantalla todo lo que se tenga guardado en cache en ese modo "sin
   conexion"».

   EL DEFECTO QUE ESTO ARREGLA. El menu decia «Modo local» / «Sin modo local»
   mirando `esLocalDisponible()`, que NO mide la conexion: mide si el navegador
   soporta `BroadcastChannel`. Son dos cosas distintas, y el resultado era un
   aviso que hablaba de otra cosa.

   Aqui se separan las dos preguntas:
     - ¿hay red ahora?           -> `estadoConexion`
     - ¿que se puede jugar igual? -> `resumenSinConexion`
   ===================================================================== */

/**
 * ¿Hay red ahora?
 *
 * `navigator.onLine` es lo unico que el navegador sabe de verdad, y solo dice
 * si hay una interfaz de red levantada: no garantiza que el servidor
 * responda. Por eso se trata como una pista, no como una promesa: quien llama
 * decide que hacer con ella.
 *
 * @returns {'con'|'sin'} estado probable
 */
export function estadoConexion(nav) {
  const n = nav || (typeof navigator !== 'undefined' ? navigator : null);
  if (!n) return 'con';           // sin navegador no se inventa un problema
  if (typeof n.onLine !== 'boolean') return 'con';
  return n.onLine ? 'con' : 'sin';
}

/**
 * Qué se puede jugar sin conexión, contado a partir de lo que hay guardado.
 *
 * No inventa cifras: recibe el banco y los juegos y cuenta. Si mañana el banco
 * crece, el texto crece solo.
 *
 * @param {object} opts  `{ banco, juegos }`
 * @returns {{juegos:number, preguntas:number, hayAlgo:boolean}}
 */
export function resumenSinConexion({ banco = [], juegos = [], sinRed = [] } = {}) {
  const preguntas = Array.isArray(banco) ? banco.length : 0;
  /* Solo cuentan los juegos que de verdad se pueden jugar SIN RED.
   *
   * No basta con que el juego este «listo»: `crearHostLocal` solo sabe servir
   * preguntas. «Completar el versiculo» vive en Supabase, asi que sin conexion
   * no tiene nada que dar. Prometerlo seria mandar al presentador a una
   * pantalla vacia, y descubrirlo con la gente esperando.
   *
   * `sinRed` es la lista de slugs que el modo local puede servir de verdad; la
   * decide quien conoce el modo local, no este modulo. */
  const puedeSinRed = new Set(Array.isArray(sinRed) ? sinRed : []);
  const jugables = (Array.isArray(juegos) ? juegos : [])
    .filter(j => j && j.listo && puedeSinRed.has(j.slug)).length;
  return { juegos: jugables, preguntas, hayAlgo: jugables > 0 && preguntas > 0 };
}

/**
 * El texto que se muestra, ya en palabras de persona.
 *
 * Devuelve null cuando no hay nada que decir: si se puede jugar sin
 * conexion, no hace falta anunciarlo, y si no hay nada guardado tampoco se
 * promete lo que no hay.
 */
export function avisoSinConexion(resumen) {
  if (!resumen || !resumen.hayAlgo) return null;
  const j = resumen.juegos;
  const p = resumen.preguntas;
  return `Sin conexión. Puedes jugar con lo que hay guardado: `
    + `${j} ${j === 1 ? 'juego' : 'juegos'} y ${p} ${p === 1 ? 'pregunta' : 'preguntas'}.`;
}

/* Mensajes de error y de conexion: lo que el usuario lee cuando algo falla.
 *
 * Aqui viven tres cosas que antes estaban separadas: el estado de la red, el
 * resumen de lo guardado, y la tabla que traduce los codigos del motor a
 * frases que se entiendan.
 *
 * LA TABLA ESTA EN UN MODULO Y NO EN `app.js` A PROPOSITO. `app.js` no lo
 * importa ninguna suite —la prueba de sintaxis lo revisa, pero no lo ejecuta—
 * asi que una funcion que vive ahi no tiene pruebas. Y esta tabla ya fallo:
 * el codigo `red` caia al final y se pintaba tal cual, «red», sin decir nada.
 */

export function traducirError(codigo) {
  const texto = String(codigo ?? '');
  // Error de despliegue, no del usuario: PostgREST responde en inglés cuando
  // la función todavía no está publicada en el proyecto. Un televisor no
  // debe mostrar «Could not find the function…», pero tampoco se puede
  // fingir que la sala no existe: se dice lo que pasa y se deja de intentar.
  if (/Could not find the function/i.test(texto)) {
    return 'El servidor todavía no tiene esta función. Avisa a quien organiza el concurso.';
  }

  const frases = {
    /* SIN CONEXION, en la sala de espera.
     *
     * El artboard `design/completo/03-sala-espera.html` lo pide asi: «No hay
     * conexion. Tu lugar sigue guardado.»
     *
     * Antes caia en el final de la tabla y se pintaba el codigo crudo, «red»,
     * que no le dice nada a nadie. Y el aviso del presentador de mas arriba
     * decia «Tu sala sigue abierta», que es otra cosa: aqui lo que se
     * conserva es el LUGAR del jugador. */
    red: 'No hay conexión. Tu lugar sigue guardado.',
    clave_incorrecta: 'La clave no es correcta.',
    clave_bloqueada: 'Demasiados intentos. Espera 10 minutos.',
    clave_no_configurada: 'Todavía no hay clave maestra configurada.',
    clave_muy_corta: 'La clave nueva debe tener al menos 4 caracteres.',
    clave_muy_larga: 'La clave nueva es demasiado larga (máximo 64).',
    tema_requerido: 'Elige un tema antes de crear la sala.',
    tema_inexistente: 'Ese tema ya no existe.',
    tema_ocupado: 'Ya hay un tema con ese nombre.',
    tema_sin_preguntas: 'Ese tema no tiene preguntas todavía.',
    nombre_vacio: 'Escribe un nombre para el tema.',
    nombre_muy_largo: 'El nombre del tema es demasiado largo (máximo 60).',
    partida_en_curso: 'No se puede borrar mientras hay una partida en curso.',
    pregunta_inexistente: 'Esa pregunta ya no existe.',
    enunciado_vacio: 'Escribe el enunciado de la pregunta.',
    enunciado_muy_largo: 'El enunciado es demasiado largo (máximo 1000).',
    se_requieren_4_opciones: 'Se necesitan exactamente 4 respuestas.',
    opcion_vacia: 'Todas las respuestas deben tener texto.',
    opcion_muy_larga: 'Una respuesta es demasiado larga (máximo 300).',
    opciones_repetidas: 'Hay dos respuestas iguales.',
    respuesta_correcta_invalida: 'Marca cuál respuesta es la correcta.',
    opciones_invalidas: 'Las respuestas no tienen el formato esperado.',
    nombre_ocupado: 'Ese nombre ya está tomado.',
    ya_respondio: 'Ya respondiste esta pregunta.',
    en_pausa: 'El juego está en pausa.',
    tiempo_agotado: 'Se acabó el tiempo.',
    ronda_cerrada: 'La ronda ya está cerrada.',
    ronda_sin_revelar: 'Revela la respuesta anterior antes de avanzar.',
    cuenta_no_iniciada: 'El presentador todavía no inició la cuenta.',
    banco_agotado: 'No quedan preguntas en este tema.',
    nada_que_revelar: 'No hay nada que revelar.',
    nada_que_iniciar: 'No hay ninguna pregunta preparada.',
    partida_terminada: 'La partida ya terminó.',
    sala_cerrada: 'El presentador cerró la sala. Vuelve a entrar cuando abra otra.',
    // Entrar a una partida que ya arrancó no se permite: el que llega tarde
    // quedaría mirando una pantalla que no puede jugar.
    partida_ya_iniciada: 'La partida ya comenzó. Espera a que abran otra sala.',
    ronda_abierta: 'Ya hay una pregunta abierta.',
    expulsado: 'No formas parte de esta partida.',
    en_espera: 'Estás en la sala de espera.',
    no_autorizado: 'Tu sesión ya no es válida. Vuelve a entrar.',
    sala_inexistente: 'Esa sala no existe.'
  };
  /* Un codigo VACIO devolvia cadena vacia: en pantalla salia un hueco, sin
     texto y sin aviso. `??` solo cubre null y undefined, no ''. */
  if (!texto) return 'Algo salió mal.';
  return frases[codigo] ?? texto;
}
