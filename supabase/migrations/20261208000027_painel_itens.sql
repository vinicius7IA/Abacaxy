-- Itens que o dono cria no painel: lives (TikTok/Shopee), prompts e templates, brand book por canal.
-- Acesso só pelas funções (security definer); a tabela não tem política para anon/authenticated.
create table if not exists public.painel_itens (
  id uuid primary key default gen_random_uuid(),
  tipo text not null check (tipo in ('live', 'prompt', 'template', 'brand')),
  dados jsonb not null default '{}'::jsonb check (pg_column_size(dados) <= 20000),
  criado_por text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
alter table public.painel_itens enable row level security;
revoke all on table public.painel_itens from anon, authenticated;
create index if not exists painel_itens_tipo_idx on public.painel_itens (tipo, criado_em desc);

create or replace function public.abacaxi_itens(p_key text, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_op text := p_payload->>'op'; v_tipo text := p_payload->>'tipo'; r public.painel_itens;
begin
  perform private.check_key(p_key);
  if v_op = 'listar' then
    return (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'tipo', tipo, 'dados', dados, 'criado_em', criado_em, 'atualizado_em', atualizado_em) order by criado_em desc), '[]'::jsonb)
            from public.painel_itens where tipo = v_tipo);
  elsif v_op = 'salvar' then
    if v_tipo not in ('live', 'prompt', 'template', 'brand') then raise exception 'tipo_invalido' using errcode = 'P0001'; end if;
    if jsonb_typeof(p_payload->'dados') <> 'object' then raise exception 'dados_invalidos' using errcode = 'P0001'; end if;
    if nullif(p_payload->>'id', '') is null then
      insert into public.painel_itens (tipo, dados, criado_por) values (v_tipo, p_payload->'dados', left(p_payload->>'ator', 120)) returning * into r;
    else
      update public.painel_itens set dados = p_payload->'dados', atualizado_em = now()
        where id = (p_payload->>'id')::uuid and tipo = v_tipo returning * into r;
      if r.id is null then raise exception 'item_nao_encontrado' using errcode = 'P0001'; end if;
    end if;
    return jsonb_build_object('id', r.id, 'tipo', r.tipo, 'dados', r.dados, 'criado_em', r.criado_em, 'atualizado_em', r.atualizado_em);
  elsif v_op = 'remover' then
    delete from public.painel_itens where id = (p_payload->>'id')::uuid and tipo = v_tipo;
    return jsonb_build_object('ok', true);
  end if;
  raise exception 'op_invalida' using errcode = 'P0001';
end $$;
revoke all on function public.abacaxi_itens(text, jsonb) from public, authenticated;
grant execute on function public.abacaxi_itens(text, jsonb) to anon;
