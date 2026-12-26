-- Tags estruturadas no cartão (pendência do painel 11/12: get_video não expunha
-- tags nem afiliado estruturado; o afiliado já existe, as tags viviam só dentro
-- do texto da descrição). Regra do Vinícius 16/12: tags cheias até perto dos
-- 500 caracteres do YouTube em todo vídeo.
-- Mudança mínima e reversível: 'tags' entra na lista de campos permitidos do
-- abacaxi_upsert_video (array jsonb no próprio cartão, sem tabela nova, sem
-- apagar nada). A validação de formato/limite (array de textos, soma <= 500)
-- fica na borda MCP (validarTags em api/mcp.js). Cartão antigo sem tags segue
-- sem o campo (leitura devolve null — nunca inventa tag).
-- Idempotente: se 'tags' já estiver na lista, não faz nada. Se a função não
-- tiver a lista esperada, falha alto em vez de aplicar pela metade.
do $$
declare
  d text;
begin
  select pg_get_functiondef(p.oid) into d
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'abacaxi_upsert_video'
  limit 1;
  if d is null then
    raise exception 'abacaxi_upsert_video não encontrada — migration 059 abortada';
  end if;
  if position($$'afiliado','etapa_sub','tags'$$ in d) > 0 then
    raise notice 'tags já permitidas em abacaxi_upsert_video — nada a fazer';
    return;
  end if;
  if position($$'afiliado','etapa_sub']$$ in d) = 0 then
    raise exception 'abacaxi_upsert_video: lista de campos permitidos não reconhecida (tags)';
  end if;
  d := replace(d, $$'afiliado','etapa_sub']$$, $$'afiliado','etapa_sub','tags']$$);
  execute d;
end $$;
