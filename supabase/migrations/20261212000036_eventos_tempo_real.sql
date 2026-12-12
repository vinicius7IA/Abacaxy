-- Camada de tempo real: eventos (POST /api/eventos), webhook do YouTube e aviso de mudança para o painel.
-- Só adiciona: nada do MCP existente é removido. Única mudança em função antiga: o snapshot do dia deixa de ser
-- imutável (abacaxi_ingest passa a fazer UPSERT por data).

-- 1) Registro de todo evento recebido (idempotência + auditoria + órfãos do YouTube) ---------------------------------
create table if not exists public.eventos_recebidos (
  id uuid primary key,
  tipo text not null,
  fonte text,
  payload jsonb not null,
  ocorreu_em timestamptz,
  recebido_em timestamptz not null default now(),
  aplicado boolean not null default false,
  erro text,
  resumo text
);
create index if not exists eventos_recebidos_recebido_idx on public.eventos_recebidos (recebido_em desc);
alter table public.eventos_recebidos enable row level security; -- sem policies: só as funções SECURITY DEFINER acessam
revoke all on public.eventos_recebidos from anon, authenticated;

-- 2) Auxiliares ---------------------------------------------------------------------------------------------------------
-- Mescla b em a recursivamente. Campo null em b NÃO apaga o valor existente; campo ausente não mexe; arrays são trocados.
create or replace function private.jsonb_merge(a jsonb, b jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare k text; r jsonb := coalesce(a, '{}'::jsonb);
begin
  if b is null or jsonb_typeof(b) = 'null' then return a; end if;
  if jsonb_typeof(b) <> 'object' then return b; end if;
  if jsonb_typeof(r) <> 'object' then r := '{}'::jsonb; end if;
  for k in select jsonb_object_keys(b) loop
    if jsonb_typeof(b->k) = 'null' then continue; end if;
    r := jsonb_set(r, array[k], case when jsonb_typeof(b->k) = 'object' and jsonb_typeof(r->k) = 'object' then private.jsonb_merge(r->k, b->k) else b->k end, true);
  end loop;
  return r;
end $$;

-- Mescla campos no card (episódio) sem mexer na etapa.
create or replace function private.ep_patch(p_id text, p_patch jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.datasets d set updated_at = now(), payload = jsonb_set(d.payload, '{episodios}', (
    select jsonb_agg(case when e->>'id' = p_id then e || p_patch || jsonb_build_object('atualizado_em', now()) else e end order by o)
    from jsonb_array_elements(d.payload->'episodios') with ordinality x(e, o))) where d.name = 'episodios';
end $$;

-- Snapshot do dia: UPSERT. Cria se não existe; se existe, atualiza só os campos enviados (null não apaga).
-- A fonte de verdade que o painel lê é datasets.metricas.snapshots; a tabela metricas_snapshots acompanha.
create or replace function private.snapshot_upsert(p_data date, p_novo jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare v_txt text := p_data::text; v_snaps jsonb; v_atual jsonb; v_final jsonb; v_novo jsonb := (p_novo - 'ator') || jsonb_build_object('data', p_data::text); v_existe boolean;
begin
  select coalesce(payload->'snapshots', '[]'::jsonb) into v_snaps from public.datasets where name = 'metricas' for update;
  if v_snaps is null then raise exception 'dataset metricas não existe'; end if;
  select s into v_atual from jsonb_array_elements(v_snaps) s where s->>'data' = v_txt limit 1;
  if v_atual is null then select payload into v_atual from public.metricas_snapshots where data = p_data; end if;
  v_existe := v_atual is not null;
  v_final := case when v_existe then private.jsonb_merge(v_atual, v_novo) else v_novo end;
  insert into public.metricas_snapshots(data, payload, fonte) values (p_data, v_final, v_final->>'fonte')
    on conflict (data) do update set payload = excluded.payload, fonte = excluded.fonte;
  update public.datasets set updated_at = now(), payload = jsonb_set(payload, '{snapshots}',
    case when exists (select 1 from jsonb_array_elements(v_snaps) s where s->>'data' = v_txt)
      then (select jsonb_agg(case when s->>'data' = v_txt then v_final else s end order by o) from jsonb_array_elements(v_snaps) with ordinality x(s, o))
      else v_snaps || v_final end)
    where name = 'metricas';
  update public.datasets set updated_at = now(), payload = payload || jsonb_build_object('atualizado_em', v_txt, 'snapshot_atual', v_txt, 'atualizado_por', coalesce(v_final->>'fonte', 'evento'))
    where name = 'meta' and v_txt >= coalesce(payload->>'snapshot_atual', '');
  return case when v_existe then 'atualizado' else 'criado' end;
end $$;

-- 3) Aplicador de eventos (chamado por abacaxi_evento; roda dentro do sub-bloco que desfaz tudo se falhar) ---------------
create or replace function private.evento_aplicar(p_key text, p_tipo text, d jsonb, p_fonte text, p_ocorreu timestamptz) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_vid text := d->>'video_id'; v_ep jsonb; v_etapa int; v_nota text := nullif(d->>'nota',''); v_titulo text;
  v_url text; v_dia text; v_ag timestamptz; v_n int; v_canal jsonb; v_cid text; v_m jsonb; v_hoje text; v_snap jsonb := '{}'::jsonb; v_r jsonb; v_valor numeric;
  v_base text := to_char(coalesce(p_ocorreu, now()) at time zone 'America/Bahia', 'YYYY-MM-DD');
begin
  if p_tipo like 'video.%' then
    if coalesce(v_vid,'') = '' then raise exception 'video_id obrigatório'; end if;
    select e into v_ep from public.datasets x, jsonb_array_elements(x.payload->'episodios') e where x.name = 'episodios' and e->>'id' = v_vid;
    if v_ep is null then raise exception 'vídeo % não encontrado', v_vid; end if;
    if nullif(d->>'canal_id','') is not null and v_ep->>'canal_id' <> d->>'canal_id' then raise exception 'vídeo % não pertence ao canal %', v_vid, d->>'canal_id'; end if;
    v_etapa := (v_ep->>'etapa')::int; v_titulo := v_ep->>'titulo';
  end if;

  if p_tipo = 'video.publicado' then
    v_url := d->>'url_publica';
    if coalesce(v_url,'') !~ '^https://' then raise exception 'url_publica obrigatória (https)'; end if;
    v_dia := coalesce(nullif(d->>'data_publicacao',''), v_base);
    if v_dia !~ '^\d{4}-\d{2}-\d{2}' then raise exception 'data_publicacao inválida (use YYYY-MM-DD)'; end if;
    v_dia := left(v_dia, 10);
    if v_etapa = 11 then
      perform private.ep_patch(v_vid, jsonb_build_object('url_publica', coalesce(nullif(v_ep->>'url_publica',''), v_url), 'data_publicacao', coalesce(nullif(v_ep->>'data_publicacao',''), v_dia)));
      return 'já estava publicado: ' || v_titulo;
    elsif v_etapa in (9, 10) then
      perform public.abacaxi_video_etapa(p_key, jsonb_build_object('video_id', v_vid, 'etapa', 11, 'ator', p_fonte, 'ator_tipo', 'agente', 'nota', v_nota, 'url_publica', v_url, 'data_publicacao', v_dia));
    elsif v_etapa = 8 then
      perform public.abacaxi_video_ja_publico(p_key, jsonb_build_object('video_id', v_vid, 'url', v_url, 'data_publicacao', v_dia, 'ator', p_fonte, 'ator_tipo', 'agente', 'nota', v_nota));
    else raise exception 'transição inválida: vídeo está na etapa % e só publica a partir da Revisão (8)', v_etapa; end if;
    return 'Publicado: ' || v_titulo;

  elsif p_tipo = 'video.agendado' then
    begin v_ag := (d->>'agendado_para')::timestamptz; exception when others then v_ag := null; end;
    if v_ag is null then raise exception 'agendado_para obrigatório (data/hora ISO 8601)'; end if;
    if v_etapa = 11 then raise exception 'transição inválida: vídeo já está publicado'; end if;
    if v_etapa not in (9, 10) then raise exception 'transição inválida: vídeo está na etapa % e só agenda depois de aprovado (9)', v_etapa; end if;
    perform public.abacaxi_video_etapa(p_key, jsonb_build_object('video_id', v_vid, 'etapa', 10, 'ator', p_fonte, 'ator_tipo', 'agente', 'nota', v_nota, 'agendado_para', d->>'agendado_para'));
    if coalesce(d->>'url_publica','') ~ '^https://' then perform private.ep_patch(v_vid, jsonb_build_object('url_publica', d->>'url_publica')); end if;
    return 'Agendado: ' || v_titulo;

  elsif p_tipo = 'video.aprovado' then
    perform public.abacaxi_video_etapa(p_key, jsonb_build_object('video_id', v_vid, 'etapa', 9, 'ator', coalesce(nullif(d->>'agente_id',''), p_fonte), 'ator_tipo', 'agente', 'nota', v_nota));
    return 'Aprovado: ' || v_titulo;

  elsif p_tipo = 'video.upload_revisao' then
    v_url := d->>'video_revisao_url';
    if coalesce(v_url,'') !~ '^https://' then raise exception 'video_revisao_url obrigatória (https)'; end if;
    if coalesce(d->>'thumb_url','') <> '' and d->>'thumb_url' !~ '^https://' then raise exception 'thumb_url precisa ser https'; end if;
    if v_etapa > 8 then raise exception 'transição inválida: vídeo já passou da Revisão (etapa %)', v_etapa; end if;
    perform private.ep_patch(v_vid, jsonb_build_object('video_revisao_url', v_url) || case when coalesce(d->>'thumb_url','') <> '' then jsonb_build_object('thumb_url', d->>'thumb_url') else '{}'::jsonb end);
    if v_etapa < 8 then
      perform public.abacaxi_video_etapa(p_key, jsonb_build_object('video_id', v_vid, 'etapa', 8, 'ator', p_fonte, 'ator_tipo', 'agente', 'nota', v_nota));
    else
      insert into public.atividades(ator, tipo, entidade, entidade_id, mensagem) values (p_fonte, 'producao', 'video', v_vid, v_titulo || ': link de revisão atualizado');
    end if;
    return 'Em revisão: ' || v_titulo;

  elsif p_tipo = 'video.etapa_mudou' then
    begin v_n := (d->>'etapa')::int; exception when others then v_n := null; end;
    if v_n is null or v_n < 1 or v_n > 8 then raise exception 'etapa deve ser de 1 a 8 (para 9–11 use aprovado/agendado/publicado)'; end if;
    perform public.abacaxi_video_etapa(p_key, jsonb_build_object('video_id', v_vid, 'etapa', v_n, 'ator', p_fonte, 'ator_tipo', 'agente', 'nota', v_nota));
    return v_titulo || ' → etapa ' || v_n;

  elsif p_tipo = 'metricas.snapshot' then
    begin v_hoje := ((d->>'data')::date)::text; exception when others then v_hoje := null; end;
    if v_hoje is null or d->>'data' !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'data obrigatória (YYYY-MM-DD)'; end if;
    if jsonb_typeof(d->'canais') is not null and jsonb_typeof(d->'canais') <> 'object' then raise exception 'canais deve ser um objeto {canal_id:{...}}'; end if;
    for v_cid in select jsonb_object_keys(coalesce(d->'canais', '{}'::jsonb)) loop
      select c into v_canal from public.datasets x, jsonb_array_elements(x.payload->'canais') c where x.name = 'canais' and c->>'id' = v_cid;
      if v_canal is null then raise exception 'canal_id inválido: %', v_cid; end if;
      v_m := jsonb_strip_nulls(jsonb_build_object('inscritos', d->'canais'->v_cid->'inscritos', 'views_total', d->'canais'->v_cid->'views_total', 'videos_publicos', d->'canais'->v_cid->'videos_publicos'));
      if exists (select 1 from jsonb_each_text(v_m) where value !~ '^\d+$') then raise exception 'canais.%: inscritos, views_total e videos_publicos devem ser inteiros ≥ 0', v_cid; end if;
      if v_m <> '{}'::jsonb then
        v_canal := v_canal || jsonb_build_object('metricas', private.jsonb_merge(coalesce(v_canal->'metricas','{}'::jsonb), v_m) || jsonb_build_object('data', v_hoje, 'fonte', p_fonte, 'atualizado_em', now()), 'sincronizado_em', now());
        v_canal := v_canal || jsonb_build_object('historico', coalesce((select jsonb_agg(h order by o) from jsonb_array_elements(coalesce(v_canal->'historico','[]'::jsonb)) with ordinality x(h, o) where h->>'data' <> v_hoje), '[]'::jsonb)
          || private.jsonb_merge(coalesce((select h from jsonb_array_elements(coalesce(v_canal->'historico','[]'::jsonb)) h where h->>'data' = v_hoje limit 1), jsonb_build_object('data', v_hoje)), v_m));
        update public.datasets x set updated_at = now(), payload = jsonb_set(x.payload, '{canais}', (
          select jsonb_agg(case when c->>'id' = v_cid then v_canal else c end order by o) from jsonb_array_elements(x.payload->'canais') with ordinality y(c, o))) where x.name = 'canais';
        v_snap := jsonb_set(v_snap, array['canais', v_cid], v_m, true);
        if v_cid = 'dobra' then v_snap := v_snap || jsonb_build_object('youtube', v_m); end if; -- o painel lê o YouTube do snapshot a partir do Dobra
      end if;
    end loop;
    if jsonb_typeof(d->'shopee') = 'object' then
      v_m := jsonb_strip_nulls(jsonb_build_object('vendas_brl', d->'shopee'->'vendas_brl', 'cliques_30d', d->'shopee'->'cliques_30d'));
      if exists (select 1 from jsonb_each_text(v_m) where value !~ '^\d+(\.\d+)?$') then raise exception 'shopee: vendas_brl e cliques_30d devem ser números ≥ 0'; end if;
      if v_m <> '{}'::jsonb then v_snap := v_snap || jsonb_build_object('shopee', v_m); end if;
    end if;
    v_snap := v_snap || jsonb_build_object('fonte', coalesce(nullif(d->>'fonte_coleta',''), p_fonte));
    v_url := private.snapshot_upsert(v_hoje::date, v_snap);
    insert into public.atividades(ator, tipo, entidade, entidade_id, mensagem, detalhes)
      values (p_fonte, 'snapshot', 'metricas', v_hoje, 'Snapshot de métricas de ' || v_hoje || ' ' || v_url || ' (' || p_fonte || ')', jsonb_build_object('evento', p_tipo, 'campos', v_snap - 'fonte'));
    return 'Snapshot de ' || v_hoje || ' ' || v_url;

  elsif p_tipo = 'venda.registrada' then
    begin v_valor := (d->>'valor_brl')::numeric; exception when others then v_valor := null; end;
    if v_valor is null or v_valor <= 0 then raise exception 'valor_brl obrigatório e maior que zero'; end if;
    v_dia := coalesce(nullif(d->>'data',''), v_base);
    if v_dia !~ '^\d{4}-\d{2}-\d{2}' then raise exception 'data inválida (use YYYY-MM-DD)'; end if;
    perform public.abacaxi_fin_lancar(p_key, jsonb_build_object('tipo', 'receita', 'valor', v_valor, 'data', left(v_dia, 10),
      'descricao', coalesce(nullif(btrim(d->>'produto'),''), 'Venda') || coalesce(' · ' || nullif(btrim(d->>'origem'),''), ''),
      'categoria', coalesce(nullif(btrim(d->>'origem'),''), 'venda'), 'status', 'realizado', 'fonte', p_fonte, 'ator', p_fonte, 'ator_tipo', 'agente'));
    return 'Venda de R$ ' || v_valor || coalesce(' (' || nullif(d->>'origem','') || ')', '');
  end if;
  raise exception 'tipo de evento desconhecido: %', p_tipo;
end $$;

-- 4) Porta de entrada dos eventos --------------------------------------------------------------------------------------
-- Devolve {ok, status, aplicado|duplicado|erro}. Evento com erro fica registrado (aplicado=false, erro) e NADA é aplicado pela metade.
create or replace function public.abacaxi_evento(p_key text, p_evento jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_tipo text; v_fonte text; v_d jsonb; v_oc timestamptz; v_n int; v_res text; v_ap boolean; v_er text;
  tipos text[] := array['video.publicado','video.agendado','video.aprovado','video.upload_revisao','video.etapa_mudou','metricas.snapshot','venda.registrada'];
begin
  perform private.check_key(p_key);
  if jsonb_typeof(p_evento) <> 'object' then return jsonb_build_object('ok', false, 'status', 422, 'erro', 'corpo deve ser um objeto JSON'); end if;
  begin v_id := (p_evento->>'id')::uuid; exception when others then v_id := null; end;
  if v_id is null then return jsonb_build_object('ok', false, 'status', 422, 'erro', 'id (uuid) obrigatório'); end if;
  v_tipo := coalesce(p_evento->>'tipo', ''); v_fonte := coalesce(nullif(btrim(p_evento->>'fonte'), ''), 'evento');
  v_d := case when jsonb_typeof(p_evento->'dados') = 'object' then p_evento->'dados' else null end;
  begin v_oc := (p_evento->>'ocorreu_em')::timestamptz; exception when others then v_oc := null; end;

  insert into public.eventos_recebidos(id, tipo, fonte, payload, ocorreu_em) values (v_id, left(v_tipo, 60), left(v_fonte, 80), p_evento, v_oc) on conflict (id) do nothing;
  get diagnostics v_n = row_count;
  if v_n = 0 then
    select aplicado, erro into v_ap, v_er from public.eventos_recebidos where id = v_id for update;
    if v_ap or v_er is null then return jsonb_build_object('ok', true, 'status', 200, 'duplicado', true); end if; -- já aplicado: não aplica de novo
    -- falhou antes (ex.: card ainda não existia): o reenvio com o mesmo id tenta de novo
  end if;

  begin
    if not (v_tipo = any(tipos)) then raise exception 'tipo desconhecido: % (aceitos: %)', v_tipo, array_to_string(tipos, ', '); end if;
    if v_d is null then raise exception 'dados deve ser um objeto'; end if;
    v_res := private.evento_aplicar(p_key, v_tipo, v_d, left(v_fonte, 80), v_oc);
    update public.eventos_recebidos set aplicado = true, erro = null, resumo = v_res where id = v_id;
    return jsonb_build_object('ok', true, 'status', 200, 'aplicado', v_res);
  exception when others then -- desfaz tudo que o evento tinha começado a aplicar
    update public.eventos_recebidos set aplicado = false, erro = left(sqlerrm, 500) where id = v_id;
    return jsonb_build_object('ok', false, 'status', 422, 'erro', sqlerrm);
  end;
end $$;

-- 5) Webhook do YouTube (WebSub): casa cada vídeo do feed com um card e marca como publicado; sem card vira órfão. ------
-- p_payload: {entradas:[{video_id, titulo, link, publicado, atualizado}]}
create or replace function public.abacaxi_websub(p_key text, p_payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare en jsonb; v_vid text; v_titulo text; v_link text; v_pub text; v_ep jsonb; v_id uuid; v_n int; v_res text; v_out jsonb := '[]'::jsonb; v_ap boolean; v_er text;
begin
  perform private.check_key(p_key);
  for en in select * from jsonb_array_elements(coalesce(p_payload->'entradas', '[]'::jsonb)) loop
    v_vid := en->>'video_id'; v_titulo := nullif(btrim(en->>'titulo'), ''); v_pub := en->>'publicado';
    continue when coalesce(v_vid, '') !~ '^[A-Za-z0-9_-]{6,20}$';
    v_link := coalesce(nullif(en->>'link', ''), 'https://www.youtube.com/watch?v=' || v_vid);
    if v_link !~ '^https://' then v_link := 'https://www.youtube.com/watch?v=' || v_vid; end if;
    v_id := md5('websub:' || v_vid || ':' || coalesce(en->>'atualizado', v_pub, ''))::uuid; -- 1 registro por (vídeo, atualização)
    insert into public.eventos_recebidos(id, tipo, fonte, payload, ocorreu_em) values (v_id, 'video.publicado', 'youtube-websub', en,
      case when v_pub ~ '^\d{4}-\d{2}-\d{2}' then v_pub::timestamptz end) on conflict (id) do nothing;
    get diagnostics v_n = row_count;
    if v_n = 0 then
      select aplicado, erro into v_ap, v_er from public.eventos_recebidos where id = v_id;
      if v_ap or v_er is null or v_er = 'sem card correspondente' then v_out := v_out || jsonb_build_object('video_id', v_vid, 'resultado', 'duplicado'); continue; end if;
    end if;
    -- 1º por link do vídeo (url_publica / video_revisao_url contendo o videoId); 2º por título exato
    select e into v_ep from public.datasets x, jsonb_array_elements(x.payload->'episodios') e
      where x.name = 'episodios' and (coalesce(e->>'url_publica', '') like '%' || v_vid || '%' or coalesce(e->>'video_revisao_url', '') like '%' || v_vid || '%') limit 1;
    if v_ep is null and v_titulo is not null then
      select e into v_ep from public.datasets x, jsonb_array_elements(x.payload->'episodios') e where x.name = 'episodios' and e->>'titulo' = v_titulo limit 1;
    end if;
    if v_ep is null then
      update public.eventos_recebidos set aplicado = false, erro = 'sem card correspondente' where id = v_id;
      v_out := v_out || jsonb_build_object('video_id', v_vid, 'resultado', 'orfao');
      continue;
    end if;
    begin
      v_res := private.evento_aplicar(p_key, 'video.publicado', jsonb_build_object('video_id', v_ep->>'id', 'url_publica', v_link, 'data_publicacao', left(v_pub, 10)), 'youtube-websub', null);
      update public.eventos_recebidos set aplicado = true, erro = null, resumo = v_res where id = v_id;
      v_out := v_out || jsonb_build_object('video_id', v_vid, 'resultado', 'aplicado', 'card', v_ep->>'id');
    exception when others then
      update public.eventos_recebidos set aplicado = false, erro = left(sqlerrm, 500) where id = v_id;
      v_out := v_out || jsonb_build_object('video_id', v_vid, 'resultado', 'erro', 'erro', sqlerrm);
    end;
  end loop;
  return jsonb_build_object('ok', true, 'entradas', v_out);
end $$;

revoke all on function public.abacaxi_evento(text, jsonb), public.abacaxi_websub(text, jsonb) from public;
grant execute on function public.abacaxi_evento(text, jsonb), public.abacaxi_websub(text, jsonb) to anon;

-- 6) Matar o bug do snapshot imutável: abacaxi_ingest('metricas_snapshot') agora faz UPSERT por data (MCP continua igual) -
create or replace function public.abacaxi_ingest(p_key text, p_tipo text, p_payload jsonb) returns jsonb
language plpgsql security definer set search_path to '' as $function$
declare v_data date; v_modo text;
begin
  perform private.check_key(p_key);

  if p_tipo = 'metricas_snapshot' then
    v_data := (p_payload->>'data')::date;
    v_modo := private.snapshot_upsert(v_data, p_payload);
    insert into public.atividades(ator, tipo, entidade, entidade_id, mensagem)
      values (coalesce(p_payload->>'ator','checagem-diaria'), 'snapshot', 'metricas', v_data::text, 'Snapshot de métricas de ' || v_data || ' ' || v_modo);

  elsif p_tipo = 'agente_execucao' then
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
    update public.datasets dd set payload = jsonb_set(dd.payload, '{agentes}', (
      select jsonb_agg(case when ag->>'id' = p_payload->>'agente_id' then (ag - 'aguardando_contratacao') || '{"status":"ativo"}' else ag end)
      from jsonb_array_elements(dd.payload->'agentes') ag)) where dd.name = 'agentes';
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
end $function$;

-- 7) Tempo real: aviso de mudança (Realtime Broadcast) -----------------------------------------------------------------
-- O painel usa login próprio (não é Supabase Auth) e as tabelas têm RLS sem policies, então postgres_changes não entregaria
-- nada ao navegador (e liberar SELECT para anon exporia os dados). O banco avisa só "algo mudou em <tabela>" (sem dados) num
-- canal de broadcast; o painel, ao receber, relê pela API autenticada (/api/data), que já respeita a sessão.
create or replace function private.rt_avisar() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  begin perform realtime.send(jsonb_build_object('t', tg_table_name), 'mudou', 'abacaxy-painel', false);
  exception when others then null; end; -- aviso nunca derruba a gravação
  return null;
end $$;

drop trigger if exists rt_datasets on public.datasets;
create trigger rt_datasets after insert or update or delete on public.datasets for each statement execute function private.rt_avisar();
drop trigger if exists rt_metricas on public.metricas_snapshots;
create trigger rt_metricas after insert or update or delete on public.metricas_snapshots for each statement execute function private.rt_avisar();
drop trigger if exists rt_atividades on public.atividades;
create trigger rt_atividades after insert on public.atividades for each statement execute function private.rt_avisar();
drop trigger if exists rt_financeiro on public.financeiro_lancamentos;
create trigger rt_financeiro after insert or update on public.financeiro_lancamentos for each statement execute function private.rt_avisar();
