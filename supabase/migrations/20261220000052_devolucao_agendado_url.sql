-- Devolução de agendado + URL do vídeo agendado (pendências do painel 19/12 22:00 e 20/12 00:50).
-- Problema 1: vídeo desagendado no Studio (reprovado: sem gancho/CTA, zoom) ficava preso em Agendado
--   no painel — agente não podia tirar de etapa >= 9 ("agente não pode tirar um vídeo aprovado/publicado
--   do fluxo") e não havia caminho de devolução com auditoria. Agendado inflado e cartão mentindo.
-- Problema 2: abacaxy_move_video para agendado com agendado_para + url_publica gravava etapa/data mas
--   descartava a URL (url_publica e video_revisao_url seguiam null na releitura).
-- Correção (patch por replace sobre a função viva, mesmo padrão da 043; preserva aprovação, fato
-- externo, notificações e o resto exatamente como estão):
--   1) DEVOLUÇÃO: de Agendado (10) para Revisão (8) ou Aprovado (9), por agente ou humano, EXIGE nota
--      com o motivo (ex.: "desagendado no Studio: reprovado, sem gancho/CTA"). Limpa agendado_para.
--      Para Revisão, revisao vira {status:'ajuste', por, tipo, em, nota} — a aprovação anterior fica
--      no histórico (video_eventos), nada é apagado. Para Aprovado, revisao fica como está (só
--      desagendou). Ação registrada: 'devolver' (não gera notificação de aprovação/ajuste: quem
--      devolve é quem já sabe; notificação segue só de aprovar/ajuste).
--      Publicado (11) continua intocável por agente; Aprovado (9) -> Revisão por agente comum
--      continua bloqueado (desaprovar é do Presidente/Assistente de Aprovação).
--   2) URL DO AGENDADO: agendar com url_publica ou video_revisao_url (https) grava em
--      video_revisao_url — o vídeo agendado ainda NÃO é público, então a URL não vira url_publica
--      (não fingir publicação). URL não-https é recusada com erro claro em vez de descartada em silêncio.
-- Reversível: reaplicar a definição anterior da função (histórico do Supabase). Nenhum dado apagado.
-- Idempotente: se o patch já estiver na função viva, não faz nada.
do $m$
declare d text; novo text;
begin
  select pg_get_functiondef('public.abacaxi_video_etapa(text,jsonb)'::regprocedure) into d;
  if position('v_devolver' in d) > 0 then
    raise notice 'abacaxi_video_etapa: devolução já aplicada, nada a fazer';
    return;
  end if;
  novo := d;
  novo := replace(novo, $$v_aprovador boolean := false; v_externo boolean := false;$$,
    $$v_aprovador boolean := false; v_externo boolean := false; v_devolver boolean := false;$$);
  novo := replace(novo, $$  else
    if v_de >= 9 and v_tipo = 'agente' then raise exception 'agente não pode tirar um vídeo aprovado/publicado do fluxo'; end if;
    v_acao := 'mover';
  end if;$$,
$$  elsif v_de = 10 and v_para in (8, 9) then
    if v_nota is null then raise exception 'devolver um vídeo agendado exige uma nota com o motivo (ex.: desagendado no Studio: reprovado, sem gancho/CTA)'; end if;
    v_acao := 'devolver'; v_devolver := true;
  else
    if v_de >= 9 and v_tipo = 'agente' then raise exception 'agente não pode tirar um vídeo aprovado/publicado do fluxo'; end if;
    v_acao := 'mover';
  end if;$$);
  novo := replace(novo, $$  if v_acao = 'agendar' and p_payload ? 'agendado_para' then v_ep := v_ep || jsonb_build_object('agendado_para', p_payload->>'agendado_para'); end if;$$,
$$  if v_acao = 'agendar' and p_payload ? 'agendado_para' then v_ep := v_ep || jsonb_build_object('agendado_para', p_payload->>'agendado_para'); end if;
  if v_acao = 'agendar' and coalesce(p_payload->>'video_revisao_url', p_payload->>'url_publica', '') <> '' then
    if coalesce(p_payload->>'video_revisao_url', p_payload->>'url_publica') !~ '^https://' then raise exception 'URL do vídeo agendado precisa ser https (video_revisao_url ou url_publica)'; end if;
    v_ep := v_ep || jsonb_build_object('video_revisao_url', coalesce(p_payload->>'video_revisao_url', p_payload->>'url_publica'));
  end if;
  if v_devolver then
    v_ep := v_ep || jsonb_build_object('agendado_para', null);
    if v_para = 8 then v_ep := v_ep || jsonb_build_object('revisao', jsonb_build_object('status','ajuste','por',v_ator,'tipo',v_tipo,'em',v_agora,'nota',v_nota)); end if;
  end if;$$);
  if novo = d or position('v_devolver boolean' in novo) = 0 or position('''devolver''' in novo) = 0
     or position('URL do vídeo agendado precisa ser https' in novo) = 0 then
    raise exception 'abacaxi_video_etapa: substituição incompleta (devolução/URL)';
  end if;
  execute novo;
end $m$;
