# Revisión de seguridad (defensiva)

28 dic 2026. Se hizo leyendo el código y con pruebas locales; no hubo ataques ni pruebas contra servicios reales. Este repositorio es público: aquí no van detalles que ayuden a abusar de nada ni datos privados.

## Revisado
| Área | Resultado | Cómo |
| --- | --- | --- |
| Credenciales en el código actual | Ninguna en 489 archivos | Automático: `scripts/revisar-secretos.js`, ahora en cada Pull Request |
| Política de contenido (CSP), marcos, HTTPS y permisos | Estricta, sin código en línea libre | Lectura y `tests/security.test.js` |
| Reglas de la base de datos | Cada cuenta solo alcanza lo suyo; planes y código privado solo los escribe el servidor; lo demás, bloqueado | Lectura y 12 pruebas en el emulador oficial de Firestore (`tests/reglas`): todas bien |
| Servidores: identidad, orígenes, destinos y límites por IP | Correctos; se agregó el límite que faltaba en un diagnóstico público | Lectura y pruebas unitarias |
| Pagos: firma, repetición de avisos, plan de cada cuenta | Correctos; el registro del plan ahora se reintenta | Lectura y `tests/pay-worker.test.js` |
| Llaves de exchange y secretos del usuario | Cifradas por cuenta; las de los bots se rechazan si tienen permiso de retiro | Lectura y pruebas |
| Mensajes de error | Se quitaron las direcciones completas de los errores de exchange | `tests/exchange-orders.test.js` |
| Dependencias del navegador | Sin avisos que afecten a la app; los que reporta `npm audit` están en partes que solo corren en Node | `npm audit` y lectura |
| GitHub Actions | Permisos mínimos declarados; no se usan secretos en Pull Requests | Lectura |

## Corregido
- Orden real que podía repetirse o llevar un tamaño equivocado (ver QA_REPORT, VX-001 y VX-002).
- Límite de peticiones en el diagnóstico público del screener.
- Errores de exchange sin direcciones con parámetros.
- Orden real que podía entrar sin stop, y un cierre que podía abrir la posición contraria (ver QA_REPORT, VX-023 a VX-026).

## Recomendado (requiere tu cuenta o tu decisión)
1. Firebase › App Check: pasar de «monitoreo» a **Aplicar** cuando las métricas se vean limpias. Es lo que frena el uso automático de la base desde fuera de la app.
2. GitHub: activar las alertas de Dependabot (el archivo de actualizaciones mensuales ya queda listo).
3. GitHub: proteger `main` exigiendo la revisión «Pruebas», con excepción para los trabajos automáticos, que escriben ahí.
4. Alertas de gasto en Cloudflare y Firebase.
5. Cambiar de forma periódica las llaves de los proveedores de IA.
6. Que el servidor de pagos solo se publique desde `main` (ver KNOWN_ISSUES, P-17).

## No revisado
Configuración viva de Cloudflare, Firebase, Stripe y Google Cloud; valores y antigüedad de los secretos; accesos de colaboradores del repositorio.
