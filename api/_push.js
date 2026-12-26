// Web Push (notificações no celular e no computador), grátis e sem dependências.
// Padrões: RFC 8291 (conteúdo cifrado aes128gcm) + RFC 8292 (VAPID, assinatura ES256).
// Chaves só na Vercel: VAPID_PUBLIC_KEY (pública, vai para o navegador) e VAPID_PRIVATE_KEY (secreta).
const crypto = require('crypto');
const { env, rpc, urlPublica } = require('./_lib');

const b64u = (b) => Buffer.from(b).toString('base64url');
const de64 = (s) => Buffer.from(String(s || ''), 'base64url');
const hmac = (k, d) => crypto.createHmac('sha256', k).update(d).digest();

const pushConfigurado = () => !!(env('VAPID_PUBLIC_KEY') && env('VAPID_PRIVATE_KEY'));

function chavePrivada() {
  const pub = de64(env('VAPID_PUBLIC_KEY'));
  return crypto.createPrivateKey({ key: { kty: 'EC', crv: 'P-256', d: env('VAPID_PRIVATE_KEY'), x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33, 65)) }, format: 'jwk' });
}

function vapid(endpoint) {
  const aud = new URL(endpoint).origin;
  const cab = b64u(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const corpo = b64u(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: env('VAPID_SUB') || 'https://abacaxy.vercel.app' }));
  const ass = crypto.sign('sha256', Buffer.from(cab + '.' + corpo), { key: chavePrivada(), dsaEncoding: 'ieee-p1363' });
  return 'vapid t=' + cab + '.' + corpo + '.' + b64u(ass) + ', k=' + env('VAPID_PUBLIC_KEY');
}

// cifra a mensagem para UM aparelho (cada inscrição tem a sua chave)
function cifrar(insc, texto) {
  const uaPub = de64(insc.p256dh), auth = de64(insc.auth);
  const ecdh = crypto.createECDH('prime256v1'); ecdh.generateKeys();
  const asPub = ecdh.getPublicKey(), segredo = ecdh.computeSecret(uaPub);
  const sal = crypto.randomBytes(16);
  const prkKey = hmac(auth, segredo);
  const ikm = hmac(prkKey, Buffer.concat([Buffer.from('WebPush: info\0'), uaPub, asPub, Buffer.from([1])])).subarray(0, 32);
  const prk = hmac(sal, ikm);
  const cek = hmac(prk, Buffer.concat([Buffer.from('Content-Encoding: aes128gcm\0'), Buffer.from([1])])).subarray(0, 16);
  const nonce = hmac(prk, Buffer.concat([Buffer.from('Content-Encoding: nonce\0'), Buffer.from([1])])).subarray(0, 12);
  const c = crypto.createCipheriv('aes-128-gcm', cek, nonce);
  const ct = Buffer.concat([c.update(Buffer.concat([Buffer.from(texto, 'utf8'), Buffer.from([2])])), c.final(), c.getAuthTag()]);
  const rs = Buffer.alloc(4); rs.writeUInt32BE(4096);
  return Buffer.concat([sal, rs, Buffer.from([asPub.length]), asPub, ct]);
}

async function enviarUm(insc, msg) {
  // O endpoint vem da inscrição do navegador (dado de cliente): só https PÚBLICO,
  // senão vira SSRF — o servidor POSTando na rede interna a cada aviso. Sem seguir
  // redirect pelo mesmo motivo (serviço de push legítimo não redireciona).
  if (!(await urlPublica(insc && insc.endpoint))) return 'invalido';
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 6000);
  try {
    const r = await fetch(insc.endpoint, { method: 'POST', redirect: 'manual', signal: ctl.signal,
      headers: { Authorization: vapid(insc.endpoint), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '86400', Urgency: 'high' },
      body: cifrar(insc, JSON.stringify(msg)) });
    if (r.status === 404 || r.status === 410) return 'expirou';
    return r.ok ? 'ok' : 'erro_' + r.status;
  } catch (_) { return 'falhou'; } finally { clearTimeout(t); }
}

// Envia os avisos pendentes da fila do banco. Chamado ao fim das ações que mexem em vídeos e dinheiro.
// Nunca derruba quem chamou: erros só viram contagem.
async function despachar() {
  if (!pushConfigurado()) return { enviados: 0, motivo: 'sem_chave' };
  let fila; try { fila = await rpc('abacaxi_push', { p_payload: { op: 'pegar' } }); } catch (_) { return { enviados: 0 }; }
  let enviados = 0; const tarefas = [];
  for (const n of fila || []) {
    const msg = { titulo: n.titulo, corpo: n.corpo || '', url: n.url || '/', tipo: n.tipo, tag: n.tipo + '-' + n.id };
    for (const insc of n.para || []) {
      tarefas.push(enviarUm(insc, msg).then((r) => {
        if (r === 'ok') enviados++;
        if (r === 'expirou' || r === 'invalido') return rpc('abacaxi_push', { p_payload: { op: 'expirou', endpoint: insc.endpoint } }).catch(() => {});
      }));
    }
  }
  await Promise.all(tarefas);
  return { enviados };
}

module.exports = { pushConfigurado, despachar, cifrar, enviarUm };
