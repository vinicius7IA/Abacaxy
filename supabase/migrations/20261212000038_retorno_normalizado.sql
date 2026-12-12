-- O MCP/painel recebem o cartão devolvido por abacaxi_video_etapa e abacaxi_video_ja_publico: ele precisa já vir com fase,
-- fase_ordem e etapa_label coerentes com a etapa nova (o gatilho só normaliza o que é gravado, não o retorno).
do $m$
declare d text; novo text;
begin
  select pg_get_functiondef('public.abacaxi_video_etapa(text,jsonb)'::regprocedure) into d;
  novo := replace(d, $$'acao', v_acao, 'video', v_ep)$$, $$'acao', v_acao, 'video', private.normalizar_episodio(v_ep))$$);
  if novo = d then raise exception 'abacaxi_video_etapa: retorno não encontrado'; end if;
  execute novo;

  select pg_get_functiondef('public.abacaxi_video_ja_publico(text,jsonb)'::regprocedure) into d;
  novo := replace(d, $$return jsonb_build_object('ok', true, 'video', v_ep);$$, $$return jsonb_build_object('ok', true, 'video', private.normalizar_episodio(v_ep));$$);
  if novo = d then raise exception 'abacaxi_video_ja_publico: retorno não encontrado'; end if;
  execute novo;
end $m$;
