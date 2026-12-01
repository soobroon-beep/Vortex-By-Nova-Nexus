/* Configuración pública de Firebase (no contiene secretos: la seguridad la dan las reglas de Firestore y los dominios autorizados).
   Proyecto: criptochart-bd774
   Pendiente en Firebase Console (una sola vez):
   - Authentication → Método de acceso → activar Google.
   - Authentication → Configuración → Dominios autorizados → añadir soobroon-beep.github.io
   - Firestore Database → crear la base y pegar las reglas de firestore.rules. */
window.CCT_FIREBASE = {
  apiKey: "AIzaSyDCPmWHev8zpRitGpyyqfxWhAe6rtZKHR4",
  authDomain: "criptochart-bd774.firebaseapp.com",
  projectId: "criptochart-bd774",
  storageBucket: "criptochart-bd774.firebasestorage.app",
  messagingSenderId: "803196219118",
  appId: "1:803196219118:web:c1a525dc60f0478d5e0dff",
  // App Check (anti-bots, gratis): «clave del sitio» de reCAPTCHA registrada en Firebase Console › App Check (proveedor Fraud Defense).
  // Vacía = apagado (todo funciona igual). Ver INSTALL.md › Seguridad.
  appCheckSiteKey: "6Ld9VTwuAAAAAPeqocnX3faoKEQn5vi0vPk7Hb4Y" // reCAPTCHA (Fraud Defense / Enterprise) «VORTEX App Check» — clave PÚBLICA del sitio; registrada en Firebase › App Check
};
