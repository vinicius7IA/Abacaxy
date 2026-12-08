-- 1) Sincronização do YouTube rápida: os views dos vídeos entram numa gravação só (antes regravava a lista
--    inteira de episódios uma vez por vídeo e estourava o tempo limite de 3 s).
-- 2) Texto completo de uma entrega (o painel recebe só o começo dos roteiros e pede o resto ao abrir "ler").
do $$
declare v_def text; v_velho text; v_novo text;
begin
  v_def := pg_get_functiondef('public.abacaxi_sync_youtube(text,jsonb)'::regprocedure);
  v_velho := $v$  for v_vid in select * from jsonb_array_elements(coalesce(p_payload->'videos', '[]'::jsonb)) loop
    continue when coalesce(v_vid->>'youtube_id', '') !~ '^[A-Za-z0-9_-]{6,20}$';
    update public.datasets d set updated_at = now(), payload = jsonb_set(d.payload, '{episodios}', (
      select jsonb_agg(case when coalesce(e->>'url_publica', '') like '%' || (v_vid->>'youtube_id') || '%'
        then e || jsonb_build_object('metricas', coalesce(e->'metricas', '{}'::jsonb) || jsonb_build_object('views', v_vid->'views', 'fonte', v_fonte, 'atualizado_em', v_hoje))
        else e end) from jsonb_array_elements(d.payload->'episodios') e)) where d.name = 'episodios';
    v_n_videos := v_n_videos + 1;
  end loop;$v$;
  v_novo := $v$  select count(*) into v_n_videos from jsonb_array_elements(coalesce(p_payload->'videos', '[]'::jsonb)) v
    where coalesce(v->>'youtube_id', '') ~ '^[A-Za-z0-9_-]{6,20}$';
  if v_n_videos > 0 then
    update public.datasets d set updated_at = now(), payload = jsonb_set(d.payload, '{episodios}', (
      select jsonb_agg(coalesce((
          select e || jsonb_build_object('metricas', coalesce(e->'metricas', '{}'::jsonb) || jsonb_build_object('views', v->'views', 'fonte', v_fonte, 'atualizado_em', v_hoje))
          from jsonb_array_elements(p_payload->'videos') v
          where coalesce(v->>'youtube_id', '') ~ '^[A-Za-z0-9_-]{6,20}$' and coalesce(e->>'url_publica', '') like '%' || (v->>'youtube_id') || '%'
          limit 1), e) order by o)
      from jsonb_array_elements(d.payload->'episodios') with ordinality x(e, o))) where d.name = 'episodios';
  end if;$v$;
  if position(v_velho in v_def) = 0 then raise exception 'trecho do laço de vídeos não encontrado em abacaxi_sync_youtube'; end if;
  execute replace(v_def, v_velho, v_novo);
end $$;

create or replace function public.abacaxi_entrega_texto(p_key text, p_video text, p_etapa text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v jsonb;
begin
  perform private.check_key(p_key);
  select e->'producao'->p_etapa into v from public.datasets d, jsonb_array_elements(d.payload->'episodios') e
    where d.name = 'episodios' and e->>'id' = p_video;
  if v is null then raise exception 'entrega não encontrada'; end if;
  return jsonb_build_object('video_id', p_video, 'etapa', p_etapa, 'texto', v->>'texto', 'url', v->>'url', 'por', v->>'por', 'em', v->>'em');
end $$;
revoke all on function public.abacaxi_entrega_texto(text, text, text) from public, authenticated;
grant execute on function public.abacaxi_entrega_texto(text, text, text) to anon;
