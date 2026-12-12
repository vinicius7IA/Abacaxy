-- Painel → Caxy: toda decisão de revisão (aprovar OU pedir ajuste) vira uma notificação na hora, dentro da MESMA transação da decisão
-- (painel do Vinícius e abacaxy_aprovar_video passam por abacaxi_video_etapa, então os dois caminhos disparam server-side).
-- A entrega ao Caxy é por webhook assinado (api/_caxy.js) e/ou pela ferramenta MCP abacaxy_notificacoes_caxy. Nada se perde: sem webhook configurado,
-- a notificação fica `pendente` na tabela.

create table if not exists public.notificacoes_caxy (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('aprovacao','ajuste')),
  video_id text not null,
  canal_id text,
  payload jsonb not null,
  criado_em timestamptz not null default now(),
  enviado_em timestamptz,
  status text not null default 'pendente' check (status in ('pendente','enviado','falhou')),
  tentativas int not null default 0,
  ultimo_erro text,
  chave_idempotencia text not null unique,        -- video_id | decidido_em | tipo: a mesma decisão nunca gera duas notificações
  canal_entrega text check (canal_entrega in ('webhook','mcp')),
  tentativas_log jsonb not null default '[]'::jsonb  -- cada tentativa do webhook: {em, http, ok, erro}
);
create index if not exists notificacoes_caxy_status_idx on public.notificacoes_caxy (status, criado_em);
alter table public.notificacoes_caxy enable row level security;   -- sem policies: só as funções SECURITY DEFINER acessam
revoke all on public.notificacoes_caxy from anon, authenticated;

create or replace function private.caxy_notificar(p_tipo text, p_ep jsonb, p_aprovador text, p_nota text, p_em timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
declare v_em text := to_char(p_em at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"');
begin
  insert into public.notificacoes_caxy(tipo, video_id, canal_id, payload, chave_idempotencia)
  values (p_tipo, p_ep->>'id', p_ep->>'canal_id',
    jsonb_build_object('tipo', p_tipo, 'video_id', p_ep->>'id', 'canal_id', p_ep->>'canal_id', 'titulo', p_ep->>'titulo', 'aprovador', p_aprovador,
                       'decidido_em', v_em, 'nota', p_nota, 'agendado_para', p_ep->>'agendado_para'),
    (p_ep->>'id') || '|' || v_em || '|' || p_tipo)
  on conflict (chave_idempotencia) do nothing;
end $$;

-- Gancho no ponto único de decisão (aprovar / pedir ajuste), mantendo o resto da função exatamente como está
do $m$
declare d text; novo text;
begin
  select pg_get_functiondef('public.abacaxi_video_etapa(text,jsonb)'::regprocedure) into d;
  novo := replace(d, $$  return jsonb_build_object('ok', true, 'acao', v_acao, 'video', private.normalizar_episodio(v_ep));$$,
$$  if v_acao in ('aprovar', 'ajuste') then
    perform private.caxy_notificar(case when v_acao = 'aprovar' then 'aprovacao' else 'ajuste' end, v_ep, v_ator, v_nota, v_agora);
  end if;
  return jsonb_build_object('ok', true, 'acao', v_acao, 'video', private.normalizar_episodio(v_ep));$$);
  if novo = d then raise exception 'abacaxi_video_etapa: ponto de retorno não encontrado'; end if;
  execute novo;
end $m$;

-- Leitura/entrega: op = pegar (para o webhook) | listar (MCP) | tentativa (resultado de uma tentativa do webhook) | entregue (Caxy leu via MCP)
create or replace function public.abacaxi_caxy_notif(p_key text, p_payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_op text := p_payload->>'op'; v_id uuid; v_r jsonb; v_n int; v_ok boolean;
begin
  perform private.check_key(p_key);
  if v_op = 'pegar' then   -- pendentes e as que falharam e ainda têm tentativas (máx. 6 no total)
    select coalesce(jsonb_agg(to_jsonb(n) order by n.criado_em), '[]'::jsonb) into v_r
      from (select id, tipo, video_id, payload, criado_em, tentativas from public.notificacoes_caxy where status = 'pendente' or (status = 'falhou' and tentativas < 6) order by criado_em limit 20) n;
    return v_r;
  elsif v_op = 'listar' then
    select coalesce(jsonb_agg(to_jsonb(n) order by n.criado_em), '[]'::jsonb) into v_r
      from (select id, tipo, video_id, canal_id, payload, criado_em, enviado_em, status, tentativas, ultimo_erro, canal_entrega
              from public.notificacoes_caxy
             where case when coalesce((p_payload->>'incluir_enviadas')::boolean, false) then true else status in ('pendente','falhou') end
             order by criado_em desc limit coalesce(nullif(p_payload->>'limite','')::int, 50)) n;
    return jsonb_build_object('notificacoes', v_r, 'pendentes', (select count(*) from public.notificacoes_caxy where status in ('pendente','falhou')));
  elsif v_op = 'tentativa' then
    v_id := (p_payload->>'id')::uuid; v_ok := coalesce((p_payload->>'ok')::boolean, false);
    update public.notificacoes_caxy set
      tentativas = tentativas + 1,
      tentativas_log = tentativas_log || jsonb_build_object('em', now(), 'http', p_payload->'http', 'ok', v_ok, 'erro', left(p_payload->>'erro', 300)),
      ultimo_erro = case when v_ok then null else left(p_payload->>'erro', 300) end,
      status = case when v_ok then 'enviado' when (tentativas + 1) % 3 = 0 then 'falhou' else 'pendente' end,
      enviado_em = case when v_ok then now() else enviado_em end,
      canal_entrega = case when v_ok then 'webhook' else canal_entrega end
    where id = v_id and status <> 'enviado' returning tentativas into v_n;
    return jsonb_build_object('ok', true, 'tentativas', v_n);
  elsif v_op = 'entregue' then
    update public.notificacoes_caxy set status = 'enviado', enviado_em = now(), canal_entrega = 'mcp', ultimo_erro = null
     where id = any (select (x)::uuid from jsonb_array_elements_text(coalesce(p_payload->'ids', jsonb_build_array(p_payload->>'id'))) x) and status <> 'enviado';
    get diagnostics v_n = row_count;
    return jsonb_build_object('ok', true, 'marcadas', v_n);
  end if;
  raise exception 'op inválida: pegar | listar | tentativa | entregue';
end $$;
revoke all on function public.abacaxi_caxy_notif(text, jsonb) from public;
grant execute on function public.abacaxi_caxy_notif(text, jsonb) to anon;
