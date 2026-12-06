-- Chat com IA do Caxy: conversas com histórico (barra lateral, estilo Muse).
-- Cada mensagem pertence a uma conversa. Só texto final é guardado (pergunta do humano e resposta do Caxy),
-- mais a lista de ferramentas usadas na resposta, para transparência.

create table if not exists public.chat_conversas (
  id text primary key,
  titulo text not null default 'Nova conversa',
  criada_em timestamptz not null default now(),
  atualizada_em timestamptz not null default now(),
  arquivada boolean not null default false
);
alter table public.chat_conversas enable row level security;

alter table public.chat_mensagens add column if not exists conversa_id text references public.chat_conversas(id) on delete cascade;
alter table public.chat_mensagens add column if not exists ferramentas jsonb;
create index if not exists chat_mensagens_conversa_idx on public.chat_mensagens (conversa_id, quando);

-- Grava uma mensagem (cria a conversa se não existir). papel: usuario | agente.
create or replace function public.abacaxi_chat_salvar(p_key text, p_conversa text, p_papel text, p_texto text, p_titulo text default null, p_ferramentas jsonb default null)
returns jsonb language plpgsql security definer set search_path to '' as $$
begin
  perform private.check_key(p_key);
  if p_conversa is null or length(p_conversa) > 64 then raise exception 'conversa_invalida'; end if;
  insert into public.chat_conversas(id, titulo) values (p_conversa, coalesce(nullif(left(trim(p_titulo), 80), ''), 'Nova conversa'))
    on conflict (id) do update set atualizada_em = now();
  insert into public.chat_mensagens(conversa_id, papel, texto, ferramentas) values (p_conversa, p_papel, left(p_texto, 40000), p_ferramentas);
  return jsonb_build_object('ok', true);
end $$;

-- Lista as conversas (mais recentes primeiro).
create or replace function public.abacaxi_chat_conversas(p_key text)
returns jsonb language plpgsql security definer set search_path to '' as $$
begin
  perform private.check_key(p_key);
  return coalesce((select jsonb_agg(to_jsonb(c) order by c.atualizada_em desc)
    from (select id, titulo, criada_em, atualizada_em from public.chat_conversas where not arquivada order by atualizada_em desc limit 60) c), '[]'::jsonb);
end $$;

-- Mensagens de uma conversa, em ordem.
create or replace function public.abacaxi_chat_mensagens(p_key text, p_conversa text)
returns jsonb language plpgsql security definer set search_path to '' as $$
begin
  perform private.check_key(p_key);
  return coalesce((select jsonb_agg(jsonb_build_object('papel', m.papel, 'texto', m.texto, 'ferramentas', m.ferramentas, 'quando', m.quando) order by m.quando, m.id)
    from public.chat_mensagens m where m.conversa_id = p_conversa), '[]'::jsonb);
end $$;

-- Arquiva (some da lista; nada é apagado).
create or replace function public.abacaxi_chat_arquivar(p_key text, p_conversa text)
returns jsonb language plpgsql security definer set search_path to '' as $$
begin
  perform private.check_key(p_key);
  update public.chat_conversas set arquivada = true where id = p_conversa;
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.abacaxi_chat_salvar(text, text, text, text, text, jsonb) from public;
revoke all on function public.abacaxi_chat_conversas(text) from public;
revoke all on function public.abacaxi_chat_mensagens(text, text) from public;
revoke all on function public.abacaxi_chat_arquivar(text, text) from public;
grant execute on function public.abacaxi_chat_salvar(text, text, text, text, text, jsonb) to anon;
grant execute on function public.abacaxi_chat_conversas(text) to anon;
grant execute on function public.abacaxi_chat_mensagens(text, text) to anon;
grant execute on function public.abacaxi_chat_arquivar(text, text) to anon;
