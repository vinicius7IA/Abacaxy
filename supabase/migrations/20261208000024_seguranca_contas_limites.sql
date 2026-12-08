-- Segurança (08/12): acesso do painel por e-mail + senha (hash scrypt feito no servidor),
-- limitador de uso por origem/usuário (gratuito, no próprio banco) e defesa em profundidade:
-- as tabelas do Abacaxy deixam de ter qualquer permissão direta para anon/authenticated
-- (o acesso já era só pelas funções SECURITY DEFINER; RLS sem policy já bloqueava as linhas).

create table if not exists public.painel_usuarios (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(email) and position('@' in email) > 1),
  nome text,
  senha_hash text not null,
  papel text not null default 'dono' check (papel in ('dono', 'equipe')),
  criado_em timestamptz not null default now(),
  ultimo_acesso timestamptz
);
alter table public.painel_usuarios enable row level security;
revoke all on public.painel_usuarios from anon, authenticated;

create table if not exists private.limites_uso (
  chave text not null,
  janela timestamptz not null,
  n int not null default 0,
  primary key (chave, janela)
);

-- conta pedidos por chave (ex.: 'mcp:<origem>') numa janela fixa; devolve true se ainda pode
create or replace function public.abacaxi_limite(p_key text, p_chave text, p_max int, p_janela_s int)
returns boolean language plpgsql security definer set search_path to '' as $$
declare v_jan timestamptz; v_n int;
begin
  perform private.check_key(p_key);
  if coalesce(p_chave, '') !~ '^[A-Za-z0-9:_-]{4,120}$' then raise exception 'chave inválida'; end if;
  v_jan := to_timestamp(floor(extract(epoch from now()) / greatest(p_janela_s, 1)) * greatest(p_janela_s, 1));
  insert into private.limites_uso(chave, janela, n) values (p_chave, v_jan, 1)
    on conflict (chave, janela) do update set n = private.limites_uso.n + 1
    returning n into v_n;
  if random() < 0.01 then delete from private.limites_uso where janela < now() - interval '1 day'; end if;
  if v_n = p_max + 1 then
    insert into public.seguranca_eventos (tipo, origem) values ('limite_excedido', left(p_chave, 40));
  end if;
  return v_n <= p_max;
end $$;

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
  elsif p_payload->>'op' = 'listar' then
    return (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'email', email, 'nome', nome, 'papel', papel, 'ultimo_acesso', ultimo_acesso) order by criado_em), '[]') from public.painel_usuarios);
  end if;
  raise exception 'op inválida';
end $$;

revoke all on function public.abacaxi_limite(text, text, int, int) from public, authenticated;
grant execute on function public.abacaxi_limite(text, text, int, int) to anon;
revoke all on function public.abacaxi_painel_usuario(text, jsonb) from public, authenticated;
grant execute on function public.abacaxi_painel_usuario(text, jsonb) to anon;

-- defesa em profundidade: nenhuma permissão direta nas tabelas do Abacaxy
revoke all on public.agente_execucoes, public.app_problemas, public.atividades, public.chat_conversas, public.chat_mensagens,
  public.datasets, public.financeiro_lancamentos, public.integracao_syncs, public.mcp_chamadas, public.metricas_snapshots,
  public.reuniao_eventos, public.rotina_execucoes, public.tarefas, public.video_eventos
  from anon, authenticated;
