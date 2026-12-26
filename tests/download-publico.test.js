// Download de arquivo entregue (thumbnail/vídeo em _producao) só de https público:
// antes era fetch direto na URL do agente — SSRF p/ rede interna (inclusive via
// redirect) e thumbnail sem teto de memória. Agora baixarPublico confere cada
// destino e a thumbnail passa por lerImagem (teto 10 MB + mime pelos bytes).
const assert = require('assert');
const fs = require('fs'); const path = require('path');
process.env.SUPABASE_URL = 'https://exemplo.supabase.co'; process.env.SUPABASE_ANON_KEY = 'anon'; process.env.ABACAXI_API_KEY = 'chave';
const lib = require('../api/_lib');
(async () => {
  const fetchReal = global.fetch; try {
    let chamadas = 0;
    global.fetch = async () => { chamadas++; return { ok: true, status: 200, headers: { get: () => null } }; };
    // interno/localhost/http: recusado ANTES de qualquer fetch
    for (const u of ['https://127.0.0.1/x.mp4', 'https://10.0.0.5/x.mp4', 'https://192.168.1.1/x.mp4', 'https://localhost/x.mp4', 'http://8.8.8.8/x.mp4', 'https://[::1]/x.mp4',
      // IPv6 disfarçado: a URL normaliza p/ hex (::ffff:7f00:1) e a checagem por prefixo deixava passar
      'https://[::ffff:127.0.0.1]/x.mp4', 'https://[::ffff:7f00:1]/x.mp4', 'https://[0:0:0:0:0:ffff:a00:5]/x.mp4',
      'https://[::7f00:1]/x.mp4', 'https://[64:ff9b::a9fe:a9fe]/x.mp4', 'https://[fe90::1]/x.mp4', 'https://[febf::1]/x.mp4',
      'https://[fd00::1]/x.mp4', 'https://[ff02::1]/x.mp4', 'https://198.18.0.1/x.mp4'])
      await assert.rejects(() => lib.baixarPublico(u), /https público/, u);
    assert.strictEqual(chamadas, 0, 'nenhum fetch p/ destino interno');
    // redirect de público p/ interno: recusado no salto
    global.fetch = async (url) => String(url).includes('8.8.8.8')
      ? { ok: false, status: 302, headers: { get: (h) => (h === 'location' ? 'https://169.254.169.254/latest/meta-data/' : null) } }
      : { ok: true, status: 200, headers: { get: () => null } };
    await assert.rejects(() => lib.baixarPublico('https://8.8.8.8/x.mp4'), /https público/);
    // público normal e redirect público→público seguem funcionando
    global.fetch = async (url) => String(url).endsWith('/a.mp4')
      ? { ok: false, status: 302, headers: { get: (h) => (h === 'location' ? 'https://8.8.4.4/b.mp4' : null) } }
      : { ok: true, status: 200, headers: { get: () => null } };
    const r = await lib.baixarPublico('https://8.8.8.8/a.mp4');
    // mapeado com IPv4 público embutido (::ffff:8.8.8.8) continua público
    assert.strictEqual(await lib.urlPublica('https://[::ffff:808:808]/x.mp4'), true);
    assert.strictEqual(r.ok, true);
    // _producao usa o caminho seguro nos dois downloads (sem fetch cru na URL entregue)
    const prod = fs.readFileSync(path.join(__dirname, '..', 'api', '_producao.js'), 'utf8');
    assert.ok(!/fetch\(s\.(thumbnail|video)\.url/.test(prod), 'sem fetch direto na URL entregue');
    assert.ok(prod.includes('lerImagem({ image_url: s.thumbnail.url })'), 'thumbnail via lerImagem');
    assert.ok(prod.includes('baixarPublico(s.video.url'), 'vídeo via baixarPublico');
    console.log('download-publico.test.js: OK');
  } finally { global.fetch = fetchReal; }
})().catch((e) => { console.error(e); process.exit(1); });
