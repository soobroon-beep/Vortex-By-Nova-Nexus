# VORTEX by Nova Nexus · reglas para Claude

Lee este archivo antes de tocar nada. Si lo que él pide choca con una regla, dilo en una línea y espera su confirmación; si confirma, actualiza la regla aquí.

Terminal de trading (PWA). JavaScript puro, sin compilación. Es el proyecto más grande, ya cobra y tiene usuarios: aquí no se improvisa.

## Cómo trabajar (ahorro de límite)
- Responde siempre en español, corto y claro. No repitas estas reglas ni expliques cada paso.
- Lee solo lo que toca el cambio: usa el mapa de abajo y busca con grep antes de abrir archivos. Los archivos grandes se leen por tramos, nunca completos.
- No abras `vendor/`, imágenes, modelos, `node_modules/` ni JSON de datos.
- Haz solo lo que se pidió. No muevas, rediseñes ni «mejores» otra cosa; si ves una falla aparte, avísala en una línea.
- Arregla la causa, prueba lo que cambiaste y di con franqueza lo que no pudiste probar. No digas que algo funciona sin comprobarlo.
- Un cambio que se ve se revisa en celular y en PC.

## Reglas para todos los proyectos
- Nunca se pierden datos del usuario: nada de borrar, renombrar o migrar claves, colecciones o historial sin respaldo y sin que él lo apruebe.
- Este repositorio es PÚBLICO: ni llaves, ni correos, ni datos de personas en el código, en los registros o en los commits.
- La IA por defecto es gratis, sin cuentas ni ventanas; la IA propia del usuario solo se usa si él la configura, y si falla se regresa a la gratis.
- No inventar datos, resultados ni cifras. Lo simulado se marca como simulado.
- Rediseñar = identidad visual nueva y completa, sin tocar funciones. Si no pide rediseño, se respeta el aspecto actual.

## Publicación (irrompible)
- Todo lo nuevo va a la rama `dev` (dev.vortex-nexus.pages.dev). `main` es la oficial (vortex-nexus.pages.dev) y solo recibe lo que él ya aprobó.
- Excepción: los flujos programados de GitHub y el Motor corren desde `main`. Un cambio de servidor no actúa hasta estar ahí; dilo.
- Al cambiar un archivo que carga la app: sube `CACHE` en `sw.js`. Si es archivo nuevo, agrégalo también a `SHELL` y a `index.html`.
- Las tareas automáticas hacen commits en `main` a cada rato: `git pull --rebase` antes de subir. No tocar a mano `*-data.json`, `calendar.ics` ni `discord-state.json`.
- Pruebas: `node --test tests/*.test.js`. Deben pasar antes de subir.
- `changelog.js`: solo hitos grandes, con textos profesionales.
- Versiones (él, 29 dic 2026): la oficial es la 1.0.0 y casi no se toca; se vuelve a publicar solo cuando se juntan muchas mejoras (1.1.0, 1.2.0…; 1.0.1 solo para un arreglo urgente) y siempre con su aprobación. Todo lo demás se queda en dev como 1.1.0-dev.1, -dev.2… (`CCT_VERSION` en `changelog.js`, máximo 12 letras). Las 3.x anteriores son historial (`pre`).

## REGLA MAESTRA (texto de él, 29 dic 2026)
Manda sobre cualquier otra regla de este archivo y aplica a cualquier IA o persona que edite VORTEX. Su texto no se cambia, resume ni quita sin que él lo pida.

> **REGLA PERMANENTE DE DESARROLLO DE VORTEX**
>
> Toda modificación futura debe preservar la estabilidad, identidad visual, rendimiento y funcionamiento de la última versión estable aprobada.
>
> Antes de implementar cualquier nueva funcionalidad:
>
> 1. Identifica qué componentes podrían verse afectados.
> 2. Conserva un punto de restauración.
> 3. Trabaja en una rama independiente.
> 4. Implementa la modificación.
> 5. Ejecuta las pruebas automatizadas correspondientes.
> 6. Ejecuta las pruebas de regresión.
> 7. Comprueba la compatibilidad móvil, tablet y escritorio.
> 8. Verifica las animaciones y la fluidez.
> 9. Comprueba que no aumente injustificadamente el consumo de recursos.
> 10. Verifica los controles defensivos de seguridad.
> 11. Comprueba que las alertas y los trades sigan funcionando.
> 12. Actualiza la documentación y el historial de cambios.
> 13. Comprueba que no se hayan perdido funcionalidades.
> 14. Presenta evidencias de los resultados.
> 15. Solicita aprobación antes de publicar en producción.
>
> Si una nueva funcionalidad rompe una característica existente, corrige la regresión antes de considerar terminada la tarea.
>
> Nunca sacrifiques la estabilidad de VORTEX por incorporar una nueva característica rápidamente.
>
> La última versión estable aprobada debe permanecer siempre disponible y ser recuperable.

Cómo se cumple aquí: versión estable aprobada, hoy la 1.0.0 con el arreglo de abrir en el celular (commit `0b17762`, rama `restauracion/2026-12-30-v1.0.0`; sin él, `fe6f685` en `restauracion/2026-12-29-v1.0.0`; la anterior, 3.56.1, en `restauracion/2026-12-29-v3.56.1`). Punto de restauración (2): rama `restauracion/<fecha>-…`. Rama aparte (3): `funcion/<nombre>`. Regresión (6): `tests/e2e/correr.js completas`. Historial (12): `CHANGELOG.md`. Producción (15): `main`.

## Diseño
- Liquid glass oscuro, translúcido, plano y minimalista en TODO menú o ventana; sin reflejos fuertes. Iconos de `icons.js`, nunca emojis (excepción pedida por él: la herramienta de dibujo «Emoji» y los emojis de las listas, que son contenido del usuario).
- El tema Clásico no se cambia. Minimal = muy plano, nada parece botón. Espacial = fondo negro con estrellas, color solo en botones e iconos. Todos deben verse bien en modo claro.
- El formato depende del aparato, no del ancho: PC siempre escritorio, tablet siempre su diseño, celular siempre móvil. Las alturas de los paneles no cambian solas y se guardan por aparato.
- Icono oficial: la V blanca sin fondo. Nexus Pixel no cambia de aspecto.
- El gráfico no se reacomoda solo al cargar ni al mover la escala.

## Cuentas, planes y privacidad
- Todo se guarda por cuenta de Google y se sincroniza. Cada cuenta nueva empieza vacía: nada del creador (bots, monedas, exchange, avisos) aparece en otra cuenta.
- Sin sesión solo se ve lo gratis. Con sesión, exactamente su plan, igual en todos sus aparatos. Los límites y precios viven en `plans.js`: no cambiarlos sin que lo pida.
- Desarrollador, Vigía y Usuarios de VORTEX: solo con la cuenta del creador. «Desarrollador» se abre desde el menú de la cuenta, debajo de «Tu plan» (`devRow` en `app.js`; PC, tablet y celular); no regresa a la barra derecha. Prueba: `node tests/e2e/perfil-desarrollador.js [pc|tab|movil] [estilo] [claro]`.
- El código de los indicadores Nova Nexus es privado: nunca «Ver código», nunca sin cifrar en el repo.
- En la app y textos públicos no va el nombre, usuario de GitHub ni otro dato del creador.
- Avisos de la app y de Discord se encienden por separado. Cada quien recibe solo los suyos.
- No inventar funciones ni prometer ganancias.

## Trading
- Análisis y mensajes automáticos usan sus indicadores: nube de 100, perfil de volumen, Fibonacci, soportes/resistencias, oscilador y money flow. No usar EMA 20/50 ni RSI.
- Riesgo máximo 2 % por operación y apalancamiento máximo 5x, salvo que él diga otra cosa.
- Ninguna orden real sin que él la active y la confirme. Nunca se sube solo el riesgo.

## Bots (Nova Bot Lab)
- Nunca se pierde historial, operaciones ni aprendizaje. Ningún bot se apaga, archiva o borra solo: se recomienda y él decide.
- Todos con mejora automática: la versión que gana en datos que no vio pasa a principal. Solo se avisa «mejoró» si mejoró de verdad.
- Nova 15 minutos / 1 hora / 4 horas: copian las señales long/short del indicador principal Nova Nexus (no «Señales»), entran al cierre de la vela de la señal y salen escalonado (TP1 → stop a la entrada, TP2 → stop a TP1, TP3 → cierra). Cada uno aprende por su cuenta y por moneda: stop, take profit y cuáles dejar de operar (3 pérdidas seguidas + mal historial → observación, y puede volver).
- La simulación cobra comisiones, deslizamiento y funding, y no mira velas futuras.
- Nova Bot Lab es para PC y tablet; en celular no sale.

## Mapa
- `app.js` (≈940 KB: gráfico, seguimiento, ajustes; solo grep) · `index.html` · `style.css`, `glass.css` (base), `vx-*.css` (temas, tablet, movimiento)
- Precios en vivo de Mi seguimiento: `wl-live.js` (WebSocket por exchange; pinta solo el número de las filas visibles). Prueba: `node tests/e2e/precios-vivo.js [pc|movil]`.
- Sincronización: `sync-core.js` (mezcla pieza por pieza contra la última copia en común; sin DOM) y en `app.js` `syncTake`/`syncQueue`/`cloudPushOne`. La pestaña abierta es de cada aparato; lo de adentro (moneda, temporalidad, indicadores, dibujos) es de la cuenta. Nunca se escribe en la nube sin leerla y mezclar antes. Un campo nuevo del estado con partes propias se declara en `TOP`/`CFG`. Pruebas: `tests/reconcile.test.js` y `node tests/e2e/dos-dispositivos.js`.
- Al abrir: un ajuste que llega de otro aparato NUNCA recarga la app (`prefs-sync.js` avisa con `cct-prefs`; un módulo que guarde copia en memoria debe volver a leerla ahí). `sw.js` entrega limpia la portada guardada (`limpia`: Cloudflare redirige `/index.html` a `/` y el navegador no abre con una respuesta redirigida) y con red lenta saca todo de lo guardado. Prueba: `node tests/e2e/abrir-celular.js [movil|tab|pc]`.
- Lugar de las velas (árbol de objetos): `candleZ` por pestaña (`czFront`/`czBk`/`czPut` en `app.js`); solo guarda lo que el usuario movió y `lock` si las fijó. Una capa nueva sobre las velas va dentro de `overLayers` con su `on('m:…')`. Prueba: `node tests/e2e/velas-arbol.js [claro]`.
- Indicadores: `nova-nexus.js`, `indicators.js`, `catalog.js`, `free-ind*.js`, `oss/`. Pine: `pine*.js`
- Oscilador (`nova-osc`, solo cifrado; es el único): color de la banda = dirección, ancho = fuerza. Crece poco a poco, los tramos chicos quedan delgados y se cierra antes del giro. Los ajustes se guardan por posición: uno nuevo va siempre al final. El antiguo `nova-osc2` se convierte al cargar (`oneOsc` en `sync-core.js`); su código sigue en Firestore para quien tenga la app en caché.
- Fluidez con muchos indicadores (él la pidió con 20): con el gráfico quieto, `renderCore` guarda el dibujo en 3 capas (`LY` en `app.js`) y el precio en vivo y el cursor usan el cuadro ligero (`scheduleRender(true)`, `lyDraw`), que solo traza velas, etiqueta del precio y cruz (`f1`, `f2`, `f3`). Cualquier otro cambio llama a `scheduleRender()` sin argumento y se dibuja completo. Reglas: lo que cambie con cada precio va en `f1`–`f3`; nada de `filter`, `getComputedStyle`, `localStorage` ni recorrer todas las velas por cuadro; lo de cada script se guarda por resultado; en `pine-draw.js` solo se dibuja lo que cae en la vista. La leyenda desenfoca una vez por dibujo (`legBlur`), no por fila. A los scripts solo viaja lo que cambió (`pineFeed` ↔ `fed` en `pine.js`: las dos listas deben ir iguales). Prueba: `node tests/e2e/muchos-indicadores.js [pc|movil]`.
- Bots: `botlab-engine.js` (motor), `-paper` (simulación en vivo), `-optimizer` (walk-forward), `-coach`, `-guard`, `-risk`, `-universe`, `-ui`; `claudio-*.js`. Servidor: `scripts/motor.js`, `botlab-retrain.js`, `bots-nova.js`, `claudio-run.js`
- Órdenes reales, el stop: cada exchange lo pide distinto (`joined` = va dentro de la orden; `closeAt`/`protect` = aparte, en cuanto entra; MEXC usa el suyo, `mexc*`). Un campo que el exchange no conoce se ignora sin avisar: antes de tocar `order`, `setTpSl`, `send` o `kill`, corre `tests/exchange-orders.test.js` y `tests/reales/ordenes-mercado.js` (contratos reales, no envía nada; sin red: `MUESTRA=1`). Un cierre SIEMPRE lleva `reduceOnly`.
- Operar real: `exchange.js`, `trade*.js`, `vault.js`, `worker/exchange-proxy.mjs`. Nexus Lens: `lens.js`
- Cambio de moneda: todo camino que cambie `state.symbol` en el gráfico avisa con `symNotice` (`app.js`) a Operar, Libro y derivados. Prueba: `node tests/e2e/cambio-moneda.js [pc|tab|movil]`.
- Gravedad Cero (simulador de trading, gratis para todos): `sim-engine.js` (cuentas, órdenes, salidas, liquidación, costos y mezcla entre aparatos; sin DOM), `sim.js` (cápsula, boleta, panel de abajo, líneas del gráfico y avisos) y `sim.css`; `app.js` solo lo conecta (`CCTSim`). Nunca habla con un exchange. Se guarda en `cct_sim_v1` (viaja en `prefs-sync.js` y se MEZCLA con `merge`, nunca se pisa); cada movimiento de dinero lleva un id fijo para no contarse dos veces. Lo que pasó con la app cerrada se reconstruye con velas reales (`catchUp`). Si una vela toca stop y objetivo, cuenta el stop. En la repetición se opera en una sesión aparte (`RS`) y al retroceder se deshace lo que pasó después. «Operar» (`trade.js`) es solo para tu exchange real: sin exchange con permiso, su botón abre el simulador (`CCTTrade.live`). La demo que tenía (`cct_trade_v1`) se copia una vez como la cuenta «Demo anterior» (`fromDemo`); esa clave no se borra. Entre aparatos llega en vivo (`listen`/`live` en `prefs-sync.js`): `merge` debe dar siempre el mismo texto en los dos lados o se quedan escribiendo sin parar (hay prueba al azar); la cuenta activa es la última elegida (`ct`), un reinicio sube `gen` y manda; los avisos de «otro dispositivo» salen de `news` contra `LV.seen`. Prueba: `node tests/e2e/simulador-dos-aparatos.js`. Fluidez: el simulador dibuja en su propia capa (`#gzLayer`) y los paneles se animan con `morph` (se acomoda una vez y solo se mueve `transform`); no llames `render()` del gráfico en cada cuadro. Novedad con demostración: `sim-intro.js` (`cct_nov_gz`, una vez por cuenta). Pruebas: `tests/sim-engine.test.js`, `node tests/e2e/simulador.js [pc|tab|movil] [estilo] [claro]`, `node tests/e2e/simulador-fluidez.js` y `node tests/e2e/simulador-novedad.js [pc|tab|movil] [estilo] [claro]`.
- Tablet: las secciones van en una barra vertical a la derecha (`#tabDock` en `tab-dock.js`, ancho `--rail-w` en `vx-tablet.css`), acostada y parada; el gráfico usa todo el alto. No regresar el dock abajo: él rechazó la franja negra que dejaba. Nexus Pixel se asoma dentro del gráfico (`placePeek`).
- Panel derecho con movimiento (PC y tablet acostada): `sideGlide` en `app.js`; todo lo que abra, cierre o cambie de ancho ese panel pasa por ahí (`glide` en `layoutSplit`, `splitTo` en tablet), nunca directo con `side-off` o `tab-split`. Se acomoda y se dibuja una vez y luego solo se mueve `transform`: nunca dibujes ni acomodes cuadro por cuadro (él lo vio trabado así). Las velas conservan su grosor. En tablet el ancho se cambia con `sideScrub` (borde `#splitT`: un toque o dejarlo presionado lo selecciona, luego se arrastra; se guarda en `lay.side` de la tablet). Ni ese borde ni las escalas del gráfico (derecha y abajo) llevan marcas o pestañitas grises para arrastrar: él pidió quitarlas en PC, tablet y celular. Prueba: `node tests/e2e/panel-derecho.js [pc|tab|angosta] [estilo] [claro] [lento] [pesado] [lay=2v|4]`.
- Cápsula del celular y tablet (Fija o Flotante): todo lo que despliega (favoritas, temporalidades, menú) lo coloca `panelPlace` en `app.js` (variables `--pp-*`), siempre completo dentro del gráfico y uno a la vez; las favoritas van en renglones. Un menú nuevo de la cápsula pasa por ahí. Solo se anima `transform` y `opacity`. Prueba: `node tests/e2e/capsula.js [estilo] [claro]`.
- Repetición de mercado: `replay.js` (reloj, vela que se forma, cámara y barra) y `replay.css`; `app.js` solo la conecta (`RP`). Nunca debe verse nada calculado con velas del futuro. Prueba: `node tests/e2e/repeticion.js [pc|tab|movil] [estilo] [claro] [lento] [pesado]`.
- IA: `ai*.js`, `llm.js`, `own-ai.js`. Pixel: `pixel*.js`. Selector: `ai-pick.js` (mismos ids que `AI_PICK` en `worker/push-alerts.mjs`). Tope diario por persona: `worker/ai-use.mjs` (`LIMITS`; si cambia, cambia el texto de `plans.js`). Las llaves y el cupo de VORTEX son solo de VORTEX: las apps personales del creador usan otras cuentas y nunca este servidor para IA.
- `botlab-exam.js`: examen de 10 requisitos para dinero real y consejo por bot (listo / seguir / cambiar / eliminar). Un bot solo «Mejoró» cuando `botlab-guard.js` confirma que la versión nueva ganó a la anterior en las mismas velas. Toda simulación cobra comisión, deslizamiento y financiación.
- `botlab-kinds.js`: DCA y Grid (un solo simulador para backtest y en vivo; el estado viaja en `kst`/`kday`). Su pérdida abierta siempre cuenta.
- `botlab-lab.js` (prueba larga: Monte Carlo, mercados, meses), `botlab-data.js` (años de velas en IndexedDB), `botlab-worker.js` (cálculo aparte), `botlab-pro.js` (pantallas Laboratorio y Operar en BingX).
- Dinero real: `botlab-live.js` (reglas), `scripts/bots-live.js` (servidor), `worker/trader.mjs` (llaves, topes y órdenes). Irrompible: sombra → demo → real; toda entrada con stop; llaves sin retiro; solo la cuenta del creador; nunca tocar posiciones que no abrió el bot; el registro público no dice monedas, montos ni resultados. Antes de tocarlo: `node --test tests/trader-worker.test.js tests/botlab-live.test.js`.
- Atlas: `atlas-core.js` (plan, razones y marcador; lo usan app y servidor), `atlas.js` (dibujo y tarjeta), `atlas-radar.js` (Radar). Servidor: `scripts/atlas-run.js` (cada vela de 1h/4h → `pro/atlas_radar`, `atlas_log`, `atlas_sig` y avisos), `atlas-learn.js` (estudio mensual: cambia pesos solo si gana en 4 meses no vistos). El territorio (`territory` en `atlas-core.js`) se mide en velas cerradas, tiene memoria y no cambia entradas ni marcador. El gráfico, el Radar y los avisos de rango usan esa misma lectura (últimas 1000 velas). El contador, las puertas y «casi lista» salen de `setup`, que repite una por una las condiciones de `plan`: si cambias una, cambia la otra (hay prueba). Plan A+ (`master` en `atlas-core.js`): zonas de 4h por confluencia (fórmula privada `nova-plan`, solo cifrada) y confirmación en 1h; SL fijo, TP1 1.5R con SL a la entrada, TP2 3R. Medido 2022–2026: no cambiar una regla sin volver a medir. El Screener y el Radar lo enseñan; avisos, marcador y bots todavía no. Sus ajustes (`vx_*`) viajan en los `inputs` de Atlas. El marcador nunca se rellena hacia atrás. En 1h no se entra contra 4h.
- Screener: `screener.js` (panel; el de Nova Nexus es el de por defecto), `scr-maker.js` (crear screener y guardado en `data/screeners`), `scr-core.js` (motor de reglas e indicadores; lo usan app y servidor). Avisos con la app cerrada: `scripts/scr-mine.js` (Motor, cada hora) → `/bot-push` con `kind: 'scr'`. Crear es de Plus; la IA y las lecturas de Nova Nexus, de Infinity. Atlas sale como opción del Screener solo en la cuenta del creador; el Radar Atlas (ventana) se abre desde el indicador. Cuenta nueva: el Screener empieza con la bienvenida (usar Nova Nexus o crear el suyo). El panel se acomoda con `@container scr`: probar de 260 a 680 px.
- Señal de Nova Nexus en el Screener: `{cooldown: 0, minScore: 1, hl2Range: true}` (la del Pine del Screener) en `screener.js`, `scripts/discord-screener.js`, `worker/screener.mjs` y `scr-core.js`; el creador pidió dejarla así (23 dic 2026). No la cambies para calcar al indicador. Los bots Nova sí calcan al indicador.
- Nexus Pixel, grandes oportunidades: las de Nova Nexus las busca `worker/radar-server.mjs` (para todos los que lo encendieron). Las de Atlas (solo el creador) y las de los screeners de cada quien, `scripts/radar-mine.js`, que llaman `atlas-run.js` y `scr-mine.js`; se guardan en `data/radar_srv` y avisan solo a esa cuenta (`/bot-push` con `kind: 'radar'`). Mismos filtros y misma IA (`radar.js`); no bajes la exigencia para que salgan más.
- Atlas, tarjeta para operar: `STY` (Conservador/Equilibrado/Activo) y la segunda opinión (`opFacts`/`opRule`/`opFinal`) viven en `atlas-core.js`. La segunda opinión es un consejo: la IA puede subir la cautela que marcan calendario y Bitcoin, nunca bajarla, y no cambia la señal ni el marcador. «Preparar orden» usa `CCTTrade.plan`, que solo llena la boleta; nunca envía. «Agregar al gráfico» guarda en el dibujo `lv` (apalancamiento del plan, máx. 5). El estilo cambia el plan de la tarjeta, el Screener y el Radar; avisos y marcador no lo usan.
- Atlas, un solo cálculo: el encabezado de la tarjeta, la fila del Screener y la del Radar salen de `headline` (`atlas-core.js`); no escribas esos textos en otro lado (hay prueba). El plan de cada moneda se pide a `CCTAtlas.planLoad` o lo trae el servidor (`plans` en `scripts/atlas-run.js` → `D.plan` de `pro/atlas_radar`, los 3 estilos, cada cierre de 1h, con velas de Binance Spot; las monedas de otro exchange se calculan en la app con sus velas). Siempre con velas cerradas, también la diaria (`soloCerradas`): con la abierta, el plan cambia a media vela y deja de ser el que se midió. Cada zona se dibuja como un rectángulo delgado (máx. 26 px) con el color de su lado (long azul, short rojo por defecto; TP y ganancias siempre en verde, `GAN`) y el borde grueso en la entrada: llena si cumple; punteada y con «no activa» si no (él pidió color en lugar de gris). Entrar al tocar la zona sin esperar el cierre de 1h se midió en 6 alturas de la zona y pierde (0.67–0.94 en 2025–2026 contra 1.19).
- Atlas, estela doble y bandas de reversión (`vx_est`, `vx_rev`): `estela` y `reversion` en `atlas-core.js`, dibujo en `back` de `atlas.js` (detrás de las velas). Solo dibujo: no cambian señales, avisos ni marcador. El lado lo decide la temporalidad mayor (`EST`) con velas cerradas, así no se repinta; las dos líneas van siempre juntas y cruzan sin cortes (él rechazó las que cambiaban de lado por separado). Rangos y canales de Atlas van todos en un solo color claro (`FOG`), nunca en azul, rojo o amarillo: así no se confunden con la estela ni con las bandas. Un rango se dibuja como un canal (`rbox`: relleno tenue y dos líneas finas) y termina en la última vela. Todo se personaliza en Ajustes (colores, anchos, rellenos, distancias; `estO`/`revO` pasan los valores al cálculo); sin tocar nada sale lo aprobado. Medido en BTC 2018–2025: ir a favor de la estela rinde un poco más que ir en contra en 1h y 4h; tocar una banda NO es señal de giro (acierta menos de la mitad): no escribas lo contrario en la app.
- Ajustes de Atlas (`atlas-cfg.js`): ventana propia, sin velo; cada cambio se guarda al momento por `CCT_atlasHost.setInputs` (los `vx_*` no recalculan el Pine). Arriba los estilos (`PRE`: solo aspecto; «Medio» = de fábrica), luego la IA (`vx_ia`, `vx_iaf`) y al final los números plegados. Un ajuste nuevo va en `EXTRA` de `atlas.js` y sale solo en su sección. La sincronización REEMPLAZA los objetos de `state.pine`: nunca guardes uno en una variable mientras una ventana sigue abierta. Mientras carga el plan (`pend`) no se pinta el modo sin plan.
- IA de Atlas: la de Vortex da UNA lectura por moneda, temporalidad y día, sola al abrir ese gráfico (`vx_atlas_lect`, por dispositivo; la que falla no cuenta). Preguntar, actualizar y analizar noticias piden la llave propia («Tu IA» de Vortex, se detecta sola) con `ownOnly`: si falla, se dice y no contesta la gratis. Ningún texto debe dar a entender que la gratis es ilimitada.
- Atlas, SL y TP a la medida: ajustes `vx_sl*`/`vx_t*` → `lvOf`/`levels` en `atlas-core.js`; por defecto, los medidos. Nunca cambian cuándo hay señal, solo dónde se sale. Tarjeta, gráfico, Screener y Radar los usan (`ownTrend`, `ownRow`, `ownPlan` adaptan lo del servidor con `x`, `s0`, `mn`, `mx` y `rec`); avisos, marcador, bots y Nexus Pixel siguen con los de Atlas. Listas de Atlas: `vence` deja una señal 5 velas (A+ en velas de 1h, tendencia en las suyas) y `sortRows` pone la más nueva arriba. El Screener no se vacía al volver a abrirlo: `scan(true)` revisa por detrás. Prueba: `node tests/e2e/atlas-niveles.js [pc|movil]`.
- Los trabajos programados y el Motor corren solo desde `main`: un cambio de servidor en `dev` no hace nada hasta publicarse.
- Opacidad (`vx-opa.js`/`vx-opa.css`): SIEMPRE dentro de la paleta, debajo de los colores, nunca junto al color en la fila (él lo pidió así: limpio y ordenado) y siempre que se elija un color que se pinta en el gráfico. En la fila va solo el cuadrito (`CCTOpa.swatch`), que guarda la opacidad en un `input range` escondido con los `data-*` de su ventana; `colorpick.js` enseña la regla (`CCTOpa.html`) y escribe ahí (`put`). Una opacidad que vive en otro ajuste se une a su color con `opaDe` (`pine-settings.js`) o `conOp`/`enPaleta` (Atlas). Una suelta (transparencia de un script) es un botón con el porcentaje (`chip`). Aspecto: regla de marcas finas, sobria; él rechazó la de planetas y estrellas.
- Opacidad de los dibujos: `ca` (línea) y `ta` (texto) existen en todos (`COMMON` en `draw-cfg.js`); fondo `fo`/`ba`, zonas `zo`, pincel `op`. `drawShape` multiplica todo lo que pinta por `ca` (`alMul`); un fondo o un texto nuevo debe compensarla con `/ DK` o `fullA`.
- Cambio de tema: lo que pide el usuario pasa por `flipTheme` (`app.js`) → `CCTCielo.go` (`vx-cielo.js`/`vx-cielo.css`): la app se dibuja una sola vez y cada cuadro solo mueve un recorte y dos capas. Lo que llega de otro aparato va directo por `theme()`. Prueba de ambos: `node tests/e2e/tema-opacidad.js [pc|tab|movil] [estilo] [claro]`.
- Cajas que se actualizan (`vx-patch.js`): al elegir algo dentro de un menú o ventana nunca se borra y se vuelve a crear la caja (parpadea y repite su entrada; él lo rechazó). Se usa `VXPatch(caja, html)`, que solo toca lo que cambió. Prueba: `node tests/e2e/parpadeo.js [pc|tab|movil] [estilo]`.
- Cambios en vivo (`vx-live.js`): los datos cambian al instante y solo el trazo se desliza hasta ellos (`VXLive.run/get`): velas y fondo `csGlide`, indicadores `sp`, Nova `novaP`, dibujos `dGlide`/`dNow`, scripts `pineSlide`/`pineGlide` (el color de una entrada se ve antes de recalcular, comparando `r._in`), Atlas `see`. Un color o ajuste visual nuevo se suma a su lista. En reposo no cuesta nada. Prueba: `node tests/e2e/vivo.js [pc|tab|movil]`.
- Buzón de ideas: `ideas.js`/`ideas.css` (Configuración › Tu opinión, y Desarrollador › Ideas de los usuarios). Se guarda en `ideas/{uid}_{día}_{1..3}`: el nombre del documento es el tope de 3 al día (`firestore.rules`); sin nombre ni correo, y se borra con la cuenta. Pruebas: `node tests/e2e/ideas.js [pc|tab|movil] [estilo] [claro]` y `tests/reglas`.
- Planes y pagos: `plans.js`, `worker/pay.mjs`, `worker/trial.mjs`. Avisos: `push.js`, `worker/push-alerts.mjs`. Uso: `vx-usage.js`, `scripts/usage.js`
