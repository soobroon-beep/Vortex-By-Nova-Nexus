# Cómo regresar a la versión anterior

**Punto de restauración:** rama `restauracion/2026-12-29-oficial` = commit `3d737e90c653942e96fe21577fc18b20d259f863`, lo que estaba publicado justo antes de la 3.55. (La rama `restauracion/2026-12-28-oficial` guarda el de un día antes.)

## 1. La app (lo más rápido, sin tocar el código)
Cloudflare › Workers & Pages › `vortex-nexus` › Deployments › elegir la publicación anterior › **Rollback**. Tarda segundos.

## 2. Los servidores
Cloudflare › Workers & Pages › `vortex-push` (y `vortex-pay`) › Deployments › versión anterior › **Rollback**. No hay cambios de base de datos que deshacer.

## 3. El código
```bash
git fetch origin
git switch main && git pull --rebase
git revert -m 1 <commit de la fusión>      # conserva el historial y lo que los trabajos automáticos hayan subido después
git push
```
No usar `reset --hard` ni `push --force` en `main`: los trabajos programados suben datos ahí a cada rato y se perderían.

Después del `revert`, subir `CACHE` en `sw.js` a un número **mayor** (nunca regresar al anterior) para que los aparatos tomen la versión restaurada.

## 4. Comprobar
- El sitio abre, el precio se mueve y la sesión sigue iniciada.
- Una alerta de prueba propia llega al celular.
- `node --test tests/*.test.js` pasa en el commit restaurado.

## Datos de las personas
Esta versión no borra, renombra ni migra nada, así que regresar no pierde datos. Firestore tiene además un respaldo cifrado programado (`backup-firestore.yml`).
