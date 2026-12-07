-- Atualização de segurança (2026-12-07)
-- 1) Limite de tentativas de login: bloqueia por 15 min a origem (IP com hash, nunca o IP puro) após 8 senhas erradas.
-- 2) Registro de eventos de segurança (login ok, senha errada, bloqueio) — sem senha, sem IP puro.
-- 3) Funções do app só podem ser chamadas pelo papel anon (o servidor do app usa anon + chave do Abacaxi).
--    O papel authenticated (login do Supabase, que o app não usa) e PUBLIC perdem o acesso.

create table if not exists private.login_tentativas (
  id bigserial primary key,
  quando timestamptz not null default now(),
  origem text not null,          -- hmac do IP, feito no servidor
  ok boolean not null
);
create index if not exists login_tentativas_origem_quando on private.login_tentativas (origem, quando desc);

create table if not exists public.seguranca_eventos (
  id bigserial primary key,
  quando timestamptz not null default now(),
  tipo text not null check (tipo in ('login_ok', 'login_falhou', 'login_bloqueado', 'token_invalido')),
  origem text,                   -- hmac curto do IP
  detalhes jsonb
);
alter table public.seguranca_eventos enable row level security;
revoke all on public.seguranca_eventos from anon, authenticated;

-- p_fase: 'checar' (antes de conferir a senha) | 'falhou' | 'ok'
create or replace function public.abacaxi_login_limite(p_key text, p_origem text, p_fase text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  v_falhas int;
  v_ultima timestamptz;
  v_limite constant int := 8;
  v_janela constant interval := interval '15 minutes';
begin
  perform private.check_key(p_key);
  if coalesce(p_origem, '') !~ '^[A-Za-z0-9_-]{8,64}$' then raise exception 'origem inválida'; end if;
  if p_fase not in ('checar', 'falhou', 'ok') then raise exception 'fase inválida'; end if;

  -- limpeza: guarda só 2 dias
  delete from private.login_tentativas where quando < now() - interval '2 days';

  if p_fase = 'falhou' then
    insert into private.login_tentativas (origem, ok) values (p_origem, false);
    insert into public.seguranca_eventos (tipo, origem) values ('login_falhou', left(p_origem, 12));
  elsif p_fase = 'ok' then
    insert into private.login_tentativas (origem, ok) values (p_origem, true);
    insert into public.seguranca_eventos (tipo, origem) values ('login_ok', left(p_origem, 12));
    -- senha certa zera as falhas dessa origem
    delete from private.login_tentativas where origem = p_origem and not ok;
  end if;

  select count(*), max(quando) into v_falhas, v_ultima
    from private.login_tentativas where origem = p_origem and not ok and quando > now() - v_janela;

  if v_falhas >= v_limite then
    if p_fase = 'checar' then
      insert into public.seguranca_eventos (tipo, origem) values ('login_bloqueado', left(p_origem, 12));
    end if;
    return jsonb_build_object('bloqueado', true, 'falhas', v_falhas,
      'espera_s', greatest(1, ceil(extract(epoch from (v_ultima + v_janela - now()))))::int);
  end if;
  return jsonb_build_object('bloqueado', false, 'falhas', v_falhas, 'restam', v_limite - v_falhas);
end $$;

-- Painel de segurança (só leitura, últimos 30 dias)
create or replace function public.abacaxi_seguranca(p_key text)
returns jsonb language plpgsql stable security definer set search_path to '' as $$
begin
  perform private.check_key(p_key);
  return jsonb_build_object(
    'ultimos', coalesce((select jsonb_agg(x order by x.quando desc) from (
      select quando, tipo, origem from public.seguranca_eventos where quando > now() - interval '30 days' order by quando desc limit 50) x), '[]'::jsonb),
    'resumo_24h', (select jsonb_object_agg(tipo, n) from (
      select tipo, count(*) n from public.seguranca_eventos where quando > now() - interval '24 hours' group by tipo) r),
    'bloqueios_ativos', (select count(*) from (
      select origem from private.login_tentativas where not ok and quando > now() - interval '15 minutes'
      group by origem having count(*) >= 8) b)
  );
end $$;

-- 3) Quem pode chamar: só anon (servidor do app). Vale para todas as funções abacaxi_* do schema public.
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname like 'abacaxi\_%'
  loop
    execute format('revoke all on function %s from public, authenticated', f.sig);
    execute format('grant execute on function %s to anon', f.sig);
  end loop;
end $$;
-- (default privileges NÃO são alterados: o mesmo banco tem tabelas/funções de outro projeto.)
