// Secretos del Worker «vortex-trader» (solo lo usa deploy-trader-worker.yml, que los manda a Cloudflare sin mostrarlos)
'use strict';
const K = require('./trader-key.js'), sa = process.env.FIREBASE_SERVICE_ACCOUNT, admin = require('firebase-admin'); admin.initializeApp({credential: admin.credential.cert(JSON.parse(sa))});
require('./owner.js').ownerUid(admin, admin.firestore()).then(uid => { if (!uid) throw new Error('sin cuenta del creador'); process.stdout.write(JSON.stringify({TRADER_KEY: K.traderKey(sa), TRADER_SEAL: K.sealKey(sa), OWNER_UID: uid})); process.exit(0); }).catch(e => { console.error(String(e.message || e).slice(0, 100)); process.exit(1); });
