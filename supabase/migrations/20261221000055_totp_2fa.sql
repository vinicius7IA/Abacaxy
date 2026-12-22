-- Lacuna 9: 2FA TOTP opt-in (app autenticador), além de senha e passkey.
-- Segredo guardado CIFRADO (AES-GCM com SESSION_SECRET, api/_lib cifrar) — nunca em claro.
-- ultimo_contador = anti-replay: o mesmo código não entra duas vezes.
-- Reversível: apagar a tabela/função desliga o 2FA de todos sem tocar em conta/senha.
-- Sem esta migration o login segue como hoje (a consulta falha e é tratada como "sem 2FA").
create table if not exists public.abacaxi_totp (
  email text primary key,
  conta text not null check (conta in ('dono','cliente')),
  segredo_cifrado text not null,
  ativo boolean not null default false,
  ultimo_contador bigint not null default -1,
  criado_em timestamptz not null default now(),
  ativado_em timestamptz
);
alter table public.abacaxi_totp enable row level security;
revoke all on public.abacaxi_totp from anon, authenticated;

create or replace function public.abacaxi_totp(p_key text, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_op text := p_payload->>'op'; r record;
  v_email text := lower(btrim(coalesce(p_payload->>'email','')));
  v_contador bigint := coalesce((p_payload->>'contador')::bigint, -1);
begin
  perform private.check_key(p_key);
  if v_email !~ '^[^@\s]+@[^@\s]+$' then raise exception 'email_invalido' using errcode = 'P0001'; end if;
  if v_op = 'buscar' then
    select * into r from public.abacaxi_totp where email = v_email;
    if not found then return null; end if;
    return jsonb_build_object('conta', r.conta, 'segredo_cifrado', r.segredo_cifrado, 'ativo', r.ativo, 'ultimo_contador', r.ultimo_contador);
  elsif v_op = 'salvar' then
    -- novo segredo sempre nasce INATIVO: só ativa depois de provar um código válido
    insert into public.abacaxi_totp(email, conta, segredo_cifrado, ativo, ultimo_contador)
      values (v_email, p_payload->>'conta', p_payload->>'segredo_cifrado', false, -1)
      on conflict (email) do update set conta = excluded.conta, segredo_cifrado = excluded.segredo_cifrado,
        ativo = false, ultimo_contador = -1, ativado_em = null;
    return jsonb_build_object('ok', true);
  elsif v_op = 'ativar' then
    update public.abacaxi_totp set ativo = true, ativado_em = now(), ultimo_contador = greatest(ultimo_contador, v_contador)
      where email = v_email;
    if not found then raise exception 'totp_nao_encontrado' using errcode = 'P0001'; end if;
    return jsonb_build_object('ok', true);
  elsif v_op = 'usar' then
    -- anti-replay atômico: só aceita contador maior que o último usado
    update public.abacaxi_totp set ultimo_contador = v_contador
      where email = v_email and ativo and v_contador > ultimo_contador;
    return jsonb_build_object('ok', found);
  elsif v_op = 'remover' then
    delete from public.abacaxi_totp where email = v_email;
    return jsonb_build_object('ok', true);
  end if;
  raise exception 'op_invalida' using errcode = 'P0001';
end $$;
revoke all on function public.abacaxi_totp(text, jsonb) from public, authenticated;
grant execute on function public.abacaxi_totp(text, jsonb) to anon;
