-- Vídeo que JÁ está público no YouTube (publicado fora do app): a sincronização registra o fato e tira da fila de aprovação.
-- (função aplicada em produção em 07/12/2026; os 3 vídeos — dobra-ep26, infantil-cristao-ep02, explicando-financas-ep01 — foram marcados nesse dia)
create or replace function public.abacaxi_video_ja_publico(p_key text, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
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
  if v_de = 11 then return jsonb_build_object('ok', true, 'ja_estava', true); end if;
  if v_de < 8 then raise exception 'vídeo está na etapa % (só marca como publicado a partir da Revisão)', v_de; end if;
  v_ep := v_ep || jsonb_build_object('etapa', 11, 'etapa_label', 'Publicado', 'url_publica', v_url, 'travado', false, 'travado_motivo', null, 'atualizado_em', v_agora,
    'data_publicacao', coalesce(p_payload->>'data_publicacao', to_char(v_agora at time zone 'America/Bahia','YYYY-MM-DD')),
    'revisao', coalesce(v_ep->'revisao', jsonb_build_object('status','publicado_fora_do_app','por',v_ator,'em',v_agora,'nota',v_nota)));
  update public.datasets d set updated_at = v_agora, payload = jsonb_set(d.payload, '{episodios}', (
    select jsonb_agg(case when e->>'id' = v_id then v_ep else e end) from jsonb_array_elements(d.payload->'episodios') e)) where d.name = 'episodios';
  insert into public.video_eventos(video_id, de_etapa, para_etapa, acao, ator, ator_tipo, nota, detalhes)
    values (v_id, v_de, 11, 'publicar', v_ator, v_tipo, v_nota, p_payload);
  insert into public.atividades(ator, tipo, entidade, entidade_id, mensagem)
    values (v_ator, 'producao', 'video', v_id, (v_ep->>'titulo') || ': já está no ar no YouTube — saiu da fila de aprovação');
  update public.datasets set updated_at = v_agora where name = 'meta';
  return jsonb_build_object('ok', true, 'video', v_ep);
end $$;
revoke all on function public.abacaxi_video_ja_publico(text, jsonb) from public;
grant execute on function public.abacaxi_video_ja_publico(text, jsonb) to anon;
