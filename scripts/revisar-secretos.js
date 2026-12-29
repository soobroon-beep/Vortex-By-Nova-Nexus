/* Busca credenciales escritas por error en los archivos del repositorio (es PÚBLICO). Sale con error si encuentra alguna y nunca imprime el valor.
   node scripts/revisar-secretos.js */
const {execSync} = require('child_process'), fs = require('fs');
const RULES = [['Stripe', /\b[sr]k_live_[A-Za-z0-9]{16,}/], ['GitHub', /\bgh[pousr]_[A-Za-z0-9]{30,}|\bgithub_pat_[A-Za-z0-9_]{40,}/], ['Groq', /\bgsk_[A-Za-z0-9]{40,}/], ['Anthropic', /\bsk-ant-[A-Za-z0-9_-]{30,}/], ['OpenAI', /\bsk-(proj-)?[A-Za-z0-9_-]{40,}/], ['Cerebras', /\bcsk-[a-z0-9]{40,}/], ['Pollinations', /\bsk_[A-Za-z0-9]{28,}/],
  ['Telegram', /\b\d{8,12}:AA[A-Za-z0-9_-]{32,}/], ['Discord webhook', /discord(?:app)?\.com\/api\/webhooks\/\d{17,}\/[\w-]{50,}/], ['Llave privada', /-----BEGIN (?:RSA |EC )?PRIVATE KEY-----\\?n?[A-Za-z0-9+/=\\n\s]{200,}/], ['AWS', /\bAKIA[0-9A-Z]{16}\b/], ['Google (servidor)', /"private_key_id"\s*:\s*"[0-9a-f]{30,}"/]];
const files = execSync('git ls-files', {encoding: 'utf8', maxBuffer: 1 << 26}).split('\n').filter(f => f && !/^(vendor|oss|icons|fonts)\//.test(f) && /\.(m?js|json|ya?ml|toml|md|html|css|txt|pine|rules|sh|py)$/.test(f)); let n = 0;
for (const f of files) { let t; try { t = fs.readFileSync(f, 'utf8'); } catch { continue; } for (const [name, re] of RULES) { const m = re.exec(t); if (m) { n++; console.log(`✗ ${f}:${t.slice(0, m.index).split('\n').length} · parece una credencial de ${name}`); } } }
console.log(n ? `${n} posibles credenciales. Quítalas y cámbialas en su servicio.` : `Sin credenciales en ${files.length} archivos.`); process.exit(n ? 1 : 0);
