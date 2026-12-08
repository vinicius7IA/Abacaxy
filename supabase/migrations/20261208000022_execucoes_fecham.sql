-- Execuções de agente que "nunca terminam".
-- Causa: os agentes registravam o começo com um id ("...-inicio") e o fim com outro ("...-fim").
-- O começo ficava aberto para sempre e o agente aparecia "trabalhando" (ou "sem fim há N h").
-- Agora: um relatório final (concluido/parcial/falhou/bloqueado) fecha o começo aberto da
-- mesma tarefa do mesmo agente, mesmo com id diferente; inicio/fim vazios recebem a hora real
-- em que o relatório chegou.

create or replace function public.abacaxi_ingest(p_key text, p_tipo text, p_payload jsonb)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare v_data date; v_id text; v_ag text; v_ini timestamptz; v_fim timestamptz; v_res text; v_ab timestamptz; v_ids text[]; v_row jsonb;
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
    v_id := p_payload->>'id'; v_ag := p_payload->>'agente_id';
    v_res := lower(btrim(coalesce(p_payload->>'resultado', '')));
    v_res := case
      when v_res in ('concluida', 'concluído', 'concluída', 'ok', 'feito', 'sucesso') then 'concluido'
      when v_res in ('em execução', 'em_execução', 'executando', 'iniciado', 'trabalhando') then 'em_execucao'
      when v_res in ('erro', 'falha') then 'falhou'
      when v_res in ('bloqueada') then 'bloqueado'
      else v_res end;
    v_ini := coalesce((p_payload->>'inicio')::timestamptz, (select x.inicio from public.agente_execucoes x where x.id = v_id));
    v_fim := (p_payload->>'fim')::timestamptz;
    if v_res <> 'em_execucao' then
      v_fim := coalesce(v_fim, (select x.fim from public.agente_execucoes x where x.id = v_id), now());
      -- fecha o começo da mesma tarefa registrado com outro id (o par "-inicio"/"-fim")
      select min(x.inicio), array_agg(x.id) into v_ab, v_ids
        from public.agente_execucoes x
        where x.agente_id = v_ag and x.id <> v_id and x.resultado = 'em_execucao' and x.fim is null
          and lower(btrim(x.tarefa)) = lower(btrim(coalesce(p_payload->>'tarefa', '')));
      if v_ids is not null then
        v_ini := least(coalesce(v_ini, v_ab), v_ab);
        delete from public.agente_execucoes where id = any(v_ids);
      end if;
    end if;
    v_ini := coalesce(v_ini, now());

    if not exists (select 1 from public.datasets dd, jsonb_array_elements(dd.payload->'agentes') ag where dd.name = 'agentes' and ag->>'id' = v_ag) then
      update public.datasets set payload = jsonb_set(payload, '{agentes}', coalesce(payload->'agentes', '[]'::jsonb) || jsonb_build_object(
        'id', v_ag, 'nome', v_ag, 'cargo_id', private.cargo_do_agente(v_ag), 'plataforma', 'Muse',
        'status', 'ativo', 'execucoes', '[]'::jsonb, 'criado_em', now(), 'fonte', 'criado automaticamente na primeira execução registrada via MCP')) where name = 'agentes';
      if private.cargo_do_agente(v_ag) is not null then
        update public.datasets dd set payload = jsonb_set(dd.payload, '{cargos}', (
          select jsonb_agg(case when c->>'id' = private.cargo_do_agente(v_ag) and not (coalesce(c->'agentes', '[]'::jsonb) ? v_ag)
            then jsonb_set(c, '{agentes}', coalesce(c->'agentes', '[]'::jsonb) || to_jsonb(v_ag)) else c end)
          from jsonb_array_elements(dd.payload->'cargos') c)) where dd.name = 'empresa';
      end if;
    end if;
    update public.datasets dd set payload = jsonb_set(dd.payload, '{agentes}', (
      select jsonb_agg(case when ag->>'id' = v_ag then (ag - 'aguardando_contratacao') || '{"status":"ativo"}' else ag end)
      from jsonb_array_elements(dd.payload->'agentes') ag)) where dd.name = 'agentes';

    insert into public.agente_execucoes(id, agente_id, tarefa, inicio, fim, resultado, resumo, erro, registro_fonte)
      values (v_id, v_ag, p_payload->>'tarefa', v_ini, v_fim, v_res, p_payload->>'resumo', p_payload->>'erro', p_payload->>'registro_fonte')
      on conflict (id) do update set
        inicio = least(public.agente_execucoes.inicio, excluded.inicio),
        fim = excluded.fim, resultado = excluded.resultado,
        tarefa = coalesce(excluded.tarefa, public.agente_execucoes.tarefa),
        resumo = coalesce(excluded.resumo, public.agente_execucoes.resumo),
        erro = excluded.erro,
        registro_fonte = coalesce(excluded.registro_fonte, public.agente_execucoes.registro_fonte);

    select jsonb_strip_nulls(jsonb_build_object('id', e.id, 'agente_id', e.agente_id, 'tarefa', e.tarefa, 'inicio', e.inicio, 'fim', e.fim,
      'resultado', e.resultado, 'resumo', e.resumo, 'erro', e.erro, 'registro_fonte', e.registro_fonte)) into v_row
      from public.agente_execucoes e where e.id = v_id;

    update public.datasets d set updated_at = now(), payload = jsonb_set(d.payload, '{agentes}', (
      select jsonb_agg(
        case when ag->>'id' = v_ag
          then jsonb_set(ag, '{execucoes}', (
            select coalesce(jsonb_agg(e), '[]'::jsonb) || v_row
            from jsonb_array_elements(coalesce(ag->'execucoes','[]'::jsonb)) e
            where e->>'id' <> v_id and not (e->>'id' = any(coalesce(v_ids, '{}'::text[])))))
          else ag end)
      from jsonb_array_elements(d.payload->'agentes') ag))
      where d.name = 'agentes';
    insert into public.atividades(ator, tipo, entidade, entidade_id, mensagem, detalhes)
      values (v_ag, 'execucao', 'agente', v_ag,
              coalesce(p_payload->>'tarefa','Execução') || ' — ' || coalesce(v_res,'?'), v_row);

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
end $function$;

-- ---------------------------------------------------------------- limpeza dos registros que já existem
alter table public.agente_execucoes drop constraint agente_execucoes_resultado_check;
alter table public.agente_execucoes add constraint agente_execucoes_resultado_check
  check (resultado = any (array['em_execucao', 'concluido', 'parcial', 'falhou', 'bloqueado', 'sem_retorno']));
-- 1) início vazio: a hora real em que o primeiro relatório chegou
update public.agente_execucoes e set inicio = coalesce(
  (select min(a.quando) from public.atividades a where a.tipo = 'execucao' and a.detalhes->>'id' = e.id), e.created_at)
  where e.inicio is null;
-- 2) relatório final sem fim: a hora real em que o relatório final chegou
update public.agente_execucoes e set fim = coalesce(
  (select max(a.quando) from public.atividades a where a.tipo = 'execucao' and a.detalhes->>'id' = e.id and a.detalhes->>'resultado' = e.resultado), e.created_at)
  where e.fim is null and e.resultado <> 'em_execucao';
-- 3) pares "-inicio"/"-fim": o começo aberto é absorvido pelo final da mesma tarefa
with pares as (
  select x.id aberto, f.id final, x.inicio
  from public.agente_execucoes x
  join lateral (
    select f.id from public.agente_execucoes f
    where f.agente_id = x.agente_id and f.id <> x.id and f.resultado <> 'em_execucao'
      and lower(btrim(f.tarefa)) = lower(btrim(x.tarefa)) and f.fim >= x.inicio - interval '5 minutes'
    order by f.fim limit 1) f on true
  where x.resultado = 'em_execucao' and x.fim is null
), ini as (
  update public.agente_execucoes f set inicio = least(f.inicio, p.inicio)
  from (select final, min(inicio) inicio from pares group by final) p where f.id = p.final
  returning f.id
)
delete from public.agente_execucoes where id in (select aberto from pares);
-- 4) começos abertos há mais de 24 h sem nenhum relatório final: ficam marcados como "sem retorno"
--    (não sabemos se a tarefa foi feita; nada é dado como concluído)
update public.agente_execucoes set resultado = 'sem_retorno',
  erro = coalesce(erro, 'O agente registrou o começo e nunca registrou o fim. Marcado na verificação geral de 08/12/2026: não sabemos se a tarefa foi feita.')
  where resultado = 'em_execucao' and fim is null and inicio < now() - interval '24 hours';

-- 5) espelho no dataset de agentes: execuções que estão na tabela vêm da tabela; as antigas que só
--    existem no dataset continuam como estão; as absorvidas saem
update public.datasets d set updated_at = now(), payload = jsonb_set(d.payload, '{agentes}', (
  select jsonb_agg(
    case when ag ? 'execucoes' or exists (select 1 from public.agente_execucoes x where x.agente_id = ag->>'id')
      then jsonb_set(ag, '{execucoes}', (
        select coalesce(jsonb_agg(e), '[]'::jsonb)
        from jsonb_array_elements(coalesce(ag->'execucoes', '[]'::jsonb)) e
        where e->>'id' like 'exec-%' and not exists (select 1 from public.agente_execucoes x where x.id = e->>'id')
          and not exists (select 1 from public.atividades a where a.tipo = 'execucao' and a.detalhes->>'id' = e->>'id')
      ) || private.execucoes_reais(ag->>'id'))
      else ag end)
  from jsonb_array_elements(d.payload->'agentes') ag))
  where d.name = 'agentes';
