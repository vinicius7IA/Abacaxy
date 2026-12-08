-- Foto de perfil de quem usa o painel (imagem pequena, reduzida no navegador, guardada como data URL).
alter table public.painel_usuarios add column if not exists foto text check (foto is null or length(foto) <= 60000);

create or replace function public.abacaxi_painel_usuario(p_key text, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare r record; v_email text := lower(btrim(coalesce(p_payload->>'email', '')));
begin
  perform private.check_key(p_key);
  if p_payload->>'op' = 'contar' then
    return jsonb_build_object('total', (select count(*) from public.painel_usuarios));
  elsif p_payload->>'op' = 'buscar' then
    select id, nome, senha_hash, papel into r from public.painel_usuarios where email = v_email;
    if not found then return null; end if;
    update public.painel_usuarios set ultimo_acesso = now() where id = r.id;
    return jsonb_build_object('id', r.id, 'nome', r.nome, 'senha_hash', r.senha_hash, 'papel', r.papel);
  elsif p_payload->>'op' = 'criar' then
    if exists (select 1 from public.painel_usuarios where email = v_email) then raise exception 'email_em_uso' using errcode = 'P0001'; end if;
    insert into public.painel_usuarios(email, nome, senha_hash, papel)
      values (v_email, left(btrim(p_payload->>'nome'), 120), p_payload->>'senha_hash', coalesce(p_payload->>'papel', 'dono'))
      returning id, nome, papel into r;
    insert into public.seguranca_eventos (tipo, origem) values ('acesso_painel_criado', left(md5(v_email), 12));
    return jsonb_build_object('id', r.id, 'nome', r.nome, 'papel', r.papel);
  elsif p_payload->>'op' = 'trocar_senha' then
    update public.painel_usuarios set senha_hash = p_payload->>'senha_hash' where id = (p_payload->>'id')::uuid returning id into r;
    if r.id is null then raise exception 'usuario_nao_encontrado' using errcode = 'P0001'; end if;
    insert into public.seguranca_eventos (tipo, origem) values ('senha_trocada', left(md5(p_payload->>'id'), 12));
    return jsonb_build_object('ok', true);
  elsif p_payload->>'op' = 'foto' then
    if coalesce(p_payload->>'foto', '') <> '' and (length(p_payload->>'foto') > 60000 or (p_payload->>'foto') !~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$') then
      raise exception 'foto_invalida' using errcode = 'P0001';
    end if;
    update public.painel_usuarios set foto = nullif(p_payload->>'foto', '') where id = (p_payload->>'id')::uuid;
    return jsonb_build_object('ok', true);
  elsif p_payload->>'op' = 'perfil' then
    return (select jsonb_build_object('nome', nome, 'email', email, 'papel', papel, 'foto', foto) from public.painel_usuarios where id = (p_payload->>'id')::uuid);
  elsif p_payload->>'op' = 'listar' then
    return (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'email', email, 'nome', nome, 'papel', papel, 'ultimo_acesso', ultimo_acesso) order by criado_em), '[]') from public.painel_usuarios);
  end if;
  raise exception 'op inválida';
end $$;

revoke all on function public.abacaxi_painel_usuario(text, jsonb) from public, authenticated;
grant execute on function public.abacaxi_painel_usuario(text, jsonb) to anon;
