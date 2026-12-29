# Pendientes conocidos

| ID | Prioridad | Qué pasa | Por qué se dejó |
| --- | --- | --- | --- |
| P-01 | P1 | Las órdenes se revisaron contra los contratos públicos reales de 7 exchanges, pero ninguna se envió: falta ver la respuesta de una cuenta real. En Binance y Bybit los contratos fueron de muestra (bloquean los servidores de prueba) | No se usa dinero real en pruebas. Hacer una orden mínima **con stop** por exchange y mirar en el exchange que el stop quedó puesto |
| P-02 | P1 | Con unas 1,100–1,400 aperturas con sesión al día se agota la cuota gratis de Firestore | Pasar a pago por uso tiene costo: decisión del dueño |
| P-03 | P2 | Con la app cerrada, las alertas de precio se revisan una vez por minuto: un pico más corto puede no avisar | Límite del plan gratis de los servidores |
| P-04 | P2 | Una alerta de «todo el tiempo» puede avisar muchas veces si el precio oscila justo en el nivel | Regla ambigua: se conservó el comportamiento actual |
| P-05 | P2 | No probado en teléfonos o tablets físicos: sí en Chrome de Android y Safari de iPhone y iPad en los simuladores oficiales. El teclado de iPhone no se pudo probar (la herramienta de Apple no escribe ni en una casilla vacía) | No disponibles en el entorno |
| P-06 | P2 | Con muchas personas esperando el mismo precio, los avisos salen por grupos (unos 250 por minuto) | Límite del plan gratis; con plan de pago basta subir `PUSH_PER_BATCH` |
| P-07 | P2 | `main` no exige pruebas para recibir cambios | Los trabajos automáticos escriben ahí; requiere decidir la excepción |
| P-08 | P3 | La nube de Ichimoku se desplaza 26 velas; TradingView la dibuja en 25 | Cambiarlo mueve el dibujo que ya usan |
| P-09 | P3 | El Sharpe de Nexus Lens se anualiza con los días operados × √365 | Cambiarlo altera la calificación |
| P-10 | P3 | Accesibilidad: contraste 3.1:1 del texto blanco sobre el azul de marca y botones dentro de filas que también son botón | Lo primero es identidad visual; lo segundo requiere rehacer la lista |
| P-11 | P3 | La app no deja ampliar la página con dos dedos | Es a propósito: ese gesto es el zoom del gráfico |
| P-12 | P3 | Si al desconectar un exchange falla el borrado en la nube, no se avisa | Caso raro; no afecta al aparato |
| P-13 | P3 | 14 recorridos antiguos buscan botones que ya no existen | Se conservan como referencia; `tests/e2e/correr.js` dice cuál los reemplaza |
| P-14 | P3 | Unas 75 variables sin usar y una clave repetida en `pine.js` | Sin efecto; limpiarlas no aporta estabilidad |
| P-15 | P3 | 144 archivos en la primera visita | Agruparlos sería un cambio de arquitectura |
| P-17 | P1 | Un cambio en el servidor de pagos subido a `dev` se publica en el servidor de pagos **real** (`deploy-pay-worker.yml` corre en las dos ramas) | Conviene que solo corra en `main`: requiere autorización. Mientras tanto, `dev` lleva el servidor de pagos de `main` |
| P-18 | P2 | Binance, Gate y HTX no reciben el stop dentro de la orden: se pone justo después de entrar. Si el objetivo se cumple solo, el stop suelto queda en «Órdenes» y conviene cancelarlo | Así funcionan esos exchanges. Al cerrar toda la posición desde VORTEX sí se quitan |
| P-19 | P3 | En MEXC, una entrada que espera un precio dura 7 días como máximo y no lleva stop (la app avisa antes) | Límite del exchange |
| P-20 | P3 | El tope de tamaño escrito en las reglas de Firestore cuenta campos, no bytes | El límite propio de Firestore (1 MB por documento) lo cubre |
