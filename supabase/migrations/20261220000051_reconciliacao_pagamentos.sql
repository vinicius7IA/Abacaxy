-- 051 · Reconciliação diária de pagamentos (Semana 2). Só leitura agregada:
-- cruza pedidos (045) × cliente_compradores × eventos_pagamento e devolve
-- contagem + até 20 exemplos por divergência. Não corrige nada sozinha.
-- Sem a 045, responde pedidos_disponivel=false (nunca erro). A coluna
-- suspenso_em (050) é opcional: sem ela, estornado_com_acesso ignora suspensão.
-- Reversível: drop function public.abacaxi_admin_reconciliacao(text, jsonb);
create or replace function public.abacaxi_admin_reconciliacao(p_key text, p_payload jsonb)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare
  v_tem_suspenso boolean := exists (select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'cliente_compradores' and column_name = 'suspenso_em');
  v_ativo text := case when v_tem_suspenso then ' and c.suspenso_em is null' else '' end;
  v_out jsonb;
begin
  perform private.check_key(p_key);
  if to_regclass('public.pedidos') is null then
    return jsonb_build_object('pedidos_disponivel', false);
  end if;
  execute format($q$
    with div as (
      select 'pago_sem_comprador' as chave, p.order_nsu, p.email from public.pedidos p
        where p.status = 'pago' and not exists (select 1 from public.cliente_compradores c where c.email = p.email)
      union all
      select 'pago_valor_menor', p.order_nsu, p.email from public.pedidos p
        where p.status = 'pago' and coalesce(p.paid_amount_centavos, 0) < p.valor_centavos
      union all
      select 'estornado_com_acesso', p.order_nsu, p.email from public.pedidos p
        where p.status in ('estornado','contestado')
          and exists (select 1 from public.cliente_compradores c where c.email = p.email %s)
          and not exists (select 1 from public.pedidos p2 where p2.email = p.email and p2.status = 'pago')
      union all
      select 'aguardando_antigo', p.order_nsu, p.email from public.pedidos p
        where p.status = 'aguardando_pagamento' and p.criado_em < now() - interval '48 hours'
      union all
      select 'evento_sem_pedido', e.order_nsu, null from public.eventos_pagamento e
        where e.order_nsu is not null
          and not exists (select 1 from public.pedidos p where p.order_nsu = e.order_nsu)
      union all
      select 'comprador_sem_pedido_pago', null, c.email from public.cliente_compradores c
        where c.origem like 'infinitepay:%%'
          and not exists (select 1 from public.pedidos p where p.email = c.email and p.status = 'pago')
    )
    select jsonb_build_object(
      'pedidos_disponivel', true,
      'pedidos_total', (select count(*) from public.pedidos),
      'receita_paga_centavos', (select coalesce(sum(coalesce(paid_amount_centavos, valor_centavos)), 0)
                                  from public.pedidos where status = 'pago'),
      'pedidos_por_status', coalesce((select jsonb_object_agg(status, n) from (
          select status, count(*) n from public.pedidos group by status) s), '{}'::jsonb))
      || coalesce((select jsonb_object_agg(chave, jsonb_build_object('total', total, 'exemplos', exemplos)) from (
          select chave, count(*) as total,
                 (select coalesce(jsonb_agg(jsonb_build_object('order_nsu', d2.order_nsu, 'email', d2.email)), '[]'::jsonb)
                    from (select order_nsu, email from div d3 where d3.chave = d.chave limit 20) d2) as exemplos
            from div d group by chave) g), '{}'::jsonb)
  $q$, v_ativo) into v_out;
  return v_out;
end $$;
revoke all on function public.abacaxi_admin_reconciliacao(text, jsonb) from public, authenticated;
grant execute on function public.abacaxi_admin_reconciliacao(text, jsonb) to anon;
