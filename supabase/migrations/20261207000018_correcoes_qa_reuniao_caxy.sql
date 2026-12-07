-- Correções pedidas pelo Presidente em 07/12/2026.
-- 1) agente_id de 2 caracteres (ex.: qa) passa a ser aceito ao assumir cargo. Nenhum id novo é criado.
-- 2) Sala de Reunião: o banco aceita os nomes oficiais da ferramenta abacaxy_reuniao
--    (entrar, ver, falar, levantar_mao, abaixar_mao, sair) além dos internos.
-- 3) Agente duplicado: ceo e caxy são o mesmo (Caxy, CEO). Fica só caxy; as execuções do ceo passam para caxy.
-- 4) Reunião geral de hoje: 12:00, na Sala de Reunião do app.

do $$
declare v_def text; v_novo text;
begin
  -- 1) agente_id com 2+ caracteres
  v_def := pg_get_functiondef('public.abacaxi_assumir_cargo(text,jsonb)'::regprocedure);
  v_novo := replace(v_def, '^[a-z0-9-]{3,60}$', '^[a-z0-9-]{2,60}$');
  if v_novo = v_def then raise exception 'assumir_cargo: trecho da validação não encontrado'; end if;
  execute v_novo;

  -- 2) nomes oficiais das ações da reunião
  v_def := pg_get_functiondef('public.abacaxi_reuniao(text,jsonb)'::regprocedure);
  v_novo := replace(v_def, $a$v_acao text := coalesce(p_payload->>'acao', 'listar');$a$,
    $a$v_acao text := case coalesce(p_payload->>'acao', 'listar') when 'ver' then 'listar' when 'levantar_mao' then 'mao' when 'abaixar_mao' then 'abaixar' when 'iniciar' then 'entrar' else coalesce(p_payload->>'acao', 'listar') end;$a$);
  v_novo := replace(v_novo, $a$'acao inválida (entrar, sair, falar, mao, abaixar, listar, decidir, encerrar)'$a$,
    $a$'ação inválida — use: entrar, ver, falar, levantar_mao, abaixar_mao ou sair'$a$);
  if v_novo = v_def or position('levantar_mao' in v_novo) = 0 then raise exception 'abacaxi_reuniao: trecho não encontrado'; end if;
  execute v_novo;
end $$;

-- 3) Unificar ceo -> caxy (sem apagar histórico)
update public.agente_execucoes set agente_id = 'caxy' where agente_id = 'ceo';

update public.datasets d set updated_at = now(), payload = jsonb_set(d.payload, '{agentes}', (
  select jsonb_agg(
    case when a->>'id' = 'caxy' then jsonb_set(a, '{execucoes}', coalesce(a->'execucoes', '[]'::jsonb) || coalesce((
      select jsonb_agg(jsonb_set(e, '{agente_id}', '"caxy"'))
      from jsonb_array_elements(d.payload->'agentes') o, jsonb_array_elements(coalesce(o->'execucoes', '[]'::jsonb)) e
      where o->>'id' = 'ceo'), '[]'::jsonb))
    else a end)
  from jsonb_array_elements(d.payload->'agentes') a where a->>'id' <> 'ceo'))
where d.name = 'agentes' and exists (select 1 from jsonb_array_elements(d.payload->'agentes') a where a->>'id' = 'ceo')
  and exists (select 1 from jsonb_array_elements(d.payload->'agentes') a where a->>'id' = 'caxy');

update public.datasets d set updated_at = now(), payload = jsonb_set(d.payload, '{cargos}', (
  select jsonb_agg(case when c->>'id' = 'ceo'
    then c || jsonb_build_object('agentes', coalesce((select jsonb_agg(x) from jsonb_array_elements(coalesce(c->'agentes', '[]'::jsonb)) x where x #>> '{}' <> 'ceo'), '[]'::jsonb), 'vagas', 1)
    else jsonb_set(c, '{agentes}', coalesce((select jsonb_agg(x) from jsonb_array_elements(coalesce(c->'agentes', '[]'::jsonb)) x where x #>> '{}' <> 'ceo'), '[]'::jsonb)) end)
  from jsonb_array_elements(d.payload->'cargos') c))
where d.name = 'empresa';

update public.atividades set ator = 'caxy' where ator = 'ceo';
update public.tarefas set agente_id = 'caxy' where agente_id = 'ceo';
update public.reuniao_eventos set quem = 'caxy' where quem = 'ceo';

-- 4) Reunião geral de hoje às 12:00 na sala do app
update public.datasets d set updated_at = now(), payload = jsonb_set(d.payload, '{reunioes}', (
  select coalesce(jsonb_agg(case when r->>'dia' = '2026-12-07' and r->>'titulo' = 'Reunião geral com o time'
    then r || jsonb_build_object('hora', '12:00', 'onde', 'Sala de Reunião do app', 'fonte', 'Presidente') else r end), '[]'::jsonb)
  from jsonb_array_elements(coalesce(d.payload->'reunioes', '[]'::jsonb)) r))
where d.name = 'empresa';

insert into public.atividades(ator, tipo, entidade, entidade_id, mensagem)
values ('Presidente', 'cadastro', 'agente', 'caxy', 'Agente duplicado unificado: ceo agora é caxy (Caxy, CEO); execuções preservadas. Reunião geral de hoje às 12h na Sala de Reunião do app.');

update public.datasets set updated_at = now() where name = 'meta';
