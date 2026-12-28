# VORTEX · Powered by Nova Nexus

Terminal de trading en el navegador (PWA) para PC, tablet y celular: gráficos con datos reales de varios exchanges, indicadores y scripts Pine, alertas dentro y fuera de la app, screener, simulador, bots en papel, análisis de operaciones y conexión opcional a tu exchange.

- Sitio oficial: https://vortex-nexus.pages.dev (rama `main`)
- Sitio de pruebas: https://dev.vortex-nexus.pages.dev (rama `dev`)

Nada de lo que muestra la app es consejo financiero. Lo simulado se marca siempre como simulado.

## Cómo está hecha

| Parte | Qué es |
| --- | --- |
| App | JavaScript puro, sin compilación: `index.html`, `app.js`, `*.css` y módulos por función |
| Service worker | `sw.js`: red primero, con copia local si la red falla o no contesta |
| Servidores | Cloudflare Workers en `worker/`: avisos (`push-alerts.mjs`, D1 + KV), pagos (`pay.mjs`), puente a exchanges (`exchange-proxy.mjs`) y operaciones de bots (`trader.mjs`) |
| Cuentas y datos | Firebase Auth y Firestore; reglas en `firestore.rules` |
| Trabajos programados | GitHub Actions en `.github/workflows/` (corren solo desde `main`) |

El detalle de cada función está en [docs/FUNCIONES.md](docs/FUNCIONES.md) y la configuración de las consolas en [INSTALL.md](INSTALL.md).

## Correrla en tu computadora

```bash
npx --yes serve .        # o cualquier servidor estático; no hay nada que compilar ni instalar
```

Los nombres de los secretos que usan los servidores están en [.env.example](.env.example). Los valores viven en GitHub Actions y Cloudflare, nunca en el repositorio.

## Pruebas

```bash
node scripts/revisar-secretos.js                         # credenciales en el código
node --test tests/*.test.js tests/*.test.mjs             # cálculos, alertas, sincronización y servidores
npm install --no-save playwright@1 playwright-core@1     # solo la primera vez, para el navegador
CHROMIUM=/ruta/de/chrome node tests/e2e/correr.js criticas    # o «completas»
```

Los recorridos usan un navegador sin salida a internet y datos simulados: no tocan exchanges, avisos ni cuentas reales. La carga se prueba aparte: [tests/carga/LEEME.md](tests/carga/LEEME.md).

## Publicar

1. Todo cambio va primero a `dev`, que se publica solo en el sitio de pruebas.
2. Se sube `CACHE` en `sw.js` si cambió un archivo de la app.
3. Con la aprobación del dueño pasa a `main`, que publica la app y los servidores que cambiaron.

Cómo regresar a una versión anterior: [docs/calidad/ROLLBACK.md](docs/calidad/ROLLBACK.md).

## Calidad

[Informe de pruebas](docs/calidad/QA_REPORT.md) · [Rendimiento](docs/calidad/PERFORMANCE_REPORT.md) · [Carga](docs/calidad/LOAD_TEST_REPORT.md) · [Seguridad](docs/calidad/SECURITY_REVIEW.md) · [Cobertura](docs/calidad/TEST_COVERAGE.md) · [Pendientes conocidos](docs/calidad/KNOWN_ISSUES.md) · [Cambios](CHANGELOG.md)
