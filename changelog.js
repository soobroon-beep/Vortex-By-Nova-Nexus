/* Novedades de VORTEX (la más reciente primero).
   SOLO hitos grandes: lanzamiento, IA, Nova Bot Lab, publicación con planes y un resumen de mejoras.
   Los arreglos y ajustes pequeños NO se anotan aquí: se suman al último bloque «Mejoras» sin crear versión nueva. */
/* Versión que se ve en la app. La oficial (main) empezó en 1.0.0 el 29 dic 2026, va en la 1.1.0 (1 ene 2027) y solo cambia al publicar un conjunto grande de mejoras ya aprobadas (1.1.0, 1.2.0…; 1.0.1 si es un arreglo urgente).
   En pruebas (dev) lleva la siguiente con su avance: 1.2.0-dev.1, -dev.2… (máximo 12 letras: lo revisan las reglas de la base de datos). */
window.CCT_VERSION = '1.2.0-dev.1';
window.CCT_CHANGELOG = [
  {v: '1.1.0', d: '1 ene 2027', t: 'Ecos, compartir tu gráfico y VORTEX en inglés', demo: 'eco', items: [
    'Ecos busca en la historia de un activo los momentos con la misma forma que tu gráfico, pone esas velas encima de las de hoy y te enseña qué pasó después. Incluido en Plus e Infinity. Es historia, no una señal.',
    'Comparte tu gráfico: una imagen con marco de VORTEX, tu idea escrita y un enlace que lo abre en la app. Listo para X, WhatsApp, Telegram o tus historias.',
    'VORTEX en inglés: se cambia en Configuración › Idioma.',
    'Celular: con el gráfico abierto, desliza el botón Seguimiento hacia arriba o hacia abajo y cambia de moneda con una ruleta.',
    'Celular acostado: diseño nuevo, con el gráfico a pantalla completa y cada sección a todo el ancho.',
    'Computadora: barras de iconos más grandes y ordenadas por grupos, y herramientas de arriba del gráfico que siempre caben completas.',
    'Elige tu estilo con una miniatura de la app: Clásico, Minimal y Espacial entran con su propia animación. El cielo de Espacial ya no se reinicia y los cursores Estrella y Órbita son más fluidos.',
    'Tus avisos llegan a todos los dispositivos de tu cuenta con notificaciones activadas, aunque VORTEX esté cerrada. También al entrar y salir de un trade.',
    'El saldo de tu exchange ahora se ve en Nexus Lens, con lo disponible y lo abierto.',
    'Interruptores nuevos en toda la app, conexión más estable y menor consumo.',
    'Términos, privacidad, pagos y aviso de riesgo en Configuración › Términos y privacidad.'
  ]},
  {v: '1.0.0', d: '29 dic 2026', t: 'Primera versión oficial', items: [
    'VORTEX llega a su versión 1.0.0: revisada función por función en computadora, tablet y celular.',
    'Al cambiar entre modo claro y oscuro, la noche o el amanecer se abren desde el botón que tocaste.',
    'Colores y opacidad en un solo lugar: al elegir un color aparece su opacidad con el porcentaje, en indicadores, dibujos y aspecto del gráfico.',
    'Lo que ajustas se ve en vivo: velas, fondo, líneas y dibujos cambian de forma gradual mientras eliges.',
    'Ventanas y menús más estables: se actualizan sin recargarse.',
    'Órdenes, stop, alertas y sincronización entre dispositivos reforzados.'
  ]},
  {pre: true, v: '3.54', d: '25 dic 2026', t: 'Gravedad Cero: simulador de trading', demo: 'gz', items: [
    'Opera con el precio real y dinero simulado, gratis en todos los planes. En PC está en la barra de abajo del gráfico; en celular y tablet, en el menú del gráfico.',
    'Órdenes a mercado, límite, stop y stop límite, con tamaño por riesgo, hasta 3 objetivos, stop a la entrada y stop dinámico. Todo se mueve arrastrando las líneas.',
    'Practica dentro de la Repetición en una sesión aparte: si retrocedes se deshace lo que pasó después, y al salir ves tu resumen.',
    'Rendimiento: curva de capital, aciertos, costos y una calificación de disciplina según tu riesgo y tu uso del stop.',
    'Cobra comisión, deslizamiento y financiación. Si una vela toca el stop y el objetivo, cuenta el stop.',
    'Sustituye a la cuenta demo de Operar: si la usabas, tu saldo y tu historial aparecen como la cuenta «Demo anterior».'
  ]},
  {pre: true, v: '3.53', d: '23 dic 2026', t: 'Crea tu propio screener', items: [
    'Arma tu screener con tus reglas o con un indicador que ya marque señales, y las monedas salen en el panel derecho.',
    'Con Infinity puedes decirle a la IA qué quieres encontrar y ella prepara las reglas.',
    'Guarda varios en tu cuenta y cambia entre ellos. El de Nova Nexus sigue por defecto.',
    'Avisos con la app cerrada cuando nace una señal nueva, en 1h y 4h.'
  ]},
  {pre: true, v: '3.52', d: '22 dic 2026', t: 'Radar Atlas', items: [
    'El plan de Atlas para todas tus monedas en una sola lista: cuáles tienen entrada, cuáles están por darla y cuáles conviene esperar.',
    'Avisos de Atlas con la app cerrada, solo de tus monedas y en las temporalidades que elijas.',
    'Marcador en vivo: cada entrada queda guardada con su resultado, ya con comisiones.',
    'Atlas explica en palabras qué marcó en el gráfico y por qué, con una vista nueva para celular.'
  ]},
  {pre: true, v: '3.51', d: '1 dic 2026', t: 'Seguridad reforzada', items: [
    'Nueva sección Configuración › Seguridad y privacidad: 10 capas de protección con su estado en vivo, qué datos usamos y para qué, exportar tus datos y eliminar tu cuenta.',
    'Bóveda cifrada por cuenta (AES-256-GCM): webhooks, tokens y la clave de «Tu IA» ya no se guardan legibles en la nube.',
    'Página blindada con una política de seguridad estricta: un código inyectado ya no puede ejecutarse.',
    'Límites anti-abuso en los servidores y reglas más estrictas en la base de datos.'
  ]},
  {pre: true, v: '3.50', d: '1 dic 2026', t: 'Versión estable', items: [
    'Tu posición real del exchange solo sale en el gráfico del mismo exchange y la misma moneda donde la abriste.',
    'Cada pestaña de gráficos guarda sus propios dibujos e indicadores (el aspecto del gráfico se comparte).',
    'Nuevo botón Rehacer junto a Deshacer (también Ctrl+Y).',
    'Todos los osciladores (RSI incluido) se desplazan como el gráfico: a los lados y arriba/abajo.',
    'Al irte hacia atrás, las velas viejas aparecen con una animación suave y, al llegar al principio de la historia, el gráfico se acomoda solo.',
    'Celular: el borde de cada panel se selecciona primero con un toque y luego se arrastra (ya no cambia de tamaño sin querer); sin la pestañita visible.',
    'El límite de indicadores de tu plan cuenta también tus propios indicadores (el volumen no cuenta).',
    'La paleta de velas se respeta al cambiar el fondo del gráfico; el ícono y la personalización son de tu cuenta, no del dispositivo.',
    'Nova Bot Lab: confirmación antes de apagar un bot, interruptores de Claudio, Felipe y Claudia arreglados, y limpieza de los bots que iban peor (archivados).'
  ]},
  {pre: true, v: '3.43', d: '19 nov 2026', t: 'Mejoras del gráfico', items: [
    'Recorrido de bienvenida interactivo: la primera vez que abres VORTEX te guía paso a paso por todas las funciones (gráfico, dibujo, IA y Nexus Pixel, Screener, Nexus Lens, Nova Bot Lab, estilos y planes), con su propia versión para celular. Puedes saltarlo y volver a verlo en Configuración › Acerca de.',
    'Diseño: hasta 10 gráficos en la misma pantalla. Primero eliges la moneda de cada gráfico, se abren con los indicadores de tu gráfico principal y luego eliges su plantilla (como el principal, una de tus plantillas o desde cero).',
    'Configuración › Acerca de: botón «Instalar aplicación en PC» o «en celular» según tu dispositivo.',
    'Conectores más limpios: una fila de iconos (Telegram, Webhook, Calendario, IA local) y al tocar uno se abre solo su configuración. Preferencias ahora vive dentro de su propio botón.',
    'Listas de seguimiento con emoji: al crear o editar una lista eliges su emoji (todos los del sistema y banderas) para distinguirlas de un vistazo.',
    'Pestañas del gráfico: arrástralas con el mouse para cambiarlas de lugar, o usa Mover a la izquierda / derecha (clic derecho; en celular, mantén presionada la pestaña).',
    'Arreglos: los menús de la barra izquierda ya no se animan dos veces y el aviso de conexión ya no parpadea «Conectando…» al volver a la app o cambiar de moneda.',
    'Mi seguimiento: varias listas (cripto, forex, acciones…) con el botón «Listas» arriba. Cada una guarda sus activos, secciones y colores.',
    'Ajustes de cada herramienta: niveles exactos. Escribe a mano la entrada, el stop loss y el take profit de Long/Short o el precio de cada punto de líneas, Fibonacci, rectángulos…',
    'Las plantillas de las herramientas guardan y aplican también el texto, no solo los colores.',
    'Bots que aprenden (Claudio, Felipe, Claudia 5 minutos): si pasan un día sin encontrar operación (6 h Claudia), bajan un poco su exigencia de confianza (nunca menos de 60 %) hasta volver a operar, y vigilan más monedas. Las reglas de riesgo no cambian y su historial se conserva.',
    'Arreglos: el Screener ya no se recarga al tocar el gráfico, la lista de seguimiento ya no parpadea, los iconos ya no se ven gigantes al restaurar la ventana y el tema Minimal ya no tiene botones blancos sin contraste.',
    'Configuración › Conectores: avisos a Telegram y a cualquier webhook (también con la app cerrada), calendario económico en Google Calendar (suscripción que se actualiza sola o .ics) e IA en tu computadora con Ollama o LM Studio en Tu IA.',
    'Nuevo bot en Nova Bot Lab: Claudia 5 minutos, gemela de Claudio (mismas reglas y la misma mejora automática) operando en velas de 5 minutos, con su propio historial.',
    'Ahora puedes dibujar sobre cualquier panel: oscilador, RSI, MACD y tus scripts.',
    'Configuración › Preferencias: cursor, cuenta atrás de la vela, aviso de conexión, confirmar antes de borrar, pantalla encendida, precio en la pestaña y hora y formato. Personalización queda solo para cómo se ve.',
    'Los botones de Estilo de la app tienen cada uno su propio estilo: Clásico, minimal y ESPACIAL (robótico).',
    'Avisos más simples: primero activas las notificaciones y se despliegan las opciones; eliges una sola vez qué te avisamos y al final dónde (VORTEX o Discord). En Discord eliges cuáles de esos avisos se envían.',
    'Nuevo en Avisos: volumen, vibración y horario sin sonido.',
    'En la PC con VORTEX minimizada los avisos llegan en su momento; ya no salen todos juntos al volver a abrirla.',
    'Las notificaciones muestran solo el icono de la app y el texto (sin el icono viejo de colores).',
    'Una sola etiqueta de precio en vivo; la cuenta atrás de la vela va dentro de ella.',
    'Aviso de conexión: naranja «Conectando», verde «En vivo» (y se quita) y rojo «Sin conexión».',
    'Todas las ventanas y menús aparecen con animación. Borrar una alerta ahora pide confirmación.',
    'Cursor nuevo «Órbita» y el cursor se puede cambiar también en el estilo Espacial. Espacial más fluido y 120 Hz en cualquier modo (también en Ligero).',
    'Personalización ordenada por secciones (Estilo y tema, Gráfico, Herramientas, Interfaz) con ajustes nuevos: cuenta atrás de la vela, aviso de conexión, confirmar antes de borrar, pantalla siempre encendida y precio en la pestaña.',
    'Nexus Pixel entiende lo que le pides: cambiar colores (velas, fondo, soportes y resistencias…), poner o quitar indicadores, cambiar temporalidad o moneda, cursor y tema; si falta el color te lo pregunta.',
    'Árbol de objetos: abajo a la izquierda, junto al imán, el candado y el ojo. Ve todos tus dibujos e indicadores, pásalos adelante o atrás, ocúltalos o bórralos.',
    'Al seleccionar un dibujo, la columna de precios marca sus niveles: inicio y fin de una línea, entrada, take profit y stop de un Long/Short, los extremos de un Fibonacci, etc.',
    'Tus colores guardados aparecen en todas las paletas de la app: dibujos, indicadores, velas y aspecto del gráfico.',
    'Los planes ya no salen al abrir: usa el gráfico libremente y solo verás los planes al tocar algo premium o desde tu perfil.',
    'Mantén presionado el clic derecho sobre el gráfico y mueve el ratón para acercar o alejar con suavidad (clic derecho corto = menú de siempre).',
    'El precio se mueve en vivo con cada operación del mercado, no cada 2 segundos.',
    'Lo premium se ve normal y solo al pasar el cursor aparece su brillo de galaxia; animaciones de Liquidaciones, Diseño y Nova Nexus más fluidas.',
    'Al conectar tu exchange puedes activar que su saldo llene la barra de la cuenta. Exchange y Tu IA solo salen con la sesión iniciada.',
    'Colores del mercado: 8 paletas alcista/bajista en Personalización para velas, volumen y variaciones en toda la app; se guardan en tu cuenta.',
    'Saldo de la cuenta como una píldora con tu % abajo del gráfico; al tocarla se abre la barra y sus ajustes.',
    'Tu exchange, Tu IA y tu historial de Nexus Lens son solo de tu cuenta: otra cuenta en el mismo navegador ya no los ve.',
    'Nexus Lens integrado con el mismo estilo de VORTEX, modo Ligero, zoom más suave y monedas más compactas en Mi seguimiento.'
  ]},
  {pre: true, v: '3.39', d: '17 nov 2026', t: 'VORTEX publicada: planes y precios', items: [
    'Página oficial pública de VORTEX.',
    'Tres planes: Gratis (todo el gráfico, dibujos, indicadores gratuitos, noticias y alertas), Plus e Infinity.',
    'Infinity con BingX: cuenta con el código YCXE5W y al menos $100 para activarlo (ese dinero es tuyo, para operar). Mientras recargas, 7 días de Plus. Para renovar cada mes basta con haber operado en los últimos 7 días.',
    'Pago seguro dentro de la app y precios en la moneda de tu país. Infinity también se activa gratis con tu cuenta de BingX y el código YCXE5W.',
    'Tu plan y la opción de mejorarlo están en tu perfil.'
  ]},
  {pre: true, v: '3.20', d: '11 nov 2026', t: 'Herramientas de trader profesional', items: [
    'Operar desde el gráfico, repetición de mercado, calculadora de riesgo, diario de trading, libro de órdenes, derivados en vivo y panel macro.',
    'Cada herramienta de dibujo con sus propios ajustes y plantillas, varias copias de un indicador y pestañas de gráficos independientes.',
    'Conecta tu exchange una sola vez y ve tus posiciones reales en el gráfico.',
    'Estilos Clásico, Minimal y Espacial.'
  ]},
  {pre: true, v: '3.4', d: '8 nov 2026', t: 'Nova Bot Lab', items: [
    'Crea bots con lenguaje natural, con un constructor visual o con tus indicadores, y pruébalos con backtest y paper trading.',
    'Varios bots encendidos a la vez, cada uno con su color, icono, curva de capital y operaciones en el gráfico.',
    'Agentes autónomos que aprenden solos y bots que se reentrenan cada noche.'
  ]},
  {pre: true, v: '2.4', d: '7 nov 2026', t: 'Inteligencia artificial', items: [
    'Nexus Pixel: tu asistente con IA dentro del gráfico. Conversa contigo, dibuja canales, soportes y rangos, y te ayuda en toda la app.',
    'Analizar gráfico con IA: lee tu gráfico y todos tus indicadores, y puedes seguir preguntándole.',
    'Briefing del día con noticias, calendario económico y tus indicadores.',
    'Laboratorio de indicadores: describe un indicador con tus palabras y la IA lo programa, lo valida y lo prueba.'
  ]},
  {pre: true, v: '1.0', d: '16 oct 2026', t: 'Lanzamiento de VORTEX', items: [
    'Gráfico en vivo, indicadores, herramientas de dibujo y tu indicador Nova Nexus.',
    'Mi seguimiento, noticias, Screener, alertas y Nexus Lens.',
    'Tus propios scripts de Pine Script en «Mis indicadores».',
    'Inicio de sesión con Google: todo se guarda en tu cuenta.'
  ]}
];
/* Lo marcado con dev: true solo se anuncia en pruebas; al publicarlo en la oficial se le quita la marca y se pone su fecha */
if (typeof location !== 'undefined' && !/^(dev\.|localhost$|127\.0\.0\.1$)/.test(location.hostname)) window.CCT_CHANGELOG = window.CCT_CHANGELOG.filter(r => !r.dev);
