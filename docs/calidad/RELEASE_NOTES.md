# Notas de la versión 3.55.0

**Estado: publicada en el sitio oficial el 29 dic 2026, con aprobación del dueño.**

Es una versión de estabilidad: la app se ve y funciona igual, pero responde mejor cuando algo falla. Lo más importante está en operar con tu exchange, en las alertas y en las conexiones lentas (lista completa en [CHANGELOG.md](../../CHANGELOG.md)).

## Para publicar
1. Revisar y aprobar el Pull Request.
2. Usar el sitio de pruebas (`dev`, ya tiene esta versión salvo el servidor de pagos) en un celular real y una PC.
3. Antes de operar con dinero real, hacer una orden mínima **con stop** en cada exchange que se vaya a usar y confirmar en el exchange que el stop quedó puesto. Lo que se envía se revisó contra los contratos reales, pero nunca con dinero ni con cuentas reales.
4. Pasar a `main`. Se publican la app y dos servidores (`vortex-push` y `vortex-pay`). No hay migración de datos: nadie pierde ajustes, alertas, dibujos ni historial.
5. Seguir [ROLLBACK.md](ROLLBACK.md) si algo sale mal.

## Compatibilidad
- La app nueva funciona con los servidores anteriores y al revés, así que el orden de publicación no importa.
- El servidor de avisos guarda dentro del mismo registro de cada aparato una bandeja de avisos por enviar; la versión anterior simplemente la ignora.
