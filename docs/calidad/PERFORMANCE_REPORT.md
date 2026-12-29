# Rendimiento

Medido el 28 dic 2026 en un equipo de prueba de 2 núcleos **sin tarjeta gráfica**, con Chrome 159, datos simulados y la app servida en local. «Celular» es emulado: procesador 4 veces más lento y red de 12 Mb/s. Cada número es la mediana de 3 cargas y se muestran dos rondas (ronda 1 / ronda 2). **No son números de un teléfono real.**

| Medida | PC antes | PC después | Celular antes | Celular después |
| --- | --- | --- | --- | --- |
| Precio en pantalla (ms) | 1483 / 1333 | 1333 / 1385 | 3638 / 3525 | 3664 / 3341 |
| Primer dibujo, FCP (ms) | 228 / 200 | 220 / 204 | 716 / 656 | 664 / 624 |
| Dibujo principal, LCP (ms) | 564 / 560 | 552 / 548 | 2564 / 2536 | 2576 / 2528 |
| Respuesta al tocar, INP (ms) | 80 / 88 | 80 / 80 | 160 / 176 | 176 / 152 |
| Bloqueo al abrir, TBT (ms) | 55 / 42 | 54 / 31 | 413 / 410 | 493 / 316 |
| Movimiento del diseño, CLS | 0.120 / 0.109 | 0.120 / 0.087 | 0.012 / 0.012 | 0.012 / 0.012 |
| Cuadros por segundo al arrastrar | 58.8 / 59.0 | 59.0 / 58.8 | 46.8 / 49.8 | 45.3 / 50.2 |
| Trabajo de JavaScript por movimiento (ms) | 1.3 / 1.2 | 1.2 / 1.2 | 12.8 / 11.5 | 12.8 / 11.6 |
| Memoria tras abrir (MB) | 16.9 / 17.0 | 16.7 / 16.9 | 17.7 / 17.8 | 17.1 / 18.1 |
| Descarga inicial (KB comprimidos) | 1779 | 1783 | 1821 | 1825 |

**Lectura honesta:** antes y después son iguales dentro del ruido. El gráfico ya estaba bien optimizado y esta versión no lo hizo más rápido ni más lento. La mejora está en los casos malos:

| Caso | Antes | Después |
| --- | --- | --- |
| El exchange acepta la conexión y no contesta | Gráfico vacío a los 30 s | Sale de otro exchange en unos 11 s |
| La red no contesta con la app instalada | En blanco más de 60 s | Abre en 4.5 s |

## Lo que se puede mejorar después
- Son 144 archivos al abrir. Con HTTP/2 y caché funciona bien, pero en una primera visita con red lenta se nota. Agruparlos sería un cambio de arquitectura y quedó fuera de esta versión.
- El CLS de PC (0.09–0.12) ronda el límite recomendado de 0.1; ocurre una vez, durante la animación de apertura.

