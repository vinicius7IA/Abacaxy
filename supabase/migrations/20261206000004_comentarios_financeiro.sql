-- Comentários em vídeos (estilo Trello) + módulo Financeiro (lançamentos de receita/despesa).
-- Aplicado no projeto caxy via MCP em 06/12/2026 (migrations "video_comentarios" e "financeiro").

create or replace function public.abacaxi_video_comentar(p_key text, p_payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id text := p_payload->>'video_id';
  v_txt text := nullif(btrim(p_payload->>'texto'), '');
  v_tipo text := p_payload->>'ator_tipo';
  v_ator text := coalesce(nullif(p_payload->>'ator',''), v_tipo);
  v_ep jsonb; v_n int;
begin
  perform private.check_key(p_key);
  if v_tipo not in ('humano','agente') then raise exception 'ator_tipo inválido'; end if;
  if v_txt is null then raise exception 'comentário vazio'; end if;
  if length(v_txt) > 2000 then raise exception 'comentário acima de 2000 caracteres'; end if;
  select e into v_ep from public.datasets d, jsonb_array_elements(d.payload->'episodios') e where d.name = 'episodios' and e->>'id' = v_id;
  if v_ep is null then raise exception 'vídeo % não encontrado', v_id; end if;
  insert into public.video_eventos(video_id, de_etapa, para_etapa, acao, ator, ator_tipo, nota)
    values (v_id, (v_ep->>'etapa')::int, (v_ep->>'etapa')::int, 'comentario', v_ator, v_tipo, v_txt);
  select count(*) into v_n from public.video_eventos where video_id = v_id and acao = 'comentario';
  v_ep := v_ep || jsonb_build_object('comentarios_n', v_n);
  update public.datasets d set updated_at = now(), payload = jsonb_set(d.payload, '{episodios}', (
    select jsonb_agg(case when e->>'id' = v_id then v_ep else e end) from jsonb_array_elements(d.payload->'episodios') e)) where d.name = 'episodios';
  insert into public.atividades(ator, tipo, entidade, entidade_id, mensagem)
    values (v_ator, 'comentario', 'video', v_id, (v_ep->>'titulo') || ': ' || left(v_txt, 140));
  return jsonb_build_object('ok', true, 'comentarios_n', v_n);
end $$;
revoke all on function public.abacaxi_video_comentar(text,jsonb) from public;
grant execute on function public.abacaxi_video_comentar(text,jsonb) to anon;

create table if not exists public.financeiro_lancamentos (
  id uuid primary key default gen_random_uuid(),
  data date not null,
  tipo text not null check (tipo in ('receita','despesa')),
  categoria text not null,
  canal_id text,
  descricao text not null,
  valor_centavos bigint not null check (valor_centavos > 0),
  recorrencia text not null default 'nenhuma' check (recorrencia in ('nenhuma','mensal','anual')),
  status text not null default 'realizado' check (status in ('previsto','realizado')),
  fonte text,
  criado_por text not null,
  criado_tipo text not null check (criado_tipo in ('humano','agente')),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  removido_em timestamptz
);
create index if not exists fin_data_idx on public.financeiro_lancamentos (data desc) where removido_em is null;
alter table public.financeiro_lancamentos enable row level security;
-- funções do financeiro: ver 20261206000005_financeiro_funcoes.sql
