-- Move na mesma fase no_ar gravando video_revisao_url (pendência do painel 22/12 22:45).
-- Problema: Durma ep106 teve o vídeo substituído (url_publica já era a v2), mas
--   video_revisao_url seguia apontando para o vídeo antigo excluído. O move
--   fase=no_ar com url_publica + video_revisao_url novos retornou ok:true e
--   descartou video_revisao_url em silêncio na releitura.
-- Causa: o bloco "mesma etapa" da migration 054 entra quando o payload traz
--   url_publica/agendado_para/video_revisao_url, mas no ramo publicado (11) só
--   escrevia url_publica (+ data_publicacao) — video_revisao_url nunca era gravado.
-- Correção (patch por replace sobre a função viva, padrão 043/052/054; devolução,
--   fato externo, notificações e reagendamento intactos):
--   no_ar na mesma fase aceita trocar url_publica E/OU video_revisao_url (cada um
--   https quando informado; pelo menos um dos dois), grava os dois campos
--   informados e segue exigindo nota + auditoria em video_eventos/atividades.
--   Nada é descartado em silêncio: URL não-https é recusada com erro claro.
-- Reversível: reaplicar a definição anterior da função (histórico do Supabase).
--   Nenhum dado apagado. Idempotente. Depende da 054 aplicada antes.
do $m$
declare d text; novo text;
begin
  select pg_get_functiondef('public.abacaxi_video_fase(text,jsonb)'::regprocedure) into d;
  if position('video_revisao_url de vídeo publicado precisa ser https' in d) > 0 then
    raise notice 'abacaxi_video_fase: video_revisao_url em no_ar já aplicado, nada a fazer';
    return;
  end if;
  if position('trocar_url_publica' in d) = 0 then
    raise exception 'abacaxi_video_fase: migration 054 (troca de URL na mesma etapa) precisa ser aplicada antes da 060';
  end if;
  novo := replace(d, $$    if v_et = 11 then
      if coalesce(p_payload->>'url_publica', '') !~ '^https://' then raise exception 'trocar url_publica de vídeo publicado exige a nova url_publica (https)'; end if;
      v_ep := v_ep || jsonb_build_object('url_publica', p_payload->>'url_publica', 'atualizado_em', v_agora);
      if p_payload ? 'data_publicacao' then v_ep := v_ep || jsonb_build_object('data_publicacao', p_payload->>'data_publicacao'); end if;$$,
$$    if v_et = 11 then
      if coalesce(p_payload->>'url_publica', '') = '' and coalesce(p_payload->>'video_revisao_url', '') = '' then raise exception 'trocar URL de vídeo publicado exige a nova url_publica e/ou video_revisao_url (https)'; end if;
      if coalesce(p_payload->>'url_publica', '') <> '' and p_payload->>'url_publica' !~ '^https://' then raise exception 'url_publica de vídeo publicado precisa ser https'; end if;
      if coalesce(p_payload->>'video_revisao_url', '') <> '' and p_payload->>'video_revisao_url' !~ '^https://' then raise exception 'video_revisao_url de vídeo publicado precisa ser https'; end if;
      v_ep := v_ep || jsonb_build_object('atualizado_em', v_agora);
      if coalesce(p_payload->>'url_publica', '') <> '' then v_ep := v_ep || jsonb_build_object('url_publica', p_payload->>'url_publica'); end if;
      if coalesce(p_payload->>'video_revisao_url', '') <> '' then v_ep := v_ep || jsonb_build_object('video_revisao_url', p_payload->>'video_revisao_url'); end if;
      if p_payload ? 'data_publicacao' then v_ep := v_ep || jsonb_build_object('data_publicacao', p_payload->>'data_publicacao'); end if;$$);
  if novo = d or position('video_revisao_url de vídeo publicado precisa ser https' in novo) = 0
     or position($$jsonb_build_object('video_revisao_url', p_payload->>'video_revisao_url')$$ in novo) = 0 then
    raise exception 'abacaxi_video_fase: substituição incompleta (video_revisao_url em no_ar)';
  end if;
  execute novo;
end $m$;
