-- Números das outras redes (Instagram/TikTok/Facebook) além do YouTube.
-- Uma linha por conta por dia; sem acesso grava status sem_acesso e nulls.
-- A leitura do painel continua vindo do snapshot diário (datasets.metricas),
-- que a RPC abaixo mantém em sincronia — sem migration, o MCP registra só no snapshot.
create table if not exists public.metricas_redes_sociais (
  data date not null, rede text not null check (rede in ('instagram','tiktok','facebook')),
  handle text not null, canal_id text, nome text, url text,
  seguidores bigint, posts bigint, views bigint, curtidas bigint,
  status text not null default 'ok' check (status in ('ok','sem_acesso')),
  fonte text, atualizado_em timestamptz not null default now(),
  primary key (data, rede, handle)
);
alter table public.metricas_redes_sociais enable row level security;
revoke all on public.metricas_redes_sociais from anon, authenticated;

create or replace function public.abacaxi_redes_sociais(p_key text, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_data date := coalesce((p_payload->>'data')::date, current_date); c jsonb; v_n int := 0;
begin
  perform private.check_key(p_key);
  if p_payload->>'op' = 'listar' then
    return coalesce((select jsonb_agg(to_jsonb(r) order by r.seguidores desc nulls last)
      from (select distinct on (rede, handle) * from public.metricas_redes_sociais
            order by rede, handle, data desc) r), '[]'::jsonb);
  end if;
  for c in select * from jsonb_array_elements(coalesce(p_payload->'redes_sociais','[]'::jsonb)) loop
    insert into public.metricas_redes_sociais(data, rede, handle, canal_id, nome, url, seguidores, posts, views, curtidas, status, fonte)
    values (v_data, c->>'rede', c->>'handle', c->>'canal_id', c->>'nome', c->>'url',
      (c->>'seguidores')::bigint, (c->>'posts')::bigint, (c->>'views')::bigint, (c->>'curtidas')::bigint,
      coalesce(c->>'status','ok'), c->>'fonte')
    on conflict (data, rede, handle) do update set canal_id=excluded.canal_id, nome=excluded.nome,
      url=excluded.url, seguidores=excluded.seguidores, posts=excluded.posts, views=excluded.views,
      curtidas=excluded.curtidas, status=excluded.status, fonte=excluded.fonte, atualizado_em=now();
    v_n := v_n + 1;
  end loop;
  return jsonb_build_object('ok', true, 'data', v_data, 'contas', v_n);
end $$;
revoke all on function public.abacaxi_redes_sociais(text, jsonb) from public, authenticated;
grant execute on function public.abacaxi_redes_sociais(text, jsonb) to anon;
