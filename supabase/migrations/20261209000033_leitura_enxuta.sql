-- Leitura do painel/MCP mais leve: os textos longos das entregas (roteiro inteiro etc.) saem só com o começo.
-- O texto completo continua no banco e vem por abacaxi_entrega_texto (painel "ler" e abacaxy_get_video).
-- Motivo: com ~4 MB de roteiros dentro de "episodios", a leitura passava do limite de 3 s do banco.
create or replace function private.episodios_enxutos(p jsonb) returns jsonb language sql immutable set search_path to '' as $$
  select case when jsonb_typeof(p->'episodios') <> 'array' then p else jsonb_set(p, '{episodios}', coalesce((
    select jsonb_agg(case when jsonb_typeof(e->'producao') = 'object' then jsonb_set(e, '{producao}', (
      select coalesce(jsonb_object_agg(k, case when jsonb_typeof(v) = 'object' and length(v->>'texto') > 800
        then v || jsonb_build_object('texto', left(v->>'texto', 600), 'texto_parcial', true, 'texto_tam', length(v->>'texto')) else v end), '{}'::jsonb)
      from jsonb_each(e->'producao') as x(k, v))) else e end order by ord)
    from jsonb_array_elements(p->'episodios') with ordinality as a(e, ord)), '[]'::jsonb)) end
$$;

create or replace function public.abacaxi_read(p_key text)
 returns jsonb language plpgsql security definer set search_path to '' as $function$
declare r jsonb;
begin
  perform private.check_key(p_key);
  select jsonb_build_object(
    'datasets', coalesce((select jsonb_object_agg(name, jsonb_build_object('payload', case when name = 'episodios' then private.episodios_enxutos(payload) else payload end, 'updated_at', updated_at)) from public.datasets), '{}'::jsonb),
    'atividades', coalesce((select jsonb_agg(to_jsonb(a) order by a.quando desc) from (select * from public.atividades order by quando desc limit 100) a), '[]'::jsonb),
    'chat', coalesce((select jsonb_agg(to_jsonb(c) order by c.quando) from (select * from public.chat_mensagens where conversa_id is null or conversa_id not like 'agente-%' order by quando desc limit 100) c), '[]'::jsonb),
    'financeiro', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'data', f.data, 'tipo', f.tipo, 'categoria', f.categoria, 'canal_id', f.canal_id, 'descricao', f.descricao,
        'valor', f.valor_centavos / 100.0, 'recorrencia', f.recorrencia, 'status', f.status, 'fonte', f.fonte, 'criado_por', f.criado_por, 'criado_tipo', f.criado_tipo, 'criado_em', f.criado_em) order by f.data desc)
        from public.financeiro_lancamentos f where f.removido_em is null), '[]'::jsonb),
    'tarefas', coalesce((select jsonb_agg(to_jsonb(t) order by t.criado_em desc) from (select * from public.tarefas order by criado_em desc limit 300) t), '[]'::jsonb),
    'conexoes', jsonb_build_object(
      'ultima', (select max(em) from public.mcp_chamadas),
      'n_24h', (select count(*) from public.mcp_chamadas where em > now() - interval '24 hours'),
      'agentes', coalesce((select jsonb_agg(x order by x->>'ultima' desc) from (
         select jsonb_build_object('agente', agente, 'ultima', max(em), 'n_24h', count(*) filter (where em > now() - interval '24 hours'),
           'ferramenta', (array_agg(ferramenta order by em desc))[1]) x
         from public.mcp_chamadas where agente is not null and em > now() - interval '7 days' group by agente) s), '[]'::jsonb)),
    'problemas', coalesce((select jsonb_agg(to_jsonb(p) order by p.criado_em desc) from (select * from public.app_problemas order by (status = 'aberto') desc, criado_em desc limit 50) p), '[]'::jsonb),
    'entregas', coalesce((select jsonb_agg(to_jsonb(e) order by e.quando desc) from (select * from public.rotina_entregas where dia >= (now() at time zone 'America/Bahia')::date - 7 order by quando desc limit 500) e), '[]'::jsonb),
    'relatorios_daily', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'quando', a.quando, 'ator', a.ator, 'mensagem', a.mensagem, 'detalhes', a.detalhes) order by a.quando desc) from public.atividades a where a.entidade = 'daily' and a.tipo = 'relatorio' and a.quando > now() - interval '8 days'), '[]'::jsonb),
    'servidor_agora', now()
  ) into r;
  return r;
end $function$;
