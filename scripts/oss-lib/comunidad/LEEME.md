# Comunidad: cómo agregar más indicadores Pine
En una carpeta de trabajo vacía (fuera del repo), con `C` = ruta de esta carpeta:
1. `mkdir r && xargs -a $C/repos.txt -P 2 -n 1 bash $C/clonar.sh` baja los repositorios de la lista (agrega los nuevos a `repos.txt`).
2. `python3 -I $C/reunir.py` junta los scripts y lee la licencia de cada archivo.
3. `node $C/probar.mjs 0 1` corre cada uno en el motor de VORTEX (1h, 15m, 4h y 1d con velas simuladas): fuera los que fallan, piden algo sin soporte, no dibujan o son lentos.
4. `python3 $C/elegir.py` quita repetidos, publicidad, pruebas y los que no dicen de quién son. (Con `probar.mjs 0 2` y `1 2` en paralelo es lo mismo.)
5. `node $C/armar.mjs .` escribe `oss/com-*.txt`, `free-ind-com.js` y los créditos; luego `node scripts/oss-lib/previews.mjs com-…` hace las imágenes.

Licencias que entran: MIT, MPL-2.0, Apache-2.0, BSD, ISC, Unlicense, CC0 y CC BY 4.0. Fuera: sin licencia, «no comercial», CC BY-SA y GPL (VORTEX se cobra).
