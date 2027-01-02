# Cambios

Formato: versión, fecha y lo que cambia para quien usa la app. La bitácora visible dentro de la app está en `changelog.js`.

## 1.2.0-dev.1 · en dev

- **Cajas con ocho puntos**: además de las esquinas, los cuatro lados. Los de izquierda y derecha cambian solo el largo; los de arriba y abajo, solo ese nivel. Vale para rectángulo, zonas de oferta y demanda, caja de Gann, elipse, rombo, rango de precio y medir. En una caja muy delgada quedan los lados, sin esquinas encimadas, y en PC el cursor dice hacia dónde se estira.
- **Long y Short**: puntos nuevos para mover solo el objetivo o solo el largo.
- **Color de adentro aparte de la línea**: botón nuevo en la barra del dibujo, con encendido, color y opacidad. En las figuras con borde, cambiar la línea ya no cambia el fondo.
- **Alertas en los dibujos**: antes solo líneas; ahora también cajas y zonas (borde de arriba, de abajo y línea media), Long/Short (entrada, stop y objetivo), canales, Fibonacci (cada nivel), rango de precio y etiquetas de precio. Una vez o cada vez, con campanita sobre el nivel. Se mueven con el dibujo y se quitan al borrarlo; Deshacer regresa las dos cosas. Cuentan en el límite de alertas del plan, como las demás.
- **Alertas en líneas inclinadas**: siguen la inclinación con el tiempo (antes se quedaban en el precio del momento en que se creaban). Con la app cerrada empiezan a avisar cuando esta versión pase a la oficial, porque el servidor de avisos se publica desde ahí; mientras, la app no le manda esas alertas para que no avise en un precio equivocado. En bolsa y forex se quedan en el precio de la línea al crearlas.
- **Rectángulo**: opción para mostrar velas, precio y % de la caja.
- El botón de alertas ya no sale en dibujos sobre un oscilador ni en los gráficos extra: ahí creaba alertas que no servían.

## 1.1.0 · 1 ene 2027 · publicada en la oficial

Reúne todo lo trabajado en dev desde la 1.0.0 (1.1.0-dev.1 a dev.25, abajo con su detalle) y **Ecos**, que deja de estar en prueba.

- **Novedades** de la 1.1.0 en español e inglés, con la demostración de Ecos.
- Ecos ya sale en la oficial: barra del gráfico, clic derecho, tarjeta de Plus, recorrido y Nexus Pixel. Sigue siendo de Plus en adelante.
- Empiezan a funcionar en la oficial los enlaces para compartir, el reporte de fallas y su aviso al creador.

Agregado el mismo 1 ene 2027, sin cambiar de número (así lo pidió él):

- **Mi seguimiento, color de cada moneda**: en lugar del punto con brillo, una barrita delgada en la orilla izquierda, igual en los tres estilos, claro y oscuro, en PC, tablet y celular, y también en la ruleta del celular. Crece al elegir el color con una luz suave que recorre la fila una vez, se recoge al quitarlo y entra en cascada al abrir la lista. Ya no hay animación repitiéndose de fondo. Los colores guardados no cambian.
- **Mi seguimiento, colores para elegir**: el rosa, que se confundía con el rojo, cambia por **blanco** (en modo claro se ve negro; cambia solo con el tema). Las monedas que ya estaban en rosa lo conservan hasta que se les elija otro.
- **Dibujar sin marco**: al elegir una herramienta ya no aparece el marco amarillo alrededor del gráfico. El aviso de arriba sigue diciendo qué tocar y cómo cancelar.
- **Seleccionar un dibujo ya no mueve la barra de arriba**: se quitó el botón «Borrar» que aparecía junto a Deshacer y Rehacer y, si no cabía, mandaba los botones a otra fila. Un dibujo se elimina desde su propia barra o con la tecla Supr.

## 1.1.0-dev.25 · en dev

- Términos y privacidad: si la ventana ya está abierta, pasa a la otra parte sin volver a cargarse ni parpadear.

## 1.1.0-dev.24 · en dev

- **Se quitó la barra de saldo** de abajo del gráfico (PC), con todo lo que dependía de ella: su ventana para escribir el capital, la pregunta que salía al conectar el exchange, su lugar en el recorrido y en las imágenes de presentación, y la respuesta de Nexus Pixel, que ahora lleva a Nexus Lens.
- El saldo se ve en **Nexus Lens**, con lo disponible y lo abierto. La calculadora de riesgo sigue tomando ese saldo como capital. Lo que cada quien tenía guardado no se borra.

## 1.1.0-dev.23 · en dev

- **Cursores «Estrella» y «Órbita» fluidos**: la estrella y el punto son ahora el cursor del sistema, así que van pegados al mouse aunque la app esté ocupada. El halo, el anillo con su luna, la estela y las chispas se conservan, en una capa chica. Antes se pintaban en un lienzo del tamaño de la pantalla que se borraba en cada cuadro.
- Con el mouse quieto el cursor deja de gastar: la luna de «Órbita» frena suave a los 5 segundos y sigue en cuanto mueves. En modo claro se distinguen mejor el punto, el anillo y las marcas.
- **Tema Espacial más ligero**: se conservan las estrellas en movimiento y el brillo de los botones activos, pero ya no obligan a repintar toda la pantalla 60–120 veces por segundo.
- **Al elegir el estilo Espacial la app ya no se queda lenta**: las animaciones de entrada del gráfico, aunque ya habían terminado, dejaban copias del gráfico a pantalla completa. Se ven igual.

## 1.1.0-dev.22 · en dev

- En inglés ya se traducen también los capítulos del recorrido y los rótulos de las tablas del simulador en el celular.
- **Compartir** en PC pasa a la barra de abajo, junto a Discord, solo como icono: la barra del gráfico queda libre. En celular y tablet sigue en el menú del gráfico.

## 1.1.0-dev.21 · en dev

- **Compartir gráfico**: botón en la barra (PC), menú del gráfico (celular y tablet) y clic derecho. Saca una imagen limpia del gráfico con cuatro marcos de espacio (Espacio, Estrellas, Constelación y Horizonte) en horizontal, vertical e historia. Con sesión crea un enlace con vista previa para X, WhatsApp y Telegram, que abre esa moneda y temporalidad en VORTEX. Alertas y operaciones no salen si no se eligen. Los enlaces se borran cuando quieras y solos a los 180 días.
- **VORTEX en inglés**: Configuración › Idioma. Traduce pantallas, avisos de la app, texto del gráfico, fechas y respuestas de la IA. En español la app no descarga ni hace nada de más. Las noticias y los avisos que manda el servidor con la app cerrada siguen en español.
- **Términos y privacidad**: términos de uso, aviso de privacidad, pagos y riesgo, en español e inglés, dentro de la app y en su página. Al iniciar sesión y al pagar se dice qué se acepta, cada cuánto se cobra y que no hay reembolsos.
- **Página de presentación** (`/conoce` y `/about`) e **imagen al compartir** el enlace de VORTEX.
- **Reporte automático de fallas**: si algo se rompe en la app de alguien, el creador lo ve en Desarrollador › Fallas de la app y recibe un aviso. Sin nombre, correo, moneda ni montos.

## 1.1.0-dev.20 · en dev

- **Barra derecha de PC, ordenada por lo que hace cada icono**: Mi seguimiento, Alertas, Noticias y Radar; luego las herramientas con plan juntas (Screener, IA, Nova Bot Lab y Nexus Lens); abajo, el editor de código y, tras una línea, cuenta, tema y ajustes. Así la luz de lo que pide plan pasa de una herramienta a otra sin interrupciones.
- **Las dos barras de PC, un poco más grandes**: la derecha y la de dibujo, con sus iconos. En ventanas bajitas o con muchos favoritos los botones se encogen para que quepan todos. Los iconos de dibujo quedan centrados en una sola línea.
- **Efecto al pasar el mouse**: el icono de sol/luna ahora crece como los demás, y el efecto sigue al cursor también si se desplaza la barra.
- Celular y tablet no cambian.

## 1.1.0-dev.19 · en dev

- **Planes**: el texto ya no habla del «fondo de galaxia», que se quitó; ahora dice que lo que brilla al tocarlo se desbloquea con un plan.

## 1.1.0-dev.18 · en dev

- **Celular acostado, secciones a todo el ancho**: se quitó la columna del título a la izquierda. El título es un renglón chico junto a los controles y el contenido usa toda la pantalla.
- **Seguimiento**: buscador y botones en un renglón; la lista es una tabla con logo, gráfica, precio y cambio. **Noticias**: pestañas junto al título y notas en dos columnas. IA, Screener, Alertas, Nexus Lens y Configuración se acomodaron igual (Configuración, en dos columnas).
- **Ventanas completas**: Ajustes de indicadores, Aspecto, Saldo, Nueva lista, Crear screener, Gravedad Cero y los avisos de novedad caben en la pantalla con sus botones a la vista. Antes «Aceptar» y «Cancelar» quedaban cortados.
- **Gráfico acostado**: los nombres de los indicadores ya no se enciman con la cápsula ni con los paneles de abajo; si no caben, siguen en otra columna. La cápsula nunca tapa el precio. Ecos usa una barra más bajita.
- **Minimal en claro**: se ven los iconos de «Añadir activo» y «Conectar exchange», y el título de la tarjeta de Nexus Pixel (salían blanco sobre gris y negro sobre morado).
- Parado, en tablet y en PC no cambia el acomodo.

## 1.1.0-dev.17 · en dev

- **Animación al elegir el estilo de la app**, en celular, tablet y PC, y en claro y oscuro. Cada una nace en la miniatura que tocas: en **Clásico** la miniatura crece hasta ser la app, con un filo de luz azul y una línea de precio que cruza la pantalla; en **Minimal** una línea fina se traza y se abre como cortina; en **Espacial** las estrellas se estiran a velocidad luz y el estilo llega por un portal con su órbita.
- Respeta «reducir movimiento»; en rendimiento Ligero es más corta. Lo que llega de otro dispositivo sigue entrando directo.
- **Más fluida**, también la de claro y oscuro: mientras dura la animación, el gráfico y el cielo de atrás esperan y al terminar se ponen al día. Ningún precio se pierde.

## 1.1.0-dev.16 · en dev

- **Recuento del año, primera parte: los datos** (`recap.js`). Con la sesión iniciada, VORTEX empieza a contar tiempo de uso por día y hora, activos, temporalidades, indicadores y secciones más vistos, dibujos, alertas, preguntas a la IA, repeticiones, operaciones de Gravedad Cero y trades del exchange conectado. Nunca montos, precios ni textos.
- Se guarda en la cuenta y se suman PC, tablet y celular. Con la app abierta pero sin tocarla más de 10 minutos, ese tiempo va aparte.
- No hay pantalla nueva: el recuento se presentará al final del año. Explicado en Configuración › Seguridad y privacidad › Qué datos usamos.

## 1.1.0-dev.15 · en dev

- **Celular acostado, gráfico a pantalla completa**: al abrir los indicadores y tocar «expandir» en el gráfico o en un panel, la barra de la derecha se guarda deslizándose y el gráfico toma todo el ancho. El botón de minimizar la regresa. Parado, en tablet y en PC no cambia.
- El botón sale también cuando no hay osciladores abajo, y el aviso ya dice cómo regresar en el celular (antes pedía la tecla Esc).

## 1.1.0-dev.14 · en dev

- **Celular acostado, rehecho**: la barra es el mismo dock de cuando está parado (cápsula de cristal y brillo solo en la sección abierta), de pie y a la derecha. Antes la burbuja azul cubría toda la barra y salían Bots y Radar, que no son del celular.
- **Más gráfico**: la cápsula de herramientas se queda sola a la izquierda, y moneda, precio, temporalidad e indicadores van en un renglón.
- **Secciones a todo el alto**: sin encabezado (Alertas, tema y Ajustes pasan a la barra). El título va a la izquierda y el contenido a la derecha; en Seguimiento, los botones y el buscador se quedan a la vista mientras recorres la lista.
- **Ventanas acomodadas**: libro de órdenes, Operar y Gravedad Cero salen a un lado del gráfico; Indicadores y Dibujar, centrados; el chat de IA usa todo el alto. En la bienvenida de Gravedad Cero ya se alcanza el botón de empezar.
- **Gravedad Cero, aviso «↑ TP» / «↓ SL»**: cuando caía en el mismo lugar que la etiqueta del trade quedaba tapado y no se podía tocar. Ahora se acomoda junto a ella.

## 1.1.0-dev.13 · en dev

- **Tema Espacial, cielo infinito**: las estrellas ya no se reinician. Antes se volvían a acomodar todas cada vez que cambiaba el tamaño de la ventana, se giraba el celular o se movía el diseño de gráficos; ahora siguen su camino, también al cerrar y volver a abrir. Se deslizan más suave y su brillo no se repite.
- **Estilo de la app**: Clásico, Minimal y Espacial se eligen con una miniatura de la app en cada estilo, en claro u oscuro según el tema.
- **Avisos, «Dónde te avisamos»**: logos oficiales de VORTEX y de Discord, más grandes.

## 1.1.0-dev.12 · en dev

- **Ruleta de Mi seguimiento (celular)**: con el gráfico abierto, el botón «Seguimiento» de la barra de abajo enseña la moneda que estás viendo. Desliza el dedo sobre él hacia arriba o hacia abajo y sale una ruleta con tus monedas, en el orden de tu lista; al soltar se abre la que quedó en medio.
- **Con impulso**: un gesto corto pasa a la siguiente, uno largo recorre varias, y con el dedo en la orilla de la pantalla sigue girando sola.
- **Dejar presionado** el botón deja la ruleta abierta para girarla con calma y tocar la moneda. Un toque normal abre la lista, como siempre.
- Cada renglón lleva logo, sección, color, precio y cambio de 24 h. Se adapta a Clásico, Minimal y Espacial, claro y oscuro, y al celular acostado. PC y tablet no cambian.
- El gráfico se cambia una sola vez, al soltar.

## 1.1.0-dev.11 · en dev

- **Todas las señales, en todos tus dispositivos**: Screener, grandes oportunidades de Nexus Pixel, tus propios screeners y Atlas se encienden para tu cuenta. Lo que enciendes o apagas en uno vale en todos; gana el último cambio.
- **Abrir la app ya no apaga avisos**: por un momento, antes de leer tu cuenta y tu plan, se le decía al servidor que todo estaba apagado.
- **Aviso nuevo al entrar y al salir de un trade** de tu exchange conectado, también en los dispositivos con VORTEX cerrada (lo detecta la app abierta en cualquiera de ellos).
- **Los bots no avisan en el celular**, porque ahí no sale Nova Bot Lab. En PC, tablet y Discord sigue igual.

## 1.1.0-dev.10 · en dev

- **Los avisos llegan a todos los dispositivos de tu cuenta** que tengan las notificaciones activadas, aunque VORTEX esté cerrada en ellos. Antes cada dispositivo solo conocía las alertas que tenía la última vez que se abrió: una alerta creada en la PC no avisaba en el celular.
- **También desde Brave en PC**: aunque ese navegador bloquee los avisos con la app cerrada, las alertas que creas ahí ya llegan a tus otros dispositivos.
- **Un pico que solo vio la app abierta** también se avisa en los demás, una sola vez.
- **El registro que caduca se renueva solo** al abrir la app. Antes se volvía a mandar el mismo, ya muerto, y los avisos no regresaban.
- **Un dispositivo que se registra antes de tener la sesión lista** se liga solo a tu cuenta.
- Discord, Telegram y el webhook salen una vez por cuenta, no una por dispositivo.
- En Avisos se ve cuántos dispositivos de tu cuenta los reciben, y «Probar › Ahora» manda la prueba a todos.
- El servidor de avisos se publica desde `main`: hasta entonces, en dev solo cambia la app.

## 1.1.0-dev.9 · en dev

- **Interruptor nuevo en toda la app**: indicadores, ajustes de cada indicador, Avisos, Personalización, dibujos, Caja inteligente, Atlas, Screener, bots, exchange, Operar, Gravedad Cero, noticias, libro, riesgo y Nexus Pixel usan el mismo botón: la bolita se desliza y aparece una palomita. Antes había siete diseños distintos.
- **Se adapta a cada tema**: en claro, gris y negro; en Clásico oscuro, azul; en Minimal oscuro, blanco; en Espacial, morado y azul.
- **Se ve deslizarse siempre**, también en las secciones que se vuelven a armar al tocarlo. En «En el gráfico», el indicador apagado sale de la lista después de deslizarse.
- En modo claro ya se lee el texto de «Enviar a Discord solo…» (era blanco sobre azul pálido).
- Respeta «reducir movimiento». Diseño basado en un interruptor de alexruix (Uiverse.io, licencia MIT).

## 1.1.0-dev.8 · en dev

- **Barra derecha (PC), lo Pro bloqueado**: ya no hay marco alrededor del icono. La luz tiñe el propio trazo, justo donde está el mouse, y corre por la orilla de la barra a su altura con un resplandor que entra desde ese borde. En la barra de la tablet y la de abajo del celular, el icono se tiñe un momento al tocarlo.

## 1.1.0-dev.7 · en dev

- **Brillo de lo Pro en la barra derecha (PC)**: ahora es un cuadrado redondeado, como en los demás botones, en lugar de un círculo. El icono bajo el mouse manda y los vecinos apenas se iluminan.

## 1.1.0-dev.6 · en dev

- **Funciones Pro bloqueadas, sin fondo de galaxia**: se ven igual que las demás. Al acercar el mouse se enciende su borde del lado por donde llega el cursor y la luz lo sigue; al alejarse se apaga. En celular y tablet dan un destello al tocarlas. Tocarlas sigue abriendo los planes.
- Aplica en la barra del gráfico, la barra derecha, el menú de indicadores («Pro de VORTEX» y sus tarjetas), los Nova Nexus y Crear screener, en los tres estilos y en modo claro. La sección «Nova Nexus ©» conserva su fondo espacial.
- **Menos consumo**: ya no hay estrellas animadas todo el tiempo en los botones bloqueados; con el mouse quieto no se dibuja nada.

## 1.1.0-dev.5 · en dev

- **Abrir VORTEX en el celular y la tablet**: con la red del aparato apenas despertando, la primera apertura después de una versión nueva fallaba y no abría nada; había que cerrarla y volver a abrirla. La copia guardada ya sirve desde la primera vez.
- **Ya no se reinicia sola al abrir**: cuando otro aparato (casi siempre la PC) cambiaba un ajuste, la app se recargaba a medio abrir. Ahora lo toma sin recargar.
- **Red lenta**: si un archivo tarda más de 4 s, todos salen de lo guardado; antes la pantalla podía quedarse vacía hasta 20 s.

## 1.1.0-dev.4 · en dev

- **Barra de arriba del gráfico en Safari (PC)**: al cambiar el ancho de la ventana, los botones se acomodan siempre; a veces se quedaban con los nombres completos y no cabían.
- **Gravedad Cero (PC)**: el aviso de un objetivo fuera de la vista («↑ TP») ya no queda encima de la columna de precios, donde la mitad no respondía al clic.

## 1.1.0-dev.3 · en dev

- **Aviso de conexión**: «Sin conexión · reintentando» ya no sale cada 20 segundos. En BingX, acciones, forex y dominancia la app se marcaba como desconectada aunque los precios siguieran llegando. Ahora solo avisa si de verdad no llega ningún precio por ningún camino, una sola vez, y se quita solo.
- **Conexión**: un mercado con pocas operaciones ya no se corta y se reabre cada 12 s; el respaldo entra aunque el tiempo real falle rápido; en PC la conexión se mantiene con la ventana minimizada, y en celular se rehace al volver.
- **Menos consumo**: las fuentes sin tiempo real ya no vuelven a bajar todas las velas cada 20 s.
- **Colores**: al elegir un color, grosor o estilo de un dibujo el panel se queda abierto; se cierra al tocar el gráfico o el mismo botón. También el color de cada moneda en Mi seguimiento.

## Ecos · publicado en la 1.1.0

- **Ecos** (botón en la barra del gráfico; en celular y tablet, en el menú de la cápsula): toma el tramo actual, por ejemplo «expansión bajista + rango», y busca en 1, 2, 5 años o toda la historia de ese activo los momentos con la misma forma.
- **Encima del gráfico**: la franja donde terminó la mitad de los casos, el recorrido típico y, al elegir una fecha, las velas de aquella vez sobre las de hoy con lo que pasó después.
- **Ir a esa fecha**: el gráfico viaja a ese momento, con la forma de hoy dibujada encima, y se pasa de un eco a otro.
- **Tu propio tramo**: se arrastran los bordes, o se busca desde cualquier zona del pasado. Filtros: misma tendencia (nube de 100) y misma zona de precio.
- También en el **clic derecho** sobre el gráfico.
- **Plan Plus en adelante**: en Gratis sale bloqueado y abre los planes; sin sesión no sale; si el plan termina, se cierra. Está en la tarjeta de Plus, en el recorrido, en Novedades y en lo que sabe Nexus Pixel.
- **Novedad con demostración**: una ventana que se puede tocar, una vez por cuenta y con velas de ejemplo.
- Es historia, no una señal: compara siempre contra lo normal de la moneda y dice cuando no hay ventaja o hay pocos casos.

## 1.0.0 · 29 dic 2026 · primera versión oficial

Con ella empieza la numeración pública: la oficial solo cambia cuando se junta un conjunto grande de mejoras aprobadas; el trabajo diario va en dev como 1.1.0-dev.N. Lo anterior (3.x) queda abajo como historial interno.

- **Barra de arriba del gráfico por grupos (PC)**: Indicadores, Velas, Plantillas y Diseño; Liquidaciones, Ecos y Libro; Repetición y Operar; Dibujar, Deshacer y Rehacer. Si la ventana es angosta quedan los iconos, siempre completos.
- **Cambio de tema con animación**: al pasar a oscuro, la noche se abre en círculo desde el botón, con una corona de luz y estrellas; al pasar a claro, amanece con un halo cálido. En PC, tablet y celular, también cuando lo pide Nexus Pixel. Respeta «reducir movimiento».
- **Opacidad dentro de la paleta**: al elegir un color en indicadores, scripts, Aspecto del gráfico, dibujos, Atlas o Nexus Pixel, debajo sale su opacidad con el porcentaje. Se arrastra o se escribe, de 1 en 1. En la fila queda solo el color.
- **Más colores con opacidad**: la línea y el texto de cualquier dibujo, el fondo de los textos, las formas de los scripts y las zonas y el SL de Atlas.
- **Volumen**: ya no se pinta de gris cuando las velas tienen una opacidad menor a 100 %.
- **Nada parpadea**: al elegir un color o una opción, la misma cajita se actualiza en su lugar en vez de cerrarse y volverse a abrir (dibujos, paleta de colores).
- **Cambios en vivo**: color, opacidad y grosor se deslizan en el gráfico mientras se eligen, sin esperar a soltar: velas, fondo, cuadrícula, cursor, líneas, indicadores, scripts, dibujos y Atlas. Con la paleta abierta, la ventana de ajustes deja ver el gráfico nítido. Cancelar también regresa deslizándose.
- **Deshacer**: el primer Ctrl+Z después de cambiar algo de un dibujo ya no se pierde.
- **Menos trabajo al arrastrar**: mover la opacidad de un dibujo se guarda al soltar, y cambiar el color de un indicador ya no lo recalcula.

### Arreglo del 30 dic 2026 (misma versión 1.0.0)

- **Abrir VORTEX en el celular y la tablet**: con la red del aparato apenas despertando, la primera apertura después de una versión nueva fallaba y no abría nada. Ya abre a la primera.
- **Ya no se reinicia sola al abrir** cuando otro aparato cambió un ajuste.
- **Red lenta**: si un archivo tarda más de 4 s, todos salen de lo guardado en lugar de dejar la pantalla vacía.

### Arreglo del 31 dic 2026 (misma versión 1.0.0)

- **Avisos en todos tus dispositivos**: alertas de precio y de indicador, movimientos bruscos, trades abiertos, Screener, grandes oportunidades de Nexus Pixel, tus screeners y Atlas llegan a cada dispositivo de tu cuenta con las notificaciones activadas, aunque VORTEX esté cerrada. Aviso nuevo al entrar y salir de un trade. Un registro caducado se renueva solo, Discord sale una vez por cuenta y los bots no avisan en el celular.

## 3.56.1 · 29 dic 2026

- **Panel de desarrollador en el celular**: se abre desde el menú de la cuenta, con botón para regresar. Sigue siendo solo de la cuenta del creador.
- **Ideas de los usuarios**: la fila ya no espera un segundo toque si la sesión tarda en cargar.
- **Modo claro**: los títulos de las ventanas y tarjetas del panel de desarrollador vuelven a leerse bien.

## 3.56.0 · 29 dic 2026

- **Panel de desarrollador**: ya no está en la barra derecha (PC) ni en la de la tablet; se abre desde el menú de la cuenta, debajo de «Tu plan», y solo existe en la cuenta del creador.
- **Buzón de ideas**: en Configuración › Tu opinión, cada quien puede sugerir una función, una mejora o avisar que algo falla (hasta 3 mensajes al día, con sesión). Solo lo lee el creador, en Desarrollador › Ideas de los usuarios.

## 3.55.0 · 29 dic 2026

Versión de estabilización: no agrega funciones ni cambia el diseño, las estrategias ni los planes.

### Corregido
- **Operar en tu exchange**: el tamaño de la orden respeta el contrato de cada exchange y las monedas que cotizan por miles; si el exchange tarda en contestar, la orden no se repite y la app te pide revisar; el apalancamiento se aplica en BingX y MEXC o te lo dice antes de enviar; en spot no se multiplica por el apalancamiento; stop y objetivo se validan según el lado.
- **Stop y objetivo de la orden real**: en Binance, Gate, HTX y MEXC viajaban en un formato que el exchange no reconoce y la entrada podía quedar sin stop. Ahora van como cada exchange los pide; si el stop no queda puesto, la app lo dice en grande, y si no se puede poner, pregunta antes de enviar.
- **MEXC**: poner o mover el stop desde el gráfico podía cerrar la posición al instante; ahora usa el stop propio de MEXC.
- **Modo de cobertura**: un cierre podía convertirse en una posición contraria; ahora siempre cierra.
- **KuCoin**: la orden salía con apalancamiento 1x sin importar el elegido.
- **Cancelar órdenes que esperan un precio** funciona en los exchanges que las manejan aparte.
- **Números escritos con comas** («97,500», «86,492.5») se entienden igual en toda la app: alertas, órdenes, simulador y Atlas.
- **Alertas**: se revisan aunque Binance no responda, también con picos que duran menos que una actualización, y el servidor ya no pierde avisos cuando muchas personas esperan el mismo precio.
- **Red lenta o que no contesta**: toda petición de datos tiene un tope de tiempo y pasa a otra fuente; la app instalada abre con su copia guardada en vez de quedarse en blanco.
- **Plan pagado**: si la base de datos falla al registrar el pago, se reintenta.
- **Nexus Lens**: Sortino y caída máxima en porcentaje bien calculados.
- **Almacenamiento lleno**: la app avisa en vez de dejar de guardar en silencio.
- **Pantallas angostas** (celulares de 320 px y paneles de PC): botones, pestañas y filtros completos, sin barras de desplazamiento sobre los botones.
- **Ventanas legibles**: «Crear alerta» y Ajustes en Clásico, y cinco menús de Espacial claro, dejaban ver el gráfico a través del texto.
- **Detalles**: la marca de la barra de tablet ya no queda sobre otro icono, y la sugerencia de Nexus Pixel sale siempre dentro de la pantalla.

### Interno
- Pruebas automáticas en cada Pull Request, búsqueda de credenciales y revisión mensual de las acciones de GitHub.
- Recorridos en navegador al día, prueba de red mala, de 24 tamaños de pantalla y entorno aislado de carga hasta 1,000 usuarios.
- Pruebas en Android, iPhone y iPad simulados, Firefox, WebKit, reglas de la base de datos, todos los botones en cada estilo y órdenes contra los contratos reales de cada exchange (sin enviarlas).

## 3.54 y anteriores

Ver `changelog.js`.
