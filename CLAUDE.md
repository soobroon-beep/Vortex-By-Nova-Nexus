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

## Diseño
- Liquid glass oscuro, translúcido, plano y minimalista en TODO menú o ventana; sin reflejos fuertes. Iconos de `icons.js`, nunca emojis (excepción pedida por él: la herramienta de dibujo «Emoji» y los emojis de las listas, que son contenido del usuario).
- El tema Clásico no se cambia. Minimal = muy plano, nada parece botón. Espacial = fondo negro con estrellas, color solo en botones e iconos. Todos deben verse bien en modo claro.
- El formato depende del aparato, no del ancho: PC siempre escritorio, tablet siempre su diseño, celular siempre móvil. Las alturas de los paneles no cambian solas y se guardan por aparato.
- Icono oficial: la V blanca sin fondo. Nexus Pixel no cambia de aspecto.
- El gráfico no se reacomoda solo al cargar ni al mover la escala.

## Cuentas, planes y privacidad
- Todo se guarda por cuenta de Google y se sincroniza. Cada cuenta nueva empieza vacía: nada del creador (bots, monedas, exchange, avisos) aparece en otra cuenta.
- Sin sesión solo se ve lo gratis. Con sesión, exactamente su plan, igual en todos sus aparatos. Los límites y precios viven en `plans.js`: no cambiarlos sin que lo pida.
- Desarrollador, Vigía y Usuarios de VORTEX: solo con la cuenta del creador.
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
- Lugar de las velas (árbol de objetos): `candleZ` por pestaña (`czFront`/`czBk`/`czPut` en `app.js`); solo guarda lo que el usuario movió y `lock` si las fijó. Una capa nueva sobre las velas va dentro de `overLayers` con su `on('m:…')`. Prueba: `node tests/e2e/velas-arbol.js [claro]`.
- Indicadores: `nova-nexus.js`, `indicators.js`, `catalog.js`, `free-ind*.js`, `oss/`. Pine: `pine*.js`
- Oscilador (`nova-osc`, solo cifrado; es el único): color de la banda = dirección, ancho = fuerza. Crece poco a poco, los tramos chicos quedan delgados y se cierra antes del giro. Los ajustes se guardan por posición: uno nuevo va siempre al final. El antiguo `nova-osc2` se convierte al cargar (`oneOsc` en `sync-core.js`); su código sigue en Firestore para quien tenga la app en caché.
- Bots: `botlab-engine.js` (motor), `-paper` (simulación en vivo), `-optimizer` (walk-forward), `-coach`, `-guard`, `-risk`, `-universe`, `-ui`; `claudio-*.js`. Servidor: `scripts/motor.js`, `botlab-retrain.js`, `bots-nova.js`, `claudio-run.js`
- Operar real: `exchange.js`, `trade*.js`, `vault.js`, `worker/exchange-proxy.mjs`. Nexus Lens: `lens.js`
- Gravedad Cero (simulador de trading, gratis para todos): `sim-engine.js` (cuentas, órdenes, salidas, liquidación, costos y mezcla entre aparatos; sin DOM), `sim.js` (cápsula, boleta, panel de abajo, líneas del gráfico y avisos) y `sim.css`; `app.js` solo lo conecta (`CCTSim`). Nunca habla con un exchange. Se guarda en `cct_sim_v1` (viaja en `prefs-sync.js` y se MEZCLA con `merge`, nunca se pisa); cada movimiento de dinero lleva un id fijo para no contarse dos veces. Lo que pasó con la app cerrada se reconstruye con velas reales (`catchUp`). Si una vela toca stop y objetivo, cuenta el stop. En la repetición se opera en una sesión aparte (`RS`) y al retroceder se deshace lo que pasó después. «Operar» (`trade.js`) es solo para tu exchange real: sin exchange con permiso, su botón abre el simulador (`CCTTrade.live`). La demo que tenía (`cct_trade_v1`) se copia una vez como la cuenta «Demo anterior» (`fromDemo`); esa clave no se borra. Fluidez: el simulador dibuja en su propia capa (`#gzLayer`) y los paneles se animan con `morph` (se acomoda una vez y solo se mueve `transform`); no llames `render()` del gráfico en cada cuadro. Novedad con demostración: `sim-intro.js` (`cct_nov_gz`, una vez por cuenta). Pruebas: `tests/sim-engine.test.js`, `node tests/e2e/simulador.js [pc|tab|movil] [estilo] [claro]`, `node tests/e2e/simulador-fluidez.js` y `node tests/e2e/simulador-novedad.js [pc|tab|movil] [estilo] [claro]`.
- Panel derecho con movimiento (PC y tablet acostada): `sideGlide` en `app.js`; todo lo que abra, cierre o cambie de ancho ese panel pasa por ahí (`glide` en `layoutSplit`, `splitTo` en tablet), nunca directo con `side-off` o `tab-split`. El gráfico se dibuja en el mismo cuadro en que cambia de tamaño. Prueba: `node tests/e2e/panel-derecho.js [pc|tab|angosta] [estilo] [claro] [lento] [pesado] [lay=2v|4]`.
- Repetición de mercado: `replay.js` (reloj, vela que se forma, cámara y barra) y `replay.css`; `app.js` solo la conecta (`RP`). Nunca debe verse nada calculado con velas del futuro. Prueba: `node tests/e2e/repeticion.js [pc|tab|movil] [estilo] [claro] [lento] [pesado]`.
- IA: `ai*.js`, `llm.js`, `own-ai.js`. Pixel: `pixel*.js`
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
- Atlas, estela doble y bandas de reversión (`vx_est`, `vx_rev`): `estela` y `reversion` en `atlas-core.js`, dibujo en `back` de `atlas.js` (detrás de las velas). Solo dibujo: no cambian señales, avisos ni marcador. El lado lo decide la temporalidad mayor (`EST`) con velas cerradas, así no se repinta; las dos líneas van siempre juntas y cruzan sin cortes (él rechazó las que cambiaban de lado por separado). Rangos y canales de Atlas van todos en un solo color claro (`FOG`), nunca en azul, rojo o amarillo: así no se confunden con la estela ni con las bandas. Todo se personaliza en Ajustes (colores, anchos, rellenos, distancias; `estO`/`revO` pasan los valores al cálculo); sin tocar nada sale lo aprobado. Medido en BTC 2018–2025: ir a favor de la estela rinde un poco más que ir en contra en 1h y 4h; tocar una banda NO es señal de giro (acierta menos de la mitad): no escribas lo contrario en la app.
- Ajustes de Atlas (`atlas-cfg.js`): ventana propia, sin velo; cada cambio se guarda al momento por `CCT_atlasHost.setInputs` (los `vx_*` no recalculan el Pine). Arriba los estilos (`PRE`: solo aspecto; «Medio» = de fábrica), luego la IA (`vx_ia`, `vx_iaf`) y al final los números plegados. Un ajuste nuevo va en `EXTRA` de `atlas.js` y sale solo en su sección. La sincronización REEMPLAZA los objetos de `state.pine`: nunca guardes uno en una variable mientras una ventana sigue abierta. Mientras carga el plan (`pend`) no se pinta el modo sin plan.
- IA de Atlas: la de Vortex da UNA lectura por moneda, temporalidad y día, sola al abrir ese gráfico (`vx_atlas_lect`, por dispositivo; la que falla no cuenta). Preguntar, actualizar y analizar noticias piden la llave propia («Tu IA» de Vortex, se detecta sola) con `ownOnly`: si falla, se dice y no contesta la gratis. Ningún texto debe dar a entender que la gratis es ilimitada.
- Atlas, SL y TP a la medida: ajustes `vx_sl*`/`vx_t*` → `lvOf`/`levels` en `atlas-core.js`; por defecto, los medidos. Nunca cambian cuándo hay señal, solo dónde se sale. Tarjeta, gráfico, Screener y Radar los usan (`ownTrend`, `ownRow`, `ownPlan` adaptan lo del servidor con `x`, `s0`, `mn`, `mx` y `rec`); avisos, marcador, bots y Nexus Pixel siguen con los de Atlas. Listas de Atlas: `vence` deja una señal 5 velas (A+ en velas de 1h, tendencia en las suyas) y `sortRows` pone la más nueva arriba. El Screener no se vacía al volver a abrirlo: `scan(true)` revisa por detrás. Prueba: `node tests/e2e/atlas-niveles.js [pc|movil]`.
- Los trabajos programados y el Motor corren solo desde `main`: un cambio de servidor en `dev` no hace nada hasta publicarse.
- Planes y pagos: `plans.js`, `worker/pay.mjs`, `worker/trial.mjs`. Avisos: `push.js`, `worker/push-alerts.mjs`. Uso: `vx-usage.js`, `scripts/usage.js`
