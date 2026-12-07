-- Escritório como ferramenta de comando do Presidente:
--  · tarefas: o Presidente dá uma tarefa a um cargo/agente; o agente lê pelo MCP (abacaxy_inbox) e atualiza (abacaxy_update_task)
--  · conversa com cada agente: reaproveita chat_conversas/chat_mensagens (conversa 'agente-<id>'); o agente responde pelo MCP
--  · mover agente de sala/cargo e dar nome à pessoa (nome_pessoa)
create table if not exists public.tarefas (
  id bigserial primary key,
  cargo_id text not null,
  agente_id text,
  titulo text not null check (length(titulo) between 2 and 200),
  descricao text,
  status text not null default 'aberta' check (status in ('aberta', 'em_execucao', 'concluida', 'bloqueada', 'cancelada')),
  resumo text,
  criado_por text not null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  atualizado_por text
);
alter table public.tarefas enable row level security;
create index if not exists tarefas_cargo_idx on public.tarefas (cargo_id, status);
create index if not exists tarefas_agente_idx on public.tarefas (agente_id, status);

create or replace function private.cargo_existe(p_cargo text) returns jsonb language sql stable set search_path = '' as $$
  select c from public.datasets d, jsonb_array_elements(d.payload->'cargos') c where d.name = 'empresa' and c->>'id' = p_cargo;
$$;
create or replace function private.agente(p_ag text) returns jsonb language sql stable set search_path = '' as $$
  select a from public.datasets d, jsonb_array_elements(d.payload->'agentes') a where d.name = 'agentes' and a->>'id' = p_ag;
$$;

-- Presidente cria tarefa para um cargo (e, se quiser, para um agente específico desse cargo)
create or replace function public.abacaxi_tarefa_criar(p_key text, p_payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_c jsonb; v_ag jsonb; v_id bigint; v_quem text;
begin
  perform private.check_key(p_key);
  v_c := private.cargo_existe(p_payload->>'cargo_id');
  if v_c is null then raise exception 'cargo não existe'; end if;
  if v_c->>'plataforma' = 'humano' then raise exception 'esse cargo é do Presidente'; end if;
  if coalesce(trim(p_payload->>'titulo'), '') = '' then raise exception 'título obrigatório'; end if;
  if nullif(p_payload->>'agente_id', '') is not null then
    v_ag := private.agente(p_payload->>'agente_id');
    if v_ag is null then raise exception 'agente não existe'; end if;
  end if;
  insert into public.tarefas(cargo_id, agente_id, titulo, descricao, criado_por)
    values (v_c->>'id', nullif(p_payload->>'agente_id', ''), left(trim(p_payload->>'titulo'), 200), nullif(left(trim(coalesce(p_payload->>'descricao', '')), 4000), ''), coalesce(p_payload->>'ator', 'Presidente'))
    returning id into v_id;
  v_quem := coalesce(v_ag->>'nome_pessoa', v_ag->>'nome', v_c->>'titulo');
  insert into public.atividades(ator, tipo, entidade, entidade_id, mensagem)
    values (coalesce(p_payload->>'ator', 'Presidente'), 'tarefa', 'agente', coalesce(p_payload->>'agente_id', v_c->>'id'), 'Nova tarefa para ' || v_quem || ': ' || left(trim(p_payload->>'titulo'), 140));
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- Atualiza tarefa. Agente (via MCP): em_execucao, concluida, bloqueada (+ resumo). Presidente (painel): cancelada ou reabrir (aberta).
create or replace function public.abacaxi_tarefa_atualizar(p_key text, p_payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_t public.tarefas; v_st text := p_payload->>'status'; v_tipo text := coalesce(p_payload->>'ator_tipo', 'agente');
begin
  perform private.check_key(p_key);
  select * into v_t from public.tarefas where id = (p_payload->>'id')::bigint;
  if v_t.id is null then raise exception 'tarefa não existe'; end if;
  if v_tipo = 'agente' and v_st not in ('em_execucao', 'concluida', 'bloqueada') then raise exception 'agente só pode marcar em_execucao, concluida ou bloqueada'; end if;
  if v_tipo = 'humano' and v_st not in ('cancelada', 'aberta') then raise exception 'pelo painel: cancelada ou aberta'; end if;
  update public.tarefas set status = v_st, resumo = coalesce(nullif(left(p_payload->>'resumo', 4000), ''), resumo), atualizado_em = now(),
    atualizado_por = coalesce(p_payload->>'ator', v_tipo),
    agente_id = case when v_tipo = 'agente' then coalesce(agente_id, nullif(p_payload->>'ator', '')) else agente_id end
    where id = v_t.id;
  insert into public.atividades(ator, tipo, entidade, entidade_id, mensagem)
    values (coalesce(p_payload->>'ator', v_tipo), 'tarefa', 'agente', coalesce(v_t.agente_id, v_t.cargo_id),
      'Tarefa "' || left(v_t.titulo, 100) || '": ' || replace(v_st, '_', ' ') || coalesce(' — ' || left(nullif(p_payload->>'resumo', ''), 160), ''));
  return jsonb_build_object('ok', true, 'id', v_t.id, 'status', v_st);
end $$;

-- Mensagem na conversa com um agente. de = 'presidente' (painel) ou 'agente' (MCP)
create or replace function public.abacaxi_agente_msg(p_key text, p_payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_ag jsonb; v_conv text; v_de text := coalesce(p_payload->>'de', 'agente'); v_txt text := trim(coalesce(p_payload->>'texto', ''));
begin
  perform private.check_key(p_key);
  v_ag := private.agente(p_payload->>'agente_id');
  if v_ag is null then raise exception 'agente não existe'; end if;
  if v_txt = '' or length(v_txt) > 8000 then raise exception 'mensagem vazia ou longa demais'; end if;
  v_conv := 'agente-' || (v_ag->>'id');
  insert into public.chat_conversas(id, titulo) values (v_conv, 'Conversa com ' || coalesce(v_ag->>'nome_pessoa', v_ag->>'nome'))
    on conflict (id) do update set atualizada_em = now();
  insert into public.chat_mensagens(conversa_id, papel, texto) values (v_conv, case when v_de = 'presidente' then 'usuario' else 'agente' end, v_txt);
  insert into public.atividades(ator, tipo, entidade, entidade_id, mensagem)
    values (case when v_de = 'presidente' then coalesce(p_payload->>'ator', 'Presidente') else v_ag->>'id' end, 'mensagem', 'agente', v_ag->>'id',
      case when v_de = 'presidente' then 'Mensagem para ' || coalesce(v_ag->>'nome_pessoa', v_ag->>'nome') || ': ' else 'Respondeu ao Presidente: ' end || left(v_txt, 120));
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.abacaxi_agente_conversa(p_key text, p_agente text) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_key(p_key);
  return coalesce((select jsonb_agg(jsonb_build_object('de', case m.papel when 'usuario' then 'presidente' else 'agente' end, 'texto', m.texto, 'quando', m.quando) order by m.quando, m.id)
    from public.chat_mensagens m where m.conversa_id = 'agente-' || p_agente), '[]'::jsonb);
end $$;

-- Caixa de entrada do agente (MCP): tarefas abertas do seu cargo/agente + mensagens do Presidente ainda sem resposta
create or replace function public.abacaxi_inbox(p_key text, p_agente text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_ag jsonb; v_cargo text; v_ult timestamptz;
begin
  perform private.check_key(p_key);
  v_ag := private.agente(p_agente);
  if v_ag is null then raise exception 'agente % não existe — chame abacaxy_take_role primeiro', p_agente; end if;
  v_cargo := v_ag->>'cargo_id';
  select max(quando) into v_ult from public.chat_mensagens where conversa_id = 'agente-' || p_agente and papel = 'agente';
  return jsonb_build_object(
    'agente_id', p_agente, 'cargo_id', v_cargo, 'nome', coalesce(v_ag->>'nome_pessoa', v_ag->>'nome'),
    'tarefas', coalesce((select jsonb_agg(to_jsonb(t) order by t.criado_em) from public.tarefas t
      where t.status in ('aberta', 'em_execucao', 'bloqueada') and (t.agente_id = p_agente or (t.agente_id is null and t.cargo_id = v_cargo))), '[]'::jsonb),
    'mensagens_do_presidente', coalesce((select jsonb_agg(jsonb_build_object('texto', m.texto, 'quando', m.quando) order by m.quando) from public.chat_mensagens m
      where m.conversa_id = 'agente-' || p_agente and m.papel = 'usuario' and (v_ult is null or m.quando > v_ult)), '[]'::jsonb));
end $$;

-- Presidente move um agente para outro cargo/sala e/ou dá nome à pessoa
create or replace function public.abacaxi_agente_editar(p_key text, p_payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_ag jsonb; v_id text := p_payload->>'agente_id'; v_c jsonb; v_nome text := nullif(trim(coalesce(p_payload->>'nome_pessoa', '')), ''); v_ator text := coalesce(p_payload->>'ator', 'Presidente');
begin
  perform private.check_key(p_key);
  v_ag := private.agente(v_id);
  if v_ag is null then raise exception 'agente não existe'; end if;
  if v_nome is not null then
    if length(v_nome) > 40 then raise exception 'nome com até 40 letras'; end if;
    update public.datasets d set updated_at = now(), payload = jsonb_set(d.payload, '{agentes}', (
      select jsonb_agg(case when a->>'id' = v_id then a || jsonb_build_object('nome_pessoa', v_nome) else a end) from jsonb_array_elements(d.payload->'agentes') a)) where d.name = 'agentes';
    insert into public.atividades(ator, tipo, entidade, entidade_id, mensagem) values (v_ator, 'cadastro', 'agente', v_id, coalesce(v_ag->>'nome_pessoa', v_ag->>'nome') || ' agora se chama ' || v_nome);
  end if;
  if nullif(p_payload->>'cargo_id', '') is not null and p_payload->>'cargo_id' is distinct from v_ag->>'cargo_id' then
    v_c := private.cargo_existe(p_payload->>'cargo_id');
    if v_c is null then raise exception 'cargo não existe'; end if;
    if v_c->>'plataforma' = 'humano' then raise exception 'esse cargo é do Presidente'; end if;
    update public.datasets d set updated_at = now(), payload = jsonb_set(d.payload, '{cargos}', (
      select jsonb_agg(
        case when c->>'id' = v_c->>'id'
          then jsonb_set(c, '{agentes}', coalesce((select jsonb_agg(a) from jsonb_array_elements(coalesce(c->'agentes','[]'::jsonb)) a where a #>> '{}' <> v_id), '[]'::jsonb) || to_jsonb(v_id))
          else jsonb_set(c, '{agentes}', coalesce((select jsonb_agg(a) from jsonb_array_elements(coalesce(c->'agentes','[]'::jsonb)) a where a #>> '{}' <> v_id), '[]'::jsonb)) end)
      from jsonb_array_elements(d.payload->'cargos') c)) where d.name = 'empresa';
    update public.datasets d set updated_at = now(), payload = jsonb_set(d.payload, '{agentes}', (
      select jsonb_agg(case when a->>'id' = v_id then a || jsonb_build_object('cargo_id', v_c->>'id') else a end) from jsonb_array_elements(d.payload->'agentes') a)) where d.name = 'agentes';
    -- tarefas ainda abertas do agente acompanham ele
    update public.tarefas set cargo_id = v_c->>'id', atualizado_em = now() where agente_id = v_id and status in ('aberta', 'em_execucao', 'bloqueada');
    insert into public.atividades(ator, tipo, entidade, entidade_id, mensagem)
      values (v_ator, 'cadastro', 'agente', v_id, v_ator || ' moveu ' || coalesce(v_nome, v_ag->>'nome_pessoa', v_ag->>'nome') || ' para o cargo ' || (v_c->>'titulo'));
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- leitura geral passa a trazer as tarefas; conversas com agentes ficam fora do chat do Caxy
do $$
declare d text;
begin
  d := pg_get_functiondef('public.abacaxi_read(text)'::regprocedure);
  if position('''tarefas''' in d) = 0 then
    d := replace(d, '''servidor_agora'', now()', '''tarefas'', coalesce((select jsonb_agg(to_jsonb(t) order by t.criado_em desc) from (select * from public.tarefas order by criado_em desc limit 300) t), ''[]''::jsonb),
    ''servidor_agora'', now()');
    d := replace(d, 'from public.chat_mensagens order by quando desc limit 100', 'from public.chat_mensagens where conversa_id is null or conversa_id not like ''agente-%'' order by quando desc limit 100');
    execute d;
  end if;
  d := pg_get_functiondef('public.abacaxi_chat_conversas(text)'::regprocedure);
  if position('agente-%' in d) = 0 then
    d := replace(d, 'where not arquivada', 'where not arquivada and id not like ''agente-%''');
    execute d;
  end if;
  d := pg_get_functiondef('public.abacaxi_versao(text)'::regprocedure);
  if position('tarefas' in d) = 0 then
    d := replace(d, '''atividades'', (select max(id) from public.atividades)', '''atividades'', (select max(id) from public.atividades), ''tarefas'', (select max(atualizado_em) from public.tarefas)');
    execute d;
  end if;
end $$;

-- todo mundo tem nome (o Presidente pode trocar no perfil da pessoa)
update public.datasets d set updated_at = now(), payload = jsonb_set(d.payload, '{agentes}', (
  select jsonb_agg(case when a ? 'nome_pessoa' then a else a || jsonb_build_object('nome_pessoa', n.nome) end)
  from jsonb_array_elements(d.payload->'agentes') a
  left join (values
    ('caxy','Caxy'),('ceo','Caxy'),('supervisor','Helena'),('supervisor-qualidade','Otávio'),
    ('gerente-youtube','Rafael'),('dobra-coordenador-producao','Marina'),('pauteiro','Bruno'),('tendencias-ia-videos','Lívia'),
    ('roteirista-dobra','Gabriel'),('roteirista-prima-rica','Isabela'),('roteirista-infantil-cristao','Ana Clara'),('roteirista-professor-historia','Tiago'),
    ('copywriter','Camila'),('diretor-arte','Diego'),('locutor','Renato'),('editor','Felipe'),('dobra-producao-noturna','Lucas'),
    ('publicador','Paula'),('dobra-monetizacao-check-diario','Júlia'),('gerente-instagram','Larissa'),
    ('social-dobra','Pedro'),('social-prima-rica','Beatriz'),('social-infantil-cristao','Sofia'),('social-professor-historia','Mateus'),
    ('gerente-afiliados','Carla'),('cacador-shopee','André'),('dobra-caca-oportunidades','Vitor'),('analista-conversao','Natália'),
    ('gerente-marketing','Fernanda'),('copy-vendas','Ricardo'),('conteudo-abacaxy','Letícia'),('trafego','Gustavo'),
    ('gerente-vendas','Eduardo'),('sdr','Amanda'),('closer','Rodrigo'),
    ('gerente-atendimento','Patrícia'),('suporte','Daniel'),('onboarding','Clara'),
    ('gerente-tecnologia','Marcelo'),('desenvolvedor','Igor'),('qa','Vanessa'),
    ('financeiro','Roberta'),('juridico','Augusto'),('rh-ia','Priscila'),('analista-dados','Leonardo'),
    ('dobra-verificacao-identidade-check','Sérgio')
  ) n(id, nome) on n.id = a->>'id')) where d.name = 'agentes';

revoke all on function public.abacaxi_tarefa_criar(text, jsonb) from public;
revoke all on function public.abacaxi_tarefa_atualizar(text, jsonb) from public;
revoke all on function public.abacaxi_agente_msg(text, jsonb) from public;
revoke all on function public.abacaxi_agente_conversa(text, text) from public;
revoke all on function public.abacaxi_inbox(text, text) from public;
revoke all on function public.abacaxi_agente_editar(text, jsonb) from public;
grant execute on function public.abacaxi_tarefa_criar(text, jsonb) to anon;
grant execute on function public.abacaxi_tarefa_atualizar(text, jsonb) to anon;
grant execute on function public.abacaxi_agente_msg(text, jsonb) to anon;
grant execute on function public.abacaxi_agente_conversa(text, text) to anon;
grant execute on function public.abacaxi_inbox(text, text) to anon;
grant execute on function public.abacaxi_agente_editar(text, jsonb) to anon;
