-- Fluxo de produção com revisão humana obrigatória.
-- Regras (garantidas AQUI, no banco — não só na tela):
--   * Agentes movem vídeos nas etapas 1–8 (produção → revisão). Agente NUNCA aprova.
--   * Só humano move de 8 (Revisão) para 9 (Aprovado). Pedir ajuste = volta para 7 com nota obrigatória.
--   * 10 (Agendado) / 11 (Publicado) só a partir de um vídeo aprovado (etapa 9 ou 10).
-- Histórico append-only em video_eventos; o read model (datasets.episodios) é atualizado na mesma transação.

create table if not exists public.video_eventos (
  id bigserial primary key,
  quando timestamptz not null default now(),
  video_id text not null,
  de_etapa int,
  para_etapa int not null,
  acao text not null,           -- mover | aprovar | ajuste | publicar | agendar
  ator text not null,
  ator_tipo text not null check (ator_tipo in ('humano','agente')),
  nota text,
  detalhes jsonb
);
create index if not exists video_eventos_video_idx on public.video_eventos (video_id, quando desc);
alter table public.video_eventos enable row level security;

alter table public.agente_execucoes add column if not exists plataforma text;

create or replace function public.abacaxi_video_etapa(p_key text, p_payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id text := p_payload->>'video_id';
  v_para int := (p_payload->>'etapa')::int;
  v_tipo text := p_payload->>'ator_tipo';
  v_ator text := coalesce(nullif(p_payload->>'ator',''), v_tipo);
  v_nota text := nullif(p_payload->>'nota','');
  v_de int; v_ep jsonb; v_acao text; v_label text; v_agora timestamptz := now();
  labels text[] := array['Pauta','Roteiro','Capa 3D','Thumbnail','Descrição + afiliado','Áudio (TTS)','Montagem do vídeo','Revisão humana','Aprovado','Agendado','Publicado'];
begin
  perform private.check_key(p_key);
  if v_tipo not in ('humano','agente') then raise exception 'ator_tipo inválido'; end if;
  if v_para is null or v_para < 1 or v_para > 11 then raise exception 'etapa deve ser 1–11'; end if;

  select e into v_ep from public.datasets d, jsonb_array_elements(d.payload->'episodios') e
   where d.name = 'episodios' and e->>'id' = v_id;
  if v_ep is null then raise exception 'vídeo % não encontrado', v_id; end if;
  v_de := (v_ep->>'etapa')::int;
  v_label := labels[v_para];

  if v_para = 9 then
    if v_tipo <> 'humano' then raise exception 'só um humano aprova vídeos (etapa 9)'; end if;
    if v_de <> 8 then raise exception 'só vídeos em Revisão (8) podem ser aprovados — está em %', v_de; end if;
    v_acao := 'aprovar';
  elsif v_para in (10, 11) then
    if v_de not in (9, 10, 11) then raise exception 'publicar/agendar exige aprovação humana antes (vídeo está na etapa %)', v_de; end if;
    v_acao := case when v_para = 11 then 'publicar' else 'agendar' end;
  elsif v_de = 8 and v_para < 8 and v_tipo = 'humano' then
    if v_nota is null then raise exception 'pedir ajuste exige uma nota para o agente'; end if;
    v_acao := 'ajuste';
  else
    if v_de >= 9 and v_tipo = 'agente' then raise exception 'agente não pode tirar um vídeo aprovado/publicado do fluxo'; end if;
    v_acao := 'mover';
  end if;

  v_ep := v_ep || jsonb_build_object('etapa', v_para, 'etapa_label', v_label, 'atualizado_em', v_agora);
  if p_payload ? 'responsavel' then v_ep := v_ep || jsonb_build_object('responsavel', p_payload->>'responsavel'); end if;
  if v_acao = 'aprovar' then v_ep := v_ep || jsonb_build_object('revisao', jsonb_build_object('status','aprovado','por',v_ator,'em',v_agora,'nota',v_nota)); end if;
  if v_acao = 'ajuste' then v_ep := v_ep || jsonb_build_object('revisao', jsonb_build_object('status','ajuste','por',v_ator,'em',v_agora,'nota',v_nota)); end if;
  if v_acao = 'publicar' then
    v_ep := v_ep || jsonb_build_object('data_publicacao', coalesce(p_payload->>'data_publicacao', to_char(v_agora at time zone 'America/Bahia','YYYY-MM-DD')));
    if p_payload ? 'url_publica' then v_ep := v_ep || jsonb_build_object('url_publica', p_payload->>'url_publica'); end if;
  end if;
  if v_acao = 'agendar' and p_payload ? 'agendado_para' then v_ep := v_ep || jsonb_build_object('agendado_para', p_payload->>'agendado_para'); end if;

  update public.datasets d set updated_at = v_agora, payload = jsonb_set(d.payload, '{episodios}', (
    select jsonb_agg(case when e->>'id' = v_id then v_ep else e end) from jsonb_array_elements(d.payload->'episodios') e))
   where d.name = 'episodios';

  insert into public.video_eventos(video_id, de_etapa, para_etapa, acao, ator, ator_tipo, nota, detalhes)
    values (v_id, v_de, v_para, v_acao, v_ator, v_tipo, v_nota, p_payload);
  insert into public.atividades(ator, tipo, entidade, entidade_id, mensagem)
    values (v_ator, 'producao', 'video', v_id, (v_ep->>'titulo') || ': ' || case v_acao when 'aprovar' then 'aprovado na revisão' when 'ajuste' then 'ajustes pedidos — ' || v_nota when 'publicar' then 'publicado' when 'agendar' then 'agendado' else labels[v_de] || ' → ' || v_label end);
  update public.datasets set updated_at = v_agora where name = 'meta';
  return jsonb_build_object('ok', true, 'acao', v_acao, 'video', v_ep);
end $$;

create or replace function public.abacaxi_video_historico(p_key text, p_video text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_key(p_key);
  return coalesce((select jsonb_agg(to_jsonb(v) order by v.quando desc) from public.video_eventos v where v.video_id = p_video), '[]'::jsonb);
end $$;

revoke all on function public.abacaxi_video_etapa(text,jsonb), public.abacaxi_video_historico(text,text) from public;
grant execute on function public.abacaxi_video_etapa(text,jsonb), public.abacaxi_video_historico(text,text) to anon;
