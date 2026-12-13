-- Fato externo: cartão SEM aprovação registrada (ex.: preso em Montagem) pode ir direto para Agendado / No ar quando quem move informa a evidência
-- real do que já aconteceu fora do app. NÃO cria revisão/aprovador, NÃO gera notificação de aprovação (notificacoes_caxy só nasce de aprovar/ajuste)
-- e NÃO afrouxa a etapa 9 (aprovar). Marca o cartão com `fato_externo` {tipo, por, ator_tipo, em, da_etapa, nota}.
--   no_ar    exige url_publica (https) — data_publicacao opcional (padrão: hoje)
--   agendado exige agendado_para (data/hora ISO 8601 reais)
-- Aplicada com replace sobre a função viva (mantém o gancho de notificações, a regra de aprovação e tudo o mais exatamente como estavam):
--   1) declara v_externo; 2) troca o raise 'publicar/agendar exige aprovação antes' por validação do fato externo; 3) grava fato_externo no cartão.
-- (O texto da migration aplicada está no histórico do Supabase: "fato_externo_agendado_no_ar".)
do $m$
declare d text; novo text;
begin
  select pg_get_functiondef('public.abacaxi_video_etapa(text,jsonb)'::regprocedure) into d;
  novo := d;
  novo := replace(novo, $$v_agora timestamptz := now(); v_aprovador boolean := false;$$, $$v_agora timestamptz := now(); v_aprovador boolean := false; v_externo boolean := false;$$);
  novo := replace(novo, $$    if v_de not in (9, 10, 11) then raise exception 'publicar/agendar exige aprovação antes (vídeo está na etapa %)', v_de; end if;
    v_acao := case when v_para = 11 then 'publicar' else 'agendar' end;$$,
$$    v_acao := case when v_para = 11 then 'publicar' else 'agendar' end;
    if v_de not in (9, 10, 11) then
      if v_para = 11 and coalesce(p_payload->>'url_publica', v_ep->>'url_publica', '') !~ '^https://' then
        raise exception 'publicar sem aprovação registrada exige o fato externo: informe url_publica (link público real, https). O vídeo está na etapa % e nenhuma aprovação será criada', v_de;
      end if;
      if v_para = 10 then
        if coalesce(p_payload->>'agendado_para', '') = '' then raise exception 'agendar sem aprovação registrada exige o fato externo: informe agendado_para (data/hora reais do agendamento, ISO 8601). O vídeo está na etapa % e nenhuma aprovação será criada', v_de; end if;
        begin perform (p_payload->>'agendado_para')::timestamptz; exception when others then raise exception 'agendado_para inválido (use data/hora ISO 8601)'; end;
      end if;
      v_externo := true;
    end if;$$);
  novo := replace(novo, $$  if v_acao = 'agendar' and p_payload ? 'agendado_para' then v_ep := v_ep || jsonb_build_object('agendado_para', p_payload->>'agendado_para'); end if;$$,
$$  if v_acao = 'agendar' and p_payload ? 'agendado_para' then v_ep := v_ep || jsonb_build_object('agendado_para', p_payload->>'agendado_para'); end if;
  if v_externo then
    v_ep := v_ep || jsonb_build_object('fato_externo', jsonb_build_object('tipo', case when v_para = 11 then 'publicado' else 'agendado' end, 'por', v_ator, 'ator_tipo', v_tipo, 'em', v_agora, 'da_etapa', v_de,
      'nota', coalesce(v_nota, 'Fato externo já consumado, registrado sem aprovação no app (sem revisão)')));
  end if;$$);
  if novo = d or position('v_externo := true' in novo) = 0 or position('fato_externo' in novo) = 0 or position('v_externo boolean' in novo) = 0 then raise exception 'abacaxi_video_etapa: substituição incompleta'; end if;
  execute novo;
end $m$;
