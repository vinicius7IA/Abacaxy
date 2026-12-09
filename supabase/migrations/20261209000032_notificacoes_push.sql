-- Notificações no celular (Web Push, grátis). O banco cria o aviso quando o evento acontece; o servidor envia
-- para os aparelhos inscritos (iPhone com o app na Tela de Início, Android, computador).
create table if not exists public.push_inscricoes (
  endpoint text primary key,
  p256dh text not null,
  auth text not null,
  conta text not null default 'dono' check (conta in ('dono','cliente')),
  usuario text,                       -- id da conta que inscreveu
  tipos text[] not null default array['venda','comissao','postado','revisao','novo_tema'],
  aparelho text,
  criado_em timestamptz not null default now(),
  usado_em timestamptz
);
create table if not exists public.push_fila (
  id bigserial primary key,
  tipo text not null check (tipo in ('venda','comissao','postado','revisao','novo_tema','teste')),
  titulo text not null,
  corpo text,
  url text,
  para text,                          -- endpoint específico (teste); null = todos os inscritos no tipo
  criado_em timestamptz not null default now(),
  enviado_em timestamptz
);
create index if not exists push_fila_pendentes on public.push_fila(id) where enviado_em is null;
alter table public.push_inscricoes enable row level security;
alter table public.push_fila enable row level security;
revoke all on public.push_inscricoes, public.push_fila from anon, authenticated;

create or replace function private.push_avisar(p_tipo text, p_titulo text, p_corpo text, p_url text)
returns void language sql security definer set search_path to '' as $$
  insert into public.push_fila(tipo, titulo, corpo, url) values (p_tipo, left(p_titulo, 80), left(p_corpo, 180), p_url);
$$;

-- vídeos: tema novo na fila, chegou na revisão, foi publicado
create or replace function private.push_episodios() returns trigger language plpgsql security definer set search_path to '' as $$
declare antes jsonb; e jsonb; canais jsonb; n int := 0; v_canal text; de text;
begin
  if new.name <> 'episodios' then return new; end if;
  begin
  select coalesce(jsonb_object_agg(x->>'id', x->>'etapa'), '{}'::jsonb) into antes from jsonb_array_elements(coalesce(old.payload->'episodios','[]'::jsonb)) x;
  select coalesce(jsonb_object_agg(c->>'id', c->>'nome'), '{}'::jsonb) into canais from public.datasets d, jsonb_array_elements(d.payload->'canais') c where d.name = 'canais';
  for e in select * from jsonb_array_elements(coalesce(new.payload->'episodios','[]'::jsonb)) loop
    exit when n >= 6;  -- importação em massa não vira enxurrada de avisos
    v_canal := coalesce(canais->>(e->>'canal_id'), 'Canal');
    de := antes->>(e->>'id');
    if de is null then
      perform private.push_avisar('novo_tema', 'Novo tema encontrado', v_canal || ' · ' || coalesce(e->>'titulo',''), '/#/producao'); n := n + 1;
    elsif (e->>'etapa') = '8' and de <> '8' then
      perform private.push_avisar('revisao', 'Vídeo esperando a sua revisão', v_canal || ' · ' || coalesce(e->>'titulo',''), '/#/producao'); n := n + 1;
    elsif (e->>'etapa') = '11' and de <> '11' then
      perform private.push_avisar('postado', 'Vídeo publicado', v_canal || ' · ' || coalesce(e->>'titulo',''), coalesce(nullif(e->>'url_publica',''), '/#/producao')); n := n + 1;
    end if;
  end loop;
  exception when others then null;  -- aviso nunca trava a produção
  end;
  return new;
end $$;
drop trigger if exists push_episodios on public.datasets;
create trigger push_episodios after update of payload on public.datasets for each row when (new.name = 'episodios') execute function private.push_episodios();

-- dinheiro que entrou de verdade: comissão (afiliados) ou venda
create or replace function private.push_financeiro() returns trigger language plpgsql security definer set search_path to '' as $$
declare v_com boolean; v_valor text;
begin
  if new.tipo <> 'receita' or new.status <> 'realizado' or new.removido_em is not null then return new; end if;
  begin
  if tg_op = 'UPDATE' and old.status = 'realizado' then return new; end if;
  v_com := coalesce(new.categoria,'') ~* '(afiliad|comiss|shopee|amazon|hotmart)';
  v_valor := 'R$ ' || replace(to_char(new.valor_centavos / 100.0, 'FM999G999G990D00'), ',', 'X');
  v_valor := replace(replace(v_valor, '.', ','), 'X', '.');
  perform private.push_avisar(case when v_com then 'comissao' else 'venda' end,
    case when v_com then 'Comissão recebida · ' else 'Nova venda · ' end || v_valor, coalesce(new.descricao, new.categoria, ''), '/#/financeiro');
  exception when others then null;
  end;
  return new;
end $$;
drop trigger if exists push_financeiro on public.financeiro_lancamentos;
create trigger push_financeiro after insert or update of status on public.financeiro_lancamentos for each row execute function private.push_financeiro();

-- comprador novo liberado (venda do acesso)
create or replace function private.push_comprador() returns trigger language plpgsql security definer set search_path to '' as $$
begin
  begin
  perform private.push_avisar('venda', 'Nova venda', coalesce(nullif(btrim(new.nome),''), 'Novo comprador') || ' · acesso liberado', '/#/admin');
  exception when others then null;
  end;
  return new;
end $$;
drop trigger if exists push_comprador on public.cliente_compradores;
create trigger push_comprador after insert on public.cliente_compradores for each row when (coalesce(new.origem,'') <> 'teste') execute function private.push_comprador();

-- API do servidor
create or replace function public.abacaxi_push(p_key text, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_op text := p_payload->>'op'; v jsonb;
begin
  perform private.check_key(p_key);
  if v_op = 'inscrever' then
    insert into public.push_inscricoes(endpoint, p256dh, auth, conta, usuario, tipos, aparelho)
      values (p_payload->>'endpoint', p_payload->>'p256dh', p_payload->>'auth', coalesce(p_payload->>'conta','dono'), p_payload->>'usuario',
              coalesce((select array_agg(x) from jsonb_array_elements_text(p_payload->'tipos') x), array['venda','comissao','postado','revisao','novo_tema']), left(p_payload->>'aparelho', 80))
      on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth, conta = excluded.conta, usuario = excluded.usuario, tipos = excluded.tipos, aparelho = excluded.aparelho;
    return jsonb_build_object('ok', true);
  elsif v_op = 'remover' then
    delete from public.push_inscricoes where endpoint = p_payload->>'endpoint';
    return jsonb_build_object('ok', true);
  elsif v_op = 'ver' then
    select jsonb_build_object('tipos', to_jsonb(tipos)) into v from public.push_inscricoes where endpoint = p_payload->>'endpoint';
    return v;
  elsif v_op = 'teste' then
    insert into public.push_fila(tipo, titulo, corpo, url, para) values ('teste', 'Notificações ligadas', 'Você vai receber os avisos do Abacaxy neste aparelho.', '/#/visao-geral', p_payload->>'endpoint');
    return jsonb_build_object('ok', true);
  elsif v_op = 'pegar' then
    -- pega até 20 avisos pendentes (marca como enviados) e as inscrições de cada um
    with f as (
      update public.push_fila set enviado_em = now() where id in (
        select id from public.push_fila where enviado_em is null and criado_em > now() - interval '1 day' order by id limit 20 for update skip locked)
      returning *)
    select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'tipo', f.tipo, 'titulo', f.titulo, 'corpo', f.corpo, 'url', f.url,
      'para', (select coalesce(jsonb_agg(jsonb_build_object('endpoint', i.endpoint, 'p256dh', i.p256dh, 'auth', i.auth)), '[]'::jsonb)
               from public.push_inscricoes i where (f.para is not null and i.endpoint = f.para) or (f.para is null and f.tipo = any(i.tipos) and i.conta = 'dono'))) order by f.id), '[]'::jsonb)
      into v from f;
    return v;
  elsif v_op = 'expirou' then
    delete from public.push_inscricoes where endpoint = p_payload->>'endpoint';
    return jsonb_build_object('ok', true);
  end if;
  raise exception 'op_invalida';
end $$;
revoke all on function public.abacaxi_push(text, jsonb) from public, authenticated;
grant execute on function public.abacaxi_push(text, jsonb) to anon;
revoke all on function private.push_avisar(text, text, text, text), private.push_episodios(), private.push_financeiro(), private.push_comprador() from public, anon, authenticated;
