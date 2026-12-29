# Informe de pruebas · 3.55.0-rc.1

28 dic 2026. Base: `ed82a988` (lo publicado). Rama: `estabilizacion/v3.55`. Todo con datos y servicios simulados: sin dinero real, sin avisos reales y sin tocar producción.

## Resumen
| | Antes | Después |
| --- | --- | --- |
| Pruebas unitarias | 838 bien, 0 mal, 1 omitida | 869 bien, 0 mal, 1 omitida |
| Recorridos en navegador vigentes | varios desactualizados; no corrían solos | 52 de 52 bien |
| Tamaños de pantalla sin textos cortados | 0 de 22 (en casi todos, un solo botón) | 22 de 22 |
| Firefox y WebKit | No se probaba | Arranque básico bien |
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

Lo que queda abierto está en [KNOWN_ISSUES.md](KNOWN_ISSUES.md).

## Comparación visual
Capturas antes y después en celular 390×844, tablet 820×1180 y PC 1440×900, nueve secciones cada una. Solo cambian los puntos de VX-019 y los precios simulados, que se mueven: menos de 0.5 % de los píxeles, salvo Noticias en PC (3 %) porque los filtros ya no se cortan.

## Sesión larga
Una hora real en PC y una hora real en tamaño de celular, a la vez, con precios simulados y cambio de moneda y temporalidad cada minuto. No se hicieron sesiones de 4, 8 ni 24 horas.

| | Memoria a los 5, 30 y 60 min | Elementos | Oyentes | Conexiones abiertas | Mensajes |
| --- | --- | --- | --- | --- | --- |
| PC | 8.7 / 9.6 / 9.5 MB | 4,650 → 4,652 | 557 → 557 | 2 | 286,720 |
| Celular emulado | 8.4 / 8.8 / 8.7 MB | 4,568 → 4,572 | 535 → 535 | 1 | 72,746 |

Sin errores, y el precio seguía vivo al final.

## Accesibilidad
Revisión automática (axe, WCAG A y AA) en 9 secciones de PC y celular: sin botones sin nombre ni imágenes sin texto. Quedan el contraste del azul de marca y botones anidados (P-10).
