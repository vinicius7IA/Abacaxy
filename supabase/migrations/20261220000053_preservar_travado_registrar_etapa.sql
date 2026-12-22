-- registrar_etapa preserva travado/travado_motivo (pendência do painel 18/12 17:50).
-- Problema: ao registrar uma etapa como 'pronto', abacaxi_video_producao limpava a trava de
-- retenção do cartão sem ninguém destrancar (caso dobra-ep89: v2 bugada no YouTube, re-upload
-- do v3 pendente; a sincronização detectou e restaurou na mão). Registrar etapa é progresso de
-- produção, não é decisão de destravar: a trava pode ser de retenção (não publicar/agendar),
-- não da etapa que acabou de ficar pronta.
-- Correção (patch por replace sobre a função viva, mesmo padrão da 041/043/052): remove a linha
-- que limpa travado/travado_motivo no status 'pronto'. Destravar continua possível e explícito:
-- abacaxy_add_video com travado=false (abacaxi_upsert_video limpa o motivo e registra
-- 'trava resolvida' na atividade). Nenhum dado apagado; reversível reaplicando a linha.
-- Idempotente: se a linha já não estiver na função viva, não faz nada.
do $m$
declare d text; novo text;
begin
  select pg_get_functiondef('public.abacaxi_video_producao(text,jsonb)'::regprocedure) into d;
  if position($$if v_status = 'pronto' and coalesce((v_ep->>'travado')::boolean, false) then v_ep := v_ep || jsonb_build_object('travado', false, 'travado_motivo', null); end if;$$ in d) = 0 then
    raise notice 'abacaxi_video_producao: trava já preservada, nada a fazer';
    return;
  end if;
  novo := replace(d,
    $$  if v_status = 'pronto' and coalesce((v_ep->>'travado')::boolean, false) then v_ep := v_ep || jsonb_build_object('travado', false, 'travado_motivo', null); end if;
$$,
    $$  -- travado/travado_motivo preservados: registrar etapa pronta NÃO destrava o cartão.
  -- Destravar é explícito via abacaxy_add_video com travado=false.
$$);
  if novo = d or position('registrar etapa pronta NÃO destrava' in novo) = 0 then
    raise exception 'abacaxi_video_producao: substituição incompleta (preservar travado)';
  end if;
  execute novo;
end $m$;
