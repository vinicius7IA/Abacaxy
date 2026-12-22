-- Arquivar cartão (problema id1, aberto desde 11/12): cartão duplicado/substituído
-- (ex.: dobra-compilacao-7-livros-dinheiro v1 em Aprovados ao lado da v2) não tinha
-- como sair do quadro sem apagar dado — contava como trabalho para sempre.
-- abacaxi_video_arquivar(p_key, p_payload {video_id, arquivado, motivo, ator}):
--   marca arquivado/arquivado_em/arquivado_por/arquivado_motivo no cartão (nada é
--   apagado, etapa/fase/revisão intactas), audita em video_eventos + atividades e
--   toca o meta (painel ao vivo). arquivado=false desarquiva e devolve à coluna.
--   Motivo obrigatório (>=10). Idempotente: arquivar o já arquivado devolve o estado
--   sem duplicar evento. As leituras (overview/fila/lista/quadro) filtram no código.
-- Reversível: drop function public.abacaxi_video_arquivar(text,jsonb);
create or replace function public.abacaxi_video_arquivar(p_key text, p_payload jsonb)
 returns jsonb language plpgsql security definer set search_path to '' as $function$
declare
  v_id text := nullif(btrim(coalesce(p_payload->>'video_id','')),'');
  v_arq boolean := coalesce((p_payload->>'arquivado')::boolean, true);
  v_motivo text := nullif(btrim(coalesce(p_payload->>'motivo','')),'');
  v_ator text := coalesce(nullif(btrim(coalesce(p_payload->>'ator','')),''), 'agente');
  v_ep jsonb; v_agora timestamptz := now();
begin
  perform private.check_key(p_key);
  if v_id is null then raise exception 'video_id obrigatório'; end if;
  if v_motivo is null or length(v_motivo) < 10 then
    raise exception 'motivo obrigatório (mín. 10 caracteres): por que arquivar/desarquivar';
  end if;
  select e into v_ep from public.datasets d, jsonb_array_elements(d.payload->'episodios') e
   where d.name = 'episodios' and e->>'id' = v_id;
  if v_ep is null then raise exception 'vídeo não encontrado: %', v_id; end if;
  if coalesce((v_ep->>'arquivado')::boolean, false) = v_arq then
    return jsonb_build_object('ok', true, 'ja_estava', true, 'video_id', v_id, 'arquivado', v_arq,
      'arquivado_motivo', v_ep->>'arquivado_motivo', 'fase', v_ep->>'fase');
  end if;
  v_ep := private.normalizar_episodio(v_ep || jsonb_build_object(
    'arquivado', v_arq,
    'arquivado_em', case when v_arq then to_jsonb(v_agora) else 'null'::jsonb end,
    'arquivado_por', case when v_arq then to_jsonb(v_ator) else 'null'::jsonb end,
    'arquivado_motivo', case when v_arq then to_jsonb(v_motivo) else 'null'::jsonb end,
    'atualizado_em', v_agora));
  update public.datasets d set updated_at = v_agora, payload = jsonb_set(d.payload, '{episodios}', (
    select jsonb_agg(case when e->>'id' = v_id then v_ep else e end order by o)
      from jsonb_array_elements(d.payload->'episodios') with ordinality t(e, o)))
   where d.name = 'episodios';
  insert into public.video_eventos(video_id, de_etapa, para_etapa, acao, ator, ator_tipo, nota, detalhes)
    values (v_id, (v_ep->>'etapa')::int, (v_ep->>'etapa')::int,
      case when v_arq then 'arquivar' else 'desarquivar' end, v_ator, 'agente', v_motivo, p_payload);
  insert into public.atividades(ator, tipo, entidade, entidade_id, mensagem)
    values (v_ator, 'producao', 'video', v_id,
      (v_ep->>'titulo') || case when v_arq then ': cartão arquivado — ' else ': cartão desarquivado — ' end || v_motivo);
  update public.datasets set updated_at = v_agora where name = 'meta';
  return jsonb_build_object('ok', true, 'ja_estava', false, 'video_id', v_id, 'arquivado', v_arq,
    'arquivado_motivo', v_ep->>'arquivado_motivo', 'fase', v_ep->>'fase', 'titulo', v_ep->>'titulo');
end $function$;
revoke all on function public.abacaxi_video_arquivar(text,jsonb) from public;
grant execute on function public.abacaxi_video_arquivar(text,jsonb) to anon;
