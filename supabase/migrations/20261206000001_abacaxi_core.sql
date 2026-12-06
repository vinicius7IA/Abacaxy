-- Abacaxi — schema central (Supabase). Aplicado ao projeto "caxy".
-- Modelo: `datasets` = read model (mesmo formato de data/*.json, consumido pelo front);
-- tabelas de eventos = histórico append-only (fonte da verdade do que aconteceu e quando).
-- RLS ligado em tudo, SEM policies: anon não lê nem escreve direto.
-- Acesso só via funções SECURITY DEFINER que exigem a chave de API (hash em private.api_keys).

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists private.api_keys (
  id serial primary key,
  label text not null,
  key_sha256 text not null unique,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);

create table if not exists public.datasets (
  name text primary key,
  payload jsonb not null,
  fonte text,
  updated_at timestamptz not null default now()
);

create table if not exists public.metricas_snapshots (
  data date primary key,
  payload jsonb not null,
  fonte text,
  created_at timestamptz not null default now()
);

create table if not exists public.agente_execucoes (
  id text primary key,
  agente_id text not null,
  tarefa text,
  inicio timestamptz,
  fim timestamptz,
  resultado text check (resultado in ('em_execucao','concluido','parcial','falhou','bloqueado')),
  resumo text,
  erro text,
  registro_fonte text,
  created_at timestamptz not null default now()
);
create index if not exists agente_execucoes_agente_idx on public.agente_execucoes (agente_id, inicio desc);

create table if not exists public.rotina_execucoes (
  id bigserial primary key,
  rotina_id text not null,
  inicio timestamptz not null default now(),
  fim timestamptz,
  resultado text check (resultado in ('em_execucao','concluido','falhou','bloqueado')),
  duracao_s integer,
  resumo text,
  erro text
);
create index if not exists rotina_execucoes_idx on public.rotina_execucoes (rotina_id, inicio desc);

create table if not exists public.integracao_syncs (
  id bigserial primary key,
  integracao_id text not null,
  inicio timestamptz not null default now(),
  fim timestamptz,
  resultado text check (resultado in ('concluido','falhou','parcial')),
  registros integer,
  erro text
);
create index if not exists integracao_syncs_idx on public.integracao_syncs (integracao_id, inicio desc);

create table if not exists public.atividades (
  id bigserial primary key,
  quando timestamptz not null default now(),
  ator text not null,            -- agente, rotina, humano ou integração
  tipo text not null,            -- ex.: execucao, snapshot, sync, publicacao
  entidade text,                 -- canal / video / meta ...
  entidade_id text,
  mensagem text not null,
  detalhes jsonb
);
create index if not exists atividades_quando_idx on public.atividades (quando desc);

create table if not exists public.chat_mensagens (
  id bigserial primary key,
  quando timestamptz not null default now(),
  papel text not null check (papel in ('usuario','agente')),
  texto text not null
);

alter table public.datasets enable row level security;
alter table public.metricas_snapshots enable row level security;
alter table public.agente_execucoes enable row level security;
alter table public.rotina_execucoes enable row level security;
alter table public.integracao_syncs enable row level security;
alter table public.atividades enable row level security;
alter table public.chat_mensagens enable row level security;

create or replace function private.check_key(p_key text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_key is null or not exists (
    select 1 from private.api_keys
    where key_sha256 = encode(extensions.digest(p_key, 'sha256'), 'hex') and revoked_at is null
  ) then
    raise exception 'unauthorized' using errcode = '28000';
  end if;
end $$;

-- Leitura: devolve todos os datasets + últimas atividades e conversas.
create or replace function public.abacaxi_read(p_key text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r jsonb;
begin
  perform private.check_key(p_key);
  select jsonb_build_object(
    'datasets', coalesce((select jsonb_object_agg(name, jsonb_build_object('payload', payload, 'updated_at', updated_at)) from public.datasets), '{}'::jsonb),
    'atividades', coalesce((select jsonb_agg(to_jsonb(a) order by a.quando desc) from (select * from public.atividades order by quando desc limit 100) a), '[]'::jsonb),
    'chat', coalesce((select jsonb_agg(to_jsonb(c) order by c.quando) from (select * from public.chat_mensagens order by quando desc limit 100) c), '[]'::jsonb),
    'servidor_agora', now()
  ) into r;
  return r;
end $$;

-- Escrita: um ponto de entrada para agentes/rotinas/integrações registrarem eventos reais.
create or replace function public.abacaxi_ingest(p_key text, p_tipo text, p_payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_id text; v_data date;
begin
  perform private.check_key(p_key);

  if p_tipo = 'metricas_snapshot' then
    v_data := (p_payload->>'data')::date;
    if exists (select 1 from public.metricas_snapshots where data = v_data) then
      raise exception 'snapshot de % já existe e é imutável', v_data;
    end if;
    insert into public.metricas_snapshots(data, payload, fonte) values (v_data, p_payload, p_payload->>'fonte');
    update public.datasets set
      payload = jsonb_set(payload, '{snapshots}', coalesce(payload->'snapshots','[]'::jsonb) || p_payload),
      updated_at = now()
      where name = 'metricas';
    insert into public.atividades(ator, tipo, entidade, entidade_id, mensagem)
      values (coalesce(p_payload->>'ator','checagem-diaria'), 'snapshot', 'metricas', v_data::text, 'Snapshot de métricas de ' || v_data || ' registrado');

  elsif p_tipo = 'agente_execucao' then
    insert into public.agente_execucoes(id, agente_id, tarefa, inicio, fim, resultado, resumo, erro, registro_fonte)
      values (p_payload->>'id', p_payload->>'agente_id', p_payload->>'tarefa', (p_payload->>'inicio')::timestamptz,
              (p_payload->>'fim')::timestamptz, p_payload->>'resultado', p_payload->>'resumo', p_payload->>'erro', p_payload->>'registro_fonte')
      on conflict (id) do update set fim = excluded.fim, resultado = excluded.resultado, resumo = excluded.resumo, erro = excluded.erro;
    update public.datasets d set updated_at = now(), payload = jsonb_set(d.payload, '{agentes}', (
      select jsonb_agg(
        case when ag->>'id' = p_payload->>'agente_id'
          then jsonb_set(ag, '{execucoes}', (
            select coalesce(jsonb_agg(e), '[]'::jsonb) || p_payload
            from jsonb_array_elements(coalesce(ag->'execucoes','[]'::jsonb)) e
            where e->>'id' <> p_payload->>'id'))
          else ag end)
      from jsonb_array_elements(d.payload->'agentes') ag))
      where d.name = 'agentes';
    insert into public.atividades(ator, tipo, entidade, entidade_id, mensagem, detalhes)
      values (p_payload->>'agente_id', 'execucao', 'agente', p_payload->>'agente_id',
              coalesce(p_payload->>'tarefa','Execução') || ' — ' || coalesce(p_payload->>'resultado','?'), p_payload);

  elsif p_tipo = 'rotina_execucao' then
    insert into public.rotina_execucoes(rotina_id, inicio, fim, resultado, duracao_s, resumo, erro)
      values (p_payload->>'rotina_id', coalesce((p_payload->>'inicio')::timestamptz, now()), (p_payload->>'fim')::timestamptz,
              p_payload->>'resultado', (p_payload->>'duracao_s')::int, p_payload->>'resumo', p_payload->>'erro');
    insert into public.atividades(ator, tipo, entidade, entidade_id, mensagem)
      values (p_payload->>'rotina_id', 'rotina', 'rotina', p_payload->>'rotina_id', 'Rotina ' || (p_payload->>'rotina_id') || ': ' || coalesce(p_payload->>'resultado','?'));

  elsif p_tipo = 'integracao_sync' then
    insert into public.integracao_syncs(integracao_id, inicio, fim, resultado, registros, erro)
      values (p_payload->>'integracao_id', coalesce((p_payload->>'inicio')::timestamptz, now()), (p_payload->>'fim')::timestamptz,
              p_payload->>'resultado', (p_payload->>'registros')::int, p_payload->>'erro');
    insert into public.atividades(ator, tipo, entidade, entidade_id, mensagem)
      values (p_payload->>'integracao_id', 'sync', 'integracao', p_payload->>'integracao_id', 'Sincronização: ' || coalesce(p_payload->>'resultado','?'));

  elsif p_tipo = 'atividade' then
    insert into public.atividades(ator, tipo, entidade, entidade_id, mensagem, detalhes)
      values (p_payload->>'ator', coalesce(p_payload->>'tipo','nota'), p_payload->>'entidade', p_payload->>'entidade_id', p_payload->>'mensagem', p_payload->'detalhes');

  elsif p_tipo = 'chat' then
    insert into public.chat_mensagens(papel, texto) values (p_payload->>'papel', p_payload->>'texto');

  else
    raise exception 'tipo desconhecido: %', p_tipo;
  end if;

  update public.datasets set updated_at = now() where name = 'meta';
  return jsonb_build_object('ok', true, 'tipo', p_tipo);
end $$;

-- Escrita de dataset inteiro (usada pelo seed e por edições manuais de cadastro).
create or replace function public.abacaxi_put_dataset(p_key text, p_name text, p_payload jsonb, p_fonte text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_key(p_key);
  insert into public.datasets(name, payload, fonte, updated_at) values (p_name, p_payload, p_fonte, now())
  on conflict (name) do update set payload = excluded.payload, fonte = excluded.fonte, updated_at = now();
end $$;

revoke all on function public.abacaxi_read(text), public.abacaxi_ingest(text,text,jsonb), public.abacaxi_put_dataset(text,text,jsonb,text) from public;
grant execute on function public.abacaxi_read(text), public.abacaxi_ingest(text,text,jsonb), public.abacaxi_put_dataset(text,text,jsonb,text) to anon;
revoke all on function private.check_key(text) from public, anon, authenticated;
