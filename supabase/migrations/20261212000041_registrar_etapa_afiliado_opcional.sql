-- registrar_etapa: o objeto `afiliado` só é exigido quando a etapa registrada é a de AFILIADO.
-- Nas demais etapas a chamada é aceita sem afiliado (ou com afiliado:null, que é o que o MCP mandava) e o afiliado já gravado no cartão é preservado
-- (só a etapa 'afiliado' mescla/grava o objeto; as outras nunca tocam nele). Resto da função, quadro de 12 colunas e gancho de notificações: intactos.
do $m$
declare d text; novo text;
begin
  select pg_get_functiondef('public.abacaxi_video_producao(text,jsonb)'::regprocedure) into d;
  novo := replace(d, $$  if p_payload ? 'afiliado' and jsonb_typeof(p_payload->'afiliado') <> 'object' then raise exception 'afiliado deve ser um objeto {url, sub_id, comissao_pct}'; end if;$$,
$$  if v_chave = 'afiliado' then
    if jsonb_typeof(p_payload->'afiliado') is distinct from 'object' then raise exception 'afiliado deve ser um objeto {url, sub_id, comissao_pct}'; end if;
  elsif p_payload ? 'afiliado' and jsonb_typeof(p_payload->'afiliado') not in ('object', 'null') then
    raise exception 'afiliado, quando enviado, deve ser um objeto {url, sub_id, comissao_pct}';
  end if;$$);
  if novo = d then raise exception 'abacaxi_video_producao: trava do afiliado não encontrada'; end if;
  execute novo;
end $m$;
