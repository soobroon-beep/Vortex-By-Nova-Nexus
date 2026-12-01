// La cuenta del creador de VORTEX: la marca el servidor en plans/{uid}.by = 'creador' (nadie la puede escribir desde la app).
// Ya no se guarda la huella de su correo en el repositorio público (con ella se podía comprobar si un correo era el suyo).
// Solo para crear la marca la primera vez existe el secreto opcional OWNER_SHA (sha-256 del correo en minúsculas).
'use strict';
const crypto = require('crypto');
async function ownerUid(admin, db) {
  try { const q = await db.collection('plans').where('by', '==', 'creador').limit(1).get(); if (!q.empty) return q.docs[0].id; } catch {}
  const sha = String(process.env.OWNER_SHA || '').trim().toLowerCase(); if (!/^[a-f0-9]{64}$/.test(sha)) return null;
  let page; do { const r = await admin.auth().listUsers(1000, page); page = r.pageToken; for (const u of r.users) if (u.email && crypto.createHash('sha256').update(u.email.trim().toLowerCase()).digest('hex') === sha) return u.uid; } while (page);
  return null;
}
module.exports = {ownerUid};
