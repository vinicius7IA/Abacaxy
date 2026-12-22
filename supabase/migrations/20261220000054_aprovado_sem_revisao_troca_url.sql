-- Aprovado sem revisão (id2) + troca de URL/data na mesma etapa (pendências 15/12 18:30 e id2).
-- Problema 1 (id2): cartão legado em Aprovado (9) com revisao null nunca foi aprovado de verdade,
--   mas agente não podia devolver para Revisão (8): "agente não pode tirar um vídeo
--   aprovado/publicado do fluxo". Risco: rotina que confia em fase=aprovado agenda vídeo
--   nunca revisado. Em 20/12 20:09 restavam 2 (dobra-ep21, dobra-ep22 de 42 aprovados).
-- Problema 2: abacaxy_move_video fase=no_ar em cartão já no_ar retornava ok sem aplicar
--   (professor-historia-ep02: url_publica seguiu apontando p/ vídeo excluído). Causa:
--   abacaxi_video_fase só chamava abacaxi_video_etapa quando a etapa mudava e descartava
--   url_publica/agendado_para/video_revisao_url em silêncio na mesma etapa.
-- Correção (patch por replace sobre as funções vivas, padrão 043/052; aprovação, fato externo,
-- notificações e devolução de agendado intactos):
--   1) DEVOLUÇÃO SEM REVISÃO: de Aprovado (9) para Revisão (8) por agente ou humano SOMENTE
--      quando revisao está null (nunca aprovado de verdade), exigindo nota com o motivo.
--      Reusa o bloco da 052: limpa agendado_para e registra revisao {status:'ajuste',...} —
--      nenhuma aprovação é inventada. Aprovado COM revisão continua intocável por agente
--      (desaprovar segue do Presidente/Assistente de Aprovação).
--   2) MESMA ETAPA: no_ar + url_publica https troca a URL pública (substituição de vídeo
--      publicado, data_publicacao opcional); agendado + agendado_para reagenda e
--      video_revisao_url/url_publica grava em video_revisao_url. Nota obrigatória,
--      auditoria em video_eventos ('trocar_url_publica'/'reagendar'), nada descartado
--      em silêncio: URL não-https é recusada com erro claro.
-- Reversível: reaplicar as definições anteriores (histórico do Supabase). Nenhum dado apagado.
-- Idempotente: se o patch já estiver na função viva, não faz nada. Depende da 052 aplicada antes.
do $m$
declare d text; novo text;
begin
  select pg_get_functiondef('public.abacaxi_video_etapa(text,jsonb)'::regprocedure) into d;
  if position('aprovado sem revisão registrada' in d) > 0 then
    raise notice 'abacaxi_video_etapa: devolução sem revisão já aplicada, nada a fazer';
    return;
  end if;
  if position('v_devolver' in d) = 0 then
    raise exception 'abacaxi_video_etapa: migration 052 (devolução) precisa ser aplicada antes da 054';
  end if;
  novo := replace(d, $$  elsif v_de = 10 and v_para in (8, 9) then$$,
$$  elsif v_de = 9 and v_para = 8 and coalesce(v_ep->>'revisao', '') = '' then
    if v_nota is null then raise exception 'devolver aprovado sem revisão registrada para Revisão exige uma nota com o motivo'; end if;
    v_acao := 'devolver'; v_devolver := true;
  elsif v_de = 10 and v_para in (8, 9) then$$);
  if novo = d or position('aprovado sem revisão registrada' in novo) = 0 then
    raise exception 'abacaxi_video_etapa: substituição incompleta (aprovado sem revisão)';
  end if;
  execute novo;
end $m$;

do $m$
declare d text; novo text;
begin
  select pg_get_functiondef('public.abacaxi_video_fase(text,jsonb)'::regprocedure) into d;
  if position('trocar_url_publica' in d) > 0 then
    raise notice 'abacaxi_video_fase: troca de URL já aplicada, nada a fazer';
    return;
  end if;
  novo := replace(d, $$  if v_de <> v_et then
    v_r := public.abacaxi_video_etapa(p_key, (p_payload - 'fase') || jsonb_build_object('etapa', v_et));
    select e into v_ep from public.datasets d, jsonb_array_elements(d.payload->'episodios') e where d.name = 'episodios' and e->>'id' = v_id;
  end if;$$,
$$  if v_de <> v_et then
    v_r := public.abacaxi_video_etapa(p_key, (p_payload - 'fase') || jsonb_build_object('etapa', v_et));
    select e into v_ep from public.datasets d, jsonb_array_elements(d.payload->'episodios') e where d.name = 'episodios' and e->>'id' = v_id;
  end if;
  if v_de = v_et and v_et in (10, 11) and (p_payload ? 'url_publica' or p_payload ? 'agendado_para' or p_payload ? 'video_revisao_url') then
    if v_tipo not in ('humano','agente') then raise exception 'ator_tipo inválido'; end if;
    if v_nota is null then raise exception 'trocar URL/data de vídeo já agendado/publicado exige uma nota com o motivo (ex.: vídeo substituído no YouTube)'; end if;
    if v_et = 11 then
      if coalesce(p_payload->>'url_publica', '') !~ '^https://' then raise exception 'trocar url_publica de vídeo publicado exige a nova url_publica (https)'; end if;
      v_ep := v_ep || jsonb_build_object('url_publica', p_payload->>'url_publica', 'atualizado_em', v_agora);
      if p_payload ? 'data_publicacao' then v_ep := v_ep || jsonb_build_object('data_publicacao', p_payload->>'data_publicacao'); end if;
    else
      if p_payload ? 'agendado_para' then
        begin perform (p_payload->>'agendado_para')::timestamptz; exception when others then raise exception 'agendado_para inválido (use data/hora ISO 8601)'; end;
        v_ep := v_ep || jsonb_build_object('agendado_para', p_payload->>'agendado_para');
      end if;
      if coalesce(p_payload->>'video_revisao_url', p_payload->>'url_publica', '') <> '' then
        if coalesce(p_payload->>'video_revisao_url', p_payload->>'url_publica') !~ '^https://' then raise exception 'URL do vídeo agendado precisa ser https (video_revisao_url ou url_publica)'; end if;
        v_ep := v_ep || jsonb_build_object('video_revisao_url', coalesce(p_payload->>'video_revisao_url', p_payload->>'url_publica'));
      end if;
      v_ep := v_ep || jsonb_build_object('atualizado_em', v_agora);
    end if;
    v_ep := private.normalizar_episodio(v_ep);
    update public.datasets d set updated_at = v_agora, payload = jsonb_set(d.payload, '{episodios}', (
      select jsonb_agg(case when e->>'id' = v_id then v_ep else e end) from jsonb_array_elements(d.payload->'episodios') e))
     where d.name = 'episodios';
    insert into public.video_eventos(video_id, de_etapa, para_etapa, acao, ator, ator_tipo, nota, detalhes)
      values (v_id, v_de, v_et, case when v_et = 11 then 'trocar_url_publica' else 'reagendar' end, v_ator, v_tipo, v_nota, p_payload);
    insert into public.atividades(ator, tipo, entidade, entidade_id, mensagem)
      values (v_ator, 'producao', 'video', v_id, (v_ep->>'titulo') || ': ' || case when v_et = 11 then 'url_publica trocada — ' else 'reagendado — ' end || v_nota);
    update public.datasets set updated_at = v_agora where name = 'meta';
  end if;$$);
  if novo = d or position('trocar_url_publica' in novo) = 0 or position('exige uma nota com o motivo' in novo) = 0 then
    raise exception 'abacaxi_video_fase: substituição incompleta (troca de URL)';
  end if;
  execute novo;
end $m$;
