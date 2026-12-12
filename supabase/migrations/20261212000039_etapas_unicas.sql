-- Etapas ÚNICAS (ordem do Presidente, 12/12/2026 09:08): nenhuma etapa combina duas coisas.
-- Pauta(1) Roteiro(2) Capa(3) Thumbnail(4) Descrição(5) Link de afiliado(6) Áudio(7) Montagem(8) Revisão(9) Aprovado(10) Agendado(11) No ar(12)
-- `etapa` passa a ser a posição 1–12 (uma por coluna). Cada etapa tem campo, status, responsável e critério de pronto, calculados no banco
-- (private.etapa_falta). O cartão só avança quando a etapa de onde sai está 100% concluída (abacaxi_video_etapa).
-- Corrige a auditoria: capa ≠ thumbnail, afiliado estruturado (url + sub_id + comissão), áudio/montagem só "prontos" com arquivo https,
-- aprovado / agendado / no ar separados com data.

-- 0) Cópia de segurança do estado atual (numeração antiga 1–11) ----------------------------------------------------------------
create table if not exists public.episodios_backup_etapas_unicas as
  select now() as copiado_em, payload from public.datasets where name = 'episodios';
alter table public.episodios_backup_etapas_unicas enable row level security;
revoke all on public.episodios_backup_etapas_unicas from anon, authenticated;
create table if not exists public.video_eventos_backup_etapas_unicas as select * from public.video_eventos;
alter table public.video_eventos_backup_etapas_unicas enable row level security;
revoke all on public.video_eventos_backup_etapas_unicas from anon, authenticated;

drop trigger if exists normalizar_episodios on public.datasets;
alter table public.datasets disable trigger push_episodios;   -- a renumeração não pode disparar avisos de "revisão"/"publicado" no celular

-- 1) Fases/etapas: a posição é a própria etapa ---------------------------------------------------------------------------------
create or replace function private.fase_etapa(p_fase text) returns int language sql immutable set search_path = '' as
$$ select array_position(private.fase_ids(), p_fase) $$;
create or replace function private.fase_padrao(p_etapa int) returns text language sql immutable set search_path = '' as
$$ select (private.fase_ids())[p_etapa] $$;

-- responsável padrão de cada etapa (mesmos personagens das cenas do quadro)
create or replace function private.etapa_responsavel(p_ordem int, p_canal text) returns text language sql immutable set search_path = '' as
$$ select case p_ordem
  when 1 then 'pauteiro'
  when 2 then case when p_canal in ('dobra','prima-rica','infantil-cristao','professor-historia') then 'roteirista-' || p_canal else 'roteirista-dobra' end
  when 3 then 'diretor-arte' when 4 then 'diretor-arte'
  when 5 then 'social-infantil-cristao'
  when 6 then 'gerente-afiliados'
  when 7 then 'locutor' when 8 then 'editor'
  when 9 then 'humano' when 10 then 'humano'
  when 11 then 'publicador' when 12 then 'publicador' end $$;

-- 2) Critério de pronto de cada etapa: o que FALTA (vazio = 100% concluída) -------------------------------------------------------
create or replace function private.etapa_falta(p jsonb, p_ordem int) returns text[]
language plpgsql immutable set search_path = '' as $$
declare f text[] := '{}'; pr jsonb := coalesce(p->'producao', '{}'::jsonb); a jsonb := coalesce(p->'afiliado', '{}'::jsonb);
  capa text := nullif(p->>'capa_url', ''); thumb text := nullif(p->>'thumb_url', '');
begin
  if p_ordem = 1 then
    if coalesce(pr->'pauta'->>'status','') <> 'pronto' or length(coalesce(pr->'pauta'->>'texto','')) < 20 then f := f || 'pauta: registrar a entrega pronta com o texto da pauta'; end if;
  elsif p_ordem = 2 then
    if coalesce(pr->'roteiro'->>'status','') <> 'pronto' or length(coalesce(pr->'roteiro'->>'texto','')) < 20 then f := f || 'roteiro: registrar a entrega pronta com o texto do roteiro'; end if;
  elsif p_ordem = 3 then
    if capa is null or capa !~ '^https://' then f := f || 'capa_url: link da imagem da CAPA do livro/produto (não é a thumbnail)';
    elsif capa = thumb then f := f || 'capa_url é a mesma imagem da thumbnail: precisa ser a capa do livro/produto'; end if;
  elsif p_ordem = 4 then
    if thumb is null or thumb !~ '^https://' then f := f || 'thumb_url: link da imagem da THUMBNAIL (miniatura do YouTube)';
    elsif thumb = capa then f := f || 'thumb_url é a mesma imagem da capa: precisa ser a miniatura do YouTube'; end if;
  elsif p_ordem = 5 then
    if coalesce(pr->'descricao'->>'status','') <> 'pronto' or length(coalesce(pr->'descricao'->>'texto','')) < 20 then f := f || 'descrição: registrar a entrega pronta com o texto (título, descrição, tags)'; end if;
  elsif p_ordem = 6 then
    if coalesce(a->>'url','') !~ '^https://' then f := f || 'afiliado.url: link de afiliado (https)'; end if;
    if coalesce(a->>'sub_id','') = '' then f := f || 'afiliado.sub_id'; end if;
    if coalesce(a->>'comissao_pct','') !~ '^\d+(\.\d+)?$' then f := f || 'afiliado.comissao_pct (comissão em %)'; end if;
  elsif p_ordem = 7 then
    if coalesce(pr->'audio'->>'status','') <> 'pronto' or coalesce(pr->'audio'->>'url','') !~ '^https://' then f := f || 'áudio: link https do ARQUIVO do áudio (status pronto sem arquivo não vale)'; end if;
  elsif p_ordem = 8 then
    if coalesce(pr->'montagem'->>'status','') <> 'pronto' or coalesce(pr->'montagem'->>'url','') !~ '^https://' then f := f || 'montagem: link https do ARQUIVO do vídeo final (status pronto sem arquivo não vale)'; end if;
    if coalesce(p->>'video_revisao_url','') !~ '^https://' then f := f || 'video_revisao_url: vídeo final no YouTube como Não listado, para revisar'; end if;
  elsif p_ordem = 9 then
    if coalesce(p->'revisao'->>'status','') <> 'aprovado' then f := f || 'revisão: aguardando o Presidente ou o Assistente de Aprovação assistirem e aprovarem'; end if;
  elsif p_ordem = 10 then
    -- pronto para agendar: tudo o que vai ao ar conferido
    if coalesce(p->'revisao'->>'status','') <> 'aprovado' then f := f || 'aprovação registrada'; end if;
    if coalesce(p->>'video_revisao_url','') !~ '^https://' then f := f || 'video_revisao_url'; end if;
    if thumb is null then f := f || 'thumb_url'; end if;
    if coalesce(pr->'descricao'->>'status','') <> 'pronto' then f := f || 'descrição pronta'; end if;
    if coalesce(a->>'url','') !~ '^https://' then f := f || 'afiliado.url'; end if;
  elsif p_ordem = 11 then
    if nullif(p->>'agendado_para','') is null then f := f || 'agendado_para: data e hora reais do agendamento no Studio'; end if;
  elsif p_ordem = 12 then
    if coalesce(p->>'url_publica','') !~ '^https://' then f := f || 'url_publica: link público do vídeo'; end if;
    if nullif(p->>'data_publicacao','') is null then f := f || 'data_publicacao'; end if;
  end if;
  return f;
end $$;

-- 3) Cartão normalizado: etapa única, status de cada etapa, o que falta, responsável e alertas de auditoria ------------------------
create or replace function private.normalizar_episodio(p_ep jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare et int; ids text[] := private.fase_ids(); labels text[] := private.fase_labels(); st jsonb := '{}'::jsonb; k int; falta text[]; pr jsonb; al text[] := '{}'; capa text; thumb text; s text;
begin
  if jsonb_typeof(p_ep) <> 'object' or coalesce(p_ep->>'etapa', '') !~ '^\d+$' then return p_ep; end if;
  et := (p_ep->>'etapa')::int;
  if et < 1 or et > 12 then return p_ep; end if;
  pr := coalesce(p_ep->'producao', '{}'::jsonb);
  for k in 1..12 loop
    falta := private.etapa_falta(p_ep, k);
    if cardinality(falta) = 0 then s := 'pronta';
    elsif k < et then s := 'sem_prova';                    -- o cartão já passou, mas a etapa não tem a entrega conferível
    elsif coalesce(pr->(ids[k])->>'status', '') = 'fazendo' then s := 'fazendo';
    else s := 'pendente'; end if;
    st := st || jsonb_build_object(ids[k], s);
  end loop;
  falta := private.etapa_falta(p_ep, et);
  capa := coalesce(nullif(p_ep->>'capa_url',''), nullif(pr->'capa'->>'url',''));
  thumb := nullif(p_ep->>'thumb_url','');
  if capa is not null and capa = thumb then al := al || 'capa_igual_thumb'; end if;
  if et = 10 and nullif(p_ep->>'agendado_para','') is null then al := al || 'aprovado_sem_agendamento'; end if;
  if coalesce(pr->'audio'->>'status','') = 'pronto' and coalesce(pr->'audio'->>'url','') = '' then al := al || 'audio_pronto_sem_arquivo'; end if;
  if coalesce(pr->'montagem'->>'status','') = 'pronto' and coalesce(pr->'montagem'->>'url','') = '' then al := al || 'montagem_pronta_sem_arquivo'; end if;
  if et >= 6 and coalesce(p_ep->'afiliado'->>'url','') = '' then al := al || 'sem_afiliado'; end if;
  return p_ep || jsonb_build_object('fase', ids[et], 'fase_ordem', et, 'etapa_label', labels[et], 'etapa_pronta', cardinality(falta) = 0, 'falta', to_jsonb(falta),
    'etapas_status', st, 'alertas', to_jsonb(al), 'responsavel_etapa', private.etapa_responsavel(et, p_ep->>'canal_id'));
end $$;

-- 4) Renumeração dos dados: numeração antiga (1–11, etapa 5 dupla) → única (1–12) ---------------------------------------------------
update public.datasets d set updated_at = now(), payload = jsonb_set(d.payload, '{episodios}', (
  select jsonb_agg(
    case when (e->>'etapa')::int between 1 and 11 then
      e || jsonb_build_object('etapa', case when (e->>'etapa')::int <= 4 then (e->>'etapa')::int
                                            when (e->>'etapa')::int = 5 then case when e->>'fase' = 'afiliado' then 6 else 5 end
                                            else (e->>'etapa')::int + 1 end)
    else e end order by o)
  from jsonb_array_elements(d.payload->'episodios') with ordinality t(e, o)))
where d.name = 'episodios';

update public.video_eventos set de_etapa = case when de_etapa >= 6 then de_etapa + 1 else de_etapa end, para_etapa = case when para_etapa >= 6 then para_etapa + 1 else para_etapa end;

-- 5) Afiliado separável: o link que vivia DENTRO do texto da descrição vira afiliado.url (sub_id e comissão seguem pendentes) --------
update public.datasets d set payload = jsonb_set(d.payload, '{episodios}', (
  select jsonb_agg(
    case when coalesce(e->'afiliado'->>'url', '') = ''
          and substring(coalesce(e->'producao'->'descricao'->>'texto', '') from 'https://(?:s\.shopee\.com\.br|shope\.ee|shopee\.com\.br|amzn\.to|a\.co|www\.amazon\.com\.br)/[^\s)>"'']+') is not null
      then e || jsonb_build_object('afiliado', coalesce(e->'afiliado', '{}'::jsonb) || jsonb_build_object(
             'url', substring(e->'producao'->'descricao'->>'texto' from 'https://(?:s\.shopee\.com\.br|shope\.ee|shopee\.com\.br|amzn\.to|a\.co|www\.amazon\.com\.br)/[^\s)>"'']+'),
             'origem', 'extraido_da_descricao'))
    else e end order by o)
  from jsonb_array_elements(d.payload->'episodios') with ordinality t(e, o)))
where d.name = 'episodios';

create or replace function private.normalizar_episodios() returns trigger
language plpgsql set search_path = '' as $$
begin
  if jsonb_typeof(new.payload->'episodios') = 'array' then
    new.payload := jsonb_set(new.payload, '{episodios}',
      coalesce((select jsonb_agg(private.normalizar_episodio(e) order by o) from jsonb_array_elements(new.payload->'episodios') with ordinality t(e, o)), '[]'::jsonb));
  end if;
  return new;
end $$;
create trigger normalizar_episodios before insert or update of payload on public.datasets
  for each row when (new.name = 'episodios') execute function private.normalizar_episodios();
update public.datasets set updated_at = now(), payload = payload where name = 'episodios';   -- recalcula fase/status/falta de todos

-- 6) Avisos no celular com a numeração nova (9 = Revisão, 12 = No ar) ------------------------------------------------------------
do $m$
declare d text; novo text;
begin
  select pg_get_functiondef('private.push_episodios()'::regprocedure) into d;
  novo := replace(replace(d, $$(e->>'etapa') = '8' and de <> '8'$$, $$(e->>'etapa') = '9' and de <> '9'$$), $$(e->>'etapa') = '11' and de <> '11'$$, $$(e->>'etapa') = '12' and de <> '12'$$);
  if novo = d then raise exception 'push_episodios: trechos não encontrados'; end if;
  execute novo;
end $m$;

alter table public.datasets enable trigger push_episodios;

-- 7) Mover o cartão: etapa única, com bloqueio de avanço --------------------------------------------------------------------------
create or replace function public.abacaxi_video_etapa(p_key text, p_payload jsonb) returns jsonb
language plpgsql security definer set search_path to '' as $function$
declare
  v_id text := p_payload->>'video_id';
  v_para int := coalesce(nullif(p_payload->>'etapa','')::int, private.fase_etapa(p_payload->>'fase'));
  v_tipo text := p_payload->>'ator_tipo';
  v_ator text := coalesce(nullif(p_payload->>'ator',''), v_tipo);
  v_nota text := nullif(p_payload->>'nota','');
  v_de int; v_ep jsonb; v_acao text; v_agora timestamptz := now(); v_aprovador boolean := false; k int; v_falta text[];
  labels text[] := private.fase_labels(); v_url text; v_dia text;
begin
  perform private.check_key(p_key);
  if v_tipo not in ('humano','agente') then raise exception 'ator_tipo inválido'; end if;
  if v_para is null or v_para < 1 or v_para > 12 then raise exception 'etapa deve ser 1–12 (ou fase: %)', array_to_string(private.fase_ids(), ' | '); end if;
  if v_tipo = 'agente' then
    select exists (select 1 from public.datasets d, jsonb_array_elements(d.payload->'cargos') c
      where d.name = 'empresa' and c->>'id' = 'assistente-aprovacao' and (c->'agentes') ? v_ator) into v_aprovador;
  end if;

  select e into v_ep from public.datasets d, jsonb_array_elements(d.payload->'episodios') e where d.name = 'episodios' and e->>'id' = v_id;
  if v_ep is null then raise exception 'vídeo % não encontrado', v_id; end if;
  v_de := (v_ep->>'etapa')::int;

  if v_para = 9 and v_de < 9 and coalesce(v_ep->>'video_revisao_url','') = '' then
    raise exception 'sem vídeo para revisar: suba o vídeo final no YouTube como Não listado e grave o link em video_revisao_url (abacaxy_add_video) antes de mandar para Revisão';
  end if;

  if v_para = 10 then
    if v_tipo <> 'humano' and not v_aprovador then raise exception 'só o Presidente ou o Assistente de Aprovação (cargo assistente-aprovacao) aprovam vídeos (etapa 10 Aprovado)'; end if;
    if v_de <> 9 then raise exception 'só vídeos em Revisão (9) podem ser aprovados — está em % (%)', v_de, labels[v_de]; end if;
    if coalesce(v_ep->>'video_revisao_url','') = '' then raise exception 'sem link do vídeo final não dá para aprovar'; end if;
    v_acao := 'aprovar';
  elsif v_para in (11, 12) then
    if v_de < 10 then raise exception 'publicar/agendar exige aprovação antes (vídeo está na etapa % — %)', v_de, labels[v_de]; end if;
    v_acao := case when v_para = 12 then 'publicar' else 'agendar' end;
  elsif v_de = 9 and v_para < 9 and (v_tipo = 'humano' or v_aprovador) then
    if v_nota is null then raise exception 'pedir ajuste exige uma nota dizendo o que corrigir'; end if;
    v_acao := 'ajuste';
  else
    if v_de >= 10 and v_tipo = 'agente' then raise exception 'agente não pode tirar um vídeo aprovado/agendado/no ar do fluxo'; end if;
    v_acao := 'mover';
  end if;

  -- o cartão só avança quando a etapa de onde sai está 100% concluída (e as intermediárias, se pular)
  if v_para > v_de then
    for k in v_de .. v_para - 1 loop
      continue when k = 9 and v_acao = 'aprovar';                    -- a aprovação é a própria saída da Revisão
      continue when k = 11 and v_para = 12 and v_de <= 10;           -- publicado direto, sem passar por agendamento
      v_falta := private.etapa_falta(v_ep, k);
      if cardinality(v_falta) > 0 then
        raise exception 'etapa % (%) não está 100%% concluída — falta: %', k, labels[k], array_to_string(v_falta, '; ');
      end if;
    end loop;
  end if;
  if v_para = 11 and coalesce(p_payload->>'agendado_para', v_ep->>'agendado_para', '') = '' then raise exception 'agendar exige agendado_para (data e hora reais do agendamento no Studio)'; end if;
  if v_para = 11 and p_payload ? 'agendado_para' then
    begin perform (p_payload->>'agendado_para')::timestamptz; exception when others then raise exception 'agendado_para inválido (use data/hora ISO 8601)'; end;
  end if;
  v_url := coalesce(p_payload->>'url_publica', v_ep->>'url_publica');
  if v_para = 12 then
    if coalesce(v_url,'') !~ '^https://' then raise exception 'publicar exige url_publica (link público do vídeo, https)'; end if;
    v_dia := coalesce(nullif(p_payload->>'data_publicacao',''), to_char(v_agora at time zone 'America/Bahia','YYYY-MM-DD'));
    if v_dia !~ '^\d{4}-\d{2}-\d{2}' then raise exception 'data_publicacao inválida (use YYYY-MM-DD)'; end if;
  end if;

  v_ep := v_ep || jsonb_build_object('etapa', v_para, 'atualizado_em', v_agora);
  if v_para >= 9 then v_ep := v_ep || jsonb_build_object('travado', false, 'travado_motivo', null); end if;
  if p_payload ? 'responsavel' then v_ep := v_ep || jsonb_build_object('responsavel', p_payload->>'responsavel'); end if;
  if v_acao = 'aprovar' then v_ep := v_ep || jsonb_build_object('revisao', jsonb_build_object('status','aprovado','por',v_ator,'tipo',v_tipo,'em',v_agora,'nota',v_nota)); end if;
  if v_acao = 'ajuste' then v_ep := v_ep || jsonb_build_object('revisao', jsonb_build_object('status','ajuste','por',v_ator,'tipo',v_tipo,'em',v_agora,'nota',v_nota)); end if;
  if v_acao = 'publicar' then v_ep := v_ep || jsonb_build_object('data_publicacao', v_dia, 'url_publica', v_url); end if;
  if v_acao = 'agendar' and p_payload ? 'agendado_para' then v_ep := v_ep || jsonb_build_object('agendado_para', p_payload->>'agendado_para'); end if;
  v_ep := private.normalizar_episodio(v_ep);

  update public.datasets d set updated_at = v_agora, payload = jsonb_set(d.payload, '{episodios}', (
    select jsonb_agg(case when e->>'id' = v_id then v_ep else e end) from jsonb_array_elements(d.payload->'episodios') e))
   where d.name = 'episodios';

  insert into public.video_eventos(video_id, de_etapa, para_etapa, acao, ator, ator_tipo, nota, detalhes)
    values (v_id, v_de, v_para, v_acao, v_ator, v_tipo, v_nota, p_payload);
  insert into public.atividades(ator, tipo, entidade, entidade_id, mensagem)
    values (v_ator, 'producao', 'video', v_id, (v_ep->>'titulo') || ': ' || case v_acao when 'aprovar' then 'aprovado na revisão' when 'ajuste' then 'ajustes pedidos — ' || v_nota when 'publicar' then 'no ar' when 'agendar' then 'agendado' else labels[v_de] || ' → ' || labels[v_para] end);
  update public.datasets set updated_at = v_agora where name = 'meta';
  return jsonb_build_object('ok', true, 'acao', v_acao, 'video', v_ep);
end $function$;

-- Mover por fase = mover por etapa (uma coluna = uma etapa)
create or replace function public.abacaxi_video_fase(p_key text, p_payload jsonb) returns jsonb
language plpgsql security definer set search_path to '' as $function$
declare v_et int := private.fase_etapa(p_payload->>'fase');
begin
  perform private.check_key(p_key);
  if v_et is null then raise exception 'fase deve ser: %', array_to_string(private.fase_ids(), ' | '); end if;
  return public.abacaxi_video_etapa(p_key, (p_payload - 'fase') || jsonb_build_object('etapa', v_et));
end $function$;

-- 8) Entrega de cada etapa: só vale com o que é conferível; o cartão avança sozinho quando a etapa fecha 100% ------------------------
create or replace function public.abacaxi_video_producao(p_key text, p_payload jsonb) returns jsonb
language plpgsql security definer set search_path to '' as $function$
declare
  v_id text := p_payload->>'video_id';
  v_chave text := p_payload->>'etapa';
  v_status text := coalesce(nullif(p_payload->>'status',''), 'pronto');
  v_url text := nullif(trim(coalesce(p_payload->>'url', p_payload->'afiliado'->>'url', '')), '');
  v_texto text := nullif(p_payload->>'texto', '');
  v_ator text := coalesce(nullif(p_payload->>'ator',''), 'agente');
  chaves text[] := array['pauta','roteiro','capa','thumbnail','descricao','afiliado','audio','montagem'];
  labels text[] := private.fase_labels();
  v_ord int; v_ep jsonb; v_de int; v_para int; v_item jsonb; v_agora timestamptz := now(); v_aff jsonb; v_falta text[]; v_img boolean;
begin
  perform private.check_key(p_key);
  v_ord := array_position(chaves, v_chave);
  if v_ord is null then raise exception 'etapa deve ser: pauta | roteiro | capa | thumbnail | descricao | afiliado | audio | montagem'; end if;
  if v_status not in ('fazendo','pronto') then raise exception 'status: fazendo | pronto'; end if;
  if v_url is not null and v_url !~ '^https://' then raise exception 'url precisa ser https'; end if;
  if v_texto is not null and length(v_texto) > 60000 then raise exception 'texto muito grande (máx. 60 mil caracteres) — envie um link'; end if;
  if p_payload ? 'afiliado' and jsonb_typeof(p_payload->'afiliado') <> 'object' then raise exception 'afiliado deve ser um objeto {url, sub_id, comissao_pct}'; end if;
  v_img := coalesce(v_url, '') ~* '\.(png|jpe?g|webp|gif)(\?|$)';

  select e into v_ep from public.datasets d, jsonb_array_elements(d.payload->'episodios') e where d.name = 'episodios' and e->>'id' = v_id;
  if v_ep is null then raise exception 'vídeo % não encontrado', v_id; end if;
  v_de := (v_ep->>'etapa')::int;
  -- sem pular etapa: o cartão precisa estar nesta etapa (ou além, para refazer) — nunca antes
  if v_de < v_ord then
    raise exception 'o cartão está em % (etapa %) — a etapa % (%) só começa quando ela estiver 100%% concluída. Falta: %', labels[v_de], v_de, v_ord, labels[v_ord], array_to_string(private.etapa_falta(v_ep, v_de), '; ');
  end if;

  if v_status = 'pronto' then      -- critério de pronto de cada etapa: entrega conferível
    if v_chave in ('pauta','roteiro','descricao') and length(coalesce(v_texto, v_ep->'producao'->v_chave->>'texto', '')) < 20 and v_texto is not null then raise exception '% pronta exige o texto (mín. 20 caracteres)', labels[v_ord]; end if;
    if v_chave in ('pauta','roteiro','descricao') and v_texto is null then raise exception '% pronta exige o texto da entrega (texto)', labels[v_ord]; end if;
    if v_chave in ('capa','thumbnail') and not v_img then raise exception '% pronta exige a imagem: url https .png/.jpg/.webp/.gif (capa = capa do livro/produto; thumbnail = miniatura do YouTube — imagens diferentes)', labels[v_ord]; end if;
    if v_chave = 'capa' and v_url = nullif(v_ep->>'thumb_url','') then raise exception 'a capa não pode ser a mesma imagem da thumbnail: envie a capa do livro/produto'; end if;
    if v_chave = 'thumbnail' and v_url = nullif(v_ep->>'capa_url','') then raise exception 'a thumbnail não pode ser a mesma imagem da capa: envie a miniatura do YouTube'; end if;
    if v_chave in ('audio','montagem') and v_url is null then raise exception '% pronta exige o link https do ARQUIVO (url): status pronto sem arquivo não vale', labels[v_ord]; end if;
  end if;

  v_item := jsonb_build_object('status', v_status, 'url', v_url, 'texto', v_texto, 'arquivo', nullif(p_payload->>'arquivo',''), 'por', v_ator, 'em', v_agora);
  v_ep := v_ep || jsonb_build_object('producao', coalesce(v_ep->'producao', '{}'::jsonb) || jsonb_build_object(v_chave, v_item), 'atualizado_em', v_agora);
  if v_chave = 'thumbnail' and v_status = 'pronto' then v_ep := v_ep || jsonb_build_object('thumb_url', v_url); end if;
  if v_chave = 'capa' and v_status = 'pronto' then v_ep := v_ep || jsonb_build_object('capa_url', v_url); end if;
  if v_chave = 'afiliado' then
    v_aff := private.jsonb_merge(coalesce(v_ep->'afiliado', '{}'::jsonb), coalesce(p_payload->'afiliado', '{}'::jsonb) || case when v_url is not null then jsonb_build_object('url', v_url) else '{}'::jsonb end);
    if v_aff ? 'sub_id' and length(v_aff->>'sub_id') > 80 then raise exception 'sub_id longo demais (máx. 80)'; end if;
    v_ep := v_ep || jsonb_build_object('afiliado', v_aff);
    if v_status = 'pronto' then
      v_falta := private.etapa_falta(v_ep, 6);
      if cardinality(v_falta) > 0 then raise exception 'link de afiliado pronto exige url, sub_id e comissao_pct — falta: %', array_to_string(v_falta, '; '); end if;
    end if;
  end if;
  if v_status = 'pronto' and coalesce((v_ep->>'travado')::boolean, false) and v_de = v_ord then v_ep := v_ep || jsonb_build_object('travado', false, 'travado_motivo', null); end if;

  -- avanço automático: a etapa em que o cartão está fechou 100% -> vai para a próxima (e segue enquanto a próxima já estiver completa), até Revisão
  v_para := v_de;
  if v_de = v_ord then
    while v_para < 9 and cardinality(private.etapa_falta(v_ep, v_para)) = 0 loop v_para := v_para + 1; end loop;
  end if;
  if v_para <> v_de then
    v_ep := v_ep || jsonb_build_object('etapa', v_para);
    insert into public.video_eventos(video_id, de_etapa, para_etapa, acao, ator, ator_tipo, nota, detalhes)
      values (v_id, v_de, v_para, 'mover', v_ator, 'agente', labels[v_ord] || ' pronta — etapa ' || v_de || ' concluída', p_payload - 'texto');
  end if;
  v_ep := private.normalizar_episodio(v_ep);

  update public.datasets d set updated_at = v_agora, payload = jsonb_set(d.payload, '{episodios}', (
    select jsonb_agg(case when e->>'id' = v_id then v_ep else e end) from jsonb_array_elements(d.payload->'episodios') e)) where d.name = 'episodios';
  insert into public.atividades(ator, tipo, entidade, entidade_id, mensagem)
    values (v_ator, 'producao', 'video', v_id, (v_ep->>'titulo') || ': ' || labels[v_ord] || case when v_status = 'pronto' then ' pronta' else ' começou' end || case when v_para <> v_de then ' → ' || labels[v_para] else '' end);
  update public.datasets set updated_at = v_agora where name = 'meta';
  return jsonb_build_object('ok', true, 'video', v_ep, 'etapa_atual', v_para, 'falta', v_ep->'falta');
end $function$;

-- 9) Cadastro do cartão ------------------------------------------------------------------------------------------------------------
create or replace function public.abacaxi_upsert_video(p_key text, p_payload jsonb) returns jsonb
language plpgsql security definer set search_path to '' as $function$
declare
  v_id text := p_payload->>'id'; v_ep jsonb; k text; v_novo boolean := false; v_etapa int; v_fase text := nullif(p_payload->>'fase', '');
  permitidos text[] := array['titulo','formato','thumb_url','capa_url','data_prevista','duracao_segundos','autor','observacoes','responsavel','numero','video_revisao_url','travado','travado_motivo','agendado_para','afiliado','etapa_sub'];
begin
  perform private.check_key(p_key);
  if v_id is null or v_id !~ '^[a-z0-9-]{3,80}$' then raise exception 'id inválido (use minúsculas, números e hífen)'; end if;
  if v_fase is not null and not (v_fase = any(private.fase_ids())) then raise exception 'fase: %', array_to_string(private.fase_ids(), ' | '); end if;
  select e into v_ep from public.datasets d, jsonb_array_elements(d.payload->'episodios') e where d.name = 'episodios' and e->>'id' = v_id;
  if v_ep is null then
    v_novo := true;
    if not exists (select 1 from public.datasets d, jsonb_array_elements(d.payload->'canais') c where d.name='canais' and c->>'id' = p_payload->>'canal_id') then raise exception 'canal_id inválido'; end if;
    if coalesce(p_payload->>'titulo','') = '' then raise exception 'titulo obrigatório'; end if;
    v_etapa := coalesce(private.fase_etapa(v_fase), (p_payload->>'etapa')::int, 1);
    if v_etapa < 1 or v_etapa > 9 then raise exception 'vídeo novo entra entre Pauta (1) e Revisão (9); aprovação, agendamento e publicação seguem o fluxo'; end if;
    if v_etapa = 9 and coalesce(p_payload->>'video_revisao_url','') = '' then raise exception 'vídeo só entra em Revisão com o link do vídeo final (video_revisao_url)'; end if;
    v_ep := jsonb_build_object('id', v_id, 'canal_id', p_payload->>'canal_id', 'titulo', p_payload->>'titulo', 'formato', coalesce(p_payload->>'formato','longo'),
      'etapa', v_etapa, 'travado', false, 'travado_motivo', null, 'numero', p_payload->'numero', 'url_publica', null,
      'data_publicacao', null, 'observacoes', '[]'::jsonb, 'fonte', 'registrado via ' || coalesce(p_payload->>'ator','painel'), 'criado_em', now());
  else
    if p_payload ? 'etapa' or p_payload ? 'fase' then raise exception 'para mudar a etapa use abacaxy_move_video'; end if;
  end if;
  for k in select jsonb_object_keys(p_payload) loop
    continue when k in ('id','canal_id','etapa','fase','ator') or (v_novo and k = 'titulo');
    if not (k = any(permitidos)) then raise exception 'campo % não pode ser alterado por aqui', k; end if;
    if k = 'formato' and p_payload->>k not in ('longo','short','reel','carrossel','post','story','trailer') then raise exception 'formato: longo | short | reel | carrossel | post | story | trailer'; end if;
    if k in ('thumb_url','capa_url','video_revisao_url') and p_payload->>k is not null and p_payload->>k !~ '^https://' then raise exception '% precisa ser https', k; end if;
    if k = 'travado' and jsonb_typeof(p_payload->k) <> 'boolean' then raise exception 'travado: true ou false'; end if;
    if k = 'agendado_para' and p_payload->>k is not null then
      begin perform (p_payload->>k)::timestamptz; exception when others then raise exception 'agendado_para inválido (use data/hora ISO 8601)'; end;
    end if;
    if k = 'afiliado' then
      if jsonb_typeof(p_payload->k) <> 'object' then raise exception 'afiliado deve ser um objeto {url, sub_id, comissao_pct, comissao_por_venda_brl, loja, preco_brl, plataforma}'; end if;
      if p_payload->k->>'url' is not null and p_payload->k->>'url' !~ '^https://' then raise exception 'afiliado.url precisa ser https'; end if;
      if p_payload->k->>'sub_id' is not null and length(p_payload->k->>'sub_id') > 80 then raise exception 'afiliado.sub_id longo demais (máx. 80)'; end if;
      if p_payload->k->>'comissao_pct' is not null and (p_payload->k->>'comissao_pct' !~ '^\d+(\.\d+)?$' or (p_payload->k->>'comissao_pct')::numeric > 100) then raise exception 'afiliado.comissao_pct deve ser um número de 0 a 100'; end if;
      v_ep := v_ep || jsonb_build_object('afiliado', private.jsonb_merge(coalesce(v_ep->'afiliado', '{}'::jsonb), p_payload->k));
      continue;
    end if;
    v_ep := v_ep || jsonb_build_object(k, p_payload->k);
  end loop;
  if nullif(v_ep->>'capa_url','') is not null and v_ep->>'capa_url' = v_ep->>'thumb_url' then raise exception 'capa_url e thumb_url precisam ser imagens diferentes (capa do livro/produto ≠ miniatura do YouTube)'; end if;
  if p_payload ? 'travado' and not (p_payload->>'travado')::boolean then v_ep := v_ep || jsonb_build_object('travado_motivo', null); end if;
  v_ep := private.normalizar_episodio(v_ep || jsonb_build_object('atualizado_em', now()));
  if v_novo then
    update public.datasets d set updated_at = now(), payload = jsonb_set(d.payload, '{episodios}', coalesce(d.payload->'episodios','[]'::jsonb) || v_ep) where d.name = 'episodios';
  else
    update public.datasets d set updated_at = now(), payload = jsonb_set(d.payload, '{episodios}', (
      select jsonb_agg(case when e->>'id' = v_id then v_ep else e end) from jsonb_array_elements(d.payload->'episodios') e)) where d.name = 'episodios';
  end if;
  insert into public.atividades(ator, tipo, entidade, entidade_id, mensagem)
    values (coalesce(p_payload->>'ator','painel'), 'producao', 'video', v_id, (v_ep->>'titulo') || case when v_novo then ': entrou na fila (' || (v_ep->>'etapa_label') || ')' when p_payload ? 'travado' then case when (p_payload->>'travado')::boolean then ': travado — ' || coalesce(p_payload->>'travado_motivo','') else ': trava resolvida' end else ': cadastro atualizado' end);
  update public.datasets set updated_at = now() where name = 'meta';
  return v_ep;
end $function$;

-- 10) Vídeo que já estava público no YouTube (publicado fora do app): entra direto em No ar a partir da Revisão ----------------------
create or replace function public.abacaxi_video_ja_publico(p_key text, p_payload jsonb) returns jsonb
language plpgsql security definer set search_path to '' as $function$
declare
  v_id text := p_payload->>'video_id'; v_url text := p_payload->>'url'; v_ator text := coalesce(nullif(p_payload->>'ator',''), 'Sincronização YouTube');
  v_tipo text := case when p_payload->>'ator_tipo' = 'humano' then 'humano' else 'agente' end;
  v_nota text := coalesce(nullif(p_payload->>'nota',''), 'Já estava público no YouTube (publicado fora do app).');
  v_ep jsonb; v_de int; v_agora timestamptz := now();
begin
  perform private.check_key(p_key);
  if v_url is null or v_url !~ '^https://' then raise exception 'url https obrigatória'; end if;
  select e into v_ep from public.datasets d, jsonb_array_elements(d.payload->'episodios') e where d.name = 'episodios' and e->>'id' = v_id;
  if v_ep is null then raise exception 'vídeo % não encontrado', v_id; end if;
  v_de := (v_ep->>'etapa')::int;
  if v_de = 12 then return jsonb_build_object('ok', true, 'ja_estava', true); end if;
  if v_de < 9 then raise exception 'vídeo está na etapa % (só marca como No ar a partir da Revisão)', v_de; end if;
  v_ep := private.normalizar_episodio(v_ep || jsonb_build_object('etapa', 12, 'url_publica', v_url, 'travado', false, 'travado_motivo', null, 'atualizado_em', v_agora,
    'data_publicacao', coalesce(p_payload->>'data_publicacao', to_char(v_agora at time zone 'America/Bahia','YYYY-MM-DD')),
    'revisao', coalesce(v_ep->'revisao', jsonb_build_object('status','publicado_fora_do_app','por',v_ator,'em',v_agora,'nota',v_nota))));
  update public.datasets d set updated_at = v_agora, payload = jsonb_set(d.payload, '{episodios}', (
    select jsonb_agg(case when e->>'id' = v_id then v_ep else e end) from jsonb_array_elements(d.payload->'episodios') e)) where d.name = 'episodios';
  insert into public.video_eventos(video_id, de_etapa, para_etapa, acao, ator, ator_tipo, nota, detalhes)
    values (v_id, v_de, 12, 'publicar', v_ator, v_tipo, v_nota, p_payload);
  insert into public.atividades(ator, tipo, entidade, entidade_id, mensagem)
    values (v_ator, 'producao', 'video', v_id, (v_ep->>'titulo') || ': já está no ar no YouTube — saiu da fila de aprovação');
  update public.datasets set updated_at = v_agora where name = 'meta';
  return jsonb_build_object('ok', true, 'video', v_ep);
end $function$;

-- 11) Eventos (/api/eventos) com a numeração única ----------------------------------------------------------------------------------
do $m$
declare d text; novo text;
begin
  select pg_get_functiondef('private.evento_aplicar(text,text,jsonb,text,timestamptz)'::regprocedure) into d;
  novo := d;
  novo := replace(novo, $$if v_etapa = 11 then
      perform private.ep_patch(v_vid, jsonb_build_object('url_publica'$$, $$if v_etapa = 12 then
      perform private.ep_patch(v_vid, jsonb_build_object('url_publica'$$);
  novo := replace(novo, $$elsif v_etapa in (9, 10) then
      perform public.abacaxi_video_etapa(p_key, jsonb_build_object('video_id', v_vid, 'etapa', 11,$$, $$elsif v_etapa in (10, 11) then
      perform public.abacaxi_video_etapa(p_key, jsonb_build_object('video_id', v_vid, 'etapa', 12,$$);
  novo := replace(novo, $$elsif v_etapa = 8 then
      perform public.abacaxi_video_ja_publico$$, $$elsif v_etapa = 9 then
      perform public.abacaxi_video_ja_publico$$);
  novo := replace(novo, $$só publica a partir da Revisão (8)$$, $$só publica a partir da Revisão (9)$$);
  novo := replace(novo, $$if v_etapa = 11 then raise exception 'transição inválida: vídeo já está publicado'; end if;
    if v_etapa not in (9, 10) then raise exception 'transição inválida: vídeo está na etapa % e só agenda depois de aprovado (9)', v_etapa; end if;
    perform public.abacaxi_video_etapa(p_key, jsonb_build_object('video_id', v_vid, 'etapa', 10,$$, $$if v_etapa = 12 then raise exception 'transição inválida: vídeo já está no ar'; end if;
    if v_etapa not in (10, 11) then raise exception 'transição inválida: vídeo está na etapa % e só agenda depois de aprovado (10)', v_etapa; end if;
    perform public.abacaxi_video_etapa(p_key, jsonb_build_object('video_id', v_vid, 'etapa', 11,$$);
  novo := replace(novo, $$'etapa', 9, 'ator', coalesce(nullif(d->>'agente_id',''), p_fonte)$$, $$'etapa', 10, 'ator', coalesce(nullif(d->>'agente_id',''), p_fonte)$$);
  novo := replace(novo, $$if v_etapa > 8 then raise exception 'transição inválida: vídeo já passou da Revisão (etapa %)', v_etapa; end if;$$, $$if v_etapa > 9 then raise exception 'transição inválida: vídeo já passou da Revisão (etapa %)', v_etapa; end if;$$);
  novo := replace(novo, $$if v_etapa < 8 then
      perform public.abacaxi_video_etapa(p_key, jsonb_build_object('video_id', v_vid, 'etapa', 8,$$, $$if v_etapa < 9 then
      perform public.abacaxi_video_etapa(p_key, jsonb_build_object('video_id', v_vid, 'etapa', 9,$$);
  novo := replace(novo, $$if v_n is null or v_n < 1 or v_n > 8 then raise exception 'etapa deve ser de 1 a 8 (para 9–11 use aprovado/agendado/publicado)'; end if;$$, $$if v_n is null and d ? 'fase' then v_n := private.fase_etapa(d->>'fase'); end if;
    if v_n is null or v_n < 1 or v_n > 9 then raise exception 'etapa deve ser de 1 a 9 ou fase pauta..revisao (para 10–12 use aprovado/agendado/publicado)'; end if;$$);
  if novo = d then raise exception 'evento_aplicar: nada foi substituído'; end if;
  -- cada substituição precisa ter acontecido
  if position($$'etapa', 12,$$ in novo) = 0 or position($$'etapa', 11,$$ in novo) = 0 or position($$'etapa', 10, 'ator'$$ in novo) = 0 or position($$'etapa', 9,$$ in novo) = 0 or position('v_etapa = 12' in novo) = 0 or position('fase_etapa' in novo) = 0 then
    raise exception 'evento_aplicar: substituição incompleta';
  end if;
  execute novo;
end $m$;

grant execute on function public.abacaxi_video_etapa(text, jsonb), public.abacaxi_video_fase(text, jsonb), public.abacaxi_video_producao(text, jsonb), public.abacaxi_upsert_video(text, jsonb), public.abacaxi_video_ja_publico(text, jsonb) to anon;
