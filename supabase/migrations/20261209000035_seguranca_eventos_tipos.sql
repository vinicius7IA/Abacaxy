-- Correção de segurança (09/12): a tabela seguranca_eventos só aceitava os 4 tipos antigos.
-- Quando o limitador (abacaxi_limite) tentava registrar 'limite_excedido', o banco recusava, a função dava erro
-- e a API, para não travar o app, deixava passar. Resultado: nenhum limite de uso bloqueava de verdade.
-- Também quebrava 'acesso_painel_criado' e 'senha_trocada' (criar acesso e trocar senha do painel).
alter table public.seguranca_eventos drop constraint if exists seguranca_eventos_tipo_check;
alter table public.seguranca_eventos add constraint seguranca_eventos_tipo_check check (tipo = any (array[
  'login_ok', 'login_falhou', 'login_bloqueado', 'token_invalido',
  'limite_excedido', 'acesso_painel_criado', 'senha_trocada'
]));
