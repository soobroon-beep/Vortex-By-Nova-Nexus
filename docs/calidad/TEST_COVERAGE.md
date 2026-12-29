# Qué se probó y cómo

Tipos: **L** lectura del código · **A** prueba automática · **S** simulación · **V** revisión visual de capturas · **F** aparato físico · **—** no hecho.

| Área | L | A | S | V | F | Notas |
| --- | --- | --- | --- | --- | --- | --- |
| Gráfico: velas, zoom, arrastre, temporalidades, cambio de moneda | ✓ | ✓ | ✓ | ✓ | — | Datos simulados en el navegador |
| Indicadores básicos | ✓ | ✓ | ✓ | — | — | Comparados con un cálculo independiente en Python: medias, ATR, RSI, MACD, estocástico, OBV, CCI, Williams, MFI, ROC, ADX, CMF, Donchian, Keltner, VWAP, Supertrend, Ichimoku |
| Scripts Pine | parcial | ✓ | ✓ | — | — | Corpus propio; no comparado con TradingView en vivo |
| Indicadores privados de Nova Nexus | — | parcial | — | — | — | El código está cifrado; solo las pruebas que ya existían |
| Alertas en la app | ✓ | ✓ | ✓ | — | — | Incluye Binance bloqueado y picos cortos |
| Avisos con la app cerrada | ✓ | ✓ | ✓ | — | — | Hasta 1,000 aparatos simulados con los límites de Cloudflare; no se envió ningún aviso real |
| Operar en tu exchange | ✓ | ✓ | ✓ | — | — | Exchange simulado y, aparte, contratos públicos reales de cada exchange; todo se detiene antes de salir |
| Gravedad Cero (simulador) | parcial | ✓ | ✓ | — | — | PC, tablet y celular; dos aparatos a la vez |
| Bots y Nova Bot Lab | parcial | ✓ | ✓ | — | — | No se cambiaron estrategias |
| Nexus Lens | ✓ | ✓ | ✓ | — | — | |
| Noticias, calendario, Radar, Screener | parcial | ✓ | ✓ | ✓ | — | |
| IA y Nexus Pixel | parcial | ✓ | ✓ | — | — | Sin llamadas a proveedores reales |
| Cuentas, sincronización y privacidad entre cuentas | ✓ | ✓ | ✓ | — | — | Nube simulada |
| Reglas de Firestore | ✓ | ✓ | ✓ | — | — | 12 pruebas en el emulador oficial |
| Pagos | ✓ | ✓ | ✓ | — | — | Sin cobros reales |
| Red mala, sin internet, almacenamiento lleno, varias pestañas | ✓ | ✓ | ✓ | — | — | |
| Pantallas | — | ✓ | ✓ | ✓ | — | 24 tamaños × 6 a 9 secciones en Clásico; Minimal, Espacial y modo claro en celular y PC |
| Botones y controles | — | ✓ | ✓ | — | — | 15 combinaciones de aparato y estilo, sin errores de JavaScript; números y límites en QA_REPORT |
| Firefox y WebKit (motor de Safari) | — | ✓ | ✓ | — | — | Todos los recorridos que no dependen de Chrome (22), en GitHub |
| Chrome en Android; Safari en iPhone y iPad | — | ✓ | ✓ | ✓ | — | Simuladores oficiales: toques, arrastre, temporalidad, alerta y que siga ahí al volver a abrir; en Android también teclado y giro |
| Sitio de pruebas con precios reales | — | — | — | ✓ | — | A mano, sin sesión: precio, lista, noticias y Radar |

Qué corre solo en cada Pull Request: búsqueda de credenciales, pruebas unitarias, los 10 recorridos críticos en Chrome y el arranque en Firefox y WebKit (`.github/workflows/pruebas.yml`). Lo que tarda más corre a mano o en ramas de estabilización: `pruebas-lista`, `pruebas-aparatos`, `pruebas-botones`, `pruebas-mercado` y `pruebas-a-fondo`.
