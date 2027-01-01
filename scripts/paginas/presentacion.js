// Presentación de VORTEX (español e inglés). Solo lo que la app ya hace; nada de cifras inventadas ni promesas de ganancias.
// Los planes se describen sin precio: el precio y la moneda los da la app (plans.js y el servidor de pagos). Si cambia un plan en plans.js, se cambia aquí.
'use strict';
const es = {
  title: 'VORTEX · Terminal de trading con IA', desc: 'Gráficos, indicadores, alertas, simulador con precio real, screener, bots e IA en una sola pestaña. Gratis para empezar, en español.',
  h1: 'Todo tu trading en una sola pestaña', sub: 'VORTEX junta el gráfico, las alertas, las noticias, un simulador con precio real y una IA que te explica lo que ves. Funciona en tu PC, tu tablet y tu celular, sin instalar nada.',
  cta: 'Abrir VORTEX', cta2: 'Ver qué incluye', ctaNote: 'Gratis para empezar. Sin tarjeta.', shotAlt: 'VORTEX en una computadora: gráfico de BTC/USDT con herramientas de dibujo, lista de seguimiento y paneles', ex: 'Vista real de la app con precios de ejemplo.',
  bands: [
    {k: 'mov', t: 'El mismo gráfico en todos tus dispositivos', p: 'Lo que dibujas en la computadora aparece en tu celular. Tus listas, indicadores y alertas se guardan en tu cuenta.', l: ['Cripto de varios exchanges, acciones, índices, forex y materias primas', 'Más de 60 herramientas de dibujo e indicadores abiertos con su autor', 'Pega tus indicadores de Pine Script'], img: 'movil.webp', w: 780, h: 1688, alt: 'VORTEX en un celular con el gráfico a pantalla completa'},
    {k: 'sim', t: 'Practica sin arriesgar tu dinero', p: 'Gravedad Cero es un simulador con el precio real del mercado y dinero simulado. Cobra comisiones y deslizamiento para que se parezca a operar de verdad.', l: ['Órdenes a mercado, límite y stop', 'Repite el mercado del pasado, vela por vela', 'Calculadora de riesgo antes de entrar'], img: 'sim.webp', w: 1280, h: 765, alt: 'Gravedad Cero, el simulador de trading de VORTEX'},
    {k: 'sh', t: 'Comparte lo que ves', p: 'Convierte tu gráfico en una imagen lista para X, WhatsApp o tus historias, con tu idea escrita y un enlace que lo abre en VORTEX.', l: ['Tus posiciones y tu saldo no salen, a menos que tú lo elijas', 'Formato horizontal, vertical y de historia', 'Borra tus enlaces cuando quieras'], img: 'compartir.webp', w: 1200, h: 630, alt: 'Ejemplo de un gráfico compartido desde VORTEX'}
  ],
  incT: 'Qué incluye', incP: 'Empieza con Gratis y cambia cuando lo necesites. El precio en tu moneda lo ves dentro de la app.',
  plans: [
    {n: 'Gratis', s: 'Para aprender y seguir el mercado', l: ['Gráfico completo y dibujos', 'Hasta 5 indicadores y 3 alertas a la vez', 'Simulador y repetición del mercado', 'Noticias y calendario económico']},
    {n: 'Plus', s: 'Para quien opera seguido', l: ['Screener de señales en 1h y 4h', 'Mapa de liquidaciones', 'Varios gráficos en pantalla', 'Hasta 10 indicadores y 10 alertas']},
    {n: 'Infinity', s: 'VORTEX completa', l: ['IA que analiza tu gráfico y el día', 'Indicadores Nova Nexus', 'Nova Bot Lab para crear y probar bots', 'Nexus Lens para estudiar tus operaciones']}
  ],
  faqT: 'Preguntas frecuentes',
  faq: [
    ['¿Necesito instalar algo?', 'No. Abre la página y ya. Si quieres, tu navegador te deja agregarla a la pantalla de inicio para usarla como una app y recibir avisos.'],
    ['¿VORTEX guarda o mueve mi dinero?', 'No. VORTEX no es un exchange. Puedes conectar el tuyo con una llave de solo lectura para ver tu cuenta. Si decides operar desde VORTEX, cada orden va a tu exchange y solo sale cuando tú la confirmas. La llave nunca debe tener permiso de retiro.'],
    ['¿Las señales garantizan ganancias?', 'No. Son cálculos para ayudarte a estudiar el mercado y pueden fallar. La decisión y el riesgo son tuyos.'],
    ['¿Puedo cancelar cuando quiera?', 'Sí, desde la app y sin llamadas. Conservas tu plan hasta el final del periodo que pagaste. Los pagos no son reembolsables; los detalles están en <a href="/legal#pagos">Pagos</a>.']
  ],
  endT: 'Abre el gráfico y empieza'
};
const en = {
  title: 'VORTEX · AI-powered trading terminal', desc: 'Charts, indicators, alerts, a live-price simulator, screener, bots and AI in one tab. Free to start.',
  h1: 'All your trading in a single tab', sub: 'VORTEX brings together the chart, alerts, news, a simulator with live prices and an AI that explains what you are looking at. It runs on your computer, tablet and phone, with nothing to install.',
  cta: 'Open VORTEX', cta2: 'See what’s included', ctaNote: 'Free to start. No card needed.', shotAlt: 'VORTEX on a computer: BTC/USDT chart with drawing tools, watchlist and panels', ex: 'Real view of the app with sample prices.',
  bands: [
    {k: 'mov', t: 'The same chart on all your devices', p: 'What you draw on your computer shows up on your phone. Your lists, indicators and alerts are saved in your account.', l: ['Crypto from several exchanges, stocks, indices, forex and commodities', 'Over 60 drawing tools, plus open-source indicators credited to their authors', 'Paste your own Pine Script indicators'], img: 'movil.webp', w: 780, h: 1688, alt: 'VORTEX on a phone with the chart in full screen'},
    {k: 'sim', t: 'Practice without risking your money', p: 'Zero Gravity is a simulator with real market prices and simulated money. It charges fees and slippage so it feels like real trading.', l: ['Market, limit and stop orders', 'Replay past markets candle by candle', 'Risk calculator before you enter'], img: 'sim.webp', w: 1280, h: 765, alt: 'Zero Gravity, VORTEX’s trading simulator'},
    {k: 'sh', t: 'Share what you see', p: 'Turn your chart into an image ready for X, WhatsApp or your stories, with your idea written on it and a link that opens it in VORTEX.', l: ['Your positions and balance stay out unless you choose otherwise', 'Landscape, portrait and story formats', 'Delete your links whenever you want'], img: 'compartir.webp', w: 1200, h: 630, alt: 'Example of a chart shared from VORTEX'}
  ],
  incT: 'What’s included', incP: 'Start with Free and switch when you need to. You will see the price in your currency inside the app.',
  plans: [
    {n: 'Free', s: 'For learning and following the market', l: ['Full chart and drawings', 'Up to 5 indicators and 3 alerts at once', 'Simulator and market replay', 'News and economic calendar']},
    {n: 'Plus', s: 'For frequent traders', l: ['Signal screener on 1h and 4h', 'Liquidation map', 'Several charts on screen', 'Up to 10 indicators and 10 alerts']},
    {n: 'Infinity', s: 'All of VORTEX', l: ['AI that analyzes your chart and the day', 'Nova Nexus indicators', 'Nova Bot Lab to build and test bots', 'Nexus Lens to study your trades']}
  ],
  faqT: 'Frequently asked questions',
  faq: [
    ['Do I need to install anything?', 'No. Just open the page. If you like, your browser lets you add it to your home screen to use it as an app and get notifications.'],
    ['Does VORTEX hold or move my money?', 'No. VORTEX is not an exchange. You can connect yours with a read-only key to view your account. If you choose to trade from VORTEX, each order goes to your exchange and is only sent when you confirm it. The key should never have withdrawal permission.'],
    ['Do the signals guarantee profits?', 'No. They are calculations to help you study the market and they can fail. The decision and the risk are yours.'],
    ['Can I cancel whenever I want?', 'Yes, from the app and without calls. You keep your plan until the end of the period you paid for. Payments are non-refundable; details are under <a href="/legal-en#pagos">Payments</a>.']
  ],
  endT: 'Open the chart and start'
};
module.exports = {es, en};
