-- Canais com logo/banner, vídeos com thumb e formato (Shorts), mídia no Supabase Storage e versão p/ tempo real.
-- Mesmo modelo: RLS sem policies nas tabelas; acesso só por funções SECURITY DEFINER com a chave de API.

-- Storage: bucket público para leitura; escrita só com o header x-abacaxy-key (validado contra private.api_keys).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('abacaxy-midia', 'abacaxy-midia', true, 10485760, array['image/png','image/jpeg','image/webp','image/gif'])
on conflict (id) do nothing;
create or replace function private.key_ok(p_key text) returns boolean
language sql security definer set search_path = '' stable as $$
  select p_key is not null and exists (select 1 from private.api_keys where key_sha256 = encode(extensions.digest(p_key,'sha256'),'hex') and revoked_at is null)
$$;
grant usage on schema private to anon, authenticated;
revoke all on function private.key_ok(text) from public;
grant execute on function private.key_ok(text) to anon, authenticated;
drop policy if exists "abacaxy midia escrita com chave" on storage.objects;
create policy "abacaxy midia escrita com chave" on storage.objects for insert to anon
  with check (bucket_id = 'abacaxy-midia' and private.key_ok((current_setting('request.headers', true)::json)->>'x-abacaxy-key'));
drop policy if exists "abacaxy midia update com chave" on storage.objects;
create policy "abacaxy midia update com chave" on storage.objects for update to anon
  using (bucket_id = 'abacaxy-midia' and private.key_ok((current_setting('request.headers', true)::json)->>'x-abacaxy-key'));

-- Atualiza campos permitidos de um canal. Objetos (identidade, ep1, trailer) são mesclados, não substituídos.
create or replace function public.abacaxi_update_canal(p_key text, p_payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id text := p_payload->>'id'; v_c jsonb; k text;
  permitidos text[] := array['nome','nome_status','url','handle','instagram','logo_url','banner_url','status','status_label','descricao_curta','identidade','ep1','trailer','bloqueadores','proximo_passo'];
begin
  perform private.check_key(p_key);
  select c into v_c from public.datasets d, jsonb_array_elements(d.payload->'canais') c where d.name = 'canais' and c->>'id' = v_id;
  if v_c is null then raise exception 'canal % não encontrado', v_id; end if;
  for k in select jsonb_object_keys(p_payload) loop
    continue when k = 'id' or k = 'ator';
    if not (k = any(permitidos)) then raise exception 'campo % não pode ser alterado por aqui', k; end if;
    if k in ('logo_url','banner_url','url') and p_payload->>k is not null and p_payload->>k !~ '^https://' then raise exception '% precisa ser uma URL https', k; end if;
    if jsonb_typeof(v_c->k) = 'object' and jsonb_typeof(p_payload->k) = 'object' then v_c := jsonb_set(v_c, array[k], (v_c->k) || (p_payload->k));
    else v_c := v_c || jsonb_build_object(k, p_payload->k); end if;
  end loop;
  v_c := v_c || jsonb_build_object('atualizado_em', now());
  update public.datasets d set updated_at = now(), payload = jsonb_set(d.payload, '{canais}', (
    select jsonb_agg(case when c->>'id' = v_id then v_c else c end) from jsonb_array_elements(d.payload->'canais') c)) where d.name = 'canais';
  insert into public.atividades(ator, tipo, entidade, entidade_id, mensagem, detalhes)
    values (coalesce(p_payload->>'ator','painel'), 'cadastro', 'canal', v_id, 'Canal ' || (v_c->>'nome') || ' atualizado: ' || (select string_agg(x, ', ') from jsonb_object_keys(p_payload - 'id' - 'ator') x), p_payload - 'ator');
  update public.datasets set updated_at = now() where name = 'meta';
  return v_c;
end $$;

-- Cria um vídeo na fila (etapas 1–8) ou atualiza campos de cadastro. A etapa de um vídeo existente só muda por abacaxi_video_etapa.
create or replace function public.abacaxi_upsert_video(p_key text, p_payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_id text := p_payload->>'id'; v_ep jsonb; k text; v_novo boolean := false; v_etapa int;
  permitidos text[] := array['titulo','formato','thumb_url','data_prevista','duracao_segundos','autor','observacoes','responsavel','numero'];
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
    if k = 'thumb_url' and p_payload->>k is not null and p_payload->>k !~ '^https://' then raise exception 'thumb_url precisa ser https'; end if;
    v_ep := v_ep || jsonb_build_object(k, p_payload->k);
  end loop;
  v_ep := v_ep || jsonb_build_object('atualizado_em', now());
  if v_novo then
    update public.datasets d set updated_at = now(), payload = jsonb_set(d.payload, '{episodios}', coalesce(d.payload->'episodios','[]'::jsonb) || v_ep) where d.name = 'episodios';
  else
    update public.datasets d set updated_at = now(), payload = jsonb_set(d.payload, '{episodios}', (
      select jsonb_agg(case when e->>'id' = v_id then v_ep else e end) from jsonb_array_elements(d.payload->'episodios') e)) where d.name = 'episodios';
  end if;
  insert into public.atividades(ator, tipo, entidade, entidade_id, mensagem)
    values (coalesce(p_payload->>'ator','painel'), 'producao', 'video', v_id, (v_ep->>'titulo') || case when v_novo then ': entrou na fila (' || (v_ep->>'etapa_label') || ')' else ': cadastro atualizado' end);
  update public.datasets set updated_at = now() where name = 'meta';
  return v_ep;
end $$;

-- Versão dos dados (para o painel atualizar sozinho sem baixar tudo).
create or replace function public.abacaxi_versao(p_key text) returns jsonb
language plpgsql security definer set search_path = '' stable as $$
begin
  perform private.check_key(p_key);
  return jsonb_build_object('versao', (select max(updated_at) from public.datasets), 'atividades', (select max(id) from public.atividades));
end $$;

revoke all on function public.abacaxi_update_canal(text,jsonb), public.abacaxi_upsert_video(text,jsonb), public.abacaxi_versao(text) from public;
grant execute on function public.abacaxi_update_canal(text,jsonb), public.abacaxi_upsert_video(text,jsonb), public.abacaxi_versao(text) to anon;
