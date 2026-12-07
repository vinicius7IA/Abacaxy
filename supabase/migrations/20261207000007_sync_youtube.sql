-- Sincronização com o YouTube: grava SÓ números públicos (inscritos, views, vídeos) e histórico.
-- Nunca muda etapa, aprovação ou publicação de vídeo.
create or replace function public.abacaxi_sync_youtube(p_key text, p_payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_hoje text := coalesce(p_payload->>'data', to_char(now() at time zone 'America/Bahia', 'YYYY-MM-DD'));
  v_fonte text := coalesce(p_payload->>'fonte', 'Sincronização YouTube');
  v_canal jsonb; v_vid jsonb; v_c jsonb; v_hist jsonb; v_n_videos int := 0; v_n_canais int := 0;
  v_snaps jsonb; v_dobra jsonb; v_existe boolean;
begin
  perform private.check_key(p_key);
  for v_canal in select * from jsonb_array_elements(coalesce(p_payload->'canais', '[]'::jsonb)) loop
    select c into v_c from public.datasets d, jsonb_array_elements(d.payload->'canais') c where d.name = 'canais' and c->>'id' = v_canal->>'id';
    continue when v_c is null;
    -- mescla: número que a sincronização não conseguiu ler não chega aqui, então o último valor real fica
    v_c := v_c || jsonb_build_object('metricas', coalesce(v_c->'metricas', '{}'::jsonb) || (v_canal->'metricas') || jsonb_build_object('data', v_hoje, 'fonte', v_fonte, 'atualizado_em', now()), 'sincronizado_em', now());
    v_hist := coalesce((select jsonb_agg(h) from jsonb_array_elements(coalesce(v_c->'historico', '[]'::jsonb)) h where h->>'data' <> v_hoje), '[]'::jsonb)
      || jsonb_build_object('data', v_hoje, 'inscritos', v_c->'metricas'->'inscritos', 'views_total', v_c->'metricas'->'views_total', 'videos_publicos', v_c->'metricas'->'videos_publicos');
    v_c := v_c || jsonb_build_object('historico', v_hist);
    update public.datasets d set updated_at = now(), payload = jsonb_set(d.payload, '{canais}', (
      select jsonb_agg(case when c->>'id' = v_canal->>'id' then v_c else c end) from jsonb_array_elements(d.payload->'canais') c)) where d.name = 'canais';
    v_n_canais := v_n_canais + 1;
    if v_canal->>'id' = 'dobra' then v_dobra := v_c->'metricas'; end if;
  end loop;

  for v_vid in select * from jsonb_array_elements(coalesce(p_payload->'videos', '[]'::jsonb)) loop
    continue when coalesce(v_vid->>'youtube_id', '') !~ '^[A-Za-z0-9_-]{6,20}$';
    update public.datasets d set updated_at = now(), payload = jsonb_set(d.payload, '{episodios}', (
      select jsonb_agg(case when coalesce(e->>'url_publica', '') like '%' || (v_vid->>'youtube_id') || '%'
        then e || jsonb_build_object('metricas', coalesce(e->'metricas', '{}'::jsonb) || jsonb_build_object('views', v_vid->'views', 'fonte', v_fonte, 'atualizado_em', v_hoje))
        else e end) from jsonb_array_elements(d.payload->'episodios') e)) where d.name = 'episodios';
    v_n_videos := v_n_videos + 1;
  end loop;
  -- trailer do canal (fica no cadastro do canal)
  update public.datasets d set payload = jsonb_set(d.payload, '{canais}', (
    select jsonb_agg(case when c->'trailer'->>'url' is not null and exists (select 1 from jsonb_array_elements(coalesce(p_payload->'videos','[]'::jsonb)) v where c->'trailer'->>'url' like '%' || (v->>'youtube_id') || '%')
      then jsonb_set(c, '{trailer,views}', (select v->'views' from jsonb_array_elements(p_payload->'videos') v where c->'trailer'->>'url' like '%' || (v->>'youtube_id') || '%' limit 1))
      else c end) from jsonb_array_elements(d.payload->'canais') c)) where d.name = 'canais';

  -- snapshot diário do Dobra (série usada nos gráficos)
  if v_dobra is not null then
    select payload->'snapshots' into v_snaps from public.datasets where name = 'metricas';
    v_snaps := coalesce(v_snaps, '[]'::jsonb);
    select exists (select 1 from jsonb_array_elements(v_snaps) s where s->>'data' = v_hoje) into v_existe;
    if v_existe then
      v_snaps := (select jsonb_agg(case when s->>'data' = v_hoje then s || jsonb_build_object('fonte', v_fonte || ' — Dobra da Página',
        'youtube', coalesce(s->'youtube', '{}'::jsonb) || jsonb_strip_nulls(jsonb_build_object('inscritos', v_dobra->'inscritos', 'views_total', v_dobra->'views_total', 'videos_publicos', v_dobra->'videos_publicos'))) else s end) from jsonb_array_elements(v_snaps) s);
    else
      v_snaps := v_snaps || jsonb_build_object('data', v_hoje, 'fonte', v_fonte || ' — Dobra da Página',
        'youtube', jsonb_build_object('inscritos', v_dobra->'inscritos', 'views_total', v_dobra->'views_total', 'videos_publicos', v_dobra->'videos_publicos', 'horas_exibicao', null,
          'nota', 'Inscritos da página pública; views = soma dos vídeos públicos do feed. Horas só no YouTube Studio.'),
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
