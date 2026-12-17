-- 045 · Pedidos/pagamento InfinitePay (lançamento). Tabelas novas, RLS sem policy (só RPC SECURITY DEFINER).
-- Fluxo: pedido nasce aguardando_pagamento -> link single_payment -> webhook grava evento bruto ->
-- payment_check paid:true -> abacaxi_pedido_pago marca pago e libera o e-mail em cliente_compradores
-- (mesma tabela que o 1º acesso já usa). Idempotente: order_nsu único, evento único, pago não relibera.
-- Sem credencial nenhuma aqui: handle/chave vivem só nas variáveis da Vercel.

create table if not exists public.pedidos (
  id bigint generated always as identity primary key,
  order_nsu text not null unique,
  produto text not null,
  valor_centavos integer not null check (valor_centavos > 0),
  nome text, email text not null, whatsapp text,
  status text not null default 'aguardando_pagamento'
    check (status in ('aguardando_pagamento','pago','expirado','cancelado','estornado','contestado','falhou')),
  checkout_url text, invoice_slug text, transaction_nsu text unique,
  paid_amount_centavos integer, installments integer, capture_method text,
  criado_em timestamptz not null default now(), pago_em timestamptz, atualizado_em timestamptz not null default now()
);
create table if not exists public.eventos_pagamento (
  id bigint generated always as identity primary key,
  order_nsu text, transaction_nsu text, invoice_slug text, tipo text not null,
  bruto jsonb not null, recebido_em timestamptz not null default now(),
  unique (order_nsu, transaction_nsu, tipo)
);
alter table public.pedidos enable row level security;
alter table public.eventos_pagamento enable row level security;
revoke all on public.pedidos, public.eventos_pagamento from anon, authenticated;

create or replace function public.abacaxi_pedido_criar(p_key text, p_payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v record;
begin
  perform private.check_key(p_key);
  insert into public.pedidos(order_nsu, produto, valor_centavos, nome, email, whatsapp)
  values (p_payload->>'order_nsu', p_payload->>'produto', (p_payload->>'valor_centavos')::int,
          nullif(btrim(p_payload->>'nome'), ''), lower(btrim(p_payload->>'email')), nullif(btrim(p_payload->>'whatsapp'), ''))
  on conflict (order_nsu) do nothing
  returning * into v;
  if v.id is null then select * into v from public.pedidos where order_nsu = p_payload->>'order_nsu'; end if;
  return jsonb_build_object('ok', true, 'order_nsu', v.order_nsu, 'status', v.status);
end $$;

create or replace function public.abacaxi_pedido_link(p_key text, p_payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_key(p_key);
  update public.pedidos set checkout_url = p_payload->>'checkout_url', atualizado_em = now()
   where order_nsu = p_payload->>'order_nsu' and status = 'aguardando_pagamento';
  return jsonb_build_object('ok', true);
end $$;

-- Grava o webhook bruto e devolve o pedido (p/ a decisão de liberação no servidor).
create or replace function public.abacaxi_pagamento_evento(p_key text, p_payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_id bigint; v_pedido jsonb;
begin
  perform private.check_key(p_key);
  insert into public.eventos_pagamento(order_nsu, transaction_nsu, invoice_slug, tipo, bruto)
  values (nullif(p_payload->>'order_nsu',''), nullif(p_payload->>'transaction_nsu',''),
          nullif(p_payload->>'invoice_slug',''), coalesce(p_payload->>'tipo','desconhecido'), p_payload->'bruto')
  on conflict (order_nsu, transaction_nsu, tipo) do nothing
  returning id into v_id;
  select to_jsonb(p) into v_pedido from public.pedidos p where p.order_nsu = p_payload->>'order_nsu';
  return jsonb_build_object('ok', true, 'duplicado', v_id is null, 'pedido', v_pedido);
end $$;

-- Só chamado depois do payment_check paid:true. Marca pago + libera comprador, uma vez só.
create or replace function public.abacaxi_pedido_pago(p_key text, p_payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v record;
begin
  perform private.check_key(p_key);
  update public.pedidos set status = 'pago', pago_em = coalesce(pago_em, now()), atualizado_em = now(),
    transaction_nsu = coalesce(transaction_nsu, nullif(p_payload->>'transaction_nsu','')),
    invoice_slug = coalesce(invoice_slug, nullif(p_payload->>'invoice_slug','')),
    paid_amount_centavos = coalesce(paid_amount_centavos, (p_payload->>'paid_amount_centavos')::int),
    installments = coalesce(installments, (p_payload->>'installments')::int),
    capture_method = coalesce(capture_method, p_payload->>'capture_method')
   where order_nsu = p_payload->>'order_nsu' and status <> 'pago'
  returning * into v;
  if v.id is null then
    select * into v from public.pedidos where order_nsu = p_payload->>'order_nsu';
    if v.id is null then raise exception 'pedido % não encontrado', p_payload->>'order_nsu'; end if;
    return jsonb_build_object('ok', true, 'ja_pago', true, 'order_nsu', v.order_nsu);
  end if;
  insert into public.cliente_compradores(email, nome, origem)
  values (v.email, v.nome, 'infinitepay:' || v.produto)
  on conflict (email) do nothing;
  insert into public.atividades(ator, tipo, entidade, entidade_id, mensagem, detalhes)
  values ('InfinitePay', 'venda', 'pedido', v.order_nsu,
          'Venda paga: ' || v.produto || ' (' || v.email || ')',
          jsonb_build_object('valor_centavos', v.valor_centavos, 'paid_amount_centavos', v.paid_amount_centavos));
  return jsonb_build_object('ok', true, 'ja_pago', false, 'order_nsu', v.order_nsu, 'email_liberado', v.email);
end $$;

create or replace function public.abacaxi_pedido_status(p_key text, p_payload jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform private.check_key(p_key);
  if p_payload->>'status' not in ('expirado','cancelado','estornado','contestado','falhou') then
    raise exception 'status inválido';
  end if;
  -- Estorno/cancelamento de pedido já pago NÃO apaga o comprador sozinho: suspensão é decisão
  -- comercial registrada; aqui só o status do pedido muda e a atividade avisa.
  update public.pedidos set status = p_payload->>'status', atualizado_em = now()
   where order_nsu = p_payload->>'order_nsu';
  insert into public.atividades(ator, tipo, entidade, entidade_id, mensagem)
  values ('InfinitePay', 'venda', 'pedido', p_payload->>'order_nsu',
          'Pedido ' || (p_payload->>'order_nsu') || ' -> ' || (p_payload->>'status'));
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.abacaxi_pedido_criar(text,jsonb), public.abacaxi_pedido_link(text,jsonb),
  public.abacaxi_pagamento_evento(text,jsonb), public.abacaxi_pedido_pago(text,jsonb),
  public.abacaxi_pedido_status(text,jsonb) from public;
grant execute on function public.abacaxi_pedido_criar(text,jsonb), public.abacaxi_pedido_link(text,jsonb),
  public.abacaxi_pagamento_evento(text,jsonb), public.abacaxi_pedido_pago(text,jsonb),
  public.abacaxi_pedido_status(text,jsonb) to anon;
