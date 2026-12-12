-- Quadro de Produção em 12 etapas (ordem do Presidente, 12/12/2026):
-- Pauta → Roteiro → Capa → Thumbnail → Descrição → Link de afiliado → Áudio → Montagem → Revisão → Aprovado → Agendado → No ar
--
-- COMPATIBILIDADE: a numeração antiga (etapa 1–11) NÃO muda de significado, então agentes/MCP/eventos que já usam 7=Montagem,
-- 8=Revisão, 9=Aprovado, 10=Agendado, 11=Publicado continuam iguais. A única etapa antiga que se dividiu foi a 5
-- ("Descrição + afiliado"): ela agora tem duas colunas (fase 'descricao' e fase 'afiliado'), ambas com etapa=5.
-- O campo novo `fase` (texto) é a coluna do quadro; `fase_ordem` (1–12) é a posição na ordem nova.
-- Um gatilho mantém `fase`, `fase_ordem` e `etapa_label` sempre coerentes com `etapa`, mesmo para código antigo.

-- 0) Cópia de segurança do que existe hoje ------------------------------------------------------------------------------
create table if not exists public.episodios_backup_20261212 as
  select now() as copiado_em, payload from public.datasets where name = 'episodios';
alter table public.episodios_backup_20261212 enable row level security;
revoke all on public.episodios_backup_20261212 from anon, authenticated;

-- 1) Tabela de fases ----------------------------------------------------------------------------------------------------
create or replace function private.fase_ids() returns text[] language sql immutable set search_path = '' as
$$ select array['pauta','roteiro','capa','thumbnail','descricao','afiliado','audio','montagem','revisao','aprovado','agendado','no_ar'] $$;
create or replace function private.fase_labels() returns text[] language sql immutable set search_path = '' as
$$ select array['Pauta','Roteiro','Capa','Thumbnail','Descrição','Link de afiliado','Áudio','Montagem','Revisão','Aprovado','Agendado','No ar'] $$;
-- etapa antiga (1–11) de cada fase
create or replace function private.fase_etapa(p_fase text) returns int language sql immutable set search_path = '' as
$$ select (array[1,2,3,4,5,5,6,7,8,9,10,11])[array_position(private.fase_ids(), p_fase)] $$;
-- fase "padrão" de uma etapa antiga
create or replace function private.fase_padrao(p_etapa int) returns text language sql immutable set search_path = '' as
$$ select (array['pauta','roteiro','capa','thumbnail','descricao','audio','montagem','revisao','aprovado','agendado','no_ar'])[p_etapa] $$;

-- 2) Normalização de um cartão -------------------------------------------------------------------------------------------
create or replace function private.normalizar_episodio(p_ep jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare v_et int; v_f text; v_pos int;
begin
  if jsonb_typeof(p_ep) <> 'object' or coalesce(p_ep->>'etapa', '') !~ '^\d+$' then return p_ep; end if;
  v_et := (p_ep->>'etapa')::int;
  if v_et < 1 or v_et > 11 then return p_ep; end if;
  v_f := p_ep->>'fase';
  if v_f is null or private.fase_etapa(v_f) is distinct from v_et then v_f := private.fase_padrao(v_et); end if;
  v_pos := array_position(private.fase_ids(), v_f);
  return p_ep || jsonb_build_object('fase', v_f, 'fase_ordem', v_pos, 'etapa_label', (private.fase_labels())[v_pos]);
end $$;

create or replace function private.normalizar_episodios() returns trigger
language plpgsql set search_path = '' as $$
begin
  if jsonb_typeof(new.payload->'episodios') = 'array' then
    new.payload := jsonb_set(new.payload, '{episodios}',
      coalesce((select jsonb_agg(private.normalizar_episodio(e) order by o) from jsonb_array_elements(new.payload->'episodios') with ordinality t(e, o)), '[]'::jsonb));
  end if;
  return new;
end $$;
drop trigger if exists normalizar_episodios on public.datasets;
create trigger normalizar_episodios before insert or update of payload on public.datasets
  for each row when (new.name = 'episodios') execute function private.normalizar_episodios();

-- 3) Migração dos cartões que existem (nada se perde: só ganham fase/fase_ordem; rótulos antigos de subestado viram etapa_sub) ----
update public.datasets d set updated_at = now(), payload = jsonb_set(d.payload, '{episodios}', (
  select jsonb_agg(
    case when e->>'etapa_label' = 'Pronto p/ upload' and not (e ? 'etapa_sub') then e || jsonb_build_object('etapa_sub', 'Pronto p/ upload') else e end order by o)
  from jsonb_array_elements(d.payload->'episodios') with ordinality t(e, o)))
where d.name = 'episodios';   -- o gatilho acima normaliza fase/fase_ordem/etapa_label de todos

-- 4) Rótulos novos nas funções antigas (mensagens da timeline) ------------------------------------------------------------
do $m$
declare d text; novo text;
begin
  select pg_get_functiondef('public.abacaxi_video_etapa(text,jsonb)'::regprocedure) into d;
  novo := replace(d, $$array['Pauta','Roteiro','Capa 3D','Thumbnail','Descrição + afiliado','Áudio (TTS)','Montagem do vídeo','Revisão humana','Aprovado','Agendado','Publicado']$$,
                     $$array['Pauta','Roteiro','Capa','Thumbnail','Descrição','Áudio','Montagem','Revisão','Aprovado','Agendado','No ar']$$);
  if novo = d then raise exception 'abacaxi_video_etapa: rótulos antigos não encontrados'; end if;
  execute novo;
end $m$;

-- 5) Entregas por etapa: ganha 'afiliado' e a capa passa a gravar capa_url (≠ thumb_url) ------------------------------------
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
  legado int[] := array[1,2,3,4,5,5,6,7];
  labels text[] := private.fase_labels();
  v_idx int; v_leg int; v_ep jsonb; v_de int; v_para int; v_item jsonb; v_agora timestamptz := now(); v_fase_de text; v_fase_para text; v_aff jsonb; v_link text;
begin
  perform private.check_key(p_key);
  v_idx := array_position(chaves, v_chave);
  if v_idx is null then raise exception 'etapa deve ser: pauta | roteiro | capa | thumbnail | descricao | afiliado | audio | montagem'; end if;
  v_leg := legado[v_idx];
  if v_status not in ('fazendo','pronto') then raise exception 'status: fazendo | pronto'; end if;
  if v_url is not null and v_url !~ '^https://' then raise exception 'url precisa ser https'; end if;
  if v_texto is not null and length(v_texto) > 60000 then raise exception 'texto muito grande (máx. 60 mil caracteres) — envie um link'; end if;
  if v_status = 'pronto' and v_url is null and v_texto is null then raise exception 'etapa pronta precisa de url (arquivo) ou texto: só registre entrega real'; end if;
  if p_payload ? 'afiliado' and jsonb_typeof(p_payload->'afiliado') <> 'object' then raise exception 'afiliado deve ser um objeto {url, sub_id, comissao_pct}'; end if;

  select e into v_ep from public.datasets d, jsonb_array_elements(d.payload->'episodios') e where d.name = 'episodios' and e->>'id' = v_id;
  if v_ep is null then raise exception 'vídeo % não encontrado', v_id; end if;
  v_de := (v_ep->>'etapa')::int; v_fase_de := v_ep->>'fase';

  v_item := jsonb_build_object('status', v_status, 'url', v_url, 'texto', v_texto, 'arquivo', nullif(p_payload->>'arquivo',''), 'por', v_ator, 'em', v_agora);
  v_ep := v_ep || jsonb_build_object('producao', coalesce(v_ep->'producao', '{}'::jsonb) || jsonb_build_object(v_chave, v_item), 'atualizado_em', v_agora);
  if v_chave = 'thumbnail' and v_url ~* '\.(png|jpe?g|webp|gif)(\?|$)' then v_ep := v_ep || jsonb_build_object('thumb_url', v_url); end if;
  if v_chave = 'capa' and v_url ~* '\.(png|jpe?g|webp|gif)(\?|$)' then v_ep := v_ep || jsonb_build_object('capa_url', v_url); end if;

  -- link de afiliado estruturado (url, sub_id, comissão): mescla com o que o cartão já tem (loja, preço...)
  if v_chave = 'afiliado' then
    v_aff := private.jsonb_merge(coalesce(v_ep->'afiliado', '{}'::jsonb), coalesce(p_payload->'afiliado', '{}'::jsonb) || case when v_url is not null then jsonb_build_object('url', v_url) else '{}'::jsonb end);
    if v_aff ? 'sub_id' and length(v_aff->>'sub_id') > 80 then raise exception 'sub_id longo demais (máx. 80)'; end if;
    v_ep := v_ep || jsonb_build_object('afiliado', v_aff);
  end if;

  v_para := v_de; v_fase_para := coalesce(v_fase_de, private.fase_padrao(v_de));
  if v_de < 8 then
    if v_chave = 'afiliado' then
      if v_status = 'fazendo' and v_de <= 5 then v_para := 5; v_fase_para := 'afiliado'; end if;
      if v_status = 'pronto' and v_de <= 5 then v_para := 6; v_fase_para := 'audio'; end if;
    elsif v_chave = 'descricao' then
      if v_status = 'fazendo' and v_de < 5 then v_para := 5; v_fase_para := 'descricao'; end if;
      if v_status = 'pronto' and v_de <= 5 then
        -- descrição pronta: se o link de afiliado já existe (no cartão ou dentro do texto), a etapa dele fecha junto e o cartão segue para o áudio;
        -- se não, o cartão espera na coluna "Link de afiliado" até alguém registrar o link.
        v_link := coalesce(nullif(v_ep->'afiliado'->>'url', ''), substring(coalesce(v_texto, '') from 'https://(?:s\.shopee\.com\.br|shope\.ee|shopee\.com\.br|amzn\.to|a\.co|www\.amazon\.com\.br)/[^\s)>"'']+'));
        if v_link is not null and v_link !~ '^https://' then v_link := 'https://' || v_link; end if;
        if v_link is not null then
          v_ep := v_ep || jsonb_build_object('afiliado', coalesce(v_ep->'afiliado', '{}'::jsonb) || jsonb_build_object('url', v_link),
            'producao', (v_ep->'producao') || jsonb_build_object('afiliado', jsonb_build_object('status','pronto','url',v_link,'texto',null,'arquivo',null,'por',v_ator,'em',v_agora)));
          v_para := 6; v_fase_para := 'audio';
        else v_para := 5; v_fase_para := 'afiliado'; end if;
      end if;
    else
      if v_status = 'fazendo' and v_de < v_leg then v_para := v_leg; v_fase_para := private.fase_padrao(v_leg); end if;
      if v_status = 'pronto' and v_de <= v_leg and v_leg < 7 then v_para := v_leg + 1; v_fase_para := private.fase_padrao(v_para); end if;
      if v_status = 'pronto' and v_leg = 7 and v_de < 7 then v_para := 7; v_fase_para := 'montagem'; end if;
    end if;
  end if;
  if v_para <> v_de or v_fase_para is distinct from v_fase_de then
    v_ep := v_ep || jsonb_build_object('etapa', v_para, 'fase', v_fase_para);
    insert into public.video_eventos(video_id, de_etapa, para_etapa, acao, ator, ator_tipo, nota, detalhes)
      values (v_id, v_de, v_para, 'mover', v_ator, 'agente', labels[array_position(private.fase_ids(), v_chave)] || ' ' || case when v_status = 'pronto' then 'pronta' else 'em andamento' end, p_payload - 'texto');
  end if;
  if v_status = 'pronto' and coalesce((v_ep->>'travado')::boolean, false) then v_ep := v_ep || jsonb_build_object('travado', false, 'travado_motivo', null); end if;
  v_ep := private.normalizar_episodio(v_ep);

  update public.datasets d set updated_at = v_agora, payload = jsonb_set(d.payload, '{episodios}', (
    select jsonb_agg(case when e->>'id' = v_id then v_ep else e end) from jsonb_array_elements(d.payload->'episodios') e)) where d.name = 'episodios';
  insert into public.atividades(ator, tipo, entidade, entidade_id, mensagem)
    values (v_ator, 'producao', 'video', v_id, (v_ep->>'titulo') || ': ' || labels[array_position(private.fase_ids(), v_chave)] || case when v_status = 'pronto' then ' pronta' else ' começou' end);
  update public.datasets set updated_at = v_agora where name = 'meta';
  return jsonb_build_object('ok', true, 'video', v_ep);
end $function$;

-- 6) Cadastro de cartão: capa_url, afiliado estruturado, etapa_sub, e fase ao criar ---------------------------------------
create or replace function public.abacaxi_upsert_video(p_key text, p_payload jsonb) returns jsonb
language plpgsql security definer set search_path to '' as $function$
declare
  v_id text := p_payload->>'id'; v_ep jsonb; k text; v_novo boolean := false; v_etapa int; v_fase text := nullif(p_payload->>'fase', '');
  permitidos text[] := array['titulo','formato','thumb_url','capa_url','data_prevista','duracao_segundos','autor','observacoes','responsavel','numero','video_revisao_url','travado','travado_motivo','agendado_para','afiliado','etapa_sub'];
  labels text[] := array['Pauta','Roteiro','Capa','Thumbnail','Descrição','Áudio','Montagem','Revisão','Aprovado','Agendado','No ar'];
begin
  perform private.check_key(p_key);
  if v_id is null or v_id !~ '^[a-z0-9-]{3,80}$' then raise exception 'id inválido (use minúsculas, números e hífen)'; end if;
  if v_fase is not null and not (v_fase = any(private.fase_ids())) then raise exception 'fase: %', array_to_string(private.fase_ids(), ' | '); end if;
  select e into v_ep from public.datasets d, jsonb_array_elements(d.payload->'episodios') e where d.name = 'episodios' and e->>'id' = v_id;
  if v_ep is null then
    v_novo := true;
    if not exists (select 1 from public.datasets d, jsonb_array_elements(d.payload->'canais') c where d.name='canais' and c->>'id' = p_payload->>'canal_id') then raise exception 'canal_id inválido'; end if;
    if coalesce(p_payload->>'titulo','') = '' then raise exception 'titulo obrigatório'; end if;
    v_etapa := coalesce(case when v_fase is not null then private.fase_etapa(v_fase) end, (p_payload->>'etapa')::int, 1);
    if v_etapa < 1 or v_etapa > 8 then raise exception 'vídeo novo entra entre as etapas 1 e 8 (aprovação e publicação seguem o fluxo)'; end if;
    if v_etapa = 8 and coalesce(p_payload->>'video_revisao_url','') = '' then raise exception 'vídeo só entra em Revisão com o link do vídeo final (video_revisao_url)'; end if;
    v_ep := jsonb_build_object('id', v_id, 'canal_id', p_payload->>'canal_id', 'titulo', p_payload->>'titulo', 'formato', coalesce(p_payload->>'formato','longo'),
      'etapa', v_etapa, 'etapa_label', labels[v_etapa], 'fase', coalesce(v_fase, private.fase_padrao(v_etapa)), 'travado', false, 'travado_motivo', null, 'numero', p_payload->'numero', 'url_publica', null,
      'data_publicacao', null, 'observacoes', '[]'::jsonb, 'fonte', 'registrado via ' || coalesce(p_payload->>'ator','painel'), 'criado_em', now());
  else
    if p_payload ? 'etapa' or p_payload ? 'fase' then raise exception 'para mudar a etapa/fase use abacaxy_move_video'; end if;
  end if;
  for k in select jsonb_object_keys(p_payload) loop
    continue when k in ('id','canal_id','etapa','fase','ator') or (v_novo and k = 'titulo');
    if not (k = any(permitidos)) then raise exception 'campo % não pode ser alterado por aqui', k; end if;
    if k = 'formato' and p_payload->>k not in ('longo','short','reel','carrossel','post','story','trailer') then raise exception 'formato: longo | short | reel | carrossel | post | story | trailer'; end if;
    if k in ('thumb_url','capa_url','video_revisao_url') and p_payload->>k is not null and p_payload->>k !~ '^https://' then raise exception '% precisa ser https', k; end if;
    if k = 'travado' and jsonb_typeof(p_payload->k) <> 'boolean' then raise exception 'travado: true ou false'; end if;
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

-- 7) Mover por FASE (as 12 colunas). Descrição ↔ Link de afiliado mudam só a fase; as demais delegam para abacaxi_video_etapa
--    (que mantém todas as regras: aprovação humana, link de revisão obrigatório etc.) -----------------------------------------
create or replace function public.abacaxi_video_fase(p_key text, p_payload jsonb) returns jsonb
language plpgsql security definer set search_path to '' as $function$
declare
  v_id text := p_payload->>'video_id'; v_fase text := p_payload->>'fase'; v_et int; v_ep jsonb; v_de int; v_r jsonb; v_agora timestamptz := now();
  v_ator text := coalesce(nullif(p_payload->>'ator',''), p_payload->>'ator_tipo'); v_tipo text := p_payload->>'ator_tipo'; v_nota text := nullif(p_payload->>'nota','');
begin
  perform private.check_key(p_key);
  if v_fase is null or not (v_fase = any(private.fase_ids())) then raise exception 'fase deve ser: %', array_to_string(private.fase_ids(), ' | '); end if;
  v_et := private.fase_etapa(v_fase);
  select e into v_ep from public.datasets d, jsonb_array_elements(d.payload->'episodios') e where d.name = 'episodios' and e->>'id' = v_id;
  if v_ep is null then raise exception 'vídeo % não encontrado', v_id; end if;
  v_de := (v_ep->>'etapa')::int;
  if v_de <> v_et then
    v_r := public.abacaxi_video_etapa(p_key, (p_payload - 'fase') || jsonb_build_object('etapa', v_et));
    select e into v_ep from public.datasets d, jsonb_array_elements(d.payload->'episodios') e where d.name = 'episodios' and e->>'id' = v_id;
  end if;
  if v_et = 5 and (v_ep->>'fase') is distinct from v_fase then  -- única etapa antiga com duas colunas
    if v_tipo not in ('humano','agente') then raise exception 'ator_tipo inválido'; end if;
    v_ep := private.normalizar_episodio(v_ep || jsonb_build_object('fase', v_fase, 'atualizado_em', v_agora));
    update public.datasets d set updated_at = v_agora, payload = jsonb_set(d.payload, '{episodios}', (
      select jsonb_agg(case when e->>'id' = v_id then v_ep else e end) from jsonb_array_elements(d.payload->'episodios') e)) where d.name = 'episodios';
    insert into public.video_eventos(video_id, de_etapa, para_etapa, acao, ator, ator_tipo, nota, detalhes)
      values (v_id, 5, 5, 'mover', v_ator, v_tipo, coalesce(v_nota, 'Coluna: ' || (private.fase_labels())[array_position(private.fase_ids(), v_fase)]), p_payload);
    insert into public.atividades(ator, tipo, entidade, entidade_id, mensagem)
      values (v_ator, 'producao', 'video', v_id, (v_ep->>'titulo') || ': ' || (private.fase_labels())[array_position(private.fase_ids(), v_fase)]);
    update public.datasets set updated_at = v_agora where name = 'meta';
  end if;
  return jsonb_build_object('ok', true, 'fase', v_fase, 'video', v_ep);
end $function$;

revoke all on function public.abacaxi_video_fase(text, jsonb), public.abacaxi_video_producao(text, jsonb), public.abacaxi_upsert_video(text, jsonb) from public;
grant execute on function public.abacaxi_video_fase(text, jsonb), public.abacaxi_video_producao(text, jsonb), public.abacaxi_upsert_video(text, jsonb) to anon;
