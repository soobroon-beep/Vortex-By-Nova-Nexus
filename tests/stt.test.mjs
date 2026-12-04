// Voz → texto de Nexus Pixel (worker/push-alerts.mjs): Whisper en Groq primero, Cloudflare de respaldo, y sin «Gracias por ver el video» en silencio.
import test from 'node:test'; import assert from 'node:assert/strict';
import {sttChain, sttCleanText} from '../worker/push-alerts.mjs';
const audio = Buffer.from('x'.repeat(400)).toString('base64');
test('usa Whisper de Groq con idioma español y vocabulario de VORTEX', async () => {
  let sent = null;
  const r = await sttChain({PIXEL_GROQ_KEY: 'k'}, {audio, mime: 'audio/webm;codecs=opus'}, async (url, o) => { sent = {url, fd: o.body}; return {ok: true, json: async () => ({text: ' Dibuja el canal de BTC '})}; });
  assert.equal(r.text, 'Dibuja el canal de BTC'); assert.match(sent.url, /audio\/transcriptions/);
  assert.equal(sent.fd.get('language'), 'es'); assert.equal(sent.fd.get('model'), 'whisper-large-v3-turbo'); assert.match(sent.fd.get('prompt'), /stop loss/);
});
test('si Groq falla, usa Whisper de Cloudflare', async () => {
  const env = {GROQ_KEY: 'k', AI: {run: async (m, i) => { assert.equal(m, '@cf/openai/whisper-large-v3-turbo'); assert.equal(i.language, 'es'); return {text: 'pon una alerta en ETH'}; }}};
  const r = await sttChain(env, {audio, mime: 'audio/mp4'}, async () => ({ok: false, status: 429}));
  assert.equal(r.text, 'pon una alerta en ETH'); assert.match(r.via, /Cloudflare/);
});
test('sin nada configurado: null para que la app use el respaldo', async () => { assert.equal((await sttChain({}, {audio})).text, null); });
test('descarta lo que Whisper inventa en el silencio', () => { assert.equal(sttCleanText('Gracias por ver el video.'), ''); assert.equal(sttCleanText('Subtítulos realizados por la comunidad de Amara.org'), ''); assert.equal(sttCleanText('gracias, ahora dibuja'), 'gracias, ahora dibuja'); });
