-- Escritório: quais reuniões estão acontecendo agora e quem está dentro de cada uma (presença real,
-- a mesma regra da Sala de Reunião). Usado para mostrar as pessoas na sala de reunião do prédio.
create or replace function public.abacaxi_reunioes_ativas(p_key text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v jsonb := '[]'::jsonb; r record; e jsonb; v_fim bigint;
begin
  perform private.check_key(p_key);
  for r in select distinct reuniao from public.reuniao_eventos where quando > now() - interval '6 hours' and tipo in ('entrar', 'falar', 'ping') loop
    e := private.reuniao_estado(r.reuniao, 9223372036854775806);
    if jsonb_array_length(coalesce(e->'presentes', '[]'::jsonb)) > 0 then
      select coalesce(max(id), 0) into v_fim from public.reuniao_eventos where reuniao = r.reuniao and tipo = 'encerrar';
      v := v || jsonb_build_array(jsonb_build_object(
        'reuniao', r.reuniao,
        'presentes', e->'presentes',
        'falas', (select count(*) from public.reuniao_eventos where reuniao = r.reuniao and tipo = 'falar' and id > v_fim),
        'ultima_fala', (select jsonb_build_object('quem', quem, 'texto', left(texto, 280), 'quando', quando) from public.reuniao_eventos
                         where reuniao = r.reuniao and tipo = 'falar' and id > v_fim order by id desc limit 1)));
    end if;
  end loop;
  return v;
end $$;
revoke all on function public.abacaxi_reunioes_ativas(text) from public, authenticated;
grant execute on function public.abacaxi_reunioes_ativas(text) to anon;
