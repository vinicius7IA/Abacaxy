-- Histórico das reuniões: lista das reuniões passadas (com quem participou, quantas falas e decisões)
-- e a ata completa de uma reunião (todas as falas em ordem + decisões). Só leitura.
create or replace function public.abacaxi_reuniao_historico(p_key text, p_reuniao text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v jsonb;
begin
  perform private.check_key(p_key);
  if p_reuniao is null or p_reuniao = '' then
    select coalesce(jsonb_agg(x order by x->>'fim' desc), '[]'::jsonb) into v from (
      select jsonb_build_object(
        'reuniao', e.reuniao,
        'inicio', min(e.quando), 'fim', max(e.quando),
        'participantes', (select coalesce(jsonb_agg(distinct q.quem), '[]'::jsonb) from public.reuniao_eventos q where q.reuniao = e.reuniao and q.tipo in ('entrar', 'falar')),
        'falas', count(*) filter (where e.tipo = 'falar'),
        'decisoes', (select count(*) from public.atividades a where a.entidade = 'reuniao' and a.entidade_id = e.reuniao and a.tipo = 'decisao')
      ) x
      from public.reuniao_eventos e
      where e.reuniao ~ '^reuniao-\d{4}-\d{2}-\d{2}'
      group by e.reuniao
      order by max(e.quando) desc
      limit 80) s;
    return v;
  end if;
  return jsonb_build_object(
    'reuniao', p_reuniao,
    'eventos', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'quando', quando, 'quem', quem, 'tipo', tipo, 'texto', texto) order by id)
      from public.reuniao_eventos where reuniao = p_reuniao and tipo in ('entrar', 'sair', 'falar', 'encerrar')), '[]'::jsonb),
    'decisoes', coalesce((select jsonb_agg(jsonb_build_object('quando', a.quando, 'ator', a.ator, 'mensagem', a.mensagem, 'detalhes', a.detalhes) order by a.quando)
      from public.atividades a where a.entidade = 'reuniao' and a.entidade_id = p_reuniao and a.tipo = 'decisao'), '[]'::jsonb));
end $$;
revoke all on function public.abacaxi_reuniao_historico(text, text) from public, authenticated;
grant execute on function public.abacaxi_reuniao_historico(text, text) to anon;
