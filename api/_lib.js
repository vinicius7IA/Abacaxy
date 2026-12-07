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
  let data; try { data = JSON.parse(Buffer.from(body, 'base64url').toString()); } catch (_) { return null; }
  return data && typeof data.exp === 'number' && data.exp > Date.now() ? data : null;
}

// Origem do pedido para o limite de tentativas: HMAC do IP (o IP puro nunca é guardado).
function origem(req) {
  const ip = String(req.headers['x-real-ip'] || req.headers['x-vercel-forwarded-for'] || (req.headers['x-forwarded-for'] || '').split(',')[0] || (req.socket && req.socket.remoteAddress) || 'sem-ip').trim();
  return crypto.createHmac('sha256', env('SESSION_SECRET') || 'abacaxy').update('ip:' + ip).digest('base64url').slice(0, 32);
}

// Bloqueia endereços internos (evita usar o servidor para acessar a rede interna ao baixar imagens por link).
const dns = require('dns').promises;
const net = require('net');
function ipInterno(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  const x = ip.toLowerCase();
  if (x.startsWith('::ffff:')) return ipInterno(x.slice(7));
  return x === '::1' || x === '::' || x.startsWith('fc') || x.startsWith('fd') || x.startsWith('fe80');
}
async function urlPublica(u) {
  let url; try { url = new URL(u); } catch (_) { return false; }
  if (url.protocol !== 'https:' || url.username || url.password) return false;
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (/^(localhost|.*\.local|.*\.internal)$/i.test(host)) return false;
  if (net.isIP(host)) return !ipInterno(host);
  try { const ips = await dns.lookup(host, { all: true }); return ips.length > 0 && ips.every((r) => !ipInterno(r.address)); } catch (_) { return false; }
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

// Imagens: grava no Supabase Storage (bucket público abacaxy-midia). A escrita exige o header x-abacaxy-key,
// conferido por uma policy do banco contra private.api_keys — sem service_role no servidor.
const MIMES = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };
const MAX_IMG = 10 * 1024 * 1024;
function mimeDosBytes(b) {
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.slice(0, 4).toString() === 'RIFF' && b.slice(8, 12).toString() === 'WEBP') return 'image/webp';
  if (b.slice(0, 3).toString() === 'GIF') return 'image/gif';
  return null;
}
async function lerImagem({ image_base64, image_url }) {
  let buf;
  if (image_base64) buf = Buffer.from(String(image_base64).replace(/^data:[^,]+,/, ''), 'base64');
  else if (image_url) {
    let alvo = String(image_url), r;
    for (let saltos = 0; ; saltos++) { // segue até 3 redirecionamentos, conferindo cada destino
      if (!(await urlPublica(alvo))) throw Object.assign(new Error('image_url precisa ser um link https público'), { status: 400 });
      r = await fetch(alvo, { redirect: 'manual', signal: AbortSignal.timeout(20000) });
      if (r.status >= 300 && r.status < 400 && r.headers.get('location') && saltos < 3) { alvo = new URL(r.headers.get('location'), alvo).href; continue; }
      break;
    }
    if (!r.ok) throw Object.assign(new Error('não consegui baixar a imagem (HTTP ' + r.status + ')'), { status: 400 });
    buf = Buffer.from(await r.arrayBuffer());
  } else throw Object.assign(new Error('envie image_base64 ou image_url'), { status: 400 });
  if (buf.length > MAX_IMG) throw Object.assign(new Error('imagem maior que 10 MB'), { status: 413 });
  const mime = mimeDosBytes(buf);
  if (!mime) throw Object.assign(new Error('formato não suportado (use PNG, JPG, WEBP ou GIF)'), { status: 415 });
  return { buf, mime };
}
// destino: {canal_id, campo:'logo_url'|'banner_url'} ou {video_id, campo:'thumb_url'}
async function salvarImagem(args, ator) {
  const campo = args.campo;
  const alvo = args.canal_id ? { tipo: 'canais', id: args.canal_id, ok: ['logo_url', 'banner_url'] } : args.video_id ? { tipo: 'videos', id: args.video_id, ok: ['thumb_url'] } : null;
  if (!alvo) throw Object.assign(new Error('informe canal_id ou video_id'), { status: 400 });
  if (!/^[a-z0-9-]{2,80}$/.test(alvo.id)) throw Object.assign(new Error('id inválido'), { status: 400 });
  if (!alvo.ok.includes(campo)) throw Object.assign(new Error('campo deve ser: ' + alvo.ok.join(' | ')), { status: 400 });
  const { buf, mime } = await lerImagem(args);
  const caminho = alvo.tipo + '/' + alvo.id + '/' + campo.replace('_url', '') + '-' + Date.now() + '.' + MIMES[mime];
  const base = env('SUPABASE_URL');
  const r = await fetch(base + '/storage/v1/object/abacaxy-midia/' + caminho, {
    method: 'POST', body: buf,
    headers: { 'Content-Type': mime, apikey: env('SUPABASE_ANON_KEY'), Authorization: 'Bearer ' + env('SUPABASE_ANON_KEY'), 'x-abacaxy-key': env('ABACAXI_API_KEY'), 'cache-control': '31536000' },
  });
  if (!r.ok) throw Object.assign(new Error('falha ao gravar no Storage: ' + (await r.text()).slice(0, 160)), { status: 502 });
  const url = base + '/storage/v1/object/public/abacaxy-midia/' + caminho;
  const registro = alvo.tipo === 'canais'
    ? await rpc('abacaxi_update_canal', { p_payload: { id: alvo.id, [campo]: url, ator } })
    : await rpc('abacaxi_upsert_video', { p_payload: { id: alvo.id, [campo]: url, ator } });
  return { ok: true, url, bytes: buf.length, mime, registro };
}

function send(res, status, body) {
  res.status(status).setHeader('Cache-Control', 'no-store').json(body);
}

module.exports = { env, sign, verify, bearer, safeEqual, rpc, send, salvarImagem, origem };
