-- Limites por plano (Semana 4). Oferta hoje é ÚNICA (R$ 997): toda empresa nasce
-- no plano 'unico' com os tetos que já valiam (5 usuários, 5 vídeos abertos,
-- 1 conexão de cada tipo — ver api/_plano.js). `limites` guarda só o ajuste do
-- dono por empresa; vazio = padrão do plano. Nada é apagado nem rebaixado:
-- empresa existente ganha o padrão e segue igual.
-- Reversível: drop function public.abacaxi_admin_plano(text, jsonb);
-- (as colunas plano/limites ficam; apagar coluna com dado não é reversão.)
alter table public.cliente_empresas
  add column if not exists plano text not null default 'unico' check (plano in ('unico')),
  add column if not exists limites jsonb not null default '{}'::jsonb;

-- Estado da empresa passa a trazer plano/limites (mesma função da migration 023,
-- só com os dois campos novos no objeto empresa; resto idêntico).
create or replace function public.abacaxi_cli_estado(p_key text, p_empresa uuid)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v jsonb;
begin
  perform private.check_key(p_key);
  select jsonb_build_object(
    'empresa', jsonb_build_object('id', e.id, 'nome', e.nome, 'perfil', e.perfil, 'criada_em', e.criada_em, 'teste', e.teste, 'mcp_ligado', e.mcp_hash is not null, 'plano', e.plano, 'limites', e.limites),
    'usuarios', (select coalesce(jsonb_agg(jsonb_build_object('nome', u.nome, 'email', u.email) order by u.criado_em), '[]') from public.cliente_usuarios u where u.empresa_id = e.id),
    'conexoes', (select coalesce(jsonb_object_agg(c.tipo, jsonb_build_object('status', c.status, 'conta', c.conta, 'erro', c.erro, 'atualizado_em', c.atualizado_em)), '{}') from public.cliente_conexoes c where c.empresa_id = e.id),
    'videos', (select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'tema', v.tema, 'formato', v.formato, 'etapas', v.etapas, 'saidas', v.saidas,
        'aprovado_em', v.aprovado_em, 'publicar_em', v.publicar_em, 'criado_em', v.criado_em, 'atualizado_em', v.atualizado_em) order by v.criado_em desc), '[]')
      from public.cliente_videos v where v.empresa_id = e.id),
    'eventos', (select coalesce(jsonb_agg(x order by x->>'quando' desc), '[]') from (
      select jsonb_build_object('quando', ev.quando, 'tipo', ev.tipo, 'texto', ev.texto) x from public.cliente_eventos ev
      where ev.empresa_id = e.id order by ev.quando desc limit 60) t)
  ) into v from public.cliente_empresas e where e.id = p_empresa;
  if v is null then raise exception 'empresa_nao_encontrada' using errcode = 'P0001'; end if;
  return v;
end $$;

-- Convite respeita o teto de usuários DA EMPRESA (limites.usuarios, padrão 5,
-- preso entre 1 e 50). Mesma função da migration 046, só o teto muda de fonte.
create or replace function public.abacaxi_cli_equipe(p_key text, p_empresa uuid, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare op text := p_payload->>'op'; v_email text := lower(btrim(coalesce(p_payload->>'email', ''))); v_id uuid; v_total int; v_teto int;
begin
  perform private.check_key(p_key);
  if not exists (select 1 from public.cliente_empresas where id = p_empresa) then
    raise exception 'empresa_nao_encontrada' using errcode = 'P0001';
  end if;
  if op = 'convidar' then
    if v_email !~ '^[^@\s]+@[^@\s]+[.][^@\s]+$' then raise exception 'email_invalido' using errcode = 'P0001'; end if;
    if coalesce(p_payload->>'senha_hash', '') = '' then raise exception 'senha_invalida' using errcode = 'P0001'; end if;
    if exists (select 1 from public.cliente_usuarios where email = v_email) then
      raise exception 'email_em_uso' using errcode = 'P0001';
    end if;
    select least(50, greatest(1, coalesce(nullif(e.limites->>'usuarios', '')::int, 5)))
      into v_teto from public.cliente_empresas e where e.id = p_empresa;
    select count(*) into v_total from public.cliente_usuarios where empresa_id = p_empresa;
    if v_total >= v_teto then raise exception 'limite_usuarios' using errcode = 'P0001'; end if;
    insert into public.cliente_usuarios(empresa_id, email, nome, senha_hash, trocar_senha)
      values (p_empresa, v_email, nullif(left(btrim(coalesce(p_payload->>'nome', '')), 120), ''), p_payload->>'senha_hash', true)
      returning id into v_id;
    insert into public.cliente_eventos(empresa_id, tipo, texto) values (p_empresa, 'conta', 'Usuário convidado: ' || v_email);
    return jsonb_build_object('ok', true, 'usuario_id', v_id, 'email', v_email);
  elsif op = 'remover' then
    if v_email = lower(btrim(coalesce(p_payload->>'solicitante', ''))) then
      raise exception 'nao_remover_si' using errcode = 'P0001';
    end if;
    select count(*) into v_total from public.cliente_usuarios where empresa_id = p_empresa;
    if v_total <= 1 then raise exception 'ultimo_usuario' using errcode = 'P0001'; end if;
    delete from public.cliente_usuarios where empresa_id = p_empresa and email = v_email returning id into v_id;
    if v_id is null then raise exception 'usuario_nao_encontrado' using errcode = 'P0001'; end if;
    insert into public.cliente_eventos(empresa_id, tipo, texto) values (p_empresa, 'conta', 'Usuário removido: ' || v_email);
    return jsonb_build_object('ok', true, 'email', v_email);
  end if;
  raise exception 'op_invalida' using errcode = 'P0001';
end $$;
revoke all on function public.abacaxi_cli_equipe(text, uuid, jsonb) from public, authenticated;
grant execute on function public.abacaxi_cli_equipe(text, uuid, jsonb) to anon;

-- Dono: listar empresas com plano/uso e definir plano/limites de uma empresa.
-- Limites são revalidados aqui (chaves conhecidas, faixas sãs): o banco não
-- confia no payload mesmo vindo do servidor.
create or replace function public.abacaxi_admin_plano(p_key text, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare op text := coalesce(p_payload->>'op', 'definir'); v_emp uuid; v_limites jsonb; v jsonb;
begin
  perform private.check_key(p_key);
  if op = 'listar' then
    select coalesce(jsonb_agg(jsonb_build_object(
      'empresa_id', e.id, 'nome', e.nome, 'plano', e.plano, 'limites', e.limites, 'criada_em', e.criada_em,
      'usuarios', (select count(*) from public.cliente_usuarios u where u.empresa_id = e.id),
      'videos', (select count(*) from public.cliente_videos v where v.empresa_id = e.id)
    ) order by e.criada_em), '[]'::jsonb) into v from public.cliente_empresas e;
    return jsonb_build_object('ok', true, 'empresas', v);
  end if;
  if op <> 'definir' then raise exception 'op_invalida' using errcode = 'P0001'; end if;
  begin v_emp := (p_payload->>'empresa_id')::uuid;
  exception when others then raise exception 'empresa_invalida' using errcode = 'P0001'; end;
  if coalesce(p_payload->>'plano', 'unico') <> 'unico' then
    raise exception 'plano_desconhecido' using errcode = 'P0001';
  end if;
  select coalesce(jsonb_object_agg(chave, valor), '{}'::jsonb) into v_limites from (
    select 'usuarios' chave, least(50, greatest(1, (p_payload->'limites'->>'usuarios')::int)) valor
      where p_payload->'limites'->>'usuarios' ~ '^-?[0-9]+$'
    union all
    select 'videos_abertos', least(100, greatest(1, (p_payload->'limites'->>'videos_abertos')::int))
      where p_payload->'limites'->>'videos_abertos' ~ '^-?[0-9]+$'
    union all
    select 'conexoes_por_tipo', least(10, greatest(1, (p_payload->'limites'->>'conexoes_por_tipo')::int))
      where p_payload->'limites'->>'conexoes_por_tipo' ~ '^-?[0-9]+$'
  ) t;
  update public.cliente_empresas set plano = 'unico', limites = v_limites
    where id = v_emp
    returning jsonb_build_object('ok', true, 'empresa_id', id, 'nome', nome, 'plano', plano, 'limites', limites) into v;
  if v is null then raise exception 'empresa_nao_encontrada' using errcode = 'P0001'; end if;
  insert into public.cliente_eventos(empresa_id, tipo, texto)
    values (v_emp, 'conta', 'Plano/limites ajustados pelo suporte: ' || v_limites::text);
  return v;
end $$;
revoke all on function public.abacaxi_admin_plano(text, jsonb) from public, authenticated;
grant execute on function public.abacaxi_admin_plano(text, jsonb) to anon;
