-- Estrutura de reuniões, rotina diária por agente (com entrega registrada), relatório da daily e POPs.
-- Pedido do Presidente em 07/12/2026. Nada inventado: a agenda vem do pedido dele; rotinas e POPs são
-- registrados pelos próprios agentes (MCP) a partir dos arquivos do workspace (rotinas-diarias-equipe.md, pops/).

-- 1) Entregas da rotina diária (cada agente registra o que entregou no dia)
create table if not exists public.rotina_entregas (
  id bigserial primary key,
  dia date not null,
  quando timestamptz not null default now(),
  agente_id text not null,
  cargo_id text,
  status text not null default 'entregue' check (status in ('entregue', 'parcial', 'bloqueado')),
  texto text not null,
  url text
);
create index if not exists rotina_entregas_dia on public.rotina_entregas (dia desc, agente_id);
alter table public.rotina_entregas enable row level security;
revoke all on public.rotina_entregas from anon, authenticated;

create or replace function public.abacaxi_rotina_entregar(p_key text, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  v_ag text := lower(btrim(coalesce(p_payload->>'agente_id', '')));
  v_a jsonb; v_txt text := nullif(btrim(coalesce(p_payload->>'texto', '')), '');
  v_url text := nullif(btrim(coalesce(p_payload->>'url', '')), '');
  v_st text := coalesce(nullif(p_payload->>'status', ''), 'entregue');
  v_dia date := coalesce(nullif(p_payload->>'dia', '')::date, (now() at time zone 'America/Bahia')::date);
  v_id bigint;
begin
  perform private.check_key(p_key);
  if v_ag = 'ceo' then v_ag := 'caxy'; end if;
  v_a := private.agente(v_ag);
  if v_a is null then raise exception 'agente % não existe no painel (assuma um cargo com abacaxy_take_role)', v_ag; end if;
  if v_txt is null or length(v_txt) > 8000 then raise exception 'texto da entrega obrigatório (até 8000 caracteres)'; end if;
  if v_url is not null and v_url !~ '^https://' then raise exception 'url precisa começar com https://'; end if;
  if v_st not in ('entregue', 'parcial', 'bloqueado') then raise exception 'status: entregue, parcial ou bloqueado'; end if;
  if v_dia > (now() at time zone 'America/Bahia')::date or v_dia < (now() at time zone 'America/Bahia')::date - 7 then raise exception 'dia fora do intervalo (hoje ou até 7 dias atrás)'; end if;
  insert into public.rotina_entregas (dia, agente_id, cargo_id, status, texto, url)
    values (v_dia, v_ag, v_a->>'cargo_id', v_st, v_txt, v_url) returning id into v_id;
  insert into public.atividades (ator, tipo, entidade, entidade_id, mensagem, detalhes)
    values (v_ag, 'rotina', 'agente', v_ag,
      coalesce(v_a->>'nome_pessoa', v_a->>'nome', v_ag) || case v_st when 'entregue' then ' entregou a rotina do dia' when 'parcial' then ' entregou parte da rotina do dia' else ' está bloqueado na rotina do dia' end || ': ' || left(v_txt, 160),
      jsonb_build_object('entrega_id', v_id, 'dia', v_dia, 'status', v_st, 'url', v_url));
  return jsonb_build_object('ok', true, 'id', v_id, 'dia', v_dia, 'status', v_st);
end $$;

-- 2) Relatório da daily (por time e o consolidado ao Presidente às 08:30) — um por dia e por time; reenviar substitui.
create or replace function public.abacaxi_relatorio_daily(p_key text, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  v_ator text := lower(btrim(coalesce(p_payload->>'agente_id', p_payload->>'ator', '')));
  v_area text := coalesce(nullif(lower(btrim(p_payload->>'area')), ''), 'geral');
  v_txt text := nullif(btrim(coalesce(p_payload->>'texto', '')), '');
  v_dia date := coalesce(nullif(p_payload->>'dia', '')::date, (now() at time zone 'America/Bahia')::date);
  v_chave text; v_id bigint;
begin
  perform private.check_key(p_key);
  if v_ator = 'ceo' then v_ator := 'caxy'; end if;
  if private.agente(v_ator) is null then raise exception 'agente % não existe no painel', v_ator; end if;
  if v_txt is null or length(v_txt) > 20000 then raise exception 'texto do relatório obrigatório (até 20000 caracteres)'; end if;
  if v_area <> 'geral' and not exists (select 1 from public.datasets d where d.name = 'empresa' and d.payload->'areas' ? v_area) then
    raise exception 'área % não existe (use geral ou o id da área do organograma)', v_area;
  end if;
  v_chave := v_dia::text || ':' || v_area;
  delete from public.atividades where entidade = 'daily' and entidade_id = v_chave and tipo = 'relatorio';
  insert into public.atividades (ator, tipo, entidade, entidade_id, mensagem, detalhes)
    values (v_ator, 'relatorio', 'daily', v_chave,
      case when v_area = 'geral' then 'Relatório da daily de ' || to_char(v_dia, 'DD/MM') || ' para o Presidente' else 'Daily do time ' || v_area || ' (' || to_char(v_dia, 'DD/MM') || ')' end,
      jsonb_build_object('dia', v_dia, 'area', v_area, 'texto', v_txt, 'whatsapp_enviado', coalesce((p_payload->>'whatsapp_enviado')::boolean, false)))
    returning id into v_id;
  update public.datasets set updated_at = now() where name = 'meta';
  return jsonb_build_object('ok', true, 'id', v_id, 'dia', v_dia, 'area', v_area);
end $$;

-- 3) POPs (procedimentos operacionais padrão): um registro por POP; salvar de novo atualiza a versão.
insert into public.datasets (name, payload, fonte)
values ('pops', jsonb_build_object('pops', '[]'::jsonb, 'fonte', 'POPs registrados pelos agentes a partir de ~/workspace/abacaxy/pops/ (abacaxy_salvar_pop)', 'atualizado_em', now()), 'agentes via MCP')
on conflict (name) do nothing;

create or replace function public.abacaxi_pop_salvar(p_key text, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  v_id text := lower(btrim(coalesce(p_payload->>'id', '')));
  v_titulo text := nullif(btrim(coalesce(p_payload->>'titulo', '')), '');
  v_txt text := nullif(btrim(coalesce(p_payload->>'conteudo', '')), '');
  v_ator text := lower(btrim(coalesce(p_payload->>'agente_id', p_payload->>'ator', '')));
  v_antigo jsonb; v_novo jsonb;
begin
  perform private.check_key(p_key);
  if v_ator = 'ceo' then v_ator := 'caxy'; end if;
  if private.agente(v_ator) is null then raise exception 'agente % não existe no painel', v_ator; end if;
  if v_id !~ '^[a-z0-9-]{2,60}$' then raise exception 'id do POP: minúsculas, números e hífen (ex.: publicar-video)'; end if;
  if v_titulo is null or length(v_titulo) > 160 then raise exception 'título obrigatório (até 160 caracteres)'; end if;
  if v_txt is null or length(v_txt) > 60000 then raise exception 'conteúdo obrigatório (até 60 mil caracteres)'; end if;
  select p into v_antigo from public.datasets d, jsonb_array_elements(d.payload->'pops') p where d.name = 'pops' and p->>'id' = v_id;
  v_novo := jsonb_build_object('id', v_id, 'titulo', v_titulo, 'conteudo', v_txt,
    'area', nullif(btrim(coalesce(p_payload->>'area', '')), ''), 'responsavel', nullif(btrim(coalesce(p_payload->>'responsavel', '')), ''),
    'arquivo', nullif(btrim(coalesce(p_payload->>'arquivo', '')), ''),
    'versao', coalesce((v_antigo->>'versao')::int, 0) + 1, 'atualizado_em', now(), 'atualizado_por', v_ator);
  update public.datasets d set updated_at = now(), payload = jsonb_set(d.payload, '{pops}',
    coalesce((select jsonb_agg(p) from jsonb_array_elements(d.payload->'pops') p where p->>'id' <> v_id), '[]'::jsonb) || v_novo)
    || jsonb_build_object('atualizado_em', now())
  where d.name = 'pops';
  insert into public.atividades (ator, tipo, entidade, entidade_id, mensagem)
    values (v_ator, 'cadastro', 'pop', v_id, 'POP ' || case when v_antigo is null then 'registrado' else 'atualizado (v' || (v_novo->>'versao') || ')' end || ': ' || v_titulo);
  return jsonb_build_object('ok', true, 'id', v_id, 'versao', v_novo->'versao');
end $$;

-- 4) Agenda de reuniões (definida pelo Presidente em 07/12/2026; começa 08/12 às 08:00)
update public.datasets set updated_at = now(), payload = payload || jsonb_build_object('ritos', jsonb_build_object(
  'inicio', '2026-12-08',
  'fuso', 'America/Bahia',
  'fonte', 'Presidente — estrutura-reunioes.md (07/12/2026)',
  'lista', jsonb_build_array(
    jsonb_build_object('id', 'daily', 'nome', 'Daily de cada time', 'hora', '08:00', 'quando', 'todo dia', 'como', 'Todos os times ao mesmo tempo, cada um na sua sala.', 'sufixo', 'daily'),
    jsonb_build_object('id', 'direcao', 'nome', 'Reunião de direção', 'hora', '08:15', 'quando', 'todo dia', 'como', 'Liderança junta o que saiu das dailies.', 'sufixo', 'direcao'),
    jsonb_build_object('id', 'relatorio', 'nome', 'Relatório da daily ao Presidente', 'hora', '08:30', 'quando', 'todo dia', 'como', 'Chega dentro do app e o Caxy manda o resumo no WhatsApp.', 'sufixo', null),
    jsonb_build_object('id', 'weekly', 'nome', 'Weekly', 'hora', null, 'quando', 'dias 1 e 16 do mês', 'dias_mes', jsonb_build_array(1, 16), 'sufixo', 'weekly'),
    jsonb_build_object('id', 'monthly', 'nome', 'Monthly', 'hora', null, 'quando', 'dia 1 do mês', 'dias_mes', jsonb_build_array(1), 'sufixo', 'monthly')
  ))) where name = 'empresa';

-- 5) Salas de reunião com nome: reuniao-AAAA-MM-DD-daily-youtube, -direcao, -weekly, -monthly
do $$
declare v_def text; v_novo text;
begin
  v_def := pg_get_functiondef('public.abacaxi_reuniao(text,jsonb)'::regprocedure);
  v_novo := replace(v_def, $a$(-[a-z0-9]{1,12})?$'$a$, $a$(-[a-z0-9][a-z0-9-]{0,40})?$'$a$);
  v_novo := replace(v_novo, $a$'reuniao inválida (use reuniao-AAAA-MM-DD)'$a$, $a$'reuniao inválida (use reuniao-AAAA-MM-DD, ou com sala: reuniao-AAAA-MM-DD-daily-youtube, -direcao, -weekly, -monthly)'$a$);
  if v_novo = v_def then raise exception 'abacaxi_reuniao: regex não encontrada'; end if;
  execute v_novo;

  -- leitura do painel: entregas e relatórios dos últimos 7 dias
  v_def := pg_get_functiondef('public.abacaxi_read(text)'::regprocedure);
  v_novo := replace(v_def, $a$'servidor_agora', now()$a$, $a$'entregas', coalesce((select jsonb_agg(to_jsonb(e) order by e.quando desc) from (select * from public.rotina_entregas where dia >= (now() at time zone 'America/Bahia')::date - 7 order by quando desc limit 500) e), '[]'::jsonb),
    'relatorios_daily', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'quando', a.quando, 'ator', a.ator, 'mensagem', a.mensagem, 'detalhes', a.detalhes) order by a.quando desc) from public.atividades a where a.entidade = 'daily' and a.tipo = 'relatorio' and a.quando > now() - interval '8 days'), '[]'::jsonb),
    'servidor_agora', now()$a$);
  if v_novo = v_def then raise exception 'abacaxi_read: trecho não encontrado'; end if;
  execute v_novo;
end $$;

-- só o servidor do app (anon + chave) chama
revoke all on function public.abacaxi_rotina_entregar(text, jsonb) from public, authenticated;
revoke all on function public.abacaxi_relatorio_daily(text, jsonb) from public, authenticated;
revoke all on function public.abacaxi_pop_salvar(text, jsonb) from public, authenticated;
grant execute on function public.abacaxi_rotina_entregar(text, jsonb) to anon;
grant execute on function public.abacaxi_relatorio_daily(text, jsonb) to anon;
grant execute on function public.abacaxi_pop_salvar(text, jsonb) to anon;
revoke all on function public.abacaxi_reuniao(text, jsonb) from public, authenticated;
grant execute on function public.abacaxi_reuniao(text, jsonb) to anon;
revoke all on function public.abacaxi_read(text) from public, authenticated;
grant execute on function public.abacaxi_read(text) to anon;

update public.datasets set updated_at = now() where name = 'meta';
