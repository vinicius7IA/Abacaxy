// Utilitários compartilhados das funções serverless (Vercel, Node 18+). Sem dependências.
// Segredos vivem só em variáveis de ambiente da Vercel — nunca no frontend.
const crypto = require('crypto');

const env = (k) => process.env[k] || '';

function sign(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const mac = crypto.createHmac('sha256', env('SESSION_SECRET')).update(body).digest('base64url');
  return body + '.' + mac;
}

function verify(token) {
  if (!token || !env('SESSION_SECRET')) return null;
  const [body, mac] = String(token).split('.');
  if (!body || !mac) return null;
  const good = crypto.createHmac('sha256', env('SESSION_SECRET')).update(body).digest('base64url');
  const a = Buffer.from(mac), b = Buffer.from(good);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  const data = JSON.parse(Buffer.from(body, 'base64url').toString());
  return data.exp > Date.now() ? data : null;
}

function bearer(req) {
  const h = req.headers['authorization'] || '';
  return h.startsWith('Bearer ') ? h.slice(7) : '';
}

function safeEqual(a, b) {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

// Chama uma função RPC do Supabase usando a chave pública (anon) + chave de API do Abacaxi.
// As tabelas têm RLS sem policies: só as funções SECURITY DEFINER acessam os dados.
async function rpc(fn, args) {
  const url = env('SUPABASE_URL');
  if (!url) throw Object.assign(new Error('supabase_nao_configurado'), { status: 503 });
  const r = await fetch(url + '/rest/v1/rpc/' + fn, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: env('SUPABASE_ANON_KEY'), Authorization: 'Bearer ' + env('SUPABASE_ANON_KEY') },
    body: JSON.stringify({ p_key: env('ABACAXI_API_KEY'), ...args }),
  });
  const text = await r.text();
  if (!r.ok) throw Object.assign(new Error('supabase_' + r.status + ': ' + text.slice(0, 200)), { status: 502 });
  return text ? JSON.parse(text) : null;
}

function send(res, status, body) {
  res.status(status).setHeader('Cache-Control', 'no-store').json(body);
}

module.exports = { env, sign, verify, bearer, safeEqual, rpc, send };
