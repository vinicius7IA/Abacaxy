-- Cadastro e "esqueci a senha" com código por e-mail: só consulta (não cria nada).
-- Diz se o e-mail foi liberado na compra e se já tem conta. Mesma proteção das outras funções (chave do servidor).
create or replace function public.abacaxi_cli_cadastro_status(p_key text, p_email text)
returns jsonb language plpgsql security definer set search_path to '' as $$
declare v_email text := lower(btrim(coalesce(p_email, '')));
begin
  perform private.check_key(p_key);
  return jsonb_build_object(
    'comprador', exists (select 1 from public.cliente_compradores where email = v_email),
    'conta', exists (select 1 from public.cliente_usuarios where email = v_email),
    'dono', exists (select 1 from public.painel_usuarios where email = v_email));
end $$;
revoke all on function public.abacaxi_cli_cadastro_status(text, text) from public, authenticated;
grant execute on function public.abacaxi_cli_cadastro_status(text, text) to anon;
