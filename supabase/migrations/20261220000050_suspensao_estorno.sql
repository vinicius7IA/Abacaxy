-- 050 · Suspensão em estorno/contestação e ao remover comprador (lacunas 2/3, Semana 2).
-- Os termos prometem "estorno suspende o acesso", mas até aqui o webhook só mudava o
-- status do pedido e remover o comprador não tocava a conta já criada. Agora:
--   pedido pago -> estornado/contestado  => comprador + empresa suspensos (se não houver
--                                            outro pedido pago do mesmo e-mail)
--   admin remover comprador              => suspende (não apaga conta nem dado)
--   admin liberar / senha_temp / novo pagamento confirmado => reativa
-- Enforcement no banco: conta suspensa não loga (senha, código, Face ID), não faz
-- 1º acesso e a sessão viva cai na conferência de revogação (conta_buscar devolve null).
-- Reversível: apagar as 4 colunas e voltar as funções às migrations 025/029/045/049.

alter table public.cliente_compradores add column if not exists suspenso_em timestamptz;
alter table public.cliente_compradores add column if not exists suspensao_motivo text;
alter table public.cliente_empresas add column if not exists suspensa_em timestamptz;
alter table public.cliente_empresas add column if not exists suspensao_motivo text;

-- Login do cliente (base 025): empresa suspensa = conta não encontrada p/ o login.
create or replace function public.abacaxi_cli_conta_buscar(p_key text, p_email text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare r record;
begin
  perform private.check_key(p_key);
  select u.id, u.empresa_id, u.nome, u.senha_hash, u.trocar_senha into r
    from public.cliente_usuarios u
    join public.cliente_empresas e on e.id = u.empresa_id
   where u.email = lower(btrim(p_email)) and e.suspensa_em is null;
  if not found then return null; end if;
  update public.cliente_usuarios set ultimo_acesso = now() where id = r.id;
  return jsonb_build_object('usuario_id', r.id, 'empresa_id', r.empresa_id, 'nome', r.nome, 'senha_hash', r.senha_hash, 'trocar_senha', r.trocar_senha);
end $$;

-- Cadastro/código (base 029): comprador suspenso não conta como liberado.
create or replace function public.abacaxi_cli_cadastro_status(p_key text, p_email text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_email text := lower(btrim(coalesce(p_email, '')));
begin
  perform private.check_key(p_key);
  return jsonb_build_object(
    'comprador', exists (select 1 from public.cliente_compradores where email = v_email and suspenso_em is null),
    'conta', exists (select 1 from public.cliente_usuarios u join public.cliente_empresas e on e.id = u.empresa_id
                      where u.email = v_email and e.suspensa_em is null),
    'dono', exists (select 1 from public.painel_usuarios where email = v_email));
end $$;

-- Senha temporária (base 049): suspenso não entra nem com temporária válida.
create or replace function public.abacaxi_cli_senha_temp_buscar(p_key text, p_email text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare r record; v_email text := lower(btrim(p_email));
begin
  perform private.check_key(p_key);
  select c.senha_temp_hash, c.senha_temp_expira into r from public.cliente_compradores c
   where c.email = v_email and c.suspenso_em is null;
  if not found or r.senha_temp_hash is null or r.senha_temp_expira is null or r.senha_temp_expira <= now() then return null; end if;
  if exists (select 1 from public.cliente_usuarios where email = v_email) then return null; end if;
  return jsonb_build_object('senha_hash', r.senha_temp_hash, 'expira_em', r.senha_temp_expira);
end $$;

-- 1º acesso (base 049): comprador suspenso não cria conta.
create or replace function public.abacaxi_cli_primeiro_acesso(p_key text, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_email text := lower(btrim(p_payload->>'email')); c record; v_emp uuid; v_usu uuid;
begin
  perform private.check_key(p_key);
  select * into c from public.cliente_compradores where email = v_email and suspenso_em is null;
  if not found then return null; end if;
  if exists (select 1 from public.cliente_usuarios where email = v_email) then return null; end if;
  insert into public.cliente_empresas(nome) values (left(coalesce(nullif(btrim(c.nome), ''), split_part(v_email, '@', 1)), 120)) returning id into v_emp;
  insert into public.cliente_usuarios(empresa_id, email, nome, senha_hash, ultimo_acesso, trocar_senha)
    values (v_emp, v_email, nullif(btrim(c.nome), ''), p_payload->>'senha_hash', now(), true) returning id into v_usu;
  update public.cliente_compradores set senha_temp_hash = null, senha_temp_expira = null where email = v_email;
  insert into public.cliente_eventos(empresa_id, tipo, texto) values (v_emp, 'conta', 'Primeiro acesso');
  return jsonb_build_object('empresa_id', v_emp, 'usuario_id', v_usu, 'nome', c.nome);
end $$;

-- Administrador (base 049): liberar/senha_temp reativam; remover suspende sem apagar.
create or replace function public.abacaxi_admin_compradores(p_key text, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare op text := p_payload->>'op'; e text; n int := 0; v_emp uuid;
begin
  perform private.check_key(p_key);
  if op = 'liberar' then
    for e in select lower(btrim(x)) from jsonb_array_elements_text(coalesce(p_payload->'emails', '[]'::jsonb)) x loop
      if e ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
        insert into public.cliente_compradores(email, nome, origem) values (e, nullif(btrim(p_payload->>'nome'), ''), coalesce(p_payload->>'origem', 'manual'))
          on conflict (email) do update set suspenso_em = null, suspensao_motivo = null;
        update public.cliente_empresas em set suspensa_em = null, suspensao_motivo = null
          from public.cliente_usuarios u where u.empresa_id = em.id and u.email = e;
        n := n + 1;
      end if;
    end loop;
    return jsonb_build_object('liberados', n);
  elsif op = 'senha_temp' then
    e := lower(btrim(p_payload->>'email'));
    if e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or coalesce(p_payload->>'senha_hash', '') = '' then
      raise exception 'senha_temp_invalida' using errcode = 'P0001';
    end if;
    if exists (select 1 from public.cliente_usuarios where email = e) then
      raise exception 'conta_ja_existe' using errcode = 'P0001';
    end if;
    insert into public.cliente_compradores(email, nome, origem, senha_temp_hash, senha_temp_expira)
      values (e, nullif(btrim(p_payload->>'nome'), ''), 'manual', p_payload->>'senha_hash', (p_payload->>'expira_em')::timestamptz)
      on conflict (email) do update set senha_temp_hash = excluded.senha_temp_hash, senha_temp_expira = excluded.senha_temp_expira,
        suspenso_em = null, suspensao_motivo = null;
    return jsonb_build_object('ok', true, 'email', e);
  elsif op = 'remover' then
    e := lower(btrim(p_payload->>'email'));
    update public.cliente_compradores set suspenso_em = coalesce(suspenso_em, now()),
      suspensao_motivo = 'removido_pelo_dono', senha_temp_hash = null, senha_temp_expira = null
     where email = e;
    update public.cliente_empresas em set suspensa_em = coalesce(em.suspensa_em, now()),
      suspensao_motivo = 'removido_pelo_dono'
      from public.cliente_usuarios u where u.empresa_id = em.id and u.email = e
      returning em.id into v_emp;
    return jsonb_build_object('ok', true, 'suspenso', true, 'empresa_suspensa', v_emp is not null);
  elsif op = 'redefinir' then
    update public.cliente_usuarios set senha_hash = p_payload->>'senha_hash', trocar_senha = true where id = (p_payload->>'usuario_id')::uuid;
    if not found then raise exception 'usuario_nao_encontrado' using errcode = 'P0001'; end if;
    return jsonb_build_object('ok', true);
  end if;
  raise exception 'op_invalida' using errcode = 'P0001';
end $$;

-- Pedido pago (base 045): compra nova confirmada reativa comprador/empresa suspensos.
create or replace function public.abacaxi_pedido_pago(p_key text, p_payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v record;
begin
  perform private.check_key(p_key);
  update public.pedidos set status = 'pago', pago_em = coalesce(pago_em, now()), atualizado_em = now(),
    transaction_nsu = coalesce(transaction_nsu, nullif(p_payload->>'transaction_nsu','')),
    invoice_slug = coalesce(invoice_slug, nullif(p_payload->>'invoice_slug','')),
    paid_amount_centavos = coalesce(paid_amount_centavos, (p_payload->>'paid_amount_centavos')::int),
    installments = coalesce(installments, (p_payload->>'installments')::int),
    capture_method = coalesce(capture_method, p_payload->>'capture_method')
   where order_nsu = p_payload->>'order_nsu' and status <> 'pago'
  returning * into v;
  if v.id is null then
    select * into v from public.pedidos where order_nsu = p_payload->>'order_nsu';
    if v.id is null then raise exception 'pedido % não encontrado', p_payload->>'order_nsu'; end if;
    return jsonb_build_object('ok', true, 'ja_pago', true, 'order_nsu', v.order_nsu);
  end if;
  insert into public.cliente_compradores(email, nome, origem)
  values (v.email, v.nome, 'infinitepay:' || v.produto)
  on conflict (email) do update set suspenso_em = null, suspensao_motivo = null;
  update public.cliente_empresas em set suspensa_em = null, suspensao_motivo = null
    from public.cliente_usuarios u where u.empresa_id = em.id and u.email = v.email;
  insert into public.atividades(ator, tipo, entidade, entidade_id, mensagem, detalhes)
  values ('InfinitePay', 'venda', 'pedido', v.order_nsu,
          'Venda paga: ' || v.produto || ' (' || v.email || ')',
          jsonb_build_object('valor_centavos', v.valor_centavos, 'paid_amount_centavos', v.paid_amount_centavos));
  return jsonb_build_object('ok', true, 'ja_pago', false, 'order_nsu', v.order_nsu, 'email_liberado', v.email);
end $$;

-- Status do pedido (base 045): estorno/contestação de pedido que estava pago suspende
-- o acesso (termos da oferta), salvo se outro pedido pago do mesmo e-mail sustentar.
-- Cancelado/falhou/expirado sem pagamento prévio não suspende ninguém. Idempotente.
create or replace function public.abacaxi_pedido_status(p_key text, p_payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_antes text; v_email text; v_suspenso boolean := false; v_emp uuid;
begin
  perform private.check_key(p_key);
  if p_payload->>'status' not in ('expirado','cancelado','estornado','contestado','falhou') then
    raise exception 'status inválido';
  end if;
  select status, email into v_antes, v_email from public.pedidos where order_nsu = p_payload->>'order_nsu';
  update public.pedidos set status = p_payload->>'status', atualizado_em = now()
   where order_nsu = p_payload->>'order_nsu';
  if p_payload->>'status' in ('estornado','contestado') and v_antes in ('pago','estornado','contestado')
     and not exists (select 1 from public.pedidos p where p.email = v_email and p.status = 'pago') then
    update public.cliente_compradores set suspenso_em = coalesce(suspenso_em, now()),
      suspensao_motivo = 'pedido_' || (p_payload->>'status'), senha_temp_hash = null, senha_temp_expira = null
     where email = v_email;
    update public.cliente_empresas em set suspensa_em = coalesce(em.suspensa_em, now()),
      suspensao_motivo = 'pedido_' || (p_payload->>'status')
      from public.cliente_usuarios u where u.empresa_id = em.id and u.email = v_email
      returning em.id into v_emp;
    v_suspenso := true;
  end if;
  insert into public.atividades(ator, tipo, entidade, entidade_id, mensagem)
  values ('InfinitePay', 'venda', 'pedido', p_payload->>'order_nsu',
          'Pedido ' || (p_payload->>'order_nsu') || ' -> ' || (p_payload->>'status')
          || case when v_suspenso then ' (acesso suspenso)' else '' end);
  return jsonb_build_object('ok', true, 'suspenso', v_suspenso, 'empresa_suspensa', v_emp is not null);
end $$;
