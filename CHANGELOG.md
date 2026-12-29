# Cambios

Formato: versión, fecha y lo que cambia para quien usa la app. La bitácora visible dentro de la app está en `changelog.js`.

## 3.55.0-rc.1 · 28 dic 2026 · candidata, sin publicar

Versión de estabilización: no agrega funciones ni cambia el diseño, las estrategias ni los planes.

### Corregido
- **Operar en tu exchange**: el tamaño de la orden respeta el contrato de cada exchange y las monedas que cotizan por miles; si el exchange tarda en contestar, la orden no se repite y la app te pide revisar; el apalancamiento se aplica en BingX y MEXC o te lo dice antes de enviar; en spot no se multiplica por el apalancamiento; stop y objetivo se validan según el lado.
- **Números escritos con comas** («97,500», «86,492.5») se entienden igual en toda la app: alertas, órdenes, simulador y Atlas.
- **Alertas**: se revisan aunque Binance no responda, también con picos que duran menos que una actualización, y el servidor ya no pierde avisos cuando muchas personas esperan el mismo precio.
- **Red lenta o que no contesta**: toda petición de datos tiene un tope de tiempo y pasa a otra fuente; la app instalada abre con su copia guardada en vez de quedarse en blanco.
- **Plan pagado**: si la base de datos falla al registrar el pago, se reintenta.
- **Nexus Lens**: Sortino y caída máxima en porcentaje bien calculados.
- **Almacenamiento lleno**: la app avisa en vez de dejar de guardar en silencio.
- **Pantallas angostas** (celulares de 320 px y paneles de PC): botones, pestañas y filtros completos.

### Interno
- Pruebas automáticas en cada Pull Request, búsqueda de credenciales y revisión mensual de las acciones de GitHub.
- Recorridos en navegador al día, prueba de red mala, de 22 tamaños de pantalla y entorno aislado de carga hasta 1,000 usuarios.

## 3.54 y anteriores

Ver `changelog.js`.
