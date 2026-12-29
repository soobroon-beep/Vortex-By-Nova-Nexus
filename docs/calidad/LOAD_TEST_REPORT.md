# Carga hasta 1,000 usuarios

## Qué se probó y qué no
Los servidores **reales** de VORTEX (avisos, pagos y puente) corriendo en local sobre `workerd`, con base D1 vacía y proveedores **simulados**. Nunca se tocó producción ni un exchange. El generador (k6) y los servidores compartían una máquina de 2 núcleos.

- **Usuario virtual:** una sesión que abre la app, guarda alertas, usa su bóveda, pide datos y mira precios en vivo, con pausas humanas.
- **Golpe simultáneo:** 1,000 usuarios que empiezan en el mismo instante y sin pausas.
- **Sesiones abiertas:** conexiones de precio en vivo al mismo tiempo (590 medidas a la mitad del nivel de 1,000; no son 1,000 a la vez).

**No demuestra** que la cuenta gratis de Cloudflare o Firebase aguante 1,000 usuarios: eso depende de sus cuotas (abajo).

## Escalera (después de los arreglos)
| Usuarios virtuales | Peticiones | Por segundo | Fallos | Mediana ms | p95 ms | p99 ms | Datos perdidos |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 44 | 1 | 0 % | 4 | 47 | 108 | 0 |
| 10 | 517 | 10 | 0 % | 4 | 44 | 88 | 0 |
| 25 | 1,265 | 23 | 0 % | 3 | 44 | 87 | 0 |
| 50 | 2,596 | 47 | 0 % | 3 | 44 | 47 | 0 |
| 100 | 5,082 | 92 | 0 % | 3 | 44 | 68 | 0 |
| 250 | 12,727 | 226 | 0 % | 3 | 45 | 87 | 0 |
| 500 | 25,399 | 451 | 0 % | 7 | 54 | 89 | 0 |
| 750 | 37,411 | 662 | 0 % | 30 | 117 | 221 | 0 |
| 1,000 | 44,253 | 775 | 0 % | 105 | 642 | 868 | 0 |
| 1,000 de golpe | 11,000 | 1,314 | 0 % | 597 | 1,604 | 2,003 | 0 |
| Recuperación (10) | 275 | 8 | 0 % | 4 | 45 | 51 | 0 |

Cada nivel duró unos 45–55 s. La versión anterior dio lo mismo en respuesta. Arriba de 750 el límite es la máquina de prueba: repitiendo el nivel de 1,000 dos veces por versión, el p95 quedó entre 783 y 834 ms antes y entre 700 y 937 ms después.

## 1,000 sesiones abiertas a la vez
No es lo mismo que 1,000 usuarios virtuales entrando y saliendo ni que 1,000 peticiones en el mismo instante: aquí las 1,000 quedaron abiertas juntas durante 5 minutos, cada una con su conexión de precio en vivo.

| Conexiones de precio sostenidas | Peticiones | Fallos | p95 | Datos perdidos |
| --- | --- | --- | --- | --- |
| 1,000 | 12,547 | 0 % | 13 ms | 0 |

Entorno aislado y proveedores simulados; mide el servidor de la prueba y el código, no los límites reales de cada exchange.

## Avisos: donde sí había un cuello de botella
Con los límites reales del plan gratis de Cloudflare (50 conexiones y 32 llamadas internas por petición) aplicados en la prueba, cuando muchas personas esperan el **mismo** precio:

| Celulares con la misma alerta | Antes | Después |
| --- | --- | --- |
| 50 | Llegaron 26; 24 perdidos para siempre | 50 en la primera revisión |
| 250 | — | 250 en 1 minuto |
| 500 | — | 500 en 2 minutos |
| 1,000 | Llegaron 125; el resto perdido | 1,000 en 4 minutos, sin repetidos |

En `workerd` local, que no aplica esos límites, los 1,000 salieron en 4 rondas sin repetidos.

## Cuotas de los planes gratis
| Servicio | Cuota gratis por día | Consumo medido o calculado | Qué alcanza, aproximado |
| --- | --- | --- | --- |
| Firestore, lecturas | 50,000 | unas 35 por apertura con sesión (hasta unas 45 contando las que hacen las reglas) | 1,100 a 1,400 aperturas |
| Firestore, escrituras | 20,000 | unas 6 por apertura, más cada cambio | unas 3,000 aperturas |
| Workers, peticiones | 100,000 | unas 10 por sesión corta | unas 10,000 sesiones |

**Conclusión:** el código atiende a 1,000 usuarios en el entorno de prueba, pero con 1,000 personas activas al día la cuota gratis de **Firestore** se agota primero. Antes de llegar ahí conviene el plan de pago por uso con alerta de presupuesto; es una decisión con costo y no se tocó.

Repetir la prueba: [tests/carga/LEEME.md](../../tests/carga/LEEME.md).
