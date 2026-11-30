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
| 13 | **Modales: espaciado único y botones con text-fitting 1+1** | `iahbuy30` | **NO** | ver abajo |
| 14 | **«Pausar» debajo a la izquierda del versículo (horizontal)** | `01lotrmf` | **NO** | ver abajo |
| 15 | **Sala de espera en dos columnas (horizontal)** | `7cg72uhv` | **NO** | ver abajo |
| 16 | **QR del TV: 8 px de aire arriba y cuadrado** | `ynmsl2or` | **PARCIAL** | ver abajo |
| 17 | Formulario de entrada en 2 columnas (horizontal) | `02-entrar` | **SÍ** | `styles.css:2772-2781` |

## Los cuatro huecos, con lo que falta exactamente

### 13 — Modales: espaciado único y text-fitting 1+1 en los botones

El comentario `iahbuy30` pide: un solo espaciado para todas las cajas
(`--esp-caja` alrededor, `--esp` dentro) y text-fitting de 1+1 en los botones.
Su resolución dice «Sin verificar en pantalla». En la app **no existe**:

- Los tokens `--esp-caja` / `--esp` (0 apariciones en `styles.css`).
- La regla `.modal .boton { flex: 0 1 auto; min-width: 0; max-width: 100%;
  white-space: normal; overflow-wrap: break-word; padding: .6rem .9rem }`.
- `.modal .pregunta-fila { padding: .7em .4em }` (aprovechar el ancho).
- En `ROLES` de `src/lib/ajuste.js` no hay ningún rol para los botones
  genéricos del modal: solo `.modal-caja h2/h3` y tres `data-accion`
  concretos. Los 32 botones del artboard quedan sin ajustar.

### 14 — «Pausar» debajo a la izquierda del versículo

El comentario `01lotrmf` lo pide para la ronda acostada del presentador. En la
app el botón vive en `.zona-controles` (`src/app.js:1379`) y la clase
`pausa-abajo` **no existe** en `styles.css`. Además `.panel-host
.zona-enunciado` no usa `justify-content: flex-start` en horizontal.

### 15 — Sala de espera en dos columnas (horizontal)

El comentario `7cg72uhv` pide: en horizontal, todo a la izquierda y **solo el
orbe** a la derecha, con una línea fina de separación. En la app la pantalla
espera es una sola columna (`src/app.js:1857`,
`<main class="crecer columna centro">`). No hay dos columnas ni borde
izquierdo.

### 16 — QR del televisor: cuadrado y con aire arriba

El comentario `ynmsl2or` lo pide: 161×161, centrado, 8 px de aire arriba y
abajo, sin scroll. Hoy la app usa `.qr-caja.qr-tv`, que hereda
`max-width: 190px` de la regla general (`styles.css:803-812`) y **no** tiene
`aspect-ratio`; `.qr-tv-grande` (2572) sí lo tiene pero es otra clase que la
pantalla de espera no usa. Falta el aire de 8 px y el cuadrado garantizado.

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
