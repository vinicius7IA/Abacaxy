-- Organização do Escritório (pedido do Vinícius, 07/12/2026):
-- 1) registro de agente para cada cargo (id = id do cargo), "aguardando contratação" até registrar execução real;
-- 2) execuções já gravadas na tabela agente_execucoes voltam para o registro do agente (nada inventado);
-- 3) abacaxi_ingest cria o registro sozinho quando chega execução de um agente desconhecido e, se o id for de um cargo
--    (ou apelido: caxy → ceo, supervisor-qualidade → supervisor), liga o agente ao cargo;
-- 4) mapeia os 5 agentes antigos; 5) arquiva Verificação de Identidade; marca o bloqueio do Check Diário como resolvido.
create or replace function private.cargo_do_agente(p_ag text) returns text language sql stable set search_path = '' as $$
  select coalesce(
    (select c->>'id' from public.datasets d, jsonb_array_elements(d.payload->'cargos') c where d.name = 'empresa' and c->>'id' = p_ag and c->>'plataforma' <> 'humano'),
    case p_ag when 'caxy' then 'ceo' when 'supervisor-qualidade' then 'supervisor' end);
$$;

create or replace function private.execucoes_reais(p_ag text) returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', e.id, 'agente_id', e.agente_id, 'tarefa', e.tarefa, 'inicio', e.inicio, 'fim', e.fim,
    'resultado', e.resultado, 'resumo', e.resumo, 'erro', e.erro, 'registro_fonte', e.registro_fonte)) order by e.inicio), '[]'::jsonb)
  from public.agente_execucoes e where e.agente_id = p_ag;
$$;

do $mig$
declare v_c jsonb; v_id text; v_ids text[]; v_ag jsonb; v_ex jsonb;
begin
  -- registros por cargo + apelidos com execução real
  v_ids := array(select c->>'id' from public.datasets d, jsonb_array_elements(d.payload->'cargos') c where d.name = 'empresa' and c->>'plataforma' <> 'humano')
           || array['caxy', 'supervisor-qualidade'];
  foreach v_id in array v_ids loop
    continue when exists (select 1 from public.datasets d, jsonb_array_elements(d.payload->'agentes') a where d.name = 'agentes' and a->>'id' = v_id);
    select c into v_c from public.datasets d, jsonb_array_elements(d.payload->'cargos') c where d.name = 'empresa' and c->>'id' = private.cargo_do_agente(v_id);
    v_ex := private.execucoes_reais(v_id);
    v_ag := jsonb_build_object('id', v_id, 'nome', case v_id when 'caxy' then 'Caxy' when 'supervisor-qualidade' then 'Supervisor de Qualidade' else v_c->>'titulo' end,
      'cargo_id', v_c->>'id', 'plataforma', coalesce(v_c->>'plataforma', 'Muse'), 'especialidade', v_c->>'titulo', 'objetivo', v_c->>'entrega',
      'status', case when jsonb_array_length(v_ex) > 0 then 'ativo' else 'aguardando contratação' end,
      'aguardando_contratacao', jsonb_array_length(v_ex) = 0, 'execucoes', v_ex, 'criado_em', now(),
      'fonte', 'registro criado para o cargo do organograma (07/12/2026); execuções = só as registradas pelo próprio agente via MCP');
    update public.datasets set updated_at = now(), payload = jsonb_set(payload, '{agentes}', coalesce(payload->'agentes', '[]'::jsonb) || v_ag) where name = 'agentes';
  end loop;

  -- execuções da tabela que faltam nos registros existentes (ex.: dobra-producao-noturna)
  update public.datasets d set updated_at = now(), payload = jsonb_set(d.payload, '{agentes}', (
    select jsonb_agg(a || jsonb_build_object('execucoes', (
      select coalesce(jsonb_agg(x order by x->>'inicio'), '[]'::jsonb) from (
        select distinct on (x->>'id') x from (
          select x from jsonb_array_elements(coalesce(a->'execucoes', '[]'::jsonb)) x
          union all select x from jsonb_array_elements(private.execucoes_reais(a->>'id')) x) u order by x->>'id') w)))
    from jsonb_array_elements(d.payload->'agentes') a)) where d.name = 'agentes';

  -- cargo_id dos 5 agentes antigos
  update public.datasets d set payload = jsonb_set(d.payload, '{agentes}', (
    select jsonb_agg(case a->>'id'
      when 'dobra-coordenador-producao' then a || '{"cargo_id":"gerente-youtube"}'
      when 'tendencias-ia-videos' then a || '{"cargo_id":"pauteiro"}'
      when 'dobra-producao-noturna' then a || '{"cargo_id":"editor"}'
      when 'dobra-monetizacao-check-diario' then a || '{"cargo_id":"publicador"}'
      when 'dobra-caca-oportunidades' then a || '{"cargo_id":"cacador-shopee"}'
      when 'dobra-verificacao-identidade-check' then a || jsonb_build_object('status', 'concluído', 'arquivado', true,
        'nota_arquivo', 'Verificação de identidade do YouTube aprovada e cron removido (Vinícius, 07/12/2026). Agente arquivado.')
      else a end)
    from jsonb_array_elements(d.payload->'agentes') a)) where d.name = 'agentes';

  -- bloqueio do Check Diário resolvido (a execução original fica como registrada; só ganha a resolução)
  update public.datasets d set payload = jsonb_set(d.payload, '{agentes}', (
    select jsonb_agg(case when a->>'id' = 'dobra-monetizacao-check-diario' then jsonb_set(a, '{execucoes}', (
        select jsonb_agg(case when e->>'resultado' = 'bloqueado' then e || jsonb_build_object('resolvido', true, 'resolvido_em', '2026-12-06T18:50:00-03:00',
          'resolucao', 'Bloqueio resolvido: ep2 e ep3 publicados às 18:50 de 06/12 (informado pelo Vinícius em 07/12).') else e end)
        from jsonb_array_elements(coalesce(a->'execucoes', '[]'::jsonb)) e)) else a end)
    from jsonb_array_elements(d.payload->'agentes') a)) where d.name = 'agentes';

  -- cargos: liga o registro do próprio cargo, os apelidos e os 5 antigos
  update public.datasets d set updated_at = now(), payload = jsonb_set(d.payload, '{cargos}', (
    select jsonb_agg(case when c->>'plataforma' = 'humano' then c else jsonb_set(c, '{agentes}', (
      select coalesce(jsonb_agg(distinct x), '[]'::jsonb) from (
        select jsonb_array_elements(coalesce(c->'agentes', '[]'::jsonb)) x
        union all select to_jsonb(c->>'id')
        union all select to_jsonb('caxy'::text) where c->>'id' = 'ceo'
        union all select to_jsonb('supervisor-qualidade'::text) where c->>'id' = 'supervisor') u)) end)
    from jsonb_array_elements(d.payload->'cargos') c)) where d.name = 'empresa';
  update public.datasets set updated_at = now() where name = 'meta';
end $mig$;

-- ingest: execução de agente desconhecido cria o registro (e liga ao cargo quando o id é de um cargo)
do $mig$
declare d text;
begin
  select pg_get_functiondef('public.abacaxi_ingest(text,text,jsonb)'::regprocedure) into d;
  d := replace(d, $a$  elsif p_tipo = 'agente_execucao' then
$a$, $a$  elsif p_tipo = 'agente_execucao' then
    if not exists (select 1 from public.datasets dd, jsonb_array_elements(dd.payload->'agentes') ag where dd.name = 'agentes' and ag->>'id' = p_payload->>'agente_id') then
      update public.datasets set payload = jsonb_set(payload, '{agentes}', coalesce(payload->'agentes', '[]'::jsonb) || jsonb_build_object(
        'id', p_payload->>'agente_id', 'nome', p_payload->>'agente_id', 'cargo_id', private.cargo_do_agente(p_payload->>'agente_id'), 'plataforma', 'Muse',
        'status', 'ativo', 'execucoes', '[]'::jsonb, 'criado_em', now(), 'fonte', 'criado automaticamente na primeira execução registrada via MCP')) where name = 'agentes';
      if private.cargo_do_agente(p_payload->>'agente_id') is not null then
        update public.datasets dd set payload = jsonb_set(dd.payload, '{cargos}', (
          select jsonb_agg(case when c->>'id' = private.cargo_do_agente(p_payload->>'agente_id') and not (coalesce(c->'agentes', '[]'::jsonb) ? (p_payload->>'agente_id'))
            then jsonb_set(c, '{agentes}', coalesce(c->'agentes', '[]'::jsonb) || to_jsonb(p_payload->>'agente_id')) else c end)
          from jsonb_array_elements(dd.payload->'cargos') c)) where dd.name = 'empresa';
      end if;
    end if;
    -- primeira execução real: deixa de estar "aguardando contratação"
    update public.datasets dd set payload = jsonb_set(dd.payload, '{agentes}', (
      select jsonb_agg(case when ag->>'id' = p_payload->>'agente_id' then (ag - 'aguardando_contratacao') || '{"status":"ativo"}' else ag end)
      from jsonb_array_elements(dd.payload->'agentes') ag)) where dd.name = 'agentes';
$a$);
  if position('cargo_do_agente' in d) = 0 then raise exception 'patch do ingest não aplicado'; end if;
  execute d;
end $mig$;
