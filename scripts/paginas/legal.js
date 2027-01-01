// Textos legales de VORTEX (español e inglés). Los arma scripts/paginas.js en legal.html y legal-en.html.
// Regla: solo se escribe lo que la app hace de verdad. Si cambia qué datos se guardan, los cobros o los proveedores, se cambia aquí y se vuelve a generar.
// Formato de cada sección: [título, [párrafo | [lista] …]]
'use strict';
const D = require('./datos.json');
const who = {
  es: (D.nombre ? `${D.nombre}, titular de VORTEX by Nova Nexus` : 'VORTEX by Nova Nexus') + (D.domicilio ? `, con domicilio en ${D.domicilio}` : ''),
  en: (D.nombre ? `${D.nombre}, owner of VORTEX by Nova Nexus` : 'VORTEX by Nova Nexus') + (D.domicilio ? `, located at ${D.domicilio}` : '')
};
const contact = {
  es: (D.correo ? `Escríbenos a <a href="mailto:${D.correo}">${D.correo}</a>. También` : 'Escríbenos') + ' desde la app, en Configuración › Tu opinión › Sugerir una función, o en el servidor de Discord de Nova Nexus (Configuración › Discord).',
  en: (D.correo ? `Write to <a href="mailto:${D.correo}">${D.correo}</a>. You can also reach us` : 'Reach us') + ' from the app, under Settings › Your feedback › Suggest a feature, or on the Nova Nexus Discord server (Settings › Discord).'
};
const es = {
  title: 'Términos y privacidad', desc: 'Términos de uso, aviso de privacidad, pagos y cancelaciones, y aviso de riesgo de VORTEX.', upd: 'Vigente desde el ' + D.vigencia.es, idx: 'Contenido',
  parts: [
    {id: 'terminos', t: 'Términos de uso', sum: 'VORTEX es una herramienta para ver y estudiar el mercado. No te dice qué hacer con tu dinero: lo decides tú y el riesgo es tuyo.', s: [
      ['Qué es VORTEX', [`VORTEX (vortex-nexus.pages.dev) es una terminal de trading en línea que ofrece ${who.es} («VORTEX», «nosotros»). Incluye gráficos, indicadores, alertas, noticias, un simulador, un laboratorio de bots, análisis con inteligencia artificial y, si tú la conectas, una vista de tu cuenta en un exchange.`, 'VORTEX no es un exchange, una casa de bolsa, un banco, un fondo ni un asesor en inversiones. No recibe, guarda ni administra dinero o criptomonedas de nadie.']],
      ['Aceptación y edad', ['Al usar VORTEX, iniciar sesión o pagar un plan aceptas estos términos, el aviso de privacidad, las reglas de pagos y el aviso de riesgo de esta página. Si no estás de acuerdo, no uses el servicio.', 'Debes tener al menos 18 años, o la mayoría de edad de tu país si es mayor, y poder operar legalmente donde vives.']],
      ['Tu cuenta', ['Puedes usar las funciones gratuitas sin cuenta. Para guardar tu trabajo y usar los planes inicias sesión con Google. Tú respondes por lo que se haga desde tu cuenta: cuida tu acceso y avísanos si crees que alguien más entró.', 'La cuenta es personal. No la vendas, rentes ni compartas para que varias personas usen un mismo plan.']],
      ['Señales, IA y bots', ['Las señales, indicadores, zonas, screeners, «grandes oportunidades», lecturas de la IA y resultados de bots son cálculos automáticos con fines informativos y educativos. Pueden estar equivocados, llegar tarde o no llegar.', 'No son asesoría financiera, legal ni fiscal, ni una recomendación personalizada: no conocemos tu situación ni tus objetivos. Las pruebas históricas y el simulador usan supuestos; un buen resultado pasado o simulado no garantiza que se repita.']],
      ['Conectar tu exchange', ['Conectar un exchange es opcional. Usa una llave de API sin permiso de retiro; para ver tu cuenta basta una de solo lectura. VORTEX nunca te pedirá la contraseña de tu exchange ni tu frase de recuperación.', 'Si activas el permiso para operar, cada orden que confirmas, y los ajustes automáticos que tú enciendes (por ejemplo, mover un stop), se envían a tu exchange en tu nombre. Puede haber retrasos, rechazos, deslizamiento o fallas del exchange, de tu conexión o de VORTEX. Revisa siempre tus posiciones directamente en tu exchange.']],
      ['Uso permitido', ['No puedes:', ['usar VORTEX para algo ilegal, manipular mercados o engañar a otras personas;', 'copiar, revender, descompilar o extraer el código, los indicadores Nova Nexus o los datos del servicio;', 'saltarte los límites de los planes, crear cuentas en serie o automatizar consultas masivas;', 'atacar, sobrecargar o buscar fallas de seguridad sin permiso (si encuentras una, avísanos);', 'hacerte pasar por VORTEX o decir que garantizamos ganancias.']]],
      ['Lo que compartes', ['Cuando creas un enlace de un gráfico, la imagen y el texto que agregues quedan a la vista de cualquiera que tenga el enlace. Sigues siendo dueño de lo tuyo y nos das permiso para guardarlo y mostrarlo mientras el enlace exista. Puedes borrarlo cuando quieras; si no, se borra solo a los 180 días.', 'Podemos quitar contenido que sea ilegal, ofensivo, engañoso o que invada derechos de otros. Cualquier persona puede reportar un enlace desde su página.']],
      ['Propiedad y código abierto', ['El nombre VORTEX, su logotipo, su diseño, los indicadores Nova Nexus y el código propio pertenecen a VORTEX. Te damos un permiso personal, limitado y revocable para usar el servicio.', 'Los indicadores de la sección «Comunidad» son de sus autores y conservan su licencia original (MIT, MPL-2.0 o Apache-2.0). Los créditos y el código están en <a href="/oss-creditos.txt">oss-creditos.txt</a>. TradingView, Pine Script, BingX, Binance y las demás marcas son de sus dueños; VORTEX no está afiliado ni respaldado por ellos, salvo la relación de referidos con BingX que se explica en Pagos.']],
      ['Datos y servicios de terceros', ['Los precios, noticias, calendarios y datos de mercado vienen de exchanges y otras fuentes públicas. Algunos llevan retraso y pueden tener errores o dejar de estar disponibles. No los uses como única fuente para decidir una operación.']],
      ['Disponibilidad y cambios', ['Trabajamos para que VORTEX esté siempre disponible, pero no prometemos que funcione sin interrupciones ni errores, ni que los avisos lleguen siempre o a tiempo. Podemos mejorar, cambiar o retirar funciones. Si quitamos algo esencial de un plan que ya pagaste, te avisaremos y podrás cancelarlo.']],
      ['Responsabilidad', ['En la medida en que la ley lo permita, VORTEX se ofrece «tal como está» y no respondemos por pérdidas de trading, ganancias que no se dieron, datos perdidos o daños indirectos por usar o no poder usar el servicio. Si la ley nos hace responsables de algo, el total se limita a lo que pagaste a VORTEX en los 12 meses anteriores.', 'Nada aquí limita los derechos que la ley te da como consumidor ni la responsabilidad que legalmente no se puede excluir.']],
      ['Cierre de cuenta', ['Puedes eliminar tu cuenta y tus datos en Configuración › Seguridad y privacidad. Si tienes un plan de pago, cancélalo antes. Podemos suspender una cuenta que incumpla estos términos o ponga en riesgo a otros; cuando se pueda, avisaremos primero y explicaremos el motivo.']],
      ['Cambios a estos textos', ['Si cambiamos algo importante lo anunciaremos en la app con la nueva fecha antes de que aplique. Si sigues usando VORTEX después de esa fecha, aceptas la versión nueva.']],
      ['Ley aplicable', ['Estos términos se rigen por las leyes de México. Ante un desacuerdo, primero escríbenos para resolverlo. Si eres consumidor puedes acudir a la Procuraduría Federal del Consumidor (Profeco) o a la autoridad de tu país, y conservas los derechos que tu ley local no permita quitar.']],
      ['Contacto', [contact.es]]
    ]},
    {id: 'privacidad', t: 'Aviso de privacidad', sum: 'Guardamos lo necesario para que tu VORTEX funcione igual en todos tus dispositivos. No vendemos datos ni usamos rastreadores de publicidad.', s: [
      ['Responsable', [`El responsable de tus datos personales es ${who.es}. ${contact.es}`]],
      ['Qué datos usamos', [[
        '<b>Cuenta:</b> nombre, correo, foto e identificador de tu cuenta de Google.',
        '<b>Lo que configuras:</b> listas, dibujos, indicadores, scripts, alertas, bots, plantillas y preferencias.',
        '<b>Conexiones que tú agregas:</b> llaves de API de tu exchange o de tu IA y enlaces de Discord o Telegram. Se guardan cifradas.',
        '<b>Datos de tu exchange</b> (saldo, posiciones, operaciones), solo si lo conectas. Son datos patrimoniales: al conectar tu cuenta das tu consentimiento expreso para mostrártelos.',
        '<b>Plan y pagos:</b> tu plan, fechas e identificadores de Stripe y, si usas el referido, tu UID de BingX. VORTEX nunca ve ni guarda tu tarjeta.',
        '<b>Avisos:</b> el identificador de notificaciones de cada dispositivo donde las activas.',
        '<b>Uso de la app:</b> tipo de dispositivo, idioma, zona horaria, versión, secciones abiertas y tiempo de uso. Si iniciaste sesión, ligado al identificador de tu cuenta.',
        '<b>Fallas:</b> cuando algo se rompe, el mensaje del error, en qué archivo y sección, versión, navegador y tipo de dispositivo. Sin tu cuenta ni tu correo, y tapando cualquier dato que parezca personal.',
        '<b>Lo que nos escribes</b> en «Sugerir una función» y lo que publicas al compartir un gráfico.'
      ], 'No pedimos datos sensibles, como salud, religión u opiniones políticas. No los escribas en los campos de texto.']],
      ['Para qué los usamos', ['Finalidades necesarias para darte el servicio:', ['crear tu cuenta y sincronizar tu trabajo entre dispositivos;', 'mostrarte mercados, calcular indicadores y enviarte los avisos que pediste;', 'comprobar tu plan, cobrar y dar soporte;', 'proteger el servicio contra abusos y corregir fallas;', 'cumplir obligaciones legales.'], 'Finalidad adicional: entender, con la estadística de uso, qué mejorar. Si no quieres que usemos tus datos para esto, escríbenos; no afecta tu servicio.']],
      ['Con quién se comparten', ['No vendemos ni rentamos tus datos. Los tratan por nosotros, solo para operar VORTEX:', [
        '<b>Google (Firebase):</b> inicio de sesión, base de datos y protección contra bots.',
        '<b>Cloudflare:</b> página, servidores, avisos e IA.',
        '<b>GitHub:</b> tareas automáticas y respaldos cifrados.',
        '<b>Stripe:</b> cobros, recibos y correos de pago.',
        '<b>Proveedores de IA</b> (entre ellos Groq, Google, Mistral, OpenRouter, Cerebras y Pollinations): reciben tu pregunta y lo que pides analizar, sin tu nombre ni tu correo. Si usas tu propia llave, aplica la política de ese proveedor.',
        '<b>BingX:</b> solo si pides Infinity por referido, para comprobar tu UID.',
        '<b>Los exchanges, Discord o Telegram</b> que tú conectes.'
      ], 'Varios de estos proveedores están fuera de México, principalmente en Estados Unidos. También podemos entregar datos si una autoridad competente lo exige conforme a la ley.']],
      ['En tu dispositivo', ['VORTEX usa el almacenamiento del navegador para recordar tus ajustes, tu sesión y abrir rápido. No usamos cookies de publicidad. Si borras los datos del sitio, lo que no estaba en tu cuenta se pierde.']],
      ['Cuánto tiempo los guardamos', [['Datos de tu cuenta: mientras la tengas. Al eliminarla se borran; en los respaldos cifrados desaparecen a más tardar en 90 días.', 'Gráficos compartidos: hasta que los borres o 180 días.', 'Reportes de fallas: 90 días desde la última vez que ocurrieron.', 'Registros de pago: el tiempo que exijan las leyes fiscales y de comercio.']]],
      ['Tus derechos', ['Puedes acceder a tus datos, rectificarlos, cancelarlos u oponerte a su uso (derechos ARCO), revocar tu consentimiento y limitar su uso. En la app puedes exportarlos y eliminar tu cuenta tú mismo, en Configuración › Seguridad y privacidad y Datos.', 'Para lo demás, escríbenos desde el correo de tu cuenta y dinos qué derecho quieres ejercer y sobre qué datos. Te responderemos en un máximo de 20 días hábiles y, si procede, lo haremos efectivo dentro de los 15 siguientes. Es gratis.', 'Si crees que no respetamos tus derechos puedes acudir a la Secretaría Anticorrupción y Buen Gobierno, en México. Si vives en la Unión Europea, el Reino Unido u otro lugar con ley propia, también tienes los derechos que esa ley te dé, entre ellos la portabilidad y acudir a tu autoridad local.']],
      ['Seguridad', ['Usamos conexiones cifradas, reglas que solo dejan a tu sesión leer tus datos, cifrado AES-256 para llaves y tokens, y respaldos diarios cifrados. Ningún sistema es invulnerable: si ocurre un incidente que te afecte de forma importante, te avisaremos.']],
      ['Menores de edad', ['VORTEX no es para menores de 18 años y no recabamos sus datos a sabiendas. Si crees que un menor abrió una cuenta, avísanos y la eliminaremos.']],
      ['Cambios a este aviso', ['Los cambios se publicarán en esta página con su fecha y, si son importantes, también en la app.']]
    ]},
    {id: 'pagos', t: 'Pagos, renovación y cancelación', sum: 'Cancelas cuando quieras y conservas tu plan hasta el final de lo que ya pagaste. Los pagos no son reembolsables.', s: [
      ['Precio', ['El plan Gratis no cuesta. El precio de Plus e Infinity, su moneda y si es mensual o anual se muestran en la app antes de pagar y en la página de pago de Stripe. Fuera de México el precio se convierte a tu moneda; tu banco puede cobrar comisiones propias.']],
      ['Renovación automática', ['Los planes de pago se renuevan solos, cada mes o cada año, el mismo día en que los contrataste y por el monto que viste al pagar, hasta que los canceles. Al pagar das tu consentimiento para esos cobros.', 'Antes de cada renovación te avisamos por correo, con al menos cinco días naturales de anticipación, la fecha y el monto del cobro.']],
      ['Cómo cancelar', ['En la app, abre tu plan y toca «Cancelar renovación». Es inmediato, sin llamadas ni penalización. No se te vuelve a cobrar y sigues teniendo tu plan hasta el final del periodo pagado.', 'Eliminar la app o cerrar sesión no cancela tu suscripción.']],
      ['Reembolsos', ['Los pagos <b>no son reembolsables</b>. Como es contenido digital que se activa al momento, no se devuelven periodos ya iniciados, ni completos ni en parte, aunque no los uses o canceles antes de que terminen. Para conocer VORTEX sin pagar están el plan Gratis y el simulador.', 'Solo hay devolución si te cobramos dos veces o por un error nuestro, si no te entregamos el plan que pagaste, o cuando la ley de tu país te dé ese derecho. Esa parte no se puede quitar por contrato.']],
      ['Cambiar de plan', ['Si pasas de Plus a Infinity, o de mensual a anual, hoy pagas la diferencia: se descuenta lo que ya pagaste y no has usado.']],
      ['Si falla el cobro', ['Stripe lo vuelve a intentar unos días mientras conservas tu plan. Si no se logra, tu cuenta regresa a Gratis. Tus dibujos, indicadores y bots se conservan.']],
      ['Cambios de precio', ['Si sube el precio te avisaremos al menos 30 días antes y el nuevo monto aplicará en tu siguiente renovación. Puedes cancelar antes sin costo.']],
      ['Pruebas gratis', ['Las pruebas no piden tarjeta ni se convierten en un cobro. Al terminar, tu cuenta vuelve a Gratis. Se ofrecen a ciertas cuentas y pueden cambiar.']],
      ['Infinity por referido de BingX', ['Puedes tener Infinity sin pagarnos si abres tu cuenta de BingX con nuestro código, cumples el saldo mínimo para activarlo y sigues activo, según las condiciones que muestra la app. Ese dinero es tuyo y está en BingX, no en VORTEX.', '<b>Te lo decimos claro:</b> BingX nos paga una comisión por las operaciones de las cuentas referidas. No estás obligado a usar BingX, y no operes más solo para conservar el plan. BingX puede no estar disponible en tu país; revisa sus condiciones.']]
    ]},
    {id: 'riesgo', t: 'Aviso de riesgo', sum: 'Operar puede hacerte perder todo tu dinero. Usa solo lo que puedas permitirte perder.', s: [
      ['Lo que debes saber antes de operar', [[
        'Las criptomonedas, el forex, las acciones y los derivados cambian de precio rápido. Puedes perder parte o todo lo que inviertes.',
        'El apalancamiento multiplica ganancias y pérdidas: un movimiento pequeño en tu contra puede liquidar tu posición.',
        'Un stop loss ayuda, pero no garantiza el precio de salida si el mercado salta o no hay liquidez.',
        'Los activos virtuales no son moneda de curso legal en México y no los respaldan el Gobierno Federal ni el Banco de México. Las operaciones hechas no se pueden deshacer y su valor es volátil.',
        'Ningún indicador, IA, bot o persona puede asegurar ganancias. Desconfía de quien lo prometa, incluso si dice hablar por VORTEX.',
        'Un resultado en el simulador o en una prueba histórica puede ser muy distinto con dinero real.'
      ], 'Las decisiones y los impuestos que generen son tu responsabilidad. Si tienes dudas, consulta a un profesional autorizado en tu país.']],
      ['Si el trading te está afectando', ['Si operas para recuperar pérdidas, usas dinero que necesitas o sientes que no puedes parar, detente y habla con alguien de confianza o con un profesional. Practicar en Gravedad Cero no pone dinero en riesgo.']]
    ]}
  ]
};
const en = {
  title: 'Terms and privacy', desc: 'Terms of use, privacy notice, payments and cancellation, and risk notice for VORTEX.', upd: 'Effective ' + D.vigencia.en, idx: 'Contents', note: 'This is a translation for your convenience. If it differs from the Spanish version, the Spanish version applies, unless your local law says otherwise.',
  parts: [
    {id: 'terminos', t: 'Terms of use', sum: 'VORTEX is a tool for viewing and studying the market. It does not tell you what to do with your money: you decide, and the risk is yours.', s: [
      ['What VORTEX is', [`VORTEX (vortex-nexus.pages.dev) is an online trading terminal provided by ${who.en} (“VORTEX”, “we”). It includes charts, indicators, alerts, news, a simulator, a bot lab, AI analysis and, if you connect it, a view of your exchange account.`, 'VORTEX is not an exchange, broker, bank, fund or investment adviser. It does not receive, hold or manage anyone’s money or crypto.']],
      ['Acceptance and age', ['By using VORTEX, signing in or paying for a plan, you accept these terms, the privacy notice, the payment rules and the risk notice on this page. If you disagree, do not use the service.', 'You must be at least 18, or the age of majority in your country if higher, and be legally allowed to trade where you live.']],
      ['Your account', ['You can use the free features without an account. To save your work and use the plans, you sign in with Google. You are responsible for what happens in your account: protect your access and tell us if you think someone else got in.', 'Accounts are personal. Do not sell, rent or share yours so that several people use one plan.']],
      ['Signals, AI and bots', ['Signals, indicators, zones, screeners, “big opportunities”, AI readings and bot results are automated calculations for information and education. They can be wrong, arrive late or not arrive.', 'They are not financial, legal or tax advice, nor a personalized recommendation: we do not know your situation or goals. Backtests and the simulator rely on assumptions; good past or simulated results do not guarantee they will repeat.']],
      ['Connecting your exchange', ['Connecting an exchange is optional. Use an API key without withdrawal permission; a read-only key is enough to view your account. VORTEX will never ask for your exchange password or recovery phrase.', 'If you enable trading, every order you confirm, and the automatic adjustments you turn on (for example, moving a stop), are sent to your exchange on your behalf. Delays, rejections, slippage or failures of the exchange, your connection or VORTEX can occur. Always check your positions directly on your exchange.']],
      ['Acceptable use', ['You may not:', ['use VORTEX for anything illegal, manipulate markets or deceive others;', 'copy, resell, decompile or extract the code, the Nova Nexus indicators or the service’s data;', 'bypass plan limits, create accounts in bulk or automate mass requests;', 'attack, overload or probe the service for vulnerabilities without permission (if you find one, tell us);', 'impersonate VORTEX or claim that we guarantee profits.']]],
      ['What you share', ['When you create a chart link, the image and any text you add are visible to anyone with the link. You keep ownership of your content and allow us to store and display it while the link exists. You can delete it at any time; otherwise it is deleted after 180 days.', 'We may remove content that is illegal, offensive, misleading or that infringes someone’s rights. Anyone can report a link from its page.']],
      ['Ownership and open source', ['The VORTEX name, logo, design, Nova Nexus indicators and our own code belong to VORTEX. We grant you a personal, limited and revocable license to use the service.', 'Indicators in the “Community” section belong to their authors and keep their original license (MIT, MPL-2.0 or Apache-2.0). Credits and source are in <a href="/oss-creditos.txt">oss-creditos.txt</a>. TradingView, Pine Script, BingX, Binance and other marks belong to their owners; VORTEX is not affiliated with or endorsed by them, except for the BingX referral relationship explained under Payments.']],
      ['Third-party data and services', ['Prices, news, calendars and market data come from exchanges and other public sources. Some are delayed, and they may contain errors or become unavailable. Do not rely on them as your only source for a trade.']],
      ['Availability and changes', ['We work to keep VORTEX available, but we do not promise it will run without interruptions or errors, or that alerts will always arrive or arrive on time. We may improve, change or remove features. If we remove something essential from a plan you already paid for, we will tell you and you can cancel it.']],
      ['Liability', ['To the extent the law allows, VORTEX is provided “as is” and we are not liable for trading losses, missed profits, lost data or indirect damages from using or being unable to use the service. If the law makes us liable for something, the total is limited to what you paid VORTEX in the previous 12 months.', 'Nothing here limits your statutory consumer rights or any liability that cannot legally be excluded.']],
      ['Closing your account', ['You can delete your account and data under Settings › Security and privacy. If you have a paid plan, cancel it first. We may suspend an account that breaks these terms or puts others at risk; where possible we will warn you first and explain why.']],
      ['Changes to these texts', ['If we change something important, we will announce it in the app with the new date before it applies. If you keep using VORTEX after that date, you accept the new version.']],
      ['Governing law', ['These terms are governed by the laws of Mexico. If there is a disagreement, write to us first so we can resolve it. Consumers may contact Mexico’s consumer protection agency (Profeco) or the authority in their country, and keep any rights their local law does not allow to be waived.']],
      ['Contact', [contact.en]]
    ]},
    {id: 'privacidad', t: 'Privacy notice', sum: 'We keep what is needed for your VORTEX to work the same on all your devices. We do not sell data or use advertising trackers.', s: [
      ['Who is responsible', [`The controller of your personal data is ${who.en}. ${contact.en}`]],
      ['What data we use', [[
        '<b>Account:</b> name, email, photo and identifier from your Google account.',
        '<b>What you set up:</b> lists, drawings, indicators, scripts, alerts, bots, templates and preferences.',
        '<b>Connections you add:</b> API keys for your exchange or your AI, and Discord or Telegram links. They are stored encrypted.',
        '<b>Exchange data</b> (balance, positions, trades), only if you connect it. This is financial data: by connecting your account you expressly consent to our showing it to you.',
        '<b>Plan and payments:</b> your plan, dates and Stripe identifiers and, if you use the referral, your BingX UID. VORTEX never sees or stores your card.',
        '<b>Notifications:</b> the notification identifier of each device where you enable them.',
        '<b>App usage:</b> device type, language, time zone, version, sections opened and time spent. If you are signed in, it is linked to your account identifier.',
        '<b>Errors:</b> when something breaks, the error message, the file and section, version, browser and device type. Without your account or email, and masking anything that looks personal.',
        '<b>What you write to us</b> in “Suggest a feature” and what you publish when sharing a chart.'
      ], 'We do not ask for sensitive data such as health, religion or political opinions. Please do not write it in text fields.']],
      ['What we use it for', ['Purposes needed to provide the service:', ['creating your account and syncing your work across devices;', 'showing you markets, calculating indicators and sending the alerts you asked for;', 'verifying your plan, charging and giving support;', 'protecting the service against abuse and fixing errors;', 'meeting legal obligations.'], 'Additional purpose: understanding, through usage statistics, what to improve. If you do not want us to use your data for this, write to us; it does not affect your service.']],
      ['Who it is shared with', ['We do not sell or rent your data. These providers process it for us, only to run VORTEX:', [
        '<b>Google (Firebase):</b> sign-in, database and bot protection.',
        '<b>Cloudflare:</b> website, servers, notifications and AI.',
        '<b>GitHub:</b> automated tasks and encrypted backups.',
        '<b>Stripe:</b> charges, receipts and payment emails.',
        '<b>AI providers</b> (including Groq, Google, Mistral, OpenRouter, Cerebras and Pollinations): they receive your question and what you ask to analyze, without your name or email. If you use your own key, that provider’s policy applies.',
        '<b>BingX:</b> only if you request Infinity by referral, to verify your UID.',
        '<b>The exchanges, Discord or Telegram</b> you connect.'
      ], 'Several of these providers are outside Mexico, mainly in the United States. We may also disclose data if a competent authority lawfully requires it.']],
      ['On your device', ['VORTEX uses browser storage to remember your settings and session and to open quickly. We do not use advertising cookies. If you clear the site’s data, anything not saved in your account is lost.']],
      ['How long we keep it', [['Account data: while you have an account. Deleting it erases the data; it disappears from encrypted backups within 90 days.', 'Shared charts: until you delete them, or 180 days.', 'Error reports: 90 days from the last time they occurred.', 'Payment records: as long as tax and commercial law requires.']]],
      ['Your rights', ['You can access, correct, delete or object to the use of your data, withdraw consent and limit its use. In the app you can export it and delete your account yourself, under Settings › Security and privacy and Data.', 'For anything else, write to us from your account’s email and tell us which right you want to exercise and over which data. We will answer within 20 business days and, if applicable, act on it within the following 15. It is free.', 'If you believe we have not respected your rights, you can contact Mexico’s Secretaría Anticorrupción y Buen Gobierno. If you live in the European Union, the United Kingdom or another place with its own law, you also have the rights that law gives you, including portability and complaining to your local authority.']],
      ['Security', ['We use encrypted connections, rules that only let your session read your data, AES-256 encryption for keys and tokens, and encrypted daily backups. No system is invulnerable: if an incident affects you significantly, we will let you know.']],
      ['Minors', ['VORTEX is not for people under 18 and we do not knowingly collect their data. If you think a minor opened an account, tell us and we will delete it.']],
      ['Changes to this notice', ['Changes will be posted on this page with their date and, if important, in the app too.']]
    ]},
    {id: 'pagos', t: 'Payments, renewal and cancellation', sum: 'Cancel whenever you want and keep your plan until the end of what you already paid for. Payments are non-refundable.', s: [
      ['Price', ['The Free plan costs nothing. The price of Plus and Infinity, the currency and whether it is monthly or yearly are shown in the app before you pay and on Stripe’s payment page. Outside Mexico the price is converted to your currency; your bank may charge its own fees.']],
      ['Automatic renewal', ['Paid plans renew automatically, every month or every year, on the day you subscribed and for the amount you saw when paying, until you cancel. By paying you consent to those charges.', 'Before each renewal we email you, at least five calendar days in advance, with the date and amount of the charge.']],
      ['How to cancel', ['In the app, open your plan and tap “Cancel renewal”. It is immediate, with no calls and no penalty. You will not be charged again and you keep your plan until the end of the paid period.', 'Deleting the app or signing out does not cancel your subscription.']],
      ['Refunds', ['Payments are <b>non-refundable</b>. Because this is digital content activated immediately, periods already started are not refunded, in full or in part, even if you do not use them or cancel before they end. The Free plan and the simulator let you try VORTEX without paying.', 'We only refund duplicate charges or our own mistakes, plans you paid for and did not receive, and cases where your country’s law gives you that right. That part cannot be waived by contract.']],
      ['Changing plans', ['If you move from Plus to Infinity, or from monthly to yearly, you pay the difference today: what you already paid and have not used is deducted.']],
      ['If a charge fails', ['Stripe retries for a few days while you keep your plan. If it still fails, your account returns to Free. Your drawings, indicators and bots are kept.']],
      ['Price changes', ['If the price goes up we will tell you at least 30 days in advance and the new amount will apply at your next renewal. You can cancel before then at no cost.']],
      ['Free trials', ['Trials do not ask for a card and never turn into a charge. When they end, your account returns to Free. They are offered to certain accounts and may change.']],
      ['Infinity through the BingX referral', ['You can have Infinity without paying us if you open your BingX account with our code, meet the minimum balance to activate it and stay active, under the conditions shown in the app. That money is yours and stays at BingX, not at VORTEX.', '<b>To be clear:</b> BingX pays us a commission on trades made by referred accounts. You do not have to use BingX, and you should not trade more just to keep the plan. BingX may not be available in your country; check its terms.']]
    ]},
    {id: 'riesgo', t: 'Risk notice', sum: 'Trading can cost you all your money. Only use what you can afford to lose.', s: [
      ['What to know before trading', [[
        'Crypto, forex, stocks and derivatives change price quickly. You can lose part or all of what you invest.',
        'Leverage multiplies gains and losses: a small move against you can liquidate your position.',
        'A stop loss helps, but does not guarantee your exit price if the market gaps or there is no liquidity.',
        'Virtual assets are not legal tender in Mexico and are not backed by the federal government or Banco de México. Completed transactions cannot be reversed and their value is volatile.',
        'No indicator, AI, bot or person can guarantee profits. Be wary of anyone who promises them, even if they claim to speak for VORTEX.',
        'A result in the simulator or a backtest can be very different with real money.'
      ], 'Your decisions, and any taxes they create, are your responsibility. If in doubt, consult a licensed professional in your country.']],
      ['If trading is affecting you', ['If you trade to win back losses, use money you need or feel you cannot stop, pause and talk to someone you trust or to a professional. Practicing in Zero Gravity puts no money at risk.']]
    ]}
  ]
};
module.exports = {es, en};
