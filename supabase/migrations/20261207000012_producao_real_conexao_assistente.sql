-- Produção de verdade no painel: o que cada etapa entregou (link/texto), quem está conectado pelo MCP,
-- problemas que o Muse reporta sobre o app, e o cargo Assistente de Aprovação do Presidente.

-- 1) Chamadas MCP (para mostrar "Muse conectado · última chamada há X min")
create table if not exists public.mcp_chamadas (
  id bigserial primary key,
  ferramenta text not null,
  agente text,
  em timestamptz not null default now()
);
create index if not exists mcp_chamadas_em on public.mcp_chamadas (em desc);
alter table public.mcp_chamadas enable row level security;

create or replace function public.abacaxi_mcp_log(p_key text, p_ferramenta text, p_agente text)
returns void language plpgsql security definer set search_path to '' as $$
begin
  perform private.check_key(p_key);
  insert into public.mcp_chamadas(ferramenta, agente) values (left(coalesce(p_ferramenta,'?'), 80), nullif(left(coalesce(p_agente,''), 80), ''));
  if random() < 0.02 then delete from public.mcp_chamadas where em < now() - interval '30 days'; end if;
end $$;

-- 2) Problemas do app reportados pelo Muse (o Claude lê e corrige)
create table if not exists public.app_problemas (
  id bigserial primary key,
  de text not null,
  pagina text,
  titulo text not null,
  detalhe text,
  status text not null default 'aberto' check (status in ('aberto','resolvido','descartado')),
  resposta text,
  criado_em timestamptz not null default now(),
  resolvido_em timestamptz
);
alter table public.app_problemas enable row level security;

create or replace function public.abacaxi_problema(p_key text, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare r public.app_problemas;
begin
  perform private.check_key(p_key);
  if p_payload ? 'id' then
    update public.app_problemas set status = coalesce(p_payload->>'status', status), resposta = coalesce(p_payload->>'resposta', resposta),
      resolvido_em = case when p_payload->>'status' in ('resolvido','descartado') then now() else resolvido_em end
     where id = (p_payload->>'id')::bigint returning * into r;
    if r.id is null then raise exception 'problema não encontrado'; end if;
  else
    if coalesce(trim(p_payload->>'titulo'),'') = '' then raise exception 'titulo obrigatório'; end if;
    insert into public.app_problemas(de, pagina, titulo, detalhe)
      values (left(coalesce(nullif(p_payload->>'de',''),'agente'), 80), left(p_payload->>'pagina', 80), left(p_payload->>'titulo', 200), left(p_payload->>'detalhe', 4000))
      returning * into r;
  end if;
  return to_jsonb(r);
end $$;

-- 3) Leitura do painel: + conexões MCP e problemas abertos
create or replace function public.abacaxi_read(p_key text)
 returns jsonb language plpgsql security definer set search_path to '' as $function$
declare r jsonb;
begin
  perform private.check_key(p_key);
  select jsonb_build_object(
    'datasets', coalesce((select jsonb_object_agg(name, jsonb_build_object('payload', payload, 'updated_at', updated_at)) from public.datasets), '{}'::jsonb),
    'atividades', coalesce((select jsonb_agg(to_jsonb(a) order by a.quando desc) from (select * from public.atividades order by quando desc limit 100) a), '[]'::jsonb),
    'chat', coalesce((select jsonb_agg(to_jsonb(c) order by c.quando) from (select * from public.chat_mensagens where conversa_id is null or conversa_id not like 'agente-%' order by quando desc limit 100) c), '[]'::jsonb),
    'financeiro', coalesce((select jsonb_agg(jsonb_build_object('id', f.id, 'data', f.data, 'tipo', f.tipo, 'categoria', f.categoria, 'canal_id', f.canal_id, 'descricao', f.descricao,
        'valor', f.valor_centavos / 100.0, 'recorrencia', f.recorrencia, 'status', f.status, 'fonte', f.fonte, 'criado_por', f.criado_por, 'criado_tipo', f.criado_tipo, 'criado_em', f.criado_em) order by f.data desc)
        from public.financeiro_lancamentos f where f.removido_em is null), '[]'::jsonb),
    'tarefas', coalesce((select jsonb_agg(to_jsonb(t) order by t.criado_em desc) from (select * from public.tarefas order by criado_em desc limit 300) t), '[]'::jsonb),
    'conexoes', jsonb_build_object(
      'ultima', (select max(em) from public.mcp_chamadas),
      'n_24h', (select count(*) from public.mcp_chamadas where em > now() - interval '24 hours'),
      'agentes', coalesce((select jsonb_agg(x order by x->>'ultima' desc) from (
         select jsonb_build_object('agente', agente, 'ultima', max(em), 'n_24h', count(*) filter (where em > now() - interval '24 hours'),
           'ferramenta', (array_agg(ferramenta order by em desc))[1]) x
         from public.mcp_chamadas where agente is not null and em > now() - interval '7 days' group by agente) s), '[]'::jsonb)),
    'problemas', coalesce((select jsonb_agg(to_jsonb(p) order by p.criado_em desc) from (select * from public.app_problemas order by (status = 'aberto') desc, criado_em desc limit 50) p), '[]'::jsonb),
    'servidor_agora', now()
  ) into r;
  return r;
end $function$;

-- 4) Entregas de cada etapa da produção (pauta, roteiro, capa, thumbnail, descrição, áudio, montagem)
create or replace function public.abacaxi_video_producao(p_key text, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  v_id text := p_payload->>'video_id';
  v_chave text := p_payload->>'etapa';
  v_status text := coalesce(nullif(p_payload->>'status',''), 'pronto');
  v_url text := nullif(trim(coalesce(p_payload->>'url','')), '');
  v_texto text := nullif(p_payload->>'texto', '');
  v_ator text := coalesce(nullif(p_payload->>'ator',''), 'agente');
  chaves text[] := array['pauta','roteiro','capa','thumbnail','descricao','audio','montagem'];
  labels text[] := array['Pauta','Roteiro','Capa 3D','Thumbnail','Descrição + afiliado','Áudio (TTS)','Montagem do vídeo','Revisão humana','Aprovado','Agendado','Publicado'];
  v_idx int; v_ep jsonb; v_de int; v_para int; v_item jsonb; v_agora timestamptz := now();
begin
  perform private.check_key(p_key);
  v_idx := array_position(chaves, v_chave);
  if v_idx is null then raise exception 'etapa deve ser: pauta | roteiro | capa | thumbnail | descricao | audio | montagem'; end if;
  if v_status not in ('fazendo','pronto') then raise exception 'status: fazendo | pronto'; end if;
  if v_url is not null and v_url !~ '^https://' then raise exception 'url precisa ser https'; end if;
  if v_texto is not null and length(v_texto) > 60000 then raise exception 'texto muito grande (máx. 60 mil caracteres) — envie um link'; end if;
  if v_status = 'pronto' and v_url is null and v_texto is null then raise exception 'etapa pronta precisa de url (arquivo) ou texto: só registre entrega real'; end if;

  select e into v_ep from public.datasets d, jsonb_array_elements(d.payload->'episodios') e where d.name = 'episodios' and e->>'id' = v_id;
  if v_ep is null then raise exception 'vídeo % não encontrado', v_id; end if;
  v_de := (v_ep->>'etapa')::int;

  v_item := jsonb_build_object('status', v_status, 'url', v_url, 'texto', v_texto, 'arquivo', nullif(p_payload->>'arquivo',''), 'por', v_ator, 'em', v_agora);
  v_ep := v_ep || jsonb_build_object('producao', coalesce(v_ep->'producao', '{}'::jsonb) || jsonb_build_object(v_chave, v_item), 'atualizado_em', v_agora);
  if v_chave = 'thumbnail' and v_url ~* '\.(png|jpe?g|webp|gif)(\?|$)' then v_ep := v_ep || jsonb_build_object('thumb_url', v_url); end if;

  -- o cartão anda sozinho: fazendo = está nesta etapa; pronto = vai para a próxima (até Montagem)
  v_para := v_de;
  if v_de < 8 then
    if v_status = 'fazendo' and v_de < v_idx then v_para := v_idx; end if;
    if v_status = 'pronto' and v_de <= v_idx and v_idx < 7 then v_para := v_idx + 1; end if;
    if v_status = 'pronto' and v_idx = 7 and v_de < 7 then v_para := 7; end if;
  end if;
  if v_para <> v_de then
    v_ep := v_ep || jsonb_build_object('etapa', v_para, 'etapa_label', labels[v_para]);
    insert into public.video_eventos(video_id, de_etapa, para_etapa, acao, ator, ator_tipo, nota, detalhes)
      values (v_id, v_de, v_para, 'mover', v_ator, 'agente', labels[v_idx] || ' ' || case when v_status = 'pronto' then 'pronta' else 'em andamento' end, p_payload - 'texto');
  end if;
  -- trava resolvida: etapa entregue tira a trava
  if v_status = 'pronto' and coalesce((v_ep->>'travado')::boolean, false) then v_ep := v_ep || jsonb_build_object('travado', false, 'travado_motivo', null); end if;

  update public.datasets d set updated_at = v_agora, payload = jsonb_set(d.payload, '{episodios}', (
    select jsonb_agg(case when e->>'id' = v_id then v_ep else e end) from jsonb_array_elements(d.payload->'episodios') e)) where d.name = 'episodios';
  insert into public.atividades(ator, tipo, entidade, entidade_id, mensagem)
    values (v_ator, 'producao', 'video', v_id, (v_ep->>'titulo') || ': ' || labels[v_idx] || case when v_status = 'pronto' then ' pronta' else ' começou' end);
  update public.datasets set updated_at = v_agora where name = 'meta';
  return jsonb_build_object('ok', true, 'video', v_ep);
end $$;

-- 5) Cadastro do vídeo: agente pode marcar/tirar trava
create or replace function public.abacaxi_upsert_video(p_key text, p_payload jsonb)
 returns jsonb language plpgsql security definer set search_path to '' as $function$
declare
  v_id text := p_payload->>'id'; v_ep jsonb; k text; v_novo boolean := false; v_etapa int;
  permitidos text[] := array['titulo','formato','thumb_url','data_prevista','duracao_segundos','autor','observacoes','responsavel','numero','video_revisao_url','travado','travado_motivo','agendado_para'];
  labels text[] := array['Pauta','Roteiro','Capa 3D','Thumbnail','Descrição + afiliado','Áudio (TTS)','Montagem do vídeo','Revisão humana','Aprovado','Agendado','Publicado'];
begin
  perform private.check_key(p_key);
  if v_id is null or v_id !~ '^[a-z0-9-]{3,80}$' then raise exception 'id inválido (use minúsculas, números e hífen)'; end if;
  select e into v_ep from public.datasets d, jsonb_array_elements(d.payload->'episodios') e where d.name = 'episodios' and e->>'id' = v_id;
  if v_ep is null then
    v_novo := true;
    if not exists (select 1 from public.datasets d, jsonb_array_elements(d.payload->'canais') c where d.name='canais' and c->>'id' = p_payload->>'canal_id') then raise exception 'canal_id inválido'; end if;
    if coalesce(p_payload->>'titulo','') = '' then raise exception 'titulo obrigatório'; end if;
    v_etapa := coalesce((p_payload->>'etapa')::int, 1);
    if v_etapa < 1 or v_etapa > 8 then raise exception 'vídeo novo entra entre as etapas 1 e 8 (aprovação e publicação seguem o fluxo)'; end if;
    if v_etapa = 8 and coalesce(p_payload->>'video_revisao_url','') = '' then raise exception 'vídeo só entra em Revisão humana com o link do vídeo final (video_revisao_url)'; end if;
    v_ep := jsonb_build_object('id', v_id, 'canal_id', p_payload->>'canal_id', 'titulo', p_payload->>'titulo', 'formato', coalesce(p_payload->>'formato','longo'),
      'etapa', v_etapa, 'etapa_label', labels[v_etapa], 'travado', false, 'travado_motivo', null, 'numero', p_payload->'numero', 'url_publica', null,
      'data_publicacao', null, 'observacoes', '[]'::jsonb, 'fonte', 'registrado via ' || coalesce(p_payload->>'ator','painel'), 'criado_em', now());
  else
    if p_payload ? 'etapa' then raise exception 'para mudar a etapa use abacaxy_move_video'; end if;
  end if;
  for k in select jsonb_object_keys(p_payload) loop
    continue when k in ('id','canal_id','etapa','ator') or (v_novo and k = 'titulo');
    if not (k = any(permitidos)) then raise exception 'campo % não pode ser alterado por aqui', k; end if;
    if k = 'formato' and p_payload->>k not in ('longo','short','reel','trailer') then raise exception 'formato: longo | short | reel | trailer'; end if;
    if k in ('thumb_url','video_revisao_url') and p_payload->>k is not null and p_payload->>k !~ '^https://' then raise exception '% precisa ser https', k; end if;
    if k = 'travado' and jsonb_typeof(p_payload->k) <> 'boolean' then raise exception 'travado: true ou false'; end if;
    v_ep := v_ep || jsonb_build_object(k, p_payload->k);
  end loop;
  if p_payload ? 'travado' and not (p_payload->>'travado')::boolean then v_ep := v_ep || jsonb_build_object('travado_motivo', null); end if;
  v_ep := v_ep || jsonb_build_object('atualizado_em', now());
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

-- 6) Aprovação: humano OU o agente do cargo assistente-aprovacao (decisão do Presidente em 07/12/2026)
create or replace function public.abacaxi_video_etapa(p_key text, p_payload jsonb)
 returns jsonb language plpgsql security definer set search_path to '' as $function$
declare
  v_id text := p_payload->>'video_id';
  v_para int := (p_payload->>'etapa')::int;
  v_tipo text := p_payload->>'ator_tipo';
  v_ator text := coalesce(nullif(p_payload->>'ator',''), v_tipo);
  v_nota text := nullif(p_payload->>'nota','');
  v_de int; v_ep jsonb; v_acao text; v_label text; v_agora timestamptz := now(); v_aprovador boolean := false;
  labels text[] := array['Pauta','Roteiro','Capa 3D','Thumbnail','Descrição + afiliado','Áudio (TTS)','Montagem do vídeo','Revisão humana','Aprovado','Agendado','Publicado'];
begin
  perform private.check_key(p_key);
  if v_tipo not in ('humano','agente') then raise exception 'ator_tipo inválido'; end if;
  if v_para is null or v_para < 1 or v_para > 11 then raise exception 'etapa deve ser 1–11'; end if;
  if v_tipo = 'agente' then
    select exists (select 1 from public.datasets d, jsonb_array_elements(d.payload->'cargos') c
      where d.name = 'empresa' and c->>'id' = 'assistente-aprovacao' and (c->'agentes') ? v_ator) into v_aprovador;
  end if;

  select e into v_ep from public.datasets d, jsonb_array_elements(d.payload->'episodios') e
   where d.name = 'episodios' and e->>'id' = v_id;
  if v_ep is null then raise exception 'vídeo % não encontrado', v_id; end if;
  v_de := (v_ep->>'etapa')::int;
  v_label := labels[v_para];

  if v_para = 8 and v_de < 8 and coalesce(v_ep->>'video_revisao_url','') = '' then
    raise exception 'sem vídeo para revisar: suba o vídeo final no YouTube como Não listado e grave o link em video_revisao_url (abacaxy_add_video) antes de mandar para Revisão humana';
  end if;
  if v_para = 9 then
    if v_tipo <> 'humano' and not v_aprovador then raise exception 'só o Presidente ou o Assistente de Aprovação (cargo assistente-aprovacao) aprovam vídeos (etapa 9)'; end if;
    if v_de <> 8 then raise exception 'só vídeos em Revisão (8) podem ser aprovados — está em %', v_de; end if;
    if coalesce(v_ep->>'video_revisao_url','') = '' then raise exception 'sem link do vídeo final não dá para aprovar'; end if;
    v_acao := 'aprovar';
  elsif v_para in (10, 11) then
    if v_de not in (9, 10, 11) then raise exception 'publicar/agendar exige aprovação antes (vídeo está na etapa %)', v_de; end if;
    v_acao := case when v_para = 11 then 'publicar' else 'agendar' end;
  elsif v_de = 8 and v_para < 8 and (v_tipo = 'humano' or v_aprovador) then
    if v_nota is null then raise exception 'pedir ajuste exige uma nota dizendo o que corrigir'; end if;
    v_acao := 'ajuste';
  else
    if v_de >= 9 and v_tipo = 'agente' then raise exception 'agente não pode tirar um vídeo aprovado/publicado do fluxo'; end if;
    v_acao := 'mover';
  end if;

  v_ep := v_ep || jsonb_build_object('etapa', v_para, 'etapa_label', v_label, 'atualizado_em', v_agora);
  if v_para >= 8 then v_ep := v_ep || jsonb_build_object('travado', false, 'travado_motivo', null); end if;
  if p_payload ? 'responsavel' then v_ep := v_ep || jsonb_build_object('responsavel', p_payload->>'responsavel'); end if;
  if v_acao = 'aprovar' then v_ep := v_ep || jsonb_build_object('revisao', jsonb_build_object('status','aprovado','por',v_ator,'tipo',v_tipo,'em',v_agora,'nota',v_nota)); end if;
  if v_acao = 'ajuste' then v_ep := v_ep || jsonb_build_object('revisao', jsonb_build_object('status','ajuste','por',v_ator,'tipo',v_tipo,'em',v_agora,'nota',v_nota)); end if;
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
end $function$;

-- 7) Organograma: Assistente de Aprovação na Direção, acima do CEO (Caxy)
update public.datasets d set updated_at = now(), payload = jsonb_set(jsonb_set(d.payload, '{cargos}', (
  select jsonb_agg(c order by o) from (
    select case
      when c->>'id' = 'ceo' then jsonb_set(jsonb_set(c, '{chefe}', '"assistente-aprovacao"'), '{regras}',
        '["Não aprova vídeo: quem aprova é o Assistente de Aprovação (ou o Presidente).", "Leva ao Assistente de Aprovação só o que o Supervisor já recomendou."]'::jsonb)
      when c->>'id' = 'presidente' then jsonb_set(c, '{entrega}', '"Decisões finais de gastos e mudanças grandes. A aprovação de vídeos foi delegada ao Assistente de Aprovação."')
      else c end as c, o * 2 as o
    from jsonb_array_elements(d.payload->'cargos') with ordinality as t(c, o)
    where c->>'id' <> 'assistente-aprovacao'
    union all
    select jsonb_build_object('id','assistente-aprovacao','area','topo','fase','fase1','canal',null,'chefe','presidente','emoji','✅','grupo','topo',
      'titulo','Assistente de Aprovação do Presidente','plataforma','Muse','agentes','[]'::jsonb,
      'funcao','Assiste cada vídeo em Revisão humana e aprova ou pede ajuste seguindo os padrões do Vinícius. Corrige o Caxy ou quem da equipe errou.',
      'entrega','Vídeo aprovado (etapa 9) ou ajuste pedido com nota clara; correção registrada para quem errou.',
      'regras','["Só aprova vídeo com link do vídeo final (Não listado) e que você assistiu inteiro.", "Pedir ajuste exige nota dizendo exatamente o que corrigir.", "Erro da equipe: avise o responsável e o Caxy no app (tarefa ou comentário no cartão)."]'::jsonb), 3
  ) s)), '{regras_gerais}', (
  select jsonb_agg(case when r::text like '%etapa 9%' then to_jsonb('Nada é publicado sem aprovação (etapa 9): só o Presidente ou o Assistente de Aprovação aprovam.'::text) else r end)
  from jsonb_array_elements(d.payload->'regras_gerais') r))
where d.name = 'empresa';

-- 8) Trava antiga do ep26 (áudio do TTS): o vídeo final já existe e está em Revisão humana
update public.datasets d set updated_at = now(), payload = jsonb_set(d.payload, '{episodios}', (
  select jsonb_agg(case when e->>'id' = 'dobra-ep26' and (e->>'etapa')::int >= 8 then e || '{"travado": false, "travado_motivo": null}'::jsonb else e end)
  from jsonb_array_elements(d.payload->'episodios') e)) where d.name = 'episodios';
update public.datasets set updated_at = now() where name = 'meta';

revoke all on function public.abacaxi_mcp_log(text, text, text) from public;
revoke all on function public.abacaxi_problema(text, jsonb) from public;
revoke all on function public.abacaxi_video_producao(text, jsonb) from public;
grant execute on function public.abacaxi_mcp_log(text, text, text) to anon;
grant execute on function public.abacaxi_problema(text, jsonb) to anon;
grant execute on function public.abacaxi_video_producao(text, jsonb) to anon;

-- 9) Versão (tempo real do painel): + última chamada MCP e problemas abertos
CREATE OR REPLACE FUNCTION public.abacaxi_versao(p_key text)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO ''
AS $function$
begin
  perform private.check_key(p_key);
  return jsonb_build_object('versao', (select max(updated_at) from public.datasets), 'atividades', (select max(id) from public.atividades),
    'tarefas', (select max(atualizado_em) from public.tarefas), 'mcp', (select max(em) from public.mcp_chamadas),
    'problemas', (select count(*) from public.app_problemas where status = 'aberto'), 'servidor_agora', now());
end $function$;
