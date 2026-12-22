-- Convite do 2o usuario da empresa cliente (Semana 4).
-- Quem ja esta logado na empresa convida outra pessoa: nasce usuario na MESMA empresa,
-- com senha temporaria (hash) e trocar_senha=true (troca obrigatoria no 1o acesso).
-- Remover: so usuario da mesma empresa, nunca a si mesmo, nunca o ultimo.
-- Reversivel: drop function public.abacaxi_cli_equipe(text, uuid, jsonb);
create or replace function public.abacaxi_cli_equipe(p_key text, p_empresa uuid, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare op text := p_payload->>'op'; v_email text := lower(btrim(coalesce(p_payload->>'email', ''))); v_id uuid; v_total int;
begin
  perform private.check_key(p_key);
  if not exists (select 1 from public.cliente_empresas where id = p_empresa) then
    raise exception 'empresa_nao_encontrada' using errcode = 'P0001';
  end if;
  if op = 'convidar' then
    if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'email_invalido' using errcode = 'P0001'; end if;
    if coalesce(p_payload->>'senha_hash', '') = '' then raise exception 'senha_invalida' using errcode = 'P0001'; end if;
    if exists (select 1 from public.cliente_usuarios where email = v_email) then
      raise exception 'email_em_uso' using errcode = 'P0001';
    end if;
    select count(*) into v_total from public.cliente_usuarios where empresa_id = p_empresa;
    if v_total >= 5 then raise exception 'limite_usuarios' using errcode = 'P0001'; end if;
    insert into public.cliente_usuarios(empresa_id, email, nome, senha_hash, trocar_senha)
      values (p_empresa, v_email, nullif(left(btrim(coalesce(p_payload->>'nome', '')), 120), ''), p_payload->>'senha_hash', true)
      returning id into v_id;
    insert into public.cliente_eventos(empresa_id, tipo, texto) values (p_empresa, 'conta', 'Usuário convidado: ' || v_email);
    return jsonb_build_object('ok', true, 'usuario_id', v_id, 'email', v_email);
  elsif op = 'remover' then
    if v_email = lower(btrim(coalesce(p_payload->>'solicitante', ''))) then
      raise exception 'nao_remover_si' using errcode = 'P0001';
    end if;
    select count(*) into v_total from public.cliente_usuarios where empresa_id = p_empresa;
    if v_total <= 1 then raise exception 'ultimo_usuario' using errcode = 'P0001'; end if;
    delete from public.cliente_usuarios where empresa_id = p_empresa and email = v_email returning id into v_id;
    if v_id is null then raise exception 'usuario_nao_encontrado' using errcode = 'P0001'; end if;
    insert into public.cliente_eventos(empresa_id, tipo, texto) values (p_empresa, 'conta', 'Usuário removido: ' || v_email);
    return jsonb_build_object('ok', true, 'email', v_email);
  end if;
  raise exception 'op_invalida' using errcode = 'P0001';
end $$;
revoke all on function public.abacaxi_cli_equipe(text, uuid, jsonb) from public, authenticated;
grant execute on function public.abacaxi_cli_equipe(text, uuid, jsonb) to anon;
