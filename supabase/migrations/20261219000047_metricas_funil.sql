-- 047 · Métricas do funil comercial (Semana 4). Só leitura agregada, sem dado novo.
-- Etapas: pedido -> checkout -> pago -> comprador liberado -> conta -> senha trocada
-- -> empresa com conexão -> empresa com vídeo. Período por evento (dias null = tudo).
-- Se a migration 045 (pedidos) ainda não foi aplicada, as etapas de pedido vêm 0
-- com pedidos_disponivel=false (nunca erro). Reversível: drop function abaixo.
create or replace function public.abacaxi_admin_funil(p_key text, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  v_dias int := nullif(p_payload->>'dias', '')::int;
  v_desde timestamptz := case when v_dias is null or v_dias <= 0 then '-infinity'::timestamptz
                              else now() - make_interval(days => v_dias) end;
  v_ped jsonb := jsonb_build_object('pedidos_disponivel', false, 'pedidos_criados', 0,
    'checkout_gerado', 0, 'pedidos_pagos', 0, 'receita_paga_centavos', 0,
    'estornados_contestados', 0, 'pedidos_por_status', '{}'::jsonb);
begin
  perform private.check_key(p_key);
  if to_regclass('public.pedidos') is not null then
    execute $q$
      select jsonb_build_object(
        'pedidos_disponivel', true,
        'pedidos_criados', count(*) filter (where criado_em >= $1),
        'checkout_gerado', count(*) filter (where criado_em >= $1 and checkout_url is not null),
        'pedidos_pagos', count(*) filter (where pago_em >= $1),
        'receita_paga_centavos', coalesce(sum(coalesce(paid_amount_centavos, valor_centavos)) filter (where pago_em >= $1), 0),
        'estornados_contestados', count(*) filter (where atualizado_em >= $1 and status in ('estornado','contestado')),
        'pedidos_por_status', coalesce((select jsonb_object_agg(status, n) from (
            select status, count(*) n from public.pedidos where criado_em >= $1 group by status) s), '{}'::jsonb))
      from public.pedidos
    $q$ into v_ped using v_desde;
  end if;
  return v_ped || jsonb_build_object(
    'dias', v_dias,
    'compradores_liberados', (select count(*) from public.cliente_compradores where liberado_em >= v_desde),
    'compradores_por_origem', coalesce((select jsonb_object_agg(origem, n) from (
        select origem, count(*) n from public.cliente_compradores where liberado_em >= v_desde group by origem) s), '{}'::jsonb),
    'contas_criadas', (select count(*) from public.cliente_usuarios where criado_em >= v_desde),
    'senha_trocada', (select count(*) from public.cliente_usuarios where criado_em >= v_desde and trocar_senha = false),
    'empresas_com_conexao', (select count(distinct empresa_id) from public.cliente_conexoes
        where atualizado_em >= v_desde and status = 'conectado'),
    'empresas_com_video', (select count(distinct empresa_id) from public.cliente_videos where criado_em >= v_desde)
  );
end $$;
revoke all on function public.abacaxi_admin_funil(text, jsonb) from public, authenticated;
grant execute on function public.abacaxi_admin_funil(text, jsonb) to anon;
