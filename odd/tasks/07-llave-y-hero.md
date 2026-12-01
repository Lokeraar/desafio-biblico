# 07 — Llave al crear la sala, Hero con «Nombre del juego», y lo que falta confirmar

Origen: Christian, 2026-11-30. «te pedí que se solicitara la contraseña maestra
cuando se le da al botón de crear sala, no en el botón de "Soy presentador" la
solicitud de contraseña en soy presentador elimínala porque allí no va, y en
esa misma pantalla en el Hero en la parte superior derecha debe estar ubicado
también "Nombre del juego" seguido del nombre del juego. y en ambas filas de
ambas pantallas debe tener allí en ese apartado text-fitting de 1+1».

## T12 — La llave se pide al CREAR LA SALA, no al entrar al panel

### Lo que estaba mal

Mi cambio anterior (`4789b82`) quitó el botón alternativo «Entrar como
presentador» del menú, pero **dejó el guardián general**: `acceso.js` tenía
`VISTAS_CON_CLAVE = ['host', 'config']`, así que al pulsar «Soy presentador»
se seguía abriendo el modal de la clave. Lo quitado era una puerta, no la
puerta.

### Lo que se hizo

- `src/lib/acceso.js`: `VISTAS_CON_CLAVE = ['config']`. El panel del
  presentador se abre sin llave; **configuraciones sigue detrás de la
  llave** (allí se cambia la llave, se administran temas y se gestiona la
  marca).
- El pedido de la llave al crear la sala ya existía y se mantiene:
  `case 'crear-sala'` → `decidirCrearSala()` → `AL_CREAR.PEDIR_CLAVE` →
  modal `{ tipo: 'clave', para: 'crear-sala' }`. Con la clave mal, la sala no
  se crea.
- **Dato que lo hace posible**: `topic_list` (la lista de temas) NO pide
  clave, así que el panel puede abrirse y mostrar los temas antes de que se
  pida la llave. Sin eso, abrir el panel sin llave dejaría el formulario
  vacío.
- Pruebas: `src/lib/acceso.test.mjs` actualizada al diseño nuevo (45
  comprobaciones) y `src/lib/presentador-hero.test.mjs` nueva (24).

### Verificación

- [x] `bash scripts/probar.sh --js`: 1263 correctas, 0 fallas
- [x] Defectos inyectados comprobados: el panel vuelve a pedir llave → 5
      fallas; el select pierde su rol → 3; el bloque no baja de fila → 1; una
      pantalla pierde el Hero → 1

## T13 — El Hero: «Nombre del juego» + el nombre como select

### Lo que faltaba

El bloque ya existía (commit `107869d`), pero **el rol del select era código
muerto**: `esCajaDeTexto()` descarta los elementos cuyos hijos no están en
la lista de elementos en línea, y `OPTION` no estaba en ella. El ajustador
tiraba el `<select>` y su texto nunca se ajustaba.

Además, la regla de vertical que hace bajar el rótulo del jugador a su
propia fila solo miraba `.rotulo-juego`: el bloque del select se quedaba en
la fila con «← Menú» y «En línea», que no caben (faltan ~120 px).

### Lo que se hizo

- `src/lib/ajuste.js`: `OPTION` entra en la lista de elementos en línea, con
  su porqué. Un select no puede partir su texto, así que medirlo y encogerlo
  es la única forma de que quepa en un renglón.
- `styles.css`: la regla de vertical cubre también `.select-juego-host` (el
  bloque baja entero a su propia fila, con todo el ancho), y el select
  lleva `max-width: 100%` para no empujar la cabecera.
- Las dos filas (rótulo y select) tienen rol de 1 renglón + 1 de gracia, y
  las dos pantallas del presentador (crear sala y juego en curso) usan el
  mismo bloque.

### Verificación

- [x] `src/lib/presentador-hero.test.mjs`: 24 comprobaciones, con los cinco
      defectos inyectados comprobados

## T14 — Lo que la app real mostró y las pruebas no veían

Las 24 comprobaciones estaban en verde y el Hero **se veía mal**. Se midió en
Brave, contra la app servida en local, a 390x844 y a 844x390:

| Medido | Antes | Después |
|---|---|---|
| Bloque alineado con su rótulo | no (el select llegaba a 358, el rótulo a 374, y el texto iba pegado al borde izquierdo) | sí (374 = 374) |
| Flecha del desplegable | ninguna | ▼ dibujada por el envoltorio |
| Línea que lo separa del fondo | ninguna | 0.76 px |
| Hueco hasta el título | 6 px | 10 px de pie, 13 px acostado |
| Texto del select desbordado | no | no |
| Se solapa con «Volver» o el título | no | no |

Las tres causas, todas del CSS y ninguna visible en una prueba estática:

1. La regla global de los `select` los estira al 100%. El nombre del juego
   llenaba los 358 px de la cabecera con su texto pegado a la izquierda,
   mientras su rótulo estaba a la derecha: parecían dos cosas distintas. Se
   arregla con `width: auto`.
2. `background: transparent` mataba el fondo que dibuja la flecha, y
   `border: none` quitaba la caja. El select quedó como texto muerto: nada
   decía que se podía tocar, al lado de los otros selects que sí llevan ▼.
   Se arregla dibujando la flecha en un envoltorio `.fila-host-select`.
3. El bloque quedaba a 6 px del título «Panel del presentador». Se arregla
   con medio rem de margen bajo la cabecera.

Un detalle de método: la comprobación de alineación compara el **envoltorio**
con el rótulo, no el `select`. El `select` termina 16 px antes porque ahí va
la flecha, y compararlo daba un falso «desalineado».

### Por qué no hay captura

`Page.captureScreenshot` necesita la superficie compuesta, y Android deja de
producir fotogramas para una app en segundo plano: la llamada se cuelga. Con
`fromSurface: false` (captura desde el renderizador) también se cuelga. La
medición desde el DOM no tiene ese problema y dice lo mismo con números, así
que la verificación de este bloque es **medida, no mirada** — y no obliga a
quitarle el teléfono a Christian mientras lo usa.

## Lo que NO está confirmado de producción

Todo esto está en el repo y publicado, pero **sin verificación visual**: el
puente de CDP estaba caído y no se abrió el navegador.

| Qué | Estado | Cómo se verifica |
|-----|--------|------------------|
| Modales: espaciado único y text-fitting 1+1 | En el repo, 23 pruebas | Abrir los nueve modales y comparar con el artboard |
| «Pausar» bajo el versículo en acostado | En el repo, 14 pruebas | Girar el teléfono en el panel del presentador |
| Sala de espera en dos columnas | En el repo, 14 pruebas | Girar el teléfono en la sala de espera |
| QR del televisor cuadrado | En el repo, 7 pruebas | Mirar la pantalla del televisor |
| Hero «Nombre del juego» + select | En el repo, 28 pruebas y medido en Brave (T14) | Falta la captura: se mide, no se mira |
| Llave solo al crear la sala | En el repo, 45 + 24 pruebas | Entrar al panel sin llave y crear una sala |
| Los 8 artboards de `design/completo` marcados `implemented` | En el repo | El estado del Canvas no dice nada de la app real |
| `design/pantallas-actuales` (3 artboards) | `sent` / `in progress` | **NUNCA se implementaron**: son la segunda tanda |

### El punto que más se parece a lo que pasó hoy

Marcar un artboard como `implemented` en el Canvas **no significa** que esté
en la app. Lo que pasó con la llave fue exactamente eso: el Canvas se
actualizó, el handoff se cerró, y el guardián de `acceso.js` siguió
pidiendo la llave. **El Canvas es el plano; la app es la casa.** Hay que
comparar el código de la app contra el artboard, no contra el estado del
handoff.

## Pendientes generales (fuera de este bloque)

- Verificación visual en el dispositivo de todo lo de arriba.
- Probar una partida completa con dos teléfonos.
- Una sola pestaña de presentador a la vez (`hostId`, falta probar).
- README, al cerrar el proyecto.
- Rotar el token de Supabase (lo hace Christian).
