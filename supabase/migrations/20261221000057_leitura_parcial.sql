-- Leitura filtrada no servidor (raiz do 57014 recorrente, 19-21/12): abacaxi_read devolve TODOS os
-- datasets + atividades/chat/financeiro/tarefas/conexoes/problemas/entregas a cada chamada MCP,
-- mesmo quando a ferramenta so precisa de um dataset (ex.: list_channels). Com 859 cartoes e
-- frentes escrevendo, a leitura geral volta a passar do statement_timeout de 8s.
-- abacaxi_read_parcial(p_key, p_datasets, p_secoes) devolve a MESMA forma (datasets/secoes pedidas,
-- servidor_agora) montando SO o que foi pedido: dataset fora da lista nem e lido da tabela, secao
-- fora da lista nem e consultada. Lista vazia/nula = nada daquela parte (nunca tudo por acidente).
-- abacaxi_read segue intacta (painel/chat/sync). Reversivel: drop function public.abacaxi_read_parcial(text,text[],text[]);
create or replace function public.abacaxi_read_parcial(p_key text, p_datasets text[] default '{}', p_secoes text[] default '{}')
 returns jsonb language plpgsql security definer set search_path to '' as $function$
declare r jsonb := jsonb_build_object('datasets', '{}'::jsonb, 'servidor_agora', now());
begin
  perform private.check_key(p_key);
  if coalesce(array_length(p_datasets,1),0) > 0 then
    select jsonb_set(r, '{datasets}', coalesce((select jsonb_object_agg(name, jsonb_build_object('payload', case when name = 'episodios' then private.episodios_enxutos(payload) else payload end, 'updated_at', updated_at)) from public.datasets where name = any(p_datasets)), '{}'::jsonb)) into r;
  end if;
  if 'atividades' = any(coalesce(p_secoes,'{}')) then
    r := r || jsonb_build_object('atividades', coalesce((select jsonb_agg(to_jsonb(a) order by a.quando desc) from (select * from public.atividades order by quando desc limit 100) a), '[]'::jsonb));
  end if;
  if 'chat' = any(coalesce(p_secoes,'{}')) then
    r := r || jsonb_build_object('chat', coalesce((select jsonb_agg(to_jsonb(c) order by c.quando) from (select * from public.chat_mensagens where conversa_id is null or conversa_id not like 'agente-%' order by quando desc limit 100) c), '[]'::jsonb));
  end if;
  if 'financeiro' = any(coalesce(p_secoes,'{}')) then
    r := r || jsonb_build_object('financeiro', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'data', f.data, 'tipo', f.tipo, 'categoria', f.categoria, 'canal_id', f.canal_id, 'descricao', f.descricao, 'valor', f.valor_centavos / 100.0, 'recorrencia', f.recorrencia, 'status', f.status, 'fonte', f.fonte, 'criado_por', f.criado_por, 'criado_tipo', f.criado_tipo, 'criado_em', f.criado_em) order by f.data desc) from public.financeiro_lancamentos f where f.removido_em is null), '[]'::jsonb));
  end if;
  if 'tarefas' = any(coalesce(p_secoes,'{}')) then
    r := r || jsonb_build_object('tarefas', coalesce((select jsonb_agg(to_jsonb(t) order by t.criado_em desc) from (select * from public.tarefas order by criado_em desc limit 300) t), '[]'::jsonb));
  end if;
  if 'conexoes' = any(coalesce(p_secoes,'{}')) then
    r := r || jsonb_build_object('conexoes', jsonb_build_object('ultima', (select max(em) from public.mcp_chamadas), 'n_24h', (select count(*) from public.mcp_chamadas where em > now() - interval '24 hours'), 'agentes', coalesce((select jsonb_agg(x order by x->>'ultima' desc) from (select jsonb_build_object('agente', agente, 'ultima', max(em), 'n_24h', count(*) filter (where em > now() - interval '24 hours'), 'ferramenta', (array_agg(ferramenta order by em desc))[1]) x from public.mcp_chamadas where agente is not null and em > now() - interval '7 days' group by agente) s), '[]'::jsonb)));
  end if;
  if 'problemas' = any(coalesce(p_secoes,'{}')) then
    r := r || jsonb_build_object('problemas', coalesce((select jsonb_agg(to_jsonb(p) order by p.criado_em desc) from (select * from public.app_problemas order by (status = 'aberto') desc, criado_em desc limit 50) p), '[]'::jsonb));
  end if;
  if 'entregas' = any(coalesce(p_secoes,'{}')) then
    r := r || jsonb_build_object('entregas', coalesce((select jsonb_agg(to_jsonb(e) order by e.quando desc) from (select * from public.rotina_entregas where dia >= (now() at time zone 'America/Bahia')::date - 7 order by quando desc limit 500) e), '[]'::jsonb));
  end if;
  if 'relatorios_daily' = any(coalesce(p_secoes,'{}')) then
    r := r || jsonb_build_object('relatorios_daily', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'quando', a.quando, 'ator', a.ator, 'mensagem', a.mensagem, 'detalhes', a.detalhes) order by a.quando desc) from public.atividades a where a.entidade = 'daily' and a.tipo = 'relatorio' and a.quando > now() - interval '8 days'), '[]'::jsonb));
  end if;
  return r;
end $function$;
