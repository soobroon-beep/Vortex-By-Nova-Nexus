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
| Operar en tu exchange | ✓ | ✓ | ✓ | — | — | Exchange simulado; ninguna orden real |
| Gravedad Cero (simulador) | parcial | ✓ | ✓ | — | — | PC, tablet y celular; dos aparatos a la vez |
| Bots y Nova Bot Lab | parcial | ✓ | ✓ | — | — | No se cambiaron estrategias |
| Nexus Lens | ✓ | ✓ | ✓ | — | — | |
| Noticias, calendario, Radar, Screener | parcial | ✓ | ✓ | ✓ | — | |
| IA y Nexus Pixel | parcial | ✓ | ✓ | — | — | Sin llamadas a proveedores reales |
| Cuentas, sincronización y privacidad entre cuentas | ✓ | ✓ | ✓ | — | — | Nube simulada |
| Reglas de Firestore | ✓ | — | — | — | — | Emulador no disponible |
| Pagos | ✓ | ✓ | ✓ | — | — | Sin cobros reales |
| Red mala, sin internet, almacenamiento lleno, varias pestañas | ✓ | ✓ | ✓ | — | — | |
| Pantallas | — | ✓ | ✓ | ✓ | — | 22 tamaños × 6 a 9 secciones, tema Clásico oscuro |
| Todos los botones visibles | — | ✓ | ✓ | — | — | Recorrido automático: 705 acciones en PC, 307 en celular y 369 en tablet, sin errores de JavaScript; tema Clásico |
| Safari y Firefox | — | — | — | — | — | No probado |

Qué corre solo en cada Pull Request: búsqueda de credenciales, pruebas unitarias y los 10 recorridos críticos (`.github/workflows/pruebas.yml`).
