-- Sala de Reunião: decisões do Presidente ficam registradas (atividade tipo 'decisao', entidade 'reuniao').
-- {acao:'iniciar', reuniao, ator}                      -> registra que a reunião começou
-- {acao:'decidir', reuniao, texto, ator, ator_tipo, cargo_id?, agente_id?, prazo?} -> decisão (+ tarefa para o responsável)
-- {acao:'encerrar', reuniao, ator}                     -> registra o fim
-- {acao:'listar', reuniao}                             -> eventos e decisões daquela reunião
create or replace function public.abacaxi_reuniao(p_key text, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_acao text := coalesce(p_payload->>'acao', 'listar');
  v_reu text := p_payload->>'reuniao';
  v_ator text := coalesce(nullif(p_payload->>'ator', ''), 'Presidente');
  v_txt text := nullif(btrim(coalesce(p_payload->>'texto', '')), '');
  v_tarefa jsonb; v_id bigint;
begin
  perform private.check_key(p_key);
  if v_reu is null or v_reu !~ '^reuniao-[0-9]{4}-[0-9]{2}-[0-9]{2}(-[a-z0-9]{1,12})?$' then raise exception 'reuniao inválida (use reuniao-AAAA-MM-DD)'; end if;
  if v_acao = 'listar' then
    return jsonb_build_object('reuniao', v_reu, 'eventos', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'quando', a.quando, 'ator', a.ator, 'tipo', a.tipo, 'mensagem', a.mensagem, 'detalhes', a.detalhes) order by a.quando)
      from public.atividades a where a.entidade = 'reuniao' and a.entidade_id = v_reu), '[]'::jsonb));
  elsif v_acao = 'iniciar' then
    insert into public.atividades(ator, tipo, entidade, entidade_id, mensagem, detalhes)
      values (v_ator, 'reuniao', 'reuniao', v_reu, v_ator || ' abriu a reunião na Sala de Reunião', jsonb_build_object('presentes', coalesce(p_payload->'presentes', '[]'::jsonb))) returning id into v_id;
  elsif v_acao = 'encerrar' then
    insert into public.atividades(ator, tipo, entidade, entidade_id, mensagem)
      values (v_ator, 'reuniao', 'reuniao', v_reu, 'Reunião encerrada por ' || v_ator) returning id into v_id;
  elsif v_acao = 'decidir' then
    if v_txt is null or length(v_txt) > 2000 then raise exception 'texto da decisão obrigatório (até 2000 caracteres)'; end if;
    if nullif(p_payload->>'cargo_id', '') is not null or nullif(p_payload->>'agente_id', '') is not null then
      v_tarefa := public.abacaxi_tarefa_criar(p_key, jsonb_build_object('cargo_id', p_payload->>'cargo_id', 'agente_id', nullif(p_payload->>'agente_id', ''),
        'titulo', left('Decisão da reunião: ' || v_txt, 200), 'descricao', 'Decidido pelo Presidente na Sala de Reunião (' || v_reu || ').' || coalesce(' Prazo: ' || nullif(p_payload->>'prazo', ''), ''), 'ator', v_ator));
    end if;
    insert into public.atividades(ator, tipo, entidade, entidade_id, mensagem, detalhes)
      values (v_ator, 'decisao', 'reuniao', v_reu, 'Decisão: ' || v_txt,
        jsonb_build_object('texto', v_txt, 'cargo_id', p_payload->>'cargo_id', 'agente_id', p_payload->>'agente_id', 'prazo', p_payload->>'prazo', 'tarefa', v_tarefa, 'ator_tipo', coalesce(p_payload->>'ator_tipo', 'humano')))
      returning id into v_id;
  else
    raise exception 'acao inválida';
  end if;
  update public.datasets set updated_at = now() where name = 'meta';
  return jsonb_build_object('ok', true, 'id', v_id, 'tarefa', v_tarefa);
end $$;
revoke all on function public.abacaxi_reuniao(text, jsonb) from public;
grant execute on function public.abacaxi_reuniao(text, jsonb) to anon, authenticated;

-- Reunião marcada pelo Presidente (07/12/2026, 10h) — aparece na Sala de Reunião.
update public.datasets set updated_at = now(), payload = payload || jsonb_build_object('reunioes', jsonb_build_array(jsonb_build_object('dia', '2026-12-07', 'hora', '10:00', 'titulo', 'Reunião geral com o time', 'onde', 'Sala de Reunião do app', 'fonte', 'Presidente'))) where name = 'empresa';
