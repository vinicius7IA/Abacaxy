-- Face ID / Touch ID (WebAuthn passkeys). Guarda só a CHAVE PÚBLICA do aparelho; nenhum segredo.
create table if not exists public.abacaxi_passkeys (
  id text primary key,                       -- credential id (base64url)
  conta text not null check (conta in ('dono','cliente')),
  email text not null,
  chave_publica text not null,               -- SPKI DER em base64url
  alg integer not null,
  contador bigint not null default 0,
  aparelho text,
  criado_em timestamptz not null default now(),
  usado_em timestamptz
);
create index if not exists abacaxi_passkeys_email on public.abacaxi_passkeys(email);
alter table public.abacaxi_passkeys enable row level security;
revoke all on public.abacaxi_passkeys from anon, authenticated;

create or replace function public.abacaxi_passkey(p_key text, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_op text := p_payload->>'op'; r record; v_email text := lower(btrim(coalesce(p_payload->>'email','')));
begin
  perform private.check_key(p_key);
  if v_op = 'salvar' then
    if (select count(*) from public.abacaxi_passkeys where email = v_email) >= 10 then raise exception 'limite_aparelhos'; end if;
    insert into public.abacaxi_passkeys(id, conta, email, chave_publica, alg, contador, aparelho)
      values (p_payload->>'id', p_payload->>'conta', v_email, p_payload->>'chave_publica', (p_payload->>'alg')::int,
              coalesce((p_payload->>'contador')::bigint, 0), left(p_payload->>'aparelho', 80))
      on conflict (id) do update set chave_publica = excluded.chave_publica, alg = excluded.alg, conta = excluded.conta, email = excluded.email;
    return jsonb_build_object('ok', true);
  elsif v_op = 'buscar' then
    select * into r from public.abacaxi_passkeys where id = p_payload->>'id';
    if not found then return null; end if;
    return jsonb_build_object('id', r.id, 'conta', r.conta, 'email', r.email, 'chave_publica', r.chave_publica, 'alg', r.alg, 'contador', r.contador);
  elsif v_op = 'usar' then
    update public.abacaxi_passkeys set usado_em = now(), contador = greatest(contador, coalesce((p_payload->>'contador')::bigint, 0)) where id = p_payload->>'id';
    return jsonb_build_object('ok', true);
  elsif v_op = 'listar' then
    return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'aparelho', aparelho, 'criado_em', criado_em, 'usado_em', usado_em) order by criado_em desc)
      from public.abacaxi_passkeys where email = v_email), '[]'::jsonb);
  elsif v_op = 'remover' then
    delete from public.abacaxi_passkeys where id = p_payload->>'id' and email = v_email;
    return jsonb_build_object('ok', true);
  end if;
  raise exception 'op_invalida';
end $$;
revoke all on function public.abacaxi_passkey(text, jsonb) from public, authenticated;
grant execute on function public.abacaxi_passkey(text, jsonb) to anon;
