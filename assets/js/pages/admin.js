/* admin.js · #/admin · Modo administrador (só o dono).
   Mostra todos os clientes, os e-mails liberados para o 1º acesso e permite redefinir senha.
   Tudo vem do servidor (/api/acao admin_*). Senha temporária é individual, gerada no servidor e
   mostrada UMA vez aqui (prompt copiável) p/ o dono entregar ao comprador; ele cria a própria no 1º acesso. */
(function () {
  'use strict';
  var A = window.Abacaxi; if (!A) return;
  var esc = A.utils.escapeHtml;

  function quando(iso) {
    if (!iso) return 'nunca';
    var min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
    if (min < 1) return 'agora';
    if (min < 60) return 'há ' + min + ' min';
    if (min < 1440) return 'há ' + Math.round(min / 60) + ' h';
    return new Date(iso).toLocaleDateString('pt-BR');
  }
  var NOMES = { muse: 'Muse', google: 'YouTube', youtube: 'YouTube', instagram: 'Instagram', shopee: 'Shopee', gmail: 'Gmail' };

  function render(params, mount) {
    if (!A.ehDono || !A.ehDono()) {
      mount.innerHTML = '<div class="page-bar"><h1 class="page-title">Administração</h1></div><div class="card"><p class="secondary">Só o dono da conta vê esta área.</p></div>';
      return;
    }
    var dados = null, erro = '';
    function pintar() {
      if (!dados) {
        mount.innerHTML = '<div class="page-bar"><h1 class="page-title">Administração</h1></div><div class="card"><p class="secondary">' + (erro ? esc(erro) : 'Carregando…') + '</p></div>';
        return;
      }
      var cli = (dados.clientes || []).filter(function (c) { return !c.teste; });
      var comp = dados.compradores || [];
      var semConta = comp.filter(function (c) { return !c.tem_conta; }).length;
      var comYt = cli.filter(function (c) { return (c.conexoes || []).some(function (x) { return (x.tipo === 'google' || x.tipo === 'youtube') && x.status === 'conectado'; }); }).length;
      var kpi = function (rot, val, sub) { return '<div class="card kpi-card"><div class="kpi-label">' + rot + '</div><div class="kpi-value num">' + val + '</div><div class="kpi-sub">' + sub + '</div></div>'; };

      mount.innerHTML =
        '<div class="page-bar"><div><h1 class="page-title">Administração</h1><p class="secondary">Todos os clientes, quem já pode entrar e o que cada um conectou.</p></div></div>' +
        '<div class="kpi-grid adm-kpis">' +
          kpi('Clientes com conta', cli.length, 'já entraram ao menos uma vez') +
          kpi('E-mails liberados', comp.length, 'compradores na lista') +
          kpi('Ainda não entraram', semConta, 'liberados sem 1º acesso') +
          kpi('Com YouTube conectado', comYt, 'de ' + cli.length + ' clientes') +
        '</div>' +

        '<div class="grid grid-2 adm-grid">' +
          '<div class="card"><div class="card-head"><h3 class="card-title">Liberar compradores</h3></div>' +
            '<p class="secondary">Cole os e-mails usados na compra (um por linha, ou separados por vírgula). Depois gere a <b>senha temporária individual</b> de cada pessoa na lista ao lado e entregue a ela: ela entra em <b>/entrar</b> com e-mail + temporária e cria a própria senha.</p>' +
            '<form id="adm-lib" class="acesso-form">' +
              '<label class="caption" for="adm-emails">E-mails</label><textarea class="input" id="adm-emails" rows="4" placeholder="pessoa@email.com" required></textarea>' +
              '<label class="caption" for="adm-nome">Nome <small>(opcional, só se for um e-mail)</small></label><input class="input" id="adm-nome" maxlength="120">' +
              '<button class="btn btn-primary mt-2" type="submit">Liberar acesso</button><p class="caption mt-2" id="adm-msg" role="status"></p>' +
            '</form></div>' +
          '<div class="card"><div class="card-head"><h3 class="card-title">E-mails liberados (' + comp.length + ')</h3></div>' +
            (comp.length ? '<div class="adm-lista">' + comp.map(function (c) {
              return '<div class="adm-linha"><div class="adm-quem"><b>' + esc(c.email) + '</b><small>' + esc(c.nome || '') + (c.nome ? ' · ' : '') + 'liberado ' + quando(c.liberado_em) + '</small></div>' +
                (c.tem_conta ? '<span class="pill pill-ok">Já entrou</span>' : '<span class="pill">Ainda não entrou</span><button class="btn btn-ghost btn-sm" type="button" data-senha-temp="' + esc(c.email) + '">Senha temporária</button><button class="btn btn-ghost btn-sm" type="button" data-remover="' + esc(c.email) + '">Remover</button>') + '</div>';
            }).join('') + '</div>' : '<p class="secondary">Nenhum e-mail liberado ainda.</p>') +
          '</div>' +
        '</div>' +

        '<div class="card mt-3"><div class="card-head"><h3 class="card-title">Clientes (' + cli.length + ')</h3></div>' +
          (cli.length ? '<div class="adm-clientes">' + cli.map(function (c) {
            var con = (c.conexoes || []).map(function (x) {
              return '<span class="pill ' + (x.status === 'conectado' ? 'pill-ok' : '') + '">' + esc(NOMES[x.tipo] || x.tipo) + (x.conta ? ' · ' + esc(x.conta) : '') + '</span>';
            }).join('') || '<span class="secondary">Nada conectado</span>';
            var ev = c.ultimo_evento ? esc(c.ultimo_evento.texto) + ' · ' + quando(c.ultimo_evento.em) : 'não disponível';
            return '<details class="adm-cli"><summary><div class="adm-quem"><b>' + esc(c.nome || c.email) + '</b><small>' + esc(c.email) + '</small></div>' +
                '<span class="secondary">' + esc(c.canal || 'canal não informado') + '</span><span class="secondary">último acesso ' + quando(c.ultimo_acesso) + '</span>' +
                (c.trocar_senha ? '<span class="pill">Precisa criar senha</span>' : '') + '</summary>' +
              '<div class="adm-det">' +
                '<div><span class="caption">Telefone</span><p>' + esc(c.telefone || 'não disponível') + '</p></div>' +
                '<div><span class="caption">Nicho</span><p>' + esc(c.nicho || 'não disponível') + '</p></div>' +
                '<div><span class="caption">Como conheceu</span><p>' + esc(c.como_conheceu || 'não disponível') + '</p></div>' +
                '<div><span class="caption">Vídeos</span><p>' + (c.videos || 0) + '</p></div>' +
                '<div><span class="caption">Conta criada</span><p>' + (c.criado_em ? new Date(c.criado_em).toLocaleDateString('pt-BR') : 'não disponível') + '</p></div>' +
                '<div><span class="caption">Último registro</span><p>' + ev + '</p></div>' +
                '<div class="adm-full"><span class="caption">Conexões</span><div class="adm-pills">' + con + '</div></div>' +
                '<div class="adm-full"><button class="btn btn-ghost btn-sm" type="button" data-redefinir="' + esc(c.usuario_id) + '" data-email="' + esc(c.email) + '">Redefinir senha (esqueceu)</button></div>' +
              '</div></details>';
          }).join('') + '</div>' : '<p class="secondary">Nenhum cliente entrou ainda.</p>') +
        '</div>';
      ligar();
    }
    function msg(t, ok) { var el = mount.querySelector('#adm-msg'); if (el) { el.textContent = t; el.style.color = ok ? 'var(--brand, #A3E635)' : '#fca5a5'; } }
    function ligar() {
      var f = mount.querySelector('#adm-lib');
      if (f) f.addEventListener('submit', function (e) {
        e.preventDefault(); msg('Liberando…', true);
        A.api('/api/acao', { acao: 'admin_liberar', emails: mount.querySelector('#adm-emails').value, nome: mount.querySelector('#adm-nome').value })
          .then(function (j) { msg((j.liberados || 0) + ' e-mail(s) liberado(s).', true); carregar(); })
          .catch(function (err) { msg(err.message === 'so_o_dono' ? 'Só o dono pode liberar.' : err.message); });
      });
      Array.prototype.forEach.call(mount.querySelectorAll('[data-remover]'), function (b) {
        b.addEventListener('click', function () {
          if (!confirm('Tirar ' + b.getAttribute('data-remover') + ' da lista? A pessoa não conseguirá fazer o 1º acesso.')) return;
          A.api('/api/acao', { acao: 'admin_remover', email: b.getAttribute('data-remover') }).then(carregar).catch(function (err) { alert(err.message); });
        });
      });
      function mostrarTemporaria(j, email) {
        // A temporária aparece só nesta resposta: prompt deixa copiar antes de fechar.
        if (j && j.senha_temporaria) prompt('Senha temporária de ' + email + ' — copie e entregue agora, ela não aparece de novo. ' + (j.aviso || ''), j.senha_temporaria);
        else alert('Senha gerada, mas o servidor não devolveu a temporária. Gere de novo.');
      }
      Array.prototype.forEach.call(mount.querySelectorAll('[data-senha-temp]'), function (b) {
        b.addEventListener('click', function () {
          var email = b.getAttribute('data-senha-temp');
          if (!confirm('Gerar senha temporária individual para ' + email + '? Se já houver uma, ela deixa de valer.')) return;
          b.disabled = true;
          A.api('/api/acao', { acao: 'admin_senha_temp', email: email })
            .then(function (j) { mostrarTemporaria(j, email); carregar(); })
            .catch(function (err) { b.disabled = false; alert(err.message); });
        });
      });
      Array.prototype.forEach.call(mount.querySelectorAll('[data-redefinir]'), function (b) {
        b.addEventListener('click', function () {
          var email = b.getAttribute('data-email');
          if (!confirm('Redefinir a senha de ' + email + '? Gera uma temporária individual nova, mostrada uma vez, e a pessoa cria outra ao entrar.')) return;
          b.disabled = true;
          A.api('/api/acao', { acao: 'admin_redefinir', usuario_id: b.getAttribute('data-redefinir') })
            .then(function (j) { mostrarTemporaria(j, email); carregar(); })
            .catch(function (err) { b.disabled = false; alert(err.message); });
        });
      });
    }
    function carregar() {
      A.api('/api/acao', { acao: 'admin_visao' }).then(function (j) { dados = j || {}; pintar(); })
        .catch(function (err) { erro = err.message === 'so_o_dono' ? 'Só o dono vê esta área.' : 'Não consegui carregar agora.'; pintar(); });
    }
    pintar(); carregar();
  }
  A.registerPage({ id: 'admin', rota: '/admin', titulo: 'Administração', data: [], render: render });
})();
