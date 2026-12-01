# 06 — Canvas `completo` contra la app: lo que falta de verdad

Origen: Christian, 2026-11-30. «lo que quiero es que los elaborados en el
Canvas pase a producción para que al entrar en la página web ya aparezca del
modo que aparece en el Canvas sin distinción sino con todo implementado».

Método: cada comentario de `design/completo/comments.json` es una petición de
cambio verificable. Se contrastó una por una contra el código real
(`src/app.js`, `src/lib/`, `styles.css`) el 2026-11-30. Los comentarios
resueltos **no** implican que estén en la app: resolver el comentario cambia
el artboard; llevar el cambio a la app es otro paso (así lo explica Christian
en el prompt #162 de la sesión `01a1f6df`).

## Tabla de estado

| # | Petición del Canvas | Comentario | ¿En la app? | Evidencia |
|---|---|---|---|---|
| 1 | Lápiz de portada: clave antes del explorador | `y365tan3` | **SÍ** | `src/app.js:759` + `case 'cambiar-portada'` |
| 2 | Cerrar salas abiertas (una y todas) | `kj4m8xoq` | **SÍ** | `src/lib/admin-ui.js:692` `tarjetaSalas` + `src/app.js:1490-1543` |
| 3 | Crear sala pide la clave maestra | `fuks237g` | **SÍ** | `src/lib/crear-sala.js` + `case 'crear-sala'` |
| 4 | Botón de pulsar circular 388 px | `27olm4lp` | **SÍ** | `styles.css:2217` (`min(100cqw,100cqh)`) |
| 5 | Filas de clasificación 66 → 31 px | `k8hgoli4` | **SÍ** | `styles.css:1020-1026` |
| 6 | Medallas: corona al 1.º | `xpyqu5um` | **SÍ** | `src/lib/util.js:109` |
| 7 | Confeti detrás de las filas | `3xtgb5s0` | **SÍ** | `styles.css:1167` (`z-index: 0`) |
| 8 | «Toque la pantalla…» sin botón | `tdgs2nju` | **SÍ** | `src/lib/render.js` `toque-revelar` |
| 9 | Participantes del TV en tarjetas | `xz5rd625` | **SÍ** | `styles.css` `.tela.tv .lista-jugadores .jug` |
| 10 | Seis orbes del mismo modelo | `l2pfqonk` | **SÍ** | `src/app.js` `arrancarOrbesFila()` |
| 11 | Nombre del juego 1+1 en la cabecera | `9ba2yp1m` | **SÍ** | `src/lib/ajuste.js` ROLES |
| 12 | Select de juego en el Hero del panel | pedido del 2026-11-30 | **SÍ** | `src/app.js` `selectorJuegoHostHTML()` |
| 13 | **Modales: espaciado único y botones con text-fitting 1+1** | `iahbuy30` | **HECHO** | commit `?` — tokens `--esp-caja`/`--esp`, gaps en línea fuera de los modales, `min-width:0` + `flex-wrap`, rol `.modal button` en ROLES, suite `src/lib/modales.test.mjs` (23 pruebas, 4 defectos inyectados comprobados) |
| 14 | **«Pausar» debajo a la izquierda del versículo (horizontal)** | `01lotrmf` | **HECHO** | commit `74aa51c` — `esHorizontal()`, el botón cambia de columna en el marcado, `.pausa-abajo` en la hoja, suite `src/lib/presentador-pausa.test.mjs` (14 pruebas, 4 defectos inyectados comprobados) |
| 15 | **Sala de espera en dos columnas (horizontal)** | `7cg72uhv` | **HECHO** | commit `1766d78` — datos y orbe como bloques hermanos, CSS en dos columnas con línea fina, suite `src/lib/sala-espera-columnas.test.mjs` (14 pruebas, 3 defectos inyectados comprobados) |
| 16 | **QR del TV: 8 px de aire arriba y cuadrado** | `ynmsl2or` | **YA CUMPLÍA** | ver abajo |
| 17 | Formulario de entrada en 2 columnas (horizontal) | `02-entrar` | **SÍ** | `styles.css:2772-2781` |

## Los cuatro huecos, con lo que falta exactamente

### 13 — Modales: espaciado único y text-fitting 1+1 en los botones — HECHO

Lo que faltaba y se agregó:

- Los tokens `--esp-caja: 1.4rem` y `--esp: .5rem` en `:root`. Los valores NO
  son inventos: `--esp-caja` es el `padding: 1.4rem` que el modal ya tenía, y
  `--esp` es el `gap: .5rem` de las filas. Se declaran una vez.
- Los `gap` EN LÍNEA de las filas de los modales (16 en total) se quitaron del
  marcado. Un estilo en línea gana sobre cualquier clase: con ellos puestos,
  la regla CSS de espaciado habría sido código muerto. Los tres `gap` en línea
  que quedan están FUERA de los modales (selector de tema y lista de salas).
- `.modal .fila, .modal .fila-entre { gap: var(--esp); flex-wrap: wrap; }`:
  un solo espaciado y la fila ENVUELVE en vez de pisar al vecino.
- `.modal button, .modal .boton, … { flex: 0 1 auto; min-width: 0;
  max-width: 100%; white-space: normal; overflow-wrap: break-word; }`.
- `.modal .pregunta-fila { padding: .7em .4em; }`: la ficha usa el ancho de su
  caja (el vertical no se toca: es el que separa filas).
- Rol `.modal button, .modal .boton` en `ROLES` de `src/lib/ajuste.js`:
  text-fitting de 1 renglón + 1 de gracia para los 32 botones del artboard.
  Va DEBAJO de los tres roles específicos, que siguen mandando.
- Suite `src/lib/modales.test.mjs`: 23 comprobaciones. Se comprobó que FALLAN
  al inyectar cada defecto: quitar `min-width: 0`, quitar el rol de ajuste,
  devolver un `gap` en línea a una fila del modal, y quitar `flex-wrap`.

### 14 — «Pausar» debajo a la izquierda del versículo — HECHO

El botón cambia de COLUMNA, así que esto no se puede resolver con CSS: se
movió en el marcado.

- `esHorizontal()` en `src/app.js`: pregunta lo mismo que la regla de
  acostado del CSS (`min-aspect-ratio: 1/1`), para que el marcado y la hoja
  no se contradigan.
- En acostado, el botón va dentro de `.zona-enunciado` con la clase
  `pausa-abajo`; en vertical se queda junto a «Cerrar pulsaciones».
- Al girar el dispositivo se vuelve a pintar. `render()` no reescribe el DOM
  si el HTML no cambió, así que el confeti de la ceremonia no se reinicia.
- CSS: `.pausa-abajo { margin-top: auto; align-self: flex-start; width:
  auto; }` y `.zona-enunciado { justify-content: flex-start; }` en acostado.
- Suite `src/lib/presentador-pausa.test.mjs`: 14 comprobaciones. Se comprobó
  que FALLAN al inyectar cada defecto: sin `esHorizontal`, sin
  `margin-top: auto`, sin el repintado al girar y con el enunciado centrado.

### 15 — Sala de espera en dos columnas (horizontal) — HECHO

Aquí no se mueve nada de sitio: el texto y el orbe pasan a ser dos bloques
HERMANOS y lo que cambia es la dirección de la columna. Por eso es **solo
CSS**: girar no necesita repintar.

- `.sala-espera-datos` agrupa los textos; `.orbe-espera` queda al lado.
- En acostado: la pantalla es una fila, los datos ocupan lo que sobra
  alineados a la izquierda, y el orbe toma su propia columna (34 %) con una
  línea fina de división. En vertical se queda como estaba.
- **Ojo con el nombre:** la clase se llama `.sala-espera-datos` y NO
  `.espera-datos`, porque esa segunda ya existe y la usa la sala de espera
  del juego de selección simple (`src/lib/versiculo.js:468`). La primera
  versión de este cambio se colisionó con ella y se corrigió.
- Suite `src/lib/sala-espera-columnas.test.mjs`: 14 comprobaciones. Se
  comprobó que FALLAN al inyectar cada defecto: con el orbe dentro de los
  datos, con la pantalla en columna al acostarse y con la división como
  tarjeta en vez de línea fina. Para el primero hizo falta un conteo real
  de anidamiento de `<div>`: una expresión regular también se cumplía con el
  orbe dentro, y por eso no lo detectaba.

### 16 — QR del televisor: cuadrado y con aire arriba — YA CUMPLÍA

El comentario `ynmsl2or` lo pide: cuadrado, centrado en su columna, lo más
grande que quepa, con 8 px de aire arriba y sin scroll. La app **ya lo
cumplía** y el defecto que ese comentario describe (175 x 16, un rectángulo
de texto) estaba en el CANVAS, no en la app:

- El QR de la app es de verdad: `qrSala(s.code)` genera el SVG, no un texto.
- Es cuadrado por dos cosas independientes: el `viewBox` del SVG es N x N y
  el CSS lo deja en `width: 100%; height: auto`.
- Centrado: `.qr-caja` lleva `margin-inline: auto`.
- Crece con la pantalla: `.qr-tv` tiene `max-width: clamp(180px, 38vmin,
  340px)`.
- Aire alrededor: la pantalla de espera es una columna con `gap: 1.2rem`, así
  que el QR no está pegado a nada.

Lo que sí faltaba era que **nada de esto estaba protegido por una prueba**:
cualquiera que tocara el `viewBox` o el `height: auto` podría deformar el QR
sin que se enterara nadie. Se agregaron esas comprobaciones a
`src/lib/qr.test.mjs` (7 nuevas) y se comprobó que fallan al inyectar el
defecto: con el `viewBox` rectangular y con el SVG estirado.

## Orden de trabajo

1. **13 — Modales.** Es el bloque más grande y el único con dos reglas duras
   incumplidas (espaciado y text-fitting 1+1).
2. **14 — «Pausar» debajo.** Cambio pequeño y verificable.
3. **15 — Sala de espera en dos columnas.** Cambio de layout en horizontal.
4. **16 — QR del TV.** Cambio pequeño.

Cada uno: prueba primero si es comportamiento, `bash scripts/probar.sh --js`,
commit, push.

## Lo que NO entra aquí

- Los 100 títulos del ODD 03: no tienen descripción (ver advertencia de
  procedimiento en `03-defectos-revision.md`) y varios ya no existen.
- «Respuesta abierta», estados «parcial» y «éxito-vacío», historial de
  partidas: fuera de alcance por decisión de Christian.
