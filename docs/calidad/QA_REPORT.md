# Informe de pruebas · 3.55.0-rc.1

28 dic 2026, ampliado esa misma noche con una segunda fase. Base: `ed82a988` (lo publicado). Rama: `estabilizacion/v3.55`. Todo con datos y servicios simulados: sin dinero real, sin avisos reales y sin tocar producción.

## Resumen
| | Antes | Después |
| --- | --- | --- |
| Pruebas unitarias | 838 bien, 0 mal, 1 omitida | 878 bien, 0 mal, 1 omitida |
| Recorridos en navegador vigentes | varios desactualizados; no corrían solos | 56 de 56 bien (uno falló una vez, ver abajo) |
| Tamaños de pantalla sin textos cortados | 0 de 22 (en casi todos, un solo botón) | 24 de 24 |
| Firefox y WebKit (motor de Safari) | No se probaba | 22 de 22 y 20 de 20 recorridos |
| Chrome en Android, Safari en iPhone y iPad (simuladores oficiales) | No se probaba | Bien; falta el teclado de iPhone (P-05) |
| Reglas de Firestore en su emulador | No se probaba | 12 de 12 |
| Órdenes contra contratos reales, sin enviarlas | No se probaba | 7 exchanges con contratos reales; Binance y Bybit con contratos de muestra |
| Pruebas en cada Pull Request | No había | Sí |

La segunda revisión repitió todas las pruebas sobre la rama ya corregida. La tercera releyó los cambios de órdenes, pagos y avisos, y volvió a correr las pruebas unitarias y los recorridos críticos sobre el commit final (en GitHub, también en Firefox y WebKit). Los recorridos no críticos no se repitieron completos en la tercera. En la primera pasada fallaron 4 recorridos: tres por la propia prueba (dos dependían de la hora, uno esperaba a un servidor real) y uno descubrió VX-021. Los cuatro se repitieron bien.

## Problemas encontrados
Estado «verificado» = la prueba falla con la versión anterior o reproduce el problema, y pasa con la nueva.

| ID | Prior. | Qué pasaba | Causa | Archivos | Prueba | Estado |
| --- | --- | --- | --- | --- | --- | --- |
| VX-001 | P0 | Tamaño equivocado de la orden real en exchanges que cuentan por contratos y en monedas por miles | La cantidad se enviaba sin convertir al contrato | `exchange.js` | `exchange-orders` | Verificado con exchange simulado |
| VX-002 | P0 | Una orden podía enviarse dos veces si el exchange tardaba en contestar | Cualquier error se reintentaba | `exchange.js`, `trade.js` | `exchange-orders`, `operar-real` | Verificado con exchange simulado |
| VX-003 | P1 | El apalancamiento elegido no se aplicaba en BingX y MEXC, sin decirlo | Faltaban datos que esos exchanges exigen | `exchange.js` | `exchange-orders` | Verificado con exchange simulado |
| VX-004 | P1 | En spot, el tamaño se multiplicaba por el apalancamiento | Un solo cálculo para spot y futuros | `trade.js` | `operar-real` | Verificado |
| VX-005 | P1 | Se podía enviar un stop del lado equivocado o quedarse sin stop | No se validaban contra el precio y el lado | `trade.js` | `operar-real` | Verificado |
| VX-006 | P1 | «97,500» se leía como 97.5 en alertas y órdenes | Cada pantalla leía los números a su manera | `prefs.js` y cinco más | `num-parse`, `alertas-precio` | Verificado |
| VX-007 | P1 | Avisos perdidos cuando muchos esperaban el mismo precio | Se marcaban como enviados antes de enviarse y se pasaba el límite del servidor | `worker/push-alerts.mjs` | `push-scale-security` | Verificado con los límites simulados |
| VX-008 | P1 | Las alertas no se revisaban si Binance no respondía | Una sola fuente de precio | `app.js` | `alertas-precio` | Verificado |
| VX-009 | P1 | Gráfico vacío si el exchange aceptaba y no contestaba | Peticiones sin tope de tiempo | `data-src.js`, `app.js` y otros | `red-mala` | Verificado |
| VX-010 | P1 | App instalada en blanco con una red que no contesta | El service worker esperaba sin límite | `sw.js` | `red-mala`, `pwa` | Verificado |
| VX-011 | P1 | El aviso general de Atlas fallaba con más de 250 aparatos | Pasaba el límite de llamadas internas | `worker/push-alerts.mjs` | `push-scale-security` | Verificado con los límites simulados |
| VX-012 | P2 | Un pago podía no reflejarse en la cuenta si la base fallaba un momento | No se reintentaba | `worker/pay.mjs` | `pay-worker` | Verificado |
| VX-013 | P2 | Con el almacenamiento lleno la app dejaba de guardar en silencio | El error se ignoraba | `app.js` | `alertas-precio` | Verificado |
| VX-014 | P2 | Un pico muy corto no disparaba la alerta con la app abierta | Solo se miraba el último precio de cada grupo | `app.js` | `alertas-precio` | Verificado |
| VX-015 | P2 | Sortino y caída máxima mal calculados | Fórmulas incompletas | `lens.js` | `lens-metricas` | Verificado |
| VX-016 | P2 | Un exchange lento se mostraba como «llave rechazada» | Clasificación de errores | `exchange.js` | `exchange-orders` | Verificado |
| VX-017 | P2 | Un diagnóstico público no tenía límite de peticiones | Faltaba el control | `worker/push-alerts.mjs` | Lectura | Corregido |
| VX-018 | P2 | Pruebas de la app instalable que nunca corrían y recorridos desactualizados | Carpeta equivocada; la interfaz cambió | `tests/` | Toda la lista | Corregido |
| VX-019 | P2 | Textos y botones cortados a 320 px y en paneles angostos | Anchos rígidos | `vx-motion.css`, `market-map.css` | `resoluciones` | Verificado |
| VX-020 | P2 | Los cambios no se probaban antes de fusionar | No había flujo | `.github/workflows/pruebas.yml` | — | Corregido |
| VX-021 | P3 | En PC, la página se desbordaba 0.3 s al abrir el editor | El panel entra desde fuera | `vx-motion.css` | `code-editor` | Verificado |
| VX-022 | P3 | Un trabajo programado sin tope de tiempo y dependencias sin vigilar | Faltaba configurarlo | `.github/` | Lectura | Corregido |

| VX-023 | P0 | En Binance, Gate y MEXC la orden real podía entrar **sin stop y sin aviso**; en HTX no había garantía | Se mandaba en un campo que esos exchanges no conocen | `exchange.js`, `trade.js` | `exchange-orders`, `reales/ordenes-mercado` | Verificado: lo que se envía; falta una cuenta real |
| VX-024 | P0 | En MEXC, poner o mover el stop desde el gráfico mandaba un cierre a mercado inmediato | MEXC ignora ese campo en un cierre | `exchange.js` | `exchange-orders`, `reales/ordenes-mercado` | Igual que VX-023 |
| VX-025 | P0 | En modo de cobertura, al repetir un cierre se le quitaba «solo reducir»: en varios exchanges eso abre la posición contraria | Suposición válida solo para Binance | `exchange.js` | `exchange-orders` | Verificado con exchange simulado |
| VX-026 | P1 | En KuCoin la orden salía con apalancamiento 1x | KuCoin lo toma de la orden | `exchange.js` | `reales/ordenes-mercado` | Igual que VX-023 |
| VX-027 | P1 | Las órdenes que esperan un precio no se podían cancelar en los exchanges que las guardan aparte | Se cancelaban como una orden normal | `exchange.js` | `exchange-orders` | Verificado con exchange simulado |
| VX-028 | P2 | «Crear alerta» y Ajustes (Clásico) y cinco menús (Espacial claro) dejaban ver el gráfico a través del texto | Fondo casi transparente | `vx-fluid.css` | `ventanas-fondo` | Verificado |
| VX-029 | P3 | Paneles angostos de PC: barras de desplazamiento sobre botones, pestañas y filtros cortados | Las pruebas ocultaban las barras | `vx-motion.css` | `resoluciones` | Verificado |
| VX-030 | P3 | En tablet, al abrir una sección que no está en la barra lateral, la marca quedaba sobre el icono del gráfico | Se medía un botón escondido | `tab-dock.js` | `ventanas-tablet` | Verificado |
| VX-031 | P3 | La sugerencia de Nexus Pixel podía salir fuera de la pantalla si la cuenta tardaba en cargar, y se gastaba la del día | Se colocaba antes de que Pixel se viera | `pixel.js` | `pixel-mensaje` | Verificado |

## Todos los botones
Un recorrido automático toca cada control que encuentra, abre lo que ese control abre y sigue ahí. La primera versión de este informe decía que se habían tocado todos los visibles: **no era cierto**, el recorrido se quedaba detrás de ventanas abiertas y se saltaba partes de Nexus Lens, la creación de bots y las alertas. Se rehízo.

| Aparato | Combinaciones de estilo | Controles tocados en cada una | Errores de JavaScript |
| --- | --- | --- | --- |
| PC | 5 | 1,146 a 1,175 | 0 |
| Tablet | 5 | 846 a 907 | 0 |
| Celular | 5 | 672 a 699 | 0 |

Estilos: Clásico, Minimal y Espacial en oscuro; Clásico y Minimal en claro. Corrió sobre el commit `93889cf`; los cambios posteriores se probaron con su propia prueba y con la lista completa.

«Sin tocar» son controles que el recorrido dejó de encontrar (casi todos, pestañas de gráfico que él mismo cerró). «Sin efecto» son sobre todo casillas vacías y botones de IA, que en la prueba no tiene servidor. En tablet el recorrido no pudo tocar los ajustes de Nexus Pixel; se repitieron aparte con toques: 37 de 37.

## La prueba que falló una vez
`panel-derecho tab` contó 3 dibujos donde espera 1, una sola vez y en GitHub. Pasó al repetirse allá y en 7 repeticiones locales, también con el procesador frenado. No se encontró la causa ni se bajó su exigencia.

Lo que queda abierto está en [KNOWN_ISSUES.md](KNOWN_ISSUES.md).

## Comparación visual
Capturas antes y después en celular 390×844, tablet 820×1180 y PC 1440×900, nueve secciones cada una. Solo cambian los puntos de VX-019 y los precios simulados, que se mueven: menos de 0.5 % de los píxeles, salvo Noticias en PC (3 %) porque los filtros ya no se cortan.

## Sesión larga
Una hora real en PC y una hora real en tamaño de celular, a la vez, con precios simulados y cambio de moneda y temporalidad cada minuto. En la segunda fase corrieron además **más de 5 horas** seguidas cada una, en servidores de GitHub:

| | Memoria al inicio, 28 y 308 min | Elementos | Oyentes | Conexiones abiertas | Mensajes |
| --- | --- | --- | --- | --- | --- |
| PC | 7.8 / 9.4 / 10.0 MB | 4,636 → 4,639 | 557 → 557 | 2 | 1,581,094 |
| Celular emulado | 6.9 / 8.3 / 9.1 MB | 4,562 → 4,562 | 535 → 535 | 1 | 395,974 |

No se hicieron sesiones de 8 ni 24 horas.

| | Memoria a los 5, 30 y 60 min | Elementos | Oyentes | Conexiones abiertas | Mensajes |
| --- | --- | --- | --- | --- | --- |
| PC | 8.7 / 9.6 / 9.5 MB | 4,650 → 4,652 | 557 → 557 | 2 | 286,720 |
| Celular emulado | 8.4 / 8.8 / 8.7 MB | 4,568 → 4,572 | 535 → 535 | 1 | 72,746 |

Sin errores, y el precio seguía vivo al final.

## Accesibilidad
Revisión automática (axe, WCAG A y AA) en 9 secciones de PC y celular: sin botones sin nombre ni imágenes sin texto. Quedan el contraste del azul de marca y botones anidados (P-10).
