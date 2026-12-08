-- Entrada do cliente pela compra na Hubla + modo administrador do dono.
-- 1) cliente_compradores: e-mails liberados pelo dono (quem comprou). Só eles fazem o 1º acesso com a senha inicial.
-- 2) cliente_usuarios.trocar_senha: obriga trocar a senha inicial no 1º acesso (ou depois de uma redefinição).
-- 3) Funções do administrador: visão geral de todos os clientes, liberar/remover comprador, redefinir senha.
-- Tudo com RLS ligado e sem policies: só funções SECURITY DEFINER com a chave de API conferida.

create table if not exists public.cliente_compradores (
  email text primary key check (email = lower(email) and position('@' in email) > 1),
  nome text,
  origem text not null default 'manual',
  liberado_em timestamptz not null default now()
);
alter table public.cliente_compradores enable row level security;
revoke all on public.cliente_compradores from anon, authenticated;

alter table public.cliente_usuarios add column if not exists trocar_senha boolean not null default false;
alter table public.cliente_usuarios add column if not exists telefone text;

-- login do cliente: agora também devolve se precisa trocar a senha
create or replace function public.abacaxi_cli_conta_buscar(p_key text, p_email text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare r record;
begin
  perform private.check_key(p_key);
  select u.id, u.empresa_id, u.nome, u.senha_hash, u.trocar_senha into r from public.cliente_usuarios u where u.email = lower(btrim(p_email));
  if not found then return null; end if;
  update public.cliente_usuarios set ultimo_acesso = now() where id = r.id;
  return jsonb_build_object('usuario_id', r.id, 'empresa_id', r.empresa_id, 'nome', r.nome, 'senha_hash', r.senha_hash, 'trocar_senha', r.trocar_senha);
end $$;

-- 1º acesso: só para e-mail liberado e ainda sem conta. Cria empresa vazia + usuário que precisa trocar a senha.
create or replace function public.abacaxi_cli_primeiro_acesso(p_key text, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_email text := lower(btrim(p_payload->>'email')); c record; v_emp uuid; v_usu uuid;
begin
  perform private.check_key(p_key);
  select * into c from public.cliente_compradores where email = v_email;
  if not found then return null; end if;
  if exists (select 1 from public.cliente_usuarios where email = v_email) then return null; end if;
  insert into public.cliente_empresas(nome) values (left(coalesce(nullif(btrim(c.nome), ''), split_part(v_email, '@', 1)), 120)) returning id into v_emp;
  insert into public.cliente_usuarios(empresa_id, email, nome, senha_hash, ultimo_acesso, trocar_senha)
    values (v_emp, v_email, nullif(btrim(c.nome), ''), p_payload->>'senha_hash', now(), true) returning id into v_usu;
  insert into public.cliente_eventos(empresa_id, tipo, texto) values (v_emp, 'conta', 'Primeiro acesso');
  return jsonb_build_object('empresa_id', v_emp, 'usuario_id', v_usu, 'nome', c.nome);
end $$;

-- trocar a senha (o servidor já conferiu a sessão; chega só o hash)
create or replace function public.abacaxi_cli_trocar_senha(p_key text, p_usuario uuid, p_hash text)
returns jsonb language plpgsql security definer set search_path to '' as $$
begin
  perform private.check_key(p_key);
  update public.cliente_usuarios set senha_hash = p_hash, trocar_senha = false where id = p_usuario;
  if not found then raise exception 'usuario_nao_encontrado' using errcode = 'P0001'; end if;
  return jsonb_build_object('ok', true);
end $$;

-- administrador: compradores (listar / liberar / remover) e redefinir senha
create or replace function public.abacaxi_admin_compradores(p_key text, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare op text := p_payload->>'op'; e text; n int := 0;
begin
  perform private.check_key(p_key);
  if op = 'liberar' then
    for e in select lower(btrim(x)) from jsonb_array_elements_text(coalesce(p_payload->'emails', '[]'::jsonb)) x loop
      if e ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
        insert into public.cliente_compradores(email, nome, origem) values (e, nullif(btrim(p_payload->>'nome'), ''), coalesce(p_payload->>'origem', 'manual'))
          on conflict (email) do nothing;
        n := n + 1;
      end if;
    end loop;
    return jsonb_build_object('liberados', n);
  elsif op = 'remover' then
    delete from public.cliente_compradores where email = lower(btrim(p_payload->>'email'));
    return jsonb_build_object('ok', true);
  elsif op = 'redefinir' then
    update public.cliente_usuarios set senha_hash = p_payload->>'senha_hash', trocar_senha = true where id = (p_payload->>'usuario_id')::uuid;
    if not found then raise exception 'usuario_nao_encontrado' using errcode = 'P0001'; end if;
    return jsonb_build_object('ok', true);
  end if;
  raise exception 'op_invalida' using errcode = 'P0001';
end $$;

-- administrador: visão de todos os clientes (sem senha, sem segredo de conexão)
create or replace function public.abacaxi_admin_visao(p_key text)
returns jsonb language plpgsql security definer set search_path to '' as $$
begin
  perform private.check_key(p_key);
  return jsonb_build_object(
    'clientes', coalesce((select jsonb_agg(x order by x->>'criado_em' desc) from (
      select jsonb_build_object(
        'usuario_id', u.id, 'empresa_id', e.id, 'email', u.email, 'nome', u.nome, 'telefone', u.telefone, 'empresa', e.nome, 'teste', e.teste,
        'criado_em', u.criado_em, 'ultimo_acesso', u.ultimo_acesso, 'trocar_senha', u.trocar_senha,
        'canal', e.perfil->>'canal_nome', 'nicho', e.perfil->>'nicho', 'como_conheceu', e.perfil->>'como_conheceu',
        'conexoes', coalesce((select jsonb_agg(jsonb_build_object('tipo', c.tipo, 'status', c.status, 'conta', c.conta->>'nome')) from public.cliente_conexoes c where c.empresa_id = e.id), '[]'::jsonb),
        'videos', (select count(*) from public.cliente_videos v where v.empresa_id = e.id),
        'ultimo_evento', (select jsonb_build_object('tipo', ev.tipo, 'texto', ev.texto, 'em', ev.quando) from public.cliente_eventos ev where ev.empresa_id = e.id order by ev.id desc limit 1)
      ) x
      from public.cliente_usuarios u join public.cliente_empresas e on e.id = u.empresa_id) t), '[]'::jsonb),
    'compradores', coalesce((select jsonb_agg(jsonb_build_object('email', c.email, 'nome', c.nome, 'origem', c.origem, 'liberado_em', c.liberado_em,
        'tem_conta', exists (select 1 from public.cliente_usuarios u where u.email = c.email)) order by c.liberado_em desc) from public.cliente_compradores c), '[]'::jsonb)
  );
end $$;

revoke all on function public.abacaxi_cli_primeiro_acesso(text, jsonb), public.abacaxi_cli_trocar_senha(text, uuid, text),
  public.abacaxi_admin_compradores(text, jsonb), public.abacaxi_admin_visao(text) from public, authenticated;
grant execute on function public.abacaxi_cli_primeiro_acesso(text, jsonb), public.abacaxi_cli_trocar_senha(text, uuid, text),
  public.abacaxi_admin_compradores(text, jsonb), public.abacaxi_admin_visao(text) to anon;
