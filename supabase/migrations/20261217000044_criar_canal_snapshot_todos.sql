-- 044 · Fluxo permanente de criar canal + snapshot somando TODOS os canais.
-- Motivo (ordem do Vinícius, 2026-12-17): o painel só tinha 4 canais fixos, o Meditação do Dia
-- não entrava, e o snapshot diário guardava só o Dobra no topo (youtube.inscritos = Dobra),
-- então a visão geral mostrava um canal como se fosse o total.
-- Reversível e sem apagar dado: só cria função nova, amplia campos do update e troca o corpo
-- do sync para gravar youtube.canais (todos) + total no topo. Snapshot antigo não é reescrito;
-- a leitura (MCP/front) normaliza somando youtube.canais quando ele existe.

-- 1) Criar canal (idempotente: id existente devolve o canal, sem duplicar) -------------------
create or replace function public.abacaxi_create_canal(p_key text, p_payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id text := p_payload->>'id'; v_c jsonb; v_total int;
begin
  perform private.check_key(p_key);
  if v_id is null or v_id !~ '^[a-z0-9][a-z0-9-]{1,60}$' then raise exception 'id inválido (minúsculas, números e hífen)'; end if;
  if coalesce(btrim(p_payload->>'nome'), '') = '' then raise exception 'nome é obrigatório'; end if;
  if p_payload->>'url' is not null and p_payload->>'url' !~ '^https://' then raise exception 'url precisa ser https'; end if;
  if p_payload->>'channel_id' is not null and p_payload->>'channel_id' !~ '^UC[A-Za-z0-9_-]{10,}$' then raise exception 'channel_id deve ser o id UC... do YouTube'; end if;

  select c into v_c from public.datasets d, jsonb_array_elements(d.payload->'canais') c
   where d.name = 'canais' and c->>'id' = v_id;
  if v_c is not null then
    return jsonb_build_object('ok', true, 'criado', false, 'ja_existia', true, 'canal', v_c);
  end if;

  v_c := jsonb_build_object(
    'id', v_id, 'slug', v_id, 'nome', p_payload->>'nome',
    'plataforma', coalesce(p_payload->>'plataforma', 'YouTube'),
    'handle', p_payload->'handle', 'url', p_payload->'url', 'channel_id', p_payload->'channel_id',
    'instagram', p_payload->'instagram', 'logo_url', p_payload->'logo_url', 'banner_url', p_payload->'banner_url',
    'status', coalesce(p_payload->>'status', 'no_ar'), 'status_label', coalesce(p_payload->>'status_label', 'No ar'),
    'descricao_curta', p_payload->'descricao_curta',
    'identidade', coalesce(p_payload->'identidade', '{}'::jsonb),
    'bloqueadores', '[]'::jsonb, 'proximo_passo', p_payload->'proximo_passo',
    'metricas', '{}'::jsonb, 'historico', '[]'::jsonb,
    'criado_em', now(), 'atualizado_em', now(), 'fonte', 'abacaxy_create_channel');

  update public.datasets d set updated_at = now(),
    payload = jsonb_set(d.payload, '{canais}', coalesce(d.payload->'canais', '[]'::jsonb) || v_c)
   where d.name = 'canais';
  select jsonb_array_length(payload->'canais') into v_total from public.datasets where name = 'canais';

  insert into public.atividades(ator, tipo, entidade, entidade_id, mensagem, detalhes)
    values (coalesce(p_payload->>'ator', 'agente'), 'cadastro', 'canal', v_id,
            'Canal criado no painel: ' || (v_c->>'nome') || ' (' || v_id || ')', p_payload - 'ator');
  update public.datasets set updated_at = now() where name = 'meta';
  return jsonb_build_object('ok', true, 'criado', true, 'total_canais', v_total, 'canal', v_c);
end $$;
revoke all on function public.abacaxi_create_canal(text, jsonb) from public;
grant execute on function public.abacaxi_create_canal(text, jsonb) to anon;

-- 2) update_canal aceita channel_id/plataforma (canal novo entra no sync/WebSub sem código) ---
create or replace function public.abacaxi_update_canal(p_key text, p_payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id text := p_payload->>'id'; v_c jsonb; k text;
  permitidos text[] := array['nome','nome_status','url','handle','instagram','logo_url','banner_url','status','status_label','descricao_curta','identidade','ep1','trailer','bloqueadores','proximo_passo','channel_id','plataforma'];
begin
  perform private.check_key(p_key);
  select c into v_c from public.datasets d, jsonb_array_elements(d.payload->'canais') c where d.name = 'canais' and c->>'id' = v_id;
  if v_c is null then raise exception 'canal % não encontrado (crie com abacaxy_create_channel)', v_id; end if;
  for k in select jsonb_object_keys(p_payload) loop
    continue when k = 'id' or k = 'ator';
    if not (k = any(permitidos)) then raise exception 'campo % não pode ser alterado por aqui', k; end if;
    if k in ('logo_url','banner_url','url') and p_payload->>k is not null and p_payload->>k !~ '^https://' then raise exception '% precisa ser uma URL https', k; end if;
    if k = 'channel_id' and p_payload->>k is not null and p_payload->>k !~ '^UC[A-Za-z0-9_-]{10,}$' then raise exception 'channel_id deve ser o id UC... do YouTube'; end if;
    if jsonb_typeof(v_c->k) = 'object' and jsonb_typeof(p_payload->k) = 'object' then v_c := jsonb_set(v_c, array[k], (v_c->k) || (p_payload->k));
    else v_c := v_c || jsonb_build_object(k, p_payload->k); end if;
  end loop;
  v_c := v_c || jsonb_build_object('atualizado_em', now());
  update public.datasets d set updated_at = now(), payload = jsonb_set(d.payload, '{canais}', (
    select jsonb_agg(case when c->>'id' = v_id then v_c else c end) from jsonb_array_elements(d.payload->'canais') c)) where d.name = 'canais';
  insert into public.atividades(ator, tipo, entidade, entidade_id, mensagem, detalhes)
    values (coalesce(p_payload->>'ator','painel'), 'cadastro', 'canal', v_id, 'Canal ' || (v_c->>'nome') || ' atualizado: ' || (select string_agg(x, ', ') from jsonb_object_keys(p_payload - 'id' - 'ator') x), p_payload - 'ator');
  update public.datasets set updated_at = now() where name = 'meta';
  return v_c;
end $$;

-- 3) Sync do YouTube: snapshot diário com TODOS os canais + total no topo -------------------
-- Mesmo corpo da migration 007, trocando o trecho "snapshot diário do Dobra" por todos os canais.
create or replace function public.abacaxi_sync_youtube(p_key text, p_payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_hoje text := coalesce(p_payload->>'data', to_char(now() at time zone 'America/Bahia', 'YYYY-MM-DD'));
  v_fonte text := coalesce(p_payload->>'fonte', 'Sincronização YouTube');
  v_canal jsonb; v_vid jsonb; v_c jsonb; v_hist jsonb; v_n_videos int := 0; v_n_canais int := 0;
  v_snaps jsonb; v_existe boolean; v_por_canal jsonb := '{}'::jsonb;
  v_tot_inscritos bigint; v_tot_views bigint; v_tot_videos bigint; v_yt jsonb;
begin
  perform private.check_key(p_key);
  for v_canal in select * from jsonb_array_elements(coalesce(p_payload->'canais', '[]'::jsonb)) loop
    select c into v_c from public.datasets d, jsonb_array_elements(d.payload->'canais') c where d.name = 'canais' and c->>'id' = v_canal->>'id';
    continue when v_c is null;
    v_c := v_c || jsonb_build_object('metricas', coalesce(v_c->'metricas', '{}'::jsonb) || (v_canal->'metricas') || jsonb_build_object('data', v_hoje, 'fonte', v_fonte, 'atualizado_em', now()), 'sincronizado_em', now());
    v_hist := coalesce((select jsonb_agg(h) from jsonb_array_elements(coalesce(v_c->'historico', '[]'::jsonb)) h where h->>'data' <> v_hoje), '[]'::jsonb)
      || jsonb_build_object('data', v_hoje, 'inscritos', v_c->'metricas'->'inscritos', 'views_total', v_c->'metricas'->'views_total', 'videos_publicos', v_c->'metricas'->'videos_publicos');
    v_c := v_c || jsonb_build_object('historico', v_hist);
    update public.datasets d set updated_at = now(), payload = jsonb_set(d.payload, '{canais}', (
      select jsonb_agg(case when c->>'id' = v_canal->>'id' then v_c else c end) from jsonb_array_elements(d.payload->'canais') c)) where d.name = 'canais';
    v_n_canais := v_n_canais + 1;
    v_por_canal := v_por_canal || jsonb_build_object(v_canal->>'id', jsonb_strip_nulls(jsonb_build_object(
      'inscritos', v_c->'metricas'->'inscritos', 'views_total', v_c->'metricas'->'views_total', 'videos_publicos', v_c->'metricas'->'videos_publicos')));
  end loop;

  for v_vid in select * from jsonb_array_elements(coalesce(p_payload->'videos', '[]'::jsonb)) loop
    continue when coalesce(v_vid->>'youtube_id', '') !~ '^[A-Za-z0-9_-]{6,20}$';
    update public.datasets d set updated_at = now(), payload = jsonb_set(d.payload, '{episodios}', (
      select jsonb_agg(case when coalesce(e->>'url_publica', '') like '%' || (v_vid->>'youtube_id') || '%'
        then e || jsonb_build_object('metricas', coalesce(e->'metricas', '{}'::jsonb) || jsonb_build_object('views', v_vid->'views', 'fonte', v_fonte, 'atualizado_em', v_hoje))
        else e end) from jsonb_array_elements(d.payload->'episodios') e)) where d.name = 'episodios';
    v_n_videos := v_n_videos + 1;
  end loop;
  update public.datasets d set payload = jsonb_set(d.payload, '{canais}', (
    select jsonb_agg(case when c->'trailer'->>'url' is not null and exists (select 1 from jsonb_array_elements(coalesce(p_payload->'videos','[]'::jsonb)) v where c->'trailer'->>'url' like '%' || (v->>'youtube_id') || '%')
      then jsonb_set(c, '{trailer,views}', (select v->'views' from jsonb_array_elements(p_payload->'videos') v where c->'trailer'->>'url' like '%' || (v->>'youtube_id') || '%' limit 1))
      else c end) from jsonb_array_elements(d.payload->'canais') c)) where d.name = 'canais';

  -- Snapshot diário: detalhe por canal + TOTAL no topo (antes o topo era só o Dobra).
  if v_n_canais > 0 then
    select sum((m->>'inscritos')::bigint), sum((m->>'views_total')::bigint), sum((m->>'videos_publicos')::bigint)
      into v_tot_inscritos, v_tot_views, v_tot_videos
      from jsonb_each(v_por_canal) as x(id, m);
    v_yt := jsonb_strip_nulls(jsonb_build_object(
      'inscritos', v_tot_inscritos, 'views_total', v_tot_views, 'videos_publicos', v_tot_videos,
      'canais', v_por_canal,
      'total_de', 'soma de youtube.canais (' || v_n_canais || ' canais)',
      'nota', 'Total = soma de todos os canais sincronizados; detalhe em youtube.canais. Views = soma dos vídeos públicos do feed (até 15 por canal). Horas só no YouTube Studio.'));
    select payload->'snapshots' into v_snaps from public.datasets where name = 'metricas';
    v_snaps := coalesce(v_snaps, '[]'::jsonb);
    select exists (select 1 from jsonb_array_elements(v_snaps) s where s->>'data' = v_hoje) into v_existe;
    if v_existe then
      v_snaps := (select jsonb_agg(case when s->>'data' = v_hoje
        then s || jsonb_build_object('fonte', v_fonte, 'youtube', coalesce(s->'youtube', '{}'::jsonb) || v_yt)
        else s end) from jsonb_array_elements(v_snaps) s);
    else
      v_snaps := v_snaps || jsonb_build_object('data', v_hoje, 'fonte', v_fonte, 'youtube', v_yt,
        'shopee', jsonb_build_object('vendas_brl', null, 'links_ativos', null, 'comissoes_brl', null, 'nota', 'Não verificado nesta sincronização.'),
        'instagram', jsonb_build_object('seguidores', null, 'posts', null, 'nota', 'Não verificado nesta sincronização.'));
    end if;
    update public.datasets set updated_at = now(), payload = jsonb_set(payload, '{snapshots}', v_snaps) where name = 'metricas';
  end if;

  update public.datasets set updated_at = now(), payload = payload || jsonb_build_object('atualizado_em', v_hoje, 'snapshot_atual', v_hoje, 'atualizado_por', v_fonte) where name = 'meta';
  insert into public.atividades(ator, tipo, entidade, entidade_id, mensagem, detalhes)
    values (coalesce(p_payload->>'ator', 'Sincronização YouTube'), 'cadastro', 'canal', 'todos', coalesce(p_payload->>'resumo', 'Números do YouTube atualizados'), jsonb_build_object('canais', v_n_canais, 'videos', v_n_videos));
  return jsonb_build_object('ok', true, 'canais', v_n_canais, 'videos', v_n_videos, 'data', v_hoje);
end $$;
revoke all on function public.abacaxi_sync_youtube(text, jsonb) from public;
grant execute on function public.abacaxi_sync_youtube(text, jsonb) to anon;
