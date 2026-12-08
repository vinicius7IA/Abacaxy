-- Onboarding de clientes: cada cliente tem a SUA empresa, isolada dos dados da Abacaxy.
-- Tabelas com RLS ligado e sem policies: só as funções abaixo (SECURITY DEFINER, chave de API conferida)
-- leem e escrevem. Segredos das conexões chegam já cifrados pelo servidor (AES-256-GCM) e nunca saem
-- pela função de estado. Senhas chegam como hash scrypt (nunca a senha).

create table if not exists public.cliente_empresas (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (length(nome) between 1 and 120),
  perfil jsonb not null default '{}'::jsonb,
  mcp_hash text unique,
  teste boolean not null default false,
  criada_em timestamptz not null default now()
);
create table if not exists public.cliente_usuarios (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.cliente_empresas(id) on delete cascade,
  email text not null unique check (email = lower(email) and position('@' in email) > 1),
  nome text,
  senha_hash text not null,
  criado_em timestamptz not null default now(),
  ultimo_acesso timestamptz
);
create table if not exists public.cliente_conexoes (
  empresa_id uuid not null references public.cliente_empresas(id) on delete cascade,
  tipo text not null check (tipo in ('muse', 'muse_agente', 'youtube', 'instagram', 'shopee')),
  status text not null check (status in ('conectado', 'erro')),
  conta jsonb not null default '{}'::jsonb,
  segredo text,
  erro text,
  atualizado_em timestamptz not null default now(),
  primary key (empresa_id, tipo)
);
create table if not exists public.cliente_videos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.cliente_empresas(id) on delete cascade,
  tema text not null,
  formato text not null default 'longo' check (formato in ('longo', 'short')),
  etapas jsonb not null default '[]'::jsonb,
  saidas jsonb not null default '{}'::jsonb,
  aprovado_em timestamptz,
  publicar_em timestamptz,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index if not exists cliente_videos_empresa on public.cliente_videos(empresa_id, criado_em desc);
create table if not exists public.cliente_eventos (
  id bigserial primary key,
  empresa_id uuid not null references public.cliente_empresas(id) on delete cascade,
  quando timestamptz not null default now(),
  tipo text not null default 'info',
  texto text not null
);
create index if not exists cliente_eventos_empresa on public.cliente_eventos(empresa_id, quando desc);

alter table public.cliente_empresas enable row level security;
alter table public.cliente_usuarios enable row level security;
alter table public.cliente_conexoes enable row level security;
alter table public.cliente_videos enable row level security;
alter table public.cliente_eventos enable row level security;
revoke all on public.cliente_empresas, public.cliente_usuarios, public.cliente_conexoes, public.cliente_videos, public.cliente_eventos from anon, authenticated;
revoke all on sequence public.cliente_eventos_id_seq from anon, authenticated;

-- criar conta: empresa + primeiro usuário
create or replace function public.abacaxi_cli_conta_criar(p_key text, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_emp uuid; v_usu uuid; v_email text := lower(btrim(p_payload->>'email'));
begin
  perform private.check_key(p_key);
  if exists (select 1 from public.cliente_usuarios where email = v_email) then
    raise exception 'email_em_uso' using errcode = 'P0001';
  end if;
  insert into public.cliente_empresas(nome, teste) values (left(btrim(p_payload->>'empresa'), 120), coalesce((p_payload->>'teste')::boolean, false))
    returning id into v_emp;
  insert into public.cliente_usuarios(empresa_id, email, nome, senha_hash, ultimo_acesso)
    values (v_emp, v_email, left(btrim(p_payload->>'nome'), 120), p_payload->>'senha_hash', now()) returning id into v_usu;
  insert into public.cliente_eventos(empresa_id, tipo, texto) values (v_emp, 'conta', 'Conta criada');
  return jsonb_build_object('empresa_id', v_emp, 'usuario_id', v_usu);
end $$;

-- login: devolve o hash para o servidor conferir (o navegador nunca vê)
create or replace function public.abacaxi_cli_conta_buscar(p_key text, p_email text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare r record;
begin
  perform private.check_key(p_key);
  select u.id, u.empresa_id, u.nome, u.senha_hash into r from public.cliente_usuarios u where u.email = lower(btrim(p_email));
  if not found then return null; end if;
  update public.cliente_usuarios set ultimo_acesso = now() where id = r.id;
  return jsonb_build_object('usuario_id', r.id, 'empresa_id', r.empresa_id, 'nome', r.nome, 'senha_hash', r.senha_hash);
end $$;

-- estado completo da empresa (sem nenhum segredo)
create or replace function public.abacaxi_cli_estado(p_key text, p_empresa uuid)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v jsonb;
begin
  perform private.check_key(p_key);
  select jsonb_build_object(
    'empresa', jsonb_build_object('id', e.id, 'nome', e.nome, 'perfil', e.perfil, 'criada_em', e.criada_em, 'teste', e.teste, 'mcp_ligado', e.mcp_hash is not null),
    'usuarios', (select coalesce(jsonb_agg(jsonb_build_object('nome', u.nome, 'email', u.email) order by u.criado_em), '[]') from public.cliente_usuarios u where u.empresa_id = e.id),
    'conexoes', (select coalesce(jsonb_object_agg(c.tipo, jsonb_build_object('status', c.status, 'conta', c.conta, 'erro', c.erro, 'atualizado_em', c.atualizado_em)), '{}') from public.cliente_conexoes c where c.empresa_id = e.id),
    'videos', (select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'tema', v.tema, 'formato', v.formato, 'etapas', v.etapas, 'saidas', v.saidas,
        'aprovado_em', v.aprovado_em, 'publicar_em', v.publicar_em, 'criado_em', v.criado_em, 'atualizado_em', v.atualizado_em) order by v.criado_em desc), '[]')
      from public.cliente_videos v where v.empresa_id = e.id),
    'eventos', (select coalesce(jsonb_agg(x order by x->>'quando' desc), '[]') from (
      select jsonb_build_object('quando', ev.quando, 'tipo', ev.tipo, 'texto', ev.texto) x from public.cliente_eventos ev
      where ev.empresa_id = e.id order by ev.quando desc limit 60) t)
  ) into v from public.cliente_empresas e where e.id = p_empresa;
  if v is null then raise exception 'empresa_nao_encontrada' using errcode = 'P0001'; end if;
  return v;
end $$;

create or replace function public.abacaxi_cli_conexao(p_key text, p_empresa uuid, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
begin
  perform private.check_key(p_key);
  if p_payload->>'status' = 'remover' then
    delete from public.cliente_conexoes where empresa_id = p_empresa and tipo = p_payload->>'tipo';
    return jsonb_build_object('ok', true);
  end if;
  insert into public.cliente_conexoes(empresa_id, tipo, status, conta, segredo, erro)
    values (p_empresa, p_payload->>'tipo', p_payload->>'status', coalesce(p_payload->'conta', '{}'), p_payload->>'segredo', p_payload->>'erro')
    on conflict (empresa_id, tipo) do update set
      status = excluded.status,
      conta = case when p_payload ? 'conta' then excluded.conta else public.cliente_conexoes.conta end,
      segredo = case when p_payload ? 'segredo' then excluded.segredo else public.cliente_conexoes.segredo end,
      erro = excluded.erro, atualizado_em = now();
  return jsonb_build_object('ok', true);
end $$;

-- segredo cifrado de uma conexão: só o servidor chama (para decifrar e usar)
create or replace function public.abacaxi_cli_segredo(p_key text, p_empresa uuid, p_tipo text)
returns text language plpgsql security definer set search_path to '' as $$
begin
  perform private.check_key(p_key);
  return (select segredo from public.cliente_conexoes where empresa_id = p_empresa and tipo = p_tipo and status = 'conectado');
end $$;

create or replace function public.abacaxi_cli_perfil(p_key text, p_empresa uuid, p_perfil jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v jsonb;
begin
  perform private.check_key(p_key);
  update public.cliente_empresas set perfil = perfil || coalesce(p_perfil, '{}') where id = p_empresa returning perfil into v;
  return v;
end $$;

create or replace function public.abacaxi_cli_mcp(p_key text, p_empresa uuid, p_hash text)
returns jsonb language plpgsql security definer set search_path to '' as $$
begin
  perform private.check_key(p_key);
  update public.cliente_empresas set mcp_hash = p_hash where id = p_empresa;
  delete from public.cliente_conexoes where empresa_id = p_empresa and tipo = 'muse_agente';
  return jsonb_build_object('ok', true);
end $$;

-- conexão de agente do Muse do cliente: acha a empresa pelo hash do token
create or replace function public.abacaxi_cli_por_mcp(p_key text, p_hash text)
returns uuid language plpgsql security definer set search_path to '' as $$
begin
  perform private.check_key(p_key);
  return (select id from public.cliente_empresas where mcp_hash = p_hash);
end $$;

create or replace function public.abacaxi_cli_video_salvar(p_key text, p_empresa uuid, p_video jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_id uuid;
begin
  perform private.check_key(p_key);
  if p_video ? 'id' then
    update public.cliente_videos set
      tema = coalesce(p_video->>'tema', tema),
      etapas = coalesce(p_video->'etapas', etapas),
      saidas = coalesce(p_video->'saidas', saidas),
      aprovado_em = case when p_video ? 'aprovado_em' then (p_video->>'aprovado_em')::timestamptz else aprovado_em end,
      publicar_em = case when p_video ? 'publicar_em' then (p_video->>'publicar_em')::timestamptz else publicar_em end,
      atualizado_em = now()
    where id = (p_video->>'id')::uuid and empresa_id = p_empresa returning id into v_id;
    if v_id is null then raise exception 'video_nao_encontrado' using errcode = 'P0001'; end if;
  else
    insert into public.cliente_videos(empresa_id, tema, formato, etapas, saidas)
      values (p_empresa, left(p_video->>'tema', 300), coalesce(p_video->>'formato', 'longo'), coalesce(p_video->'etapas', '[]'), coalesce(p_video->'saidas', '{}'))
      returning id into v_id;
  end if;
  return jsonb_build_object('id', v_id);
end $$;

create or replace function public.abacaxi_cli_evento(p_key text, p_empresa uuid, p_tipo text, p_texto text)
returns void language plpgsql security definer set search_path to '' as $$
begin
  perform private.check_key(p_key);
  insert into public.cliente_eventos(empresa_id, tipo, texto) values (p_empresa, coalesce(p_tipo, 'info'), left(p_texto, 1000));
end $$;

create or replace function public.abacaxi_cli_excluir(p_key text, p_empresa uuid)
returns jsonb language plpgsql security definer set search_path to '' as $$
begin
  perform private.check_key(p_key);
  delete from public.cliente_empresas where id = p_empresa;
  return jsonb_build_object('ok', true);
end $$;

do $$
declare f text;
begin
  foreach f in array array[
    'abacaxi_cli_conta_criar(text, jsonb)', 'abacaxi_cli_conta_buscar(text, text)', 'abacaxi_cli_estado(text, uuid)',
    'abacaxi_cli_conexao(text, uuid, jsonb)', 'abacaxi_cli_segredo(text, uuid, text)', 'abacaxi_cli_perfil(text, uuid, jsonb)',
    'abacaxi_cli_mcp(text, uuid, text)', 'abacaxi_cli_por_mcp(text, text)', 'abacaxi_cli_video_salvar(text, uuid, jsonb)',
    'abacaxi_cli_evento(text, uuid, text, text)', 'abacaxi_cli_excluir(text, uuid)'] loop
    execute 'revoke all on function public.' || f || ' from public, authenticated';
    execute 'grant execute on function public.' || f || ' to anon';
  end loop;
end $$;
