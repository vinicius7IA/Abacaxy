-- Produção não é só vídeo: aceita carrossel, post e story além de longo, short, reel e trailer.
do $$
declare d text;
begin
  select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'abacaxi_upsert_video';
  d := replace(d, $q$not in ('longo','short','reel','trailer') then raise exception 'formato: longo | short | reel | trailer'$q$,
                  $q$not in ('longo','short','reel','carrossel','post','story','trailer') then raise exception 'formato: longo | short | reel | carrossel | post | story | trailer'$q$);
  if position('carrossel' in d) = 0 then raise exception 'troca do formato não aplicada'; end if;
  execute d;
end $$;
