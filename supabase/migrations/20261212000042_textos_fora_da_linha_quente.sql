-- Corrige os timeouts 57014 nas escritas/leituras pesadas do painel.
-- DIAGNÓSTICO (medido): os 275 cartões moram numa ÚNICA linha (datasets.episodios) de 5,3 MB, 87,5% dela texto longo (roteiros 3,8 MB, descrições, pautas).
-- Toda escrita reescreve a linha inteira (~0,6–2,2 s), todos os escritores se enfileiram nessa linha, e o papel `anon` (usado pelas chamadas RPC) tinha
-- statement_timeout de 3 s: ~3–5 escritores simultâneos cabiam, o resto levava 57014. A leitura geral (abacaxi_read) custava ~370 ms.
-- CORREÇÃO: textos longos (> 800 caracteres) vão para public.episodio_textos; o cartão guarda só o começo (600 chars) com texto_parcial/texto_tam/texto_em_tabela
-- (o painel e o MCP já sabiam buscar o texto inteiro via abacaxi_entrega_texto). Resultado: linha de 5,3 MB -> 1,1 MB (armazenado 2,4 MB -> 0,29 MB),
-- registrar_etapa 600–2200 ms -> ~50 ms, leitura geral 370 -> ~75–125 ms. Extras: compressão lz4 na coluna e statement_timeout do anon/authenticated em 8 s.
-- Nada foi apagado: cada texto foi copiado para a tabela e a migração confere contagem e total de caracteres antes de concluir.
create table if not exists public.episodio_textos (
  video_id text not null,
  etapa text not null,
  texto text not null,
  atualizado_em timestamptz not null default now(),
  primary key (video_id, etapa)
);
alter table public.episodio_textos enable row level security;
revoke all on public.episodio_textos from anon, authenticated;

alter table public.datasets alter column payload set compression lz4;

insert into public.episodio_textos(video_id, etapa, texto)
select e->>'id', k.key, k.value->>'texto'
from public.datasets d, jsonb_array_elements(d.payload->'episodios') e,
     jsonb_each(case when jsonb_typeof(e->'producao') = 'object' then e->'producao' else '{}'::jsonb end) k
where d.name = 'episodios' and jsonb_typeof(k.value) = 'object' and length(coalesce(k.value->>'texto', '')) > 800 and coalesce(k.value->>'texto_em_tabela', '') <> 'true'
on conflict (video_id, etapa) do nothing;

update public.datasets d set updated_at = now(), payload = jsonb_set(d.payload, '{episodios}', (
  select jsonb_agg(case when jsonb_typeof(e->'producao') = 'object' then jsonb_set(e, '{producao}', (
    select coalesce(jsonb_object_agg(k, case when jsonb_typeof(v) = 'object' and length(coalesce(v->>'texto', '')) > 800 and coalesce(v->>'texto_em_tabela', '') <> 'true'
        then v || jsonb_build_object('texto', left(v->>'texto', 600), 'texto_parcial', true, 'texto_tam', length(v->>'texto'), 'texto_em_tabela', true) else v end), '{}'::jsonb)
    from jsonb_each(e->'producao') as x(k, v))) else e end order by ord)
  from jsonb_array_elements(d.payload->'episodios') with ordinality a(e, ord)))
where d.name = 'episodios';

do $c$
declare n_t int; n_p int; s_t bigint; s_p bigint;
begin
  select count(*), coalesce(sum(length(texto)), 0) into n_t, s_t from public.episodio_textos;
  select count(*), coalesce(sum((v->>'texto_tam')::int), 0) into n_p, s_p
    from public.datasets d, jsonb_array_elements(d.payload->'episodios') e,
         jsonb_each(case when jsonb_typeof(e->'producao') = 'object' then e->'producao' else '{}'::jsonb end) k(key, v)
   where d.name = 'episodios' and jsonb_typeof(v) = 'object' and v->>'texto_em_tabela' = 'true';
  if n_t <> n_p or s_t <> s_p then raise exception 'verificação dos textos falhou: tabela % textos / % caracteres, payload % / %', n_t, s_t, n_p, s_p; end if;
end $c$;

create or replace function public.abacaxi_entrega_texto(p_key text, p_video text, p_etapa text) returns jsonb
language plpgsql stable security definer set search_path to '' as $function$
declare v jsonb; t text;
begin
  perform private.check_key(p_key);
  select e->'producao'->p_etapa into v from public.datasets d, jsonb_array_elements(d.payload->'episodios') e
    where d.name = 'episodios' and e->>'id' = p_video;
  if v is null then raise exception 'entrega não encontrada'; end if;
  if coalesce(v->>'texto_em_tabela', '') = 'true' then
    select texto into t from public.episodio_textos where video_id = p_video and etapa = p_etapa;
  end if;
  return jsonb_build_object('video_id', p_video, 'etapa', p_etapa, 'texto', coalesce(t, v->>'texto'), 'url', v->>'url', 'por', v->>'por', 'em', v->>'em');
end $function$;

do $m$
declare d text; novo text;
begin
  select pg_get_functiondef('public.abacaxi_video_producao(text,jsonb)'::regprocedure) into d;
  novo := replace(d, $$  v_item := jsonb_build_object('status', v_status, 'url', v_url, 'texto', v_texto, 'arquivo', nullif(p_payload->>'arquivo',''), 'por', v_ator, 'em', v_agora);$$,
$$  v_item := jsonb_build_object('status', v_status, 'url', v_url, 'texto', v_texto, 'arquivo', nullif(p_payload->>'arquivo',''), 'por', v_ator, 'em', v_agora);
  if v_texto is not null and length(v_texto) > 800 then   -- texto longo fica numa tabela própria; o cartão guarda só o começo (a linha quente deixa de ter ~5 MB)
    insert into public.episodio_textos(video_id, etapa, texto, atualizado_em) values (v_id, v_chave, v_texto, v_agora)
      on conflict (video_id, etapa) do update set texto = excluded.texto, atualizado_em = excluded.atualizado_em;
    v_item := v_item || jsonb_build_object('texto', left(v_texto, 600), 'texto_parcial', true, 'texto_tam', length(v_texto), 'texto_em_tabela', true);
  end if;$$);
  if novo = d then raise exception 'abacaxi_video_producao: ponto do item não encontrado'; end if;
  execute novo;
end $m$;

do $r$
begin
  begin alter role anon set statement_timeout = '8s'; exception when others then raise notice 'anon: %', sqlerrm; end;
  begin alter role authenticated set statement_timeout = '8s'; exception when others then raise notice 'authenticated: %', sqlerrm; end;
  begin perform pg_notify('pgrst', 'reload config'); exception when others then null; end;
end $r$;
