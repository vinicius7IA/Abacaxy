-- Lacuna 4: senha temporária INDIVIDUAL no primeiro acesso (substitui a compartilhada do grupo).
-- Uma por comprador, gerada pelo dono e mostrada uma vez; no banco só o hash + validade (7 dias).
-- Reversível: apagar as duas colunas e voltar as funções à migration 025 não apaga conta nem dado.
-- Sem esta migration o código responde 503 honesto no admin_senha_temp e o login segue
-- pelo código por e-mail (a compartilhada só vale com CLIENTE_SENHA_INICIAL_COMPARTILHADA=1).

alter table public.cliente_compradores add column if not exists senha_temp_hash text;
alter table public.cliente_compradores add column if not exists senha_temp_expira timestamptz;

-- Login: devolve o hash da temporária só se ela existe, não venceu e ainda não há conta.
create or replace function public.abacaxi_cli_senha_temp_buscar(p_key text, p_email text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare r record; v_email text := lower(btrim(p_email));
begin
  perform private.check_key(p_key);
  select c.senha_temp_hash, c.senha_temp_expira into r from public.cliente_compradores c where c.email = v_email;
  if not found or r.senha_temp_hash is null or r.senha_temp_expira is null or r.senha_temp_expira <= now() then return null; end if;
  if exists (select 1 from public.cliente_usuarios where email = v_email) then return null; end if;
  return jsonb_build_object('senha_hash', r.senha_temp_hash, 'expira_em', r.senha_temp_expira);
end $$;

-- 1º acesso: igual à 025, mas apaga a temporária ao criar a conta (uso único).
create or replace function public.abacaxi_cli_primeiro_acesso(p_key text, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_email text := lower(btrim(p_payload->>'email')); c record; v_emp uuid; v_usu uuid;
begin
  perform private.check_key(p_key);
  select * into c from public.cliente_compradores where email = v_email;
  if not found then return null; end if;
  if exists (select 1 from public.cliente_usuarios where email = v_email) then return null; end if;
  insert into public.cliente_empresas(nome) values (left(coalesce(nullif(btrim(c.nome), ''), split_part(v_email, '@', 1)), 120)) returning id into v_emp;
  insert into public.cliente_usuarios(empresa_id, email, nome, senha_hash, ultimo_acesso, trocar_senha)
    values (v_emp, v_email, nullif(btrim(c.nome), ''), p_payload->>'senha_hash', now(), true) returning id into v_usu;
  update public.cliente_compradores set senha_temp_hash = null, senha_temp_expira = null where email = v_email;
  insert into public.cliente_eventos(empresa_id, tipo, texto) values (v_emp, 'conta', 'Primeiro acesso');
  return jsonb_build_object('empresa_id', v_emp, 'usuario_id', v_usu, 'nome', c.nome);
end $$;

-- Administrador: igual à 025 + op 'senha_temp' (libera o e-mail se preciso e grava só o hash).
create or replace function public.abacaxi_admin_compradores(p_key text, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare op text := p_payload->>'op'; e text; n int := 0;
begin
  perform private.check_key(p_key);
  if op = 'liberar' then
    for e in select lower(btrim(x)) from jsonb_array_elements_text(coalesce(p_payload->'emails', '[]'::jsonb)) x loop
      if e ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
        insert into public.cliente_compradores(email, nome, origem) values (e, nullif(btrim(p_payload->>'nome'), ''), coalesce(p_payload->>'origem', 'manual'))
          on conflict (email) do nothing;
        n := n + 1;
      end if;
    end loop;
    return jsonb_build_object('liberados', n);
  elsif op = 'senha_temp' then
    e := lower(btrim(p_payload->>'email'));
    if e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or coalesce(p_payload->>'senha_hash', '') = '' then
      raise exception 'senha_temp_invalida' using errcode = 'P0001';
    end if;
    if exists (select 1 from public.cliente_usuarios where email = e) then
      raise exception 'conta_ja_existe' using errcode = 'P0001';
    end if;
    insert into public.cliente_compradores(email, nome, origem, senha_temp_hash, senha_temp_expira)
      values (e, nullif(btrim(p_payload->>'nome'), ''), 'manual', p_payload->>'senha_hash', (p_payload->>'expira_em')::timestamptz)
      on conflict (email) do update set senha_temp_hash = excluded.senha_temp_hash, senha_temp_expira = excluded.senha_temp_expira;
    return jsonb_build_object('ok', true, 'email', e);
  elsif op = 'remover' then
    delete from public.cliente_compradores where email = lower(btrim(p_payload->>'email'));
    return jsonb_build_object('ok', true);
  elsif op = 'redefinir' then
    update public.cliente_usuarios set senha_hash = p_payload->>'senha_hash', trocar_senha = true where id = (p_payload->>'usuario_id')::uuid;
    if not found then raise exception 'usuario_nao_encontrado' using errcode = 'P0001'; end if;
    return jsonb_build_object('ok', true);
  end if;
  raise exception 'op_invalida' using errcode = 'P0001';
end $$;

revoke all on function public.abacaxi_cli_senha_temp_buscar(text, text) from public, authenticated;
grant execute on function public.abacaxi_cli_senha_temp_buscar(text, text) to anon;
