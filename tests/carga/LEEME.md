# Pruebas de carga en un entorno aislado

Nunca se corren contra producción ni contra un exchange. `servidor.mjs` levanta en tu computadora copias locales de los tres Workers (avisos, pagos y puente) con su base D1 vacía y proveedores **simulados**; `carga.js` (k6) hace sesiones realistas y `correr.sh` sube la escalera completa.

```bash
npm install --no-save miniflare@4 ws esbuild   # o NODE_PATH a otra carpeta
K6=/ruta/k6 tests/carga/correr.sh /tmp/salida            # 1 → 1,000, golpe de 1,000, avisos y recuperación
NIVELES="1 10 50" tests/carga/correr.sh /tmp/salida      # solo algunos niveles
```

- **Usuarios virtuales**: sesiones que piensan entre un paso y otro. **Golpe**: 1,000 usuarios que empiezan en el mismo instante. No son lo mismo; el informe los separa.
- Se detiene solo si falla más de 1 de cada 4 peticiones.
- Lo que NO mide: la red ni los límites del plan de Cloudflare. Los límites de envío (consultas y conexiones por petición) se prueban en `tests/push-scale-security.test.js` con `tests/cf-limits.js`.
- El generador de carga y los servidores comparten la misma máquina: arriba de 500 usuarios los tiempos dependen del procesador que tengas.
