-- Um agente (Muse, via MCP) assume um cargo do organograma: fica registrado em Agentes e senta na mesa do cargo.
-- Cada agente ocupa um cargo só; o mesmo cargo pode ter mais de um agente. Presidente não pode ser assumido.
create or replace function public.abacaxi_assumir_cargo(p_key text, p_payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_cargo text := p_payload->>'cargo_id'; v_ag text := p_payload->>'agente_id';
  v_c jsonb; v_existe jsonb; v_novo jsonb; v_liberar boolean := coalesce((p_payload->>'liberar')::boolean, false);
begin
  perform private.check_key(p_key);
  if v_ag is null or v_ag !~ '^[a-z0-9-]{3,60}$' then raise exception 'agente_id inválido (minúsculas, números e hífen)'; end if;
  select c into v_c from public.datasets d, jsonb_array_elements(d.payload->'cargos') c where d.name = 'empresa' and c->>'id' = v_cargo;
  if v_c is null then raise exception 'cargo % não existe no organograma', v_cargo; end if;
  if v_c->>'plataforma' = 'humano' then raise exception 'esse cargo é do Presidente (humano)'; end if;

  -- tira o agente de qualquer cargo e, se não for liberar, coloca no cargo pedido
  update public.datasets d set updated_at = now(), payload = jsonb_set(d.payload, '{cargos}', (
    select jsonb_agg(
      case when c->>'id' = v_cargo and not v_liberar
        then jsonb_set(c, '{agentes}', coalesce((select jsonb_agg(a) from jsonb_array_elements(coalesce(c->'agentes','[]'::jsonb)) a where a #>> '{}' <> v_ag), '[]'::jsonb) || to_jsonb(v_ag))
        else jsonb_set(c, '{agentes}', coalesce((select jsonb_agg(a) from jsonb_array_elements(coalesce(c->'agentes','[]'::jsonb)) a where a #>> '{}' <> v_ag), '[]'::jsonb)) end)
    from jsonb_array_elements(d.payload->'cargos') c)) where d.name = 'empresa';
  if v_liberar then
    insert into public.atividades(ator, tipo, entidade, entidade_id, mensagem) values (v_ag, 'cadastro', 'agente', v_ag, v_ag || ' deixou o cargo ' || (v_c->>'titulo'));
    return jsonb_build_object('ok', true, 'liberado', v_cargo);
  end if;

  select a into v_existe from public.datasets d, jsonb_array_elements(d.payload->'agentes') a where d.name = 'agentes' and a->>'id' = v_ag;
  v_novo := coalesce(v_existe, jsonb_build_object('id', v_ag, 'execucoes', '[]'::jsonb, 'criado_em', now()))
    || jsonb_build_object('nome', coalesce(nullif(p_payload->>'nome',''), v_existe->>'nome', v_c->>'titulo'),
      'cargo_id', v_cargo, 'plataforma', coalesce(nullif(p_payload->>'plataforma',''), 'Muse'), 'status', 'ativo',
      'especialidade', coalesce(nullif(p_payload->>'especialidade',''), v_existe->>'especialidade', v_c->>'titulo'),
      'objetivo', coalesce(nullif(p_payload->>'objetivo',''), v_existe->>'objetivo', v_c->>'entrega'),
      'horario', coalesce(p_payload->'horario', v_existe->'horario'), 'fonte', 'registrado pelo próprio agente via MCP (abacaxy_take_role)');
  if v_existe is null then
    update public.datasets set updated_at = now(), payload = jsonb_set(payload, '{agentes}', coalesce(payload->'agentes','[]'::jsonb) || v_novo) where name = 'agentes';
  else
    update public.datasets d set updated_at = now(), payload = jsonb_set(d.payload, '{agentes}', (
      select jsonb_agg(case when a->>'id' = v_ag then v_novo else a end) from jsonb_array_elements(d.payload->'agentes') a)) where d.name = 'agentes';
  end if;
  insert into public.atividades(ator, tipo, entidade, entidade_id, mensagem)
    values (v_ag, 'cadastro', 'agente', v_ag, (v_novo->>'nome') || ' assumiu o cargo ' || (v_c->>'titulo'));
  update public.datasets set updated_at = now() where name = 'meta';
  return jsonb_build_object('ok', true, 'agente', v_novo, 'cargo', v_c->>'titulo');
end $$;
revoke all on function public.abacaxi_assumir_cargo(text, jsonb) from public;
grant execute on function public.abacaxi_assumir_cargo(text, jsonb) to anon;
