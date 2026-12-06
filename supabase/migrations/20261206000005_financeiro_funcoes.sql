-- Financeiro: lançar/editar, remover (soft delete) e abacaxi_read devolvendo 'financeiro'.
create or replace function public.abacaxi_fin_lancar(p_key text, p_payload jsonb) returns jsonb
language plpgsql security definer set search_path to '' as $function$
declare v_id uuid := nullif(p_payload->>'id','')::uuid; v_row public.financeiro_lancamentos; v_val bigint;
begin
  perform private.check_key(p_key);
  v_val := round((p_payload->>'valor')::numeric * 100);
  if v_val is null or v_val <= 0 then raise exception 'valor deve ser maior que zero'; end if;
  if coalesce(btrim(p_payload->>'descricao'),'') = '' then raise exception 'descrição obrigatória'; end if;
  if p_payload->>'canal_id' is not null and not exists (select 1 from public.datasets d, jsonb_array_elements(d.payload->'canais') c where d.name='canais' and c->>'id' = p_payload->>'canal_id') then raise exception 'canal_id inválido'; end if;
  if v_id is null then
    insert into public.financeiro_lancamentos(data, tipo, categoria, canal_id, descricao, valor_centavos, recorrencia, status, fonte, criado_por, criado_tipo)
    values ((p_payload->>'data')::date, p_payload->>'tipo', coalesce(nullif(p_payload->>'categoria',''),'outros'), nullif(p_payload->>'canal_id',''), btrim(p_payload->>'descricao'), v_val,
            coalesce(nullif(p_payload->>'recorrencia',''),'nenhuma'), coalesce(nullif(p_payload->>'status',''),'realizado'), nullif(p_payload->>'fonte',''),
            coalesce(nullif(p_payload->>'ator',''), p_payload->>'ator_tipo'), p_payload->>'ator_tipo')
    returning * into v_row;
  else
    update public.financeiro_lancamentos set data = (p_payload->>'data')::date, tipo = p_payload->>'tipo', categoria = coalesce(nullif(p_payload->>'categoria',''),'outros'),
      canal_id = nullif(p_payload->>'canal_id',''), descricao = btrim(p_payload->>'descricao'), valor_centavos = v_val,
      recorrencia = coalesce(nullif(p_payload->>'recorrencia',''),'nenhuma'), status = coalesce(nullif(p_payload->>'status',''),'realizado'), fonte = nullif(p_payload->>'fonte',''), atualizado_em = now()
    where id = v_id and removido_em is null returning * into v_row;
    if v_row.id is null then raise exception 'lançamento não encontrado'; end if;
  end if;
  insert into public.atividades(ator, tipo, entidade, entidade_id, mensagem)
    values (v_row.criado_por, 'financeiro', 'lancamento', v_row.id::text, case when v_id is null then 'Lançou ' else 'Editou ' end || v_row.tipo || ': ' || v_row.descricao || ' — R$ ' || to_char(v_row.valor_centavos / 100.0, 'FM999G999G990D00'));
  update public.datasets set updated_at = now() where name = 'meta';
  return to_jsonb(v_row);
end $function$;

create or replace function public.abacaxi_fin_remover(p_key text, p_id uuid, p_ator text) returns jsonb
language plpgsql security definer set search_path to '' as $function$
declare v_row public.financeiro_lancamentos;
begin
  perform private.check_key(p_key);
  update public.financeiro_lancamentos set removido_em = now() where id = p_id and removido_em is null returning * into v_row;
  if v_row.id is null then raise exception 'lançamento não encontrado'; end if;
  insert into public.atividades(ator, tipo, entidade, entidade_id, mensagem) values (coalesce(p_ator,'painel'), 'financeiro', 'lancamento', p_id::text, 'Removeu lançamento: ' || v_row.descricao);
  update public.datasets set updated_at = now() where name = 'meta';
  return jsonb_build_object('ok', true);
end $function$;

create or replace function public.abacaxi_read(p_key text) returns jsonb
language plpgsql security definer set search_path to '' as $function$
declare r jsonb;
begin
  perform private.check_key(p_key);
  select jsonb_build_object(
    'datasets', coalesce((select jsonb_object_agg(name, jsonb_build_object('payload', payload, 'updated_at', updated_at)) from public.datasets), '{}'::jsonb),
    'atividades', coalesce((select jsonb_agg(to_jsonb(a) order by a.quando desc) from (select * from public.atividades order by quando desc limit 100) a), '[]'::jsonb),
    'chat', coalesce((select jsonb_agg(to_jsonb(c) order by c.quando) from (select * from public.chat_mensagens order by quando desc limit 100) c), '[]'::jsonb),
    'financeiro', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'data', f.data, 'tipo', f.tipo, 'categoria', f.categoria, 'canal_id', f.canal_id, 'descricao', f.descricao,
        'valor', f.valor_centavos / 100.0, 'recorrencia', f.recorrencia, 'status', f.status, 'fonte', f.fonte, 'criado_por', f.criado_por, 'criado_tipo', f.criado_tipo, 'criado_em', f.criado_em) order by f.data desc)
        from public.financeiro_lancamentos f where f.removido_em is null), '[]'::jsonb),
    'servidor_agora', now()
  ) into r;
  return r;
end $function$;
revoke all on function public.abacaxi_fin_lancar(text,jsonb) from public;
revoke all on function public.abacaxi_fin_remover(text,uuid,text) from public;
grant execute on function public.abacaxi_fin_lancar(text,jsonb) to anon;
grant execute on function public.abacaxi_fin_remover(text,uuid,text) to anon;
