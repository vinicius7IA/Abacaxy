-- Sala de Reunião estilo Meet: presença REAL. Só aparece quem entrou de verdade.
-- Presidente entra pelo app (e manda "ping" enquanto a aba está aberta); agentes entram pelo MCP
-- (abacaxy_reuniao) — o agente precisa existir no painel. Fala, mão levantada e saída ficam registradas.
create table if not exists public.reuniao_eventos (
  id bigserial primary key,
  reuniao text not null,
  quando timestamptz not null default now(),
  quem text not null,
  quem_tipo text not null check (quem_tipo in ('humano', 'agente')),
  tipo text not null check (tipo in ('entrar', 'sair', 'ping', 'falar', 'mao', 'abaixar', 'encerrar')),
  texto text,
  detalhes jsonb
);
create index if not exists reuniao_eventos_reuniao_id on public.reuniao_eventos (reuniao, id);
alter table public.reuniao_eventos enable row level security;

create or replace function private.reuniao_estado(p_reu text, p_desde bigint)
returns jsonb language sql stable set search_path = '' as $$
  with fim as (select coalesce(max(id), 0) id from public.reuniao_eventos where reuniao = p_reu and tipo = 'encerrar'),
  ev as (select e.* from public.reuniao_eventos e, fim where e.reuniao = p_reu and e.id > fim.id),
  pessoas as (
    select quem, max(quem_tipo) quem_tipo,
      max(id) filter (where tipo = 'entrar') entrou_id, max(quando) filter (where tipo = 'entrar') entrou,
      max(id) filter (where tipo = 'sair') saiu_id, max(quando) ultimo,
      max(id) filter (where tipo = 'mao') mao_id, max(id) filter (where tipo = 'abaixar') abaixou_id,
      max(quando) filter (where tipo = 'mao') mao_quando,
      (array_agg(detalhes order by id desc) filter (where tipo = 'entrar'))[1] det
    from ev group by quem)
  select jsonb_build_object(
    'reuniao', p_reu,
    'aberta', exists (select 1 from ev where tipo = 'entrar'),
    'agora', now(),
    'presentes', coalesce((select jsonb_agg(jsonb_build_object('quem', quem, 'tipo', quem_tipo, 'entrou', entrou, 'ultimo', ultimo, 'via', det->>'via',
        'mao', mao_id is not null and mao_id > coalesce(abaixou_id, 0) and mao_id > entrou_id, 'mao_quando', mao_quando) order by entrou)
      from pessoas where entrou_id is not null and entrou_id > coalesce(saiu_id, 0)
        and (quem_tipo = 'agente' or ultimo > now() - interval '90 seconds')
        and ultimo > now() - interval '6 hours'), '[]'::jsonb),
    'falas', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'quando', quando, 'quem', quem, 'tipo', quem_tipo, 'texto', texto) order by id)
      from (select * from public.reuniao_eventos where reuniao = p_reu and tipo = 'falar' and id > coalesce(p_desde, 0) order by id desc limit 200) f), '[]'::jsonb),
    'ultimo_id', (select coalesce(max(id), 0) from public.reuniao_eventos where reuniao = p_reu));
$$;

create or replace function public.abacaxi_reuniao(p_key text, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_acao text := coalesce(p_payload->>'acao', 'listar');
  v_reu text := p_payload->>'reuniao';
  v_ator text := coalesce(nullif(p_payload->>'ator', ''), 'Presidente');
  v_txt text := nullif(btrim(coalesce(p_payload->>'texto', '')), '');
  v_quem text := coalesce(nullif(p_payload->>'quem', ''), 'presidente');
  v_qt text := case when coalesce(nullif(p_payload->>'quem', ''), 'presidente') = 'presidente' then 'humano' else 'agente' end;
  v_tarefa jsonb; v_id bigint;
begin
  perform private.check_key(p_key);
  if v_reu is null or v_reu !~ '^reuniao-[0-9]{4}-[0-9]{2}-[0-9]{2}(-[a-z0-9]{1,12})?$' then raise exception 'reuniao inválida (use reuniao-AAAA-MM-DD)'; end if;
  if v_qt = 'agente' and private.agente(v_quem) is null then raise exception 'agente % não existe no painel (assuma um cargo com abacaxy_take_role)', v_quem; end if;

  if v_acao = 'listar' then
    return private.reuniao_estado(v_reu, nullif(p_payload->>'desde', '')::bigint) || jsonb_build_object('reuniao', v_reu,
      'decisoes', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'quando', a.quando, 'ator', a.ator, 'mensagem', a.mensagem, 'detalhes', a.detalhes) order by a.quando)
        from public.atividades a where a.entidade = 'reuniao' and a.entidade_id = v_reu and a.tipo = 'decisao'), '[]'::jsonb));
  elsif v_acao in ('entrar', 'sair', 'ping', 'mao', 'abaixar') then
    if v_acao = 'ping' and not exists (select 1 from public.reuniao_eventos where reuniao = v_reu and quem = v_quem and id > coalesce((select max(id) from public.reuniao_eventos where reuniao = v_reu and tipo = 'encerrar'), 0)) then
      return jsonb_build_object('ok', false, 'motivo', 'não está na reunião');
    end if;
    insert into public.reuniao_eventos(reuniao, quem, quem_tipo, tipo, detalhes)
      values (v_reu, v_quem, v_qt, v_acao, jsonb_strip_nulls(jsonb_build_object('via', p_payload->>'via', 'por', case when v_acao = 'abaixar' then v_ator end))) returning id into v_id;
    if v_acao = 'entrar' and v_quem = 'presidente' and not exists (select 1 from public.atividades where entidade = 'reuniao' and entidade_id = v_reu and tipo = 'reuniao' and quando > now() - interval '3 hours') then
      insert into public.atividades(ator, tipo, entidade, entidade_id, mensagem) values (v_ator, 'reuniao', 'reuniao', v_reu, v_ator || ' abriu a reunião na Sala de Reunião');
    end if;
  elsif v_acao = 'falar' then
    if v_txt is null or length(v_txt) > 4000 then raise exception 'texto obrigatório (até 4000 caracteres)'; end if;
    insert into public.reuniao_eventos(reuniao, quem, quem_tipo, tipo, texto) values (v_reu, v_quem, v_qt, 'falar', v_txt) returning id into v_id;
  elsif v_acao = 'encerrar' then
    insert into public.reuniao_eventos(reuniao, quem, quem_tipo, tipo) values (v_reu, 'presidente', 'humano', 'encerrar') returning id into v_id;
    insert into public.atividades(ator, tipo, entidade, entidade_id, mensagem) values (v_ator, 'reuniao', 'reuniao', v_reu, 'Reunião encerrada por ' || v_ator);
  elsif v_acao = 'decidir' then
    if v_txt is null or length(v_txt) > 2000 then raise exception 'texto da decisão obrigatório (até 2000 caracteres)'; end if;
    if nullif(p_payload->>'cargo_id', '') is not null then
      v_tarefa := public.abacaxi_tarefa_criar(p_key, jsonb_build_object('cargo_id', p_payload->>'cargo_id', 'agente_id', nullif(p_payload->>'agente_id', ''),
        'titulo', left('Decisão da reunião: ' || v_txt, 200), 'descricao', 'Decidido pelo Presidente na Sala de Reunião (' || v_reu || ').' || coalesce(' Prazo: ' || nullif(p_payload->>'prazo', ''), ''), 'ator', v_ator));
    end if;
    insert into public.atividades(ator, tipo, entidade, entidade_id, mensagem, detalhes)
      values (v_ator, 'decisao', 'reuniao', v_reu, 'Decisão: ' || v_txt,
        jsonb_build_object('texto', v_txt, 'cargo_id', p_payload->>'cargo_id', 'agente_id', p_payload->>'agente_id', 'prazo', p_payload->>'prazo', 'tarefa', v_tarefa, 'ator_tipo', coalesce(p_payload->>'ator_tipo', 'humano')))
      returning id into v_id;
  else
    raise exception 'acao inválida (entrar, sair, falar, mao, abaixar, listar, decidir, encerrar)';
  end if;
  return jsonb_build_object('ok', true, 'id', v_id, 'tarefa', v_tarefa);
end $$;
revoke all on function public.abacaxi_reuniao(text, jsonb) from public;
grant execute on function public.abacaxi_reuniao(text, jsonb) to anon, authenticated;
