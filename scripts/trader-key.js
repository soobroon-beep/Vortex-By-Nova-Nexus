// Llave que comparten el Motor y el Worker «vortex-trader» (y la que sella las llaves del exchange). Se derivan del secreto FIREBASE_SERVICE_ACCOUNT: no hay que crear ni copiar nada.
'use strict';
const crypto = require('crypto');
const derive = (sa, label) => sa ? crypto.createHmac('sha256', String(sa).trim()).update('vortex-trader:' + label).digest('hex') : '';
module.exports = {traderKey: sa => derive(sa, 'exec-v1'), sealKey: sa => derive(sa, 'seal-v1'), sign: (key, ts, body) => crypto.createHmac('sha256', key).update(ts + '.' + body).digest('hex')};
