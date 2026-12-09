-- Logs de tudo, numa lista só: atividades do painel, chamadas do MCP, mudanças de etapa dos vídeos,
-- reuniões, segurança (login, bloqueios) e eventos de clientes. Só leitura, pelo painel do dono.
-- Não devolve detalhes de segurança (só o tipo e a origem), nunca chave, token ou senha.
create or replace function public.abacaxi_logs(p_key text, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  v_antes timestamptz := coalesce(nullif(p_payload->>'antes', '')::timestamptz, now() + interval '1 day');
  v_fonte text := nullif(p_payload->>'fonte', '');
  v_q text := nullif(lower(left(p_payload->>'q', 80)), '');
  v_lim int := least(greatest(coalesce((p_payload->>'limite')::int, 60), 1), 200);
  v_itens jsonb; v_totais jsonb;
begin
  perform private.check_key(p_key);
  with t as (
    select 'atividade'::text fonte, a.quando, a.ator, coalesce(a.tipo, '') acao, a.mensagem texto, a.entidade_id ref from public.atividades a where a.quando < v_antes
    union all
    select 'mcp', m.em, m.agente, m.ferramenta, 'Chamou ' || m.ferramenta, null from public.mcp_chamadas m where m.em < v_antes
    union all
    select 'video', v.quando, v.ator, v.acao,
      coalesce(v.video_id, '') || case when v.de_etapa is not null or v.para_etapa is not null then ': etapa ' || coalesce(v.de_etapa::text, '—') || ' → ' || coalesce(v.para_etapa::text, '—') else '' end || coalesce(' · ' || nullif(v.nota, ''), ''), v.video_id
      from public.video_eventos v where v.quando < v_antes
    union all
    select 'reuniao', r.quando, r.quem, r.tipo, coalesce(r.texto, r.tipo), r.reuniao from public.reuniao_eventos r where r.quando < v_antes
    union all
    select 'seguranca', s.quando, 'sistema', s.tipo, s.tipo || coalesce(' · ' || nullif(s.origem, ''), ''), null from public.seguranca_eventos s where s.quando < v_antes
    union all
    select 'cliente', c.quando, 'cliente', c.tipo, coalesce(c.texto, c.tipo), null from public.cliente_eventos c where c.quando < v_antes
  ), f as (
    select * from t
    where (v_fonte is null or t.fonte = v_fonte)
      and (v_q is null or lower(coalesce(t.texto, '') || ' ' || coalesce(t.ator, '') || ' ' || coalesce(t.acao, '') || ' ' || coalesce(t.ref, '')) like '%' || v_q || '%')
    order by t.quando desc limit v_lim
  )
  select coalesce(jsonb_agg(jsonb_build_object('fonte', fonte, 'quando', quando, 'ator', ator, 'acao', acao, 'texto', left(texto, 500), 'ref', ref) order by quando desc), '[]'::jsonb) into v_itens from f;
  select jsonb_build_object(
    'atividade', (select count(*) from public.atividades),
    'mcp', (select count(*) from public.mcp_chamadas),
    'video', (select count(*) from public.video_eventos),
    'reuniao', (select count(*) from public.reuniao_eventos),
    'seguranca', (select count(*) from public.seguranca_eventos),
    'cliente', (select count(*) from public.cliente_eventos)) into v_totais;
  return jsonb_build_object('itens', v_itens, 'totais', v_totais);
end $$;
revoke all on function public.abacaxi_logs(text, jsonb) from public, authenticated;
grant execute on function public.abacaxi_logs(text, jsonb) to anon;

-- Itens do painel (lives, prompts, templates, brand book) também deixam log ao criar, editar ou apagar.
create or replace function private.log_painel_itens()
returns trigger language plpgsql security definer set search_path to '' as $$
declare v_nome text; v_tipo text; v_id uuid;
begin
  v_tipo := coalesce(new.tipo, old.tipo); v_id := coalesce(new.id, old.id);
  v_nome := coalesce(new.dados->>'titulo', new.dados->>'nome', old.dados->>'titulo', old.dados->>'nome', v_tipo);
  insert into public.atividades (quando, ator, tipo, entidade, entidade_id, mensagem)
  values (now(), coalesce(new.criado_por, old.criado_por, 'painel'), 'painel', v_tipo, v_id::text,
    initcap(v_tipo) || ' ' || case tg_op when 'INSERT' then 'criado' when 'UPDATE' then 'editado' else 'apagado' end || ': ' || left(v_nome, 120));
  return coalesce(new, old);
end $$;
drop trigger if exists painel_itens_log on public.painel_itens;
create trigger painel_itens_log after insert or update or delete on public.painel_itens
  for each row execute function private.log_painel_itens();
